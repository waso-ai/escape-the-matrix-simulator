/**
 * Escape the Matrix Simulator co-op server.
 * Authoritative for everything money-related in multiplayer: shared balance, bets and
 * payouts (each transaction settles exactly once), the level timer, co-op quests,
 * tokens and the shared upgrade shop. Also serves the built client from ./dist.
 *
 * Run: node server/index.ts   (PORT env var, default 8787)
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { cleanLook } from '../src/shared/cosmetics.ts';
import { BOARD_SIZE, createDailyRun, dailyDate, dailyDef, dailyRngs, type DailyDef } from '../src/shared/daily.ts';
import { GAME_BY_ID, isGameId, type GameId } from '../src/shared/games.ts';
import { GLITCHES, glitchText } from '../src/shared/glitch.ts';
import { getLevel } from '../src/shared/levels.ts';
import { PROTOCOL_VERSION, WS_PATH, type ClientMsg, type NetFeedItem, type NetProposal, type NetSummary, type RoomPhase, type RoomSnapshot, type ServerMsg } from '../src/shared/protocol.ts';
import { COOP_QUESTS, applyQuestEvent, levelQuestDef, rewardWithBonus, tokenPct, type QuestDef, type QuestEvent, type QuestStates } from '../src/shared/quests.ts';
import { CRASH_GRACE_MS } from '../src/shared/rounds.ts';
import { cryptoRng } from '../src/shared/rng.ts';
import { createRun, startRun, type RunState, type SettleOutcome } from '../src/shared/run.ts';
import { RunRuntime } from '../src/shared/runtime.ts';
import { EMOTES, MAX_PLAYERS, MIN_PLAYERS, allowEmote, isEmote, splitCost, votesNeeded } from '../src/shared/team.ts';
import { applyPurchase, computeEffects, consumeStock, purchaseInfo, type ConsumableStock, type OwnedUpgrades } from '../src/shared/upgrades.ts';
import { createStore } from './leaderboard.ts';

const PORT = Number(process.env.PORT ?? 8787);
const ROOM_TTL_MS = 30 * 60_000;
/** Decided rounds are credited after this time even if the client never reports back. */
const AUTO_FINISH_MS = 20_000;
/** A ready team waits this long for a player who lost the connection. */
const REJOIN_GRACE_MS = 8_000;

interface Player {
  id: string;
  secret: string;
  name: string;
  socket: WebSocket | null;
  game: GameId | null;
  ready: boolean;
  tokens: number;
  pos?: { x: number; y: number };
  skin: string;
  title: string;
  /** Times of the last quick-chat messages (rate limit). */
  emotes: number[];
}

interface Room {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: Player[];
  levelIndex: number;
  highestLevelIndex: number;
  run: RunState | null;
  /** Decides all rounds of the running level; holds everything clients must not know. */
  rt: RunRuntime | null;
  runStartedAt: number;
  feed: NetFeedItem[];
  upgrades: OwnedUpgrades;
  stock: ConsumableStock;
  quests: QuestStates;
  summary: NetSummary | null;
  proposal: NetProposal | null;
  levelLog: { def: QuestDef; reward: number }[];
  lastActive: number;
  hardcore: boolean;
  hardcoreBest: number;
  /** One player's attempt at the daily challenge. */
  daily: { def: DailyDef; ranked: boolean; saved: boolean } | null;
}

const rooms = new Map<string, Room>();
const daily = createStore();
/** Keeps the draws of the day secret. Set DAILY_SECRET if they should survive a restart (needed with a database). */
const DAILY_SECRET = process.env.DAILY_SECRET || randomUUID();
const socketInfo = new WeakMap<WebSocket, { code: string; playerId: string }>();

// ---------------------------------------------------------------- helpers
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(): string {
  for (;;) {
    const bytes = randomBytes(5);
    const code = [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    if (!rooms.has(code)) return code;
  }
}

function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) : '';
  return s || `Spieler${Math.floor(Math.random() * 90 + 10)}`;
}

function send(ws: WebSocket | null, msg: ServerMsg) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}


function feed(room: Room, item: Omit<NetFeedItem, 'id' | 'ts'>) {
  room.feed = [{ ...item, id: randomUUID(), ts: Date.now() }, ...room.feed].slice(0, 40);
}

function effects(room: Room) {
  return computeEffects(room.upgrades);
}

/** Bring the authoritative clock up to date; may fail the level on time-out. */
function syncClock(room: Room) {
  if (!room.run || room.run.status !== 'running') return;
  if (!room.rt) return;
  const { events, glitch } = room.rt.setPlayTime(Date.now() - room.runStartedAt);
  room.run = room.rt.run;
  if (glitch) feed(room, { player: '', playerName: 'System', kind: 'info', text: `Glitch: ${GLITCHES[glitch.kind].title}. ${glitchText(glitch)}` });
  if (events.length) {
    handleQuestEvents(room, events);
    finishLevel(room);
  }
}

function snapshot(room: Room): RoomSnapshot {
  syncClock(room);
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    players: room.players.map((p) => ({ id: p.id, name: p.name, connected: !!p.socket, game: p.game, ready: p.ready, tokens: p.tokens, pos: p.pos, skin: p.skin, title: p.title })),
    levelIndex: room.levelIndex,
    highestLevelIndex: room.highestLevelIndex,
    run: room.run,
    serverNow: Date.now(),
    feed: room.feed,
    upgrades: room.upgrades,
    stock: room.stock,
    quests: room.quests,
    summary: room.summary,
    proposal: room.proposal,
    hardcore: room.hardcore,
    hardcoreBest: room.hardcoreBest,
    daily: room.daily && { def: room.daily.def, ranked: room.daily.ranked },
  };
}

function broadcast(room: Room) {
  room.lastActive = Date.now();
  const msg: ServerMsg = { t: 'state', room: snapshot(room) };
  const text = JSON.stringify(msg);
  for (const p of room.players) if (p.socket && p.socket.readyState === p.socket.OPEN) p.socket.send(text);
}

// ---------------------------------------------------------------- quests & level flow
function award(room: Room, def: QuestDef, base: number) {
  const reward = rewardWithBonus(base, tokenPct(effects(room), room.hardcore));
  for (const p of room.players) p.tokens += reward;
  room.levelLog.push({ def, reward });
  feed(room, { player: '', playerName: 'Team', kind: 'quest', text: `Gemeinsame Quest erfüllt: ${def.title} (+${reward} Tokens für jeden)`, amount: reward });
}

function handleQuestEvents(room: Room, events: QuestEvent[]) {
  if (room.daily) return; // no quests or tokens in the challenge
  for (const e of events) {
    const res = applyQuestEvent(COOP_QUESTS, room.quests, e);
    room.quests = res.states;
    res.completed.forEach((d) => award(room, d, d.reward));
    if (e.type === 'levelComplete') {
      const def = levelQuestDef(e.levelIndex, getLevel(e.levelIndex).name);
      award(room, def, def.reward + effects(room).levelBonusTokens);
    }
  }
}

function finishLevel(room: Room) {
  const run = room.run;
  if (!run || (run.status !== 'won' && run.status !== 'failed')) return;
  room.summary = {
    id: Date.now(),
    won: run.status === 'won',
    failReason: run.failReason,
    levelIndex: run.levelIndex,
    timeUsedMs: run.elapsedMs,
    timeLimitMs: run.timeLimitMs,
    balance: run.balance,
    target: run.target,
    startCapital: run.startCapital,
    rounds: run.rounds,
    quests: room.levelLog,
    tokensEarned: room.levelLog.reduce((a, q) => a + q.reward, 0),
    hardcoreReset: run.status === 'failed' && room.hardcore,
  };
  room.levelLog = [];
  room.phase = 'summary';
  for (const p of room.players) p.ready = false;
  feed(room, {
    player: '',
    playerName: 'Team',
    kind: 'info',
    text: run.status === 'won' ? `Level ${run.levelIndex + 1} geschafft!` : run.failReason === 'time' ? 'Die Zeit ist abgelaufen.' : room.daily ? 'Dein Guthaben ist aufgebraucht.' : 'Das gemeinsame Guthaben ist aufgebraucht.',
  });
  void recordDaily(room);
}

// ---------------------------------------------------------------- daily challenge
/** Put the result on the leaderboard (once, scored attempts only) and show the player where they stand. */
async function recordDaily(room: Room) {
  const { daily: d, run } = room;
  if (!d || !run || d.saved) return;
  d.saved = true;
  const player = room.players[0];
  try {
    if (d.ranked) await daily.save(d.def.date, { name: player.name, won: run.status === 'won', balance: run.balance, timeMs: Math.round(run.elapsedMs) });
    await sendBoard(player.socket, d.def, player.name);
  } catch (err) {
    console.error('leaderboard error', err);
  }
}

async function sendBoard(ws: WebSocket | null, def: DailyDef, name: string) {
  if (!ws) return;
  const [{ entries, total }, { used, own }] = await Promise.all([daily.top(def.date, BOARD_SIZE), daily.find(def.date, name)]);
  send(ws, { t: 'board', board: { def, top: entries, total, own, used } });
}

async function startDaily(ws: WebSocket, name: string) {
  const def = dailyDef(dailyDate(Date.now()));
  const ranked = await daily.claim(def.date, name);
  const room = newRoom(ws, name);
  // Extra attempts get fresh draws: nobody can practise with the real ones.
  const { rngFor, glitchRng } = ranked ? dailyRngs(def.date, DAILY_SECRET) : { rngFor: undefined, glitchRng: cryptoRng };
  room.daily = { def, ranked, saved: false };
  room.levelIndex = def.levelIndex;
  room.highestLevelIndex = def.levelIndex;
  room.run = startRun(createDailyRun(def), glitchRng);
  room.rt = new RunRuntime(room.run, computeEffects({}), def.levelIndex, rngFor, glitchRng);
  room.runStartedAt = Date.now();
  room.phase = 'playing';
  feed(room, { player: '', playerName: 'System', kind: 'info', text: ranked ? 'Tages-Challenge gestartet, dieser Versuch zählt' : 'Tages-Challenge gestartet, außer Konkurrenz' });
  broadcast(room);
}

function newPlayer(ws: WebSocket, name: string, rawLook?: unknown): Player {
  const { skin, title } = cleanLook(rawLook);
  return { id: randomUUID(), secret: randomUUID(), name, socket: ws, game: null, ready: false, tokens: 0, emotes: [], skin, title };
}

/** Create a room with its first player and tell them their seat. */
function newRoom(ws: WebSocket, name: string, look?: unknown): Room {
  const code = newCode();
  const player = newPlayer(ws, name, look);
  const room: Room = {
    code,
    phase: 'lobby',
    hostId: player.id,
    players: [player],
    levelIndex: 0,
    highestLevelIndex: 0,
    run: null,
    rt: null,
    runStartedAt: 0,
    feed: [],
    upgrades: {},
    stock: {},
    quests: {},
    summary: null,
    proposal: null,
    levelLog: [],
    lastActive: Date.now(),
    hardcore: false,
    hardcoreBest: 0,
    daily: null,
  };
  rooms.set(code, room);
  socketInfo.set(ws, { code, playerId: player.id });
  send(ws, { t: 'welcome', code, playerId: player.id, secret: player.secret });
  return room;
}

function startLevel(room: Room) {
  const fx = computeEffects(room.upgrades, room.stock);
  room.run = startRun(createRun(room.levelIndex, fx, Math.random, present(room).length), cryptoRng);
  room.rt = new RunRuntime(room.run, computeEffects(room.upgrades), room.highestLevelIndex);
  room.stock = consumeStock(room.stock);
  room.runStartedAt = Date.now();
  room.phase = 'playing';
  room.summary = null;
  room.proposal = null;
  room.levelLog = [];
  for (const p of room.players) p.ready = false;
  feed(room, { player: '', playerName: 'Team', kind: 'info', text: `Level ${room.levelIndex + 1} „${getLevel(room.levelIndex).name}“ gestartet – Ziel ${room.run.target} Coins` });
  if (room.run.luckyBonus > 0) feed(room, { player: '', playerName: 'Team', kind: 'bonus', text: `Lucky Start: +${room.run.luckyBonus} Coins`, amount: room.run.luckyBonus });
}

const present = (room: Room) => room.players.filter((p) => p.socket);

function maybeStart(room: Room) {
  if (room.phase !== 'lobby' && room.phase !== 'shop') return;
  const needed = room.phase === 'lobby' ? MIN_PLAYERS : 1;
  if (present(room).length < needed) return;
  if (room.players.every((p) => p.ready || !p.socket)) startLevel(room);
}

// ---------------------------------------------------------------- shop votes
/** Count the votes of everyone who is connected: buy with a majority, drop it when none is possible any more. */
function countVotes(room: Room) {
  const prop = room.proposal;
  if (!prop) return;
  const voters = present(room).map((p) => p.id);
  prop.needed = votesNeeded(Math.max(voters.length, 1));
  const yes = prop.approvals.filter((id) => voters.includes(id)).length;
  const no = prop.rejections.filter((id) => voters.includes(id)).length;
  const team = (text: string, kind: NetFeedItem['kind'] = 'info') => feed(room, { player: '', playerName: 'Team', kind, text });
  if (no > voters.length - prop.needed) {
    room.proposal = null;
    team(`${prop.name} wurde abgelehnt`);
    return;
  }
  if (yes < prop.needed) return;
  room.proposal = null;
  const info = purchaseInfo(prop.key, room.upgrades, room.stock, room.levelIndex);
  const shares = splitCost(prop.cost, room.players.map((p) => p.tokens));
  if (!info?.available || !shares) return team(`Kauf von ${prop.name} nicht mehr möglich`);
  room.players.forEach((p, i) => (p.tokens -= shares[i]));
  const res = applyPurchase(info.key, room.upgrades, room.stock);
  room.upgrades = res.owned;
  room.stock = res.stock;
  team(`Gemeinsam gekauft: ${prop.name} (${room.players.map((p, i) => `${p.name} ${shares[i]}`).join(' · ')} Tokens)`, 'bonus');
}

// ---------------------------------------------------------------- rounds (decided only here)
function credit(room: Room, me: Player, out: SettleOutcome | null) {
  if (!room.rt || !out) return;
  room.run = room.rt.run;
  if (!out.ok || !out.game) return;
  const net = out.returned - out.wager;
  const g = GAME_BY_ID[out.game].name;
  feed(room, {
    player: me.id,
    playerName: me.name,
    kind: net > 0 ? 'win' : net < 0 ? 'lose' : 'push',
    text: net > 0 ? `${me.name} hat bei ${g} ${net} Coins gewonnen` : net < 0 ? `${me.name} hat bei ${g} ${-net} Coins verloren` : `${me.name}: ${g} – Einsatz zurück`,
    amount: net,
    balance: out.run.balance,
  });
  if (out.cashback > 0) feed(room, { player: me.id, playerName: me.name, kind: 'bonus', text: `Cashback: ${out.cashback} Coins zurück`, amount: out.cashback });
  if (out.streakBonus > 0) feed(room, { player: me.id, playerName: me.name, kind: 'bonus', text: `Lucky Streak! +${out.streakBonus} Coins`, amount: out.streakBonus });
  if (out.glitchBonus !== 0) feed(room, { player: me.id, playerName: me.name, kind: 'bonus', text: out.glitchBonus > 0 ? `Glitch: +${out.glitchBonus} Coins` : `Glitch: Gewinn halbiert (${out.glitchBonus} Coins)`, amount: out.glitchBonus });
  handleQuestEvents(room, out.events);
  if (out.run.status !== 'running') finishLevel(room);
}

function closeRounds(room: Room, me: Player) {
  if (!room.rt || room.phase !== 'playing') return;
  room.rt.closeOpen(me.id, Date.now()).forEach((out) => credit(room, me, out));
  room.run = room.rt.run;
}

function finishRound(room: Room, me: Player, tx: string) {
  const out = room.rt?.finish(tx, me.id) ?? null;
  if (!out) return;
  credit(room, me, out);
  broadcast(room);
}

/** Crash ends by itself; a decided round is credited sooner or later in any case. */
function watchRound(room: Room, me: Player, tx: string, done: boolean) {
  const rt = room.rt;
  if (!rt) return;
  if (done) {
    setTimeout(() => room.rt === rt && finishRound(room, me, tx), AUTO_FINISH_MS).unref();
    return;
  }
  const due = rt.dueAt(tx, CRASH_GRACE_MS);
  if (due === null) return;
  setTimeout(() => {
    const view = room.rt === rt ? rt.resolveDue(tx, Date.now() + 5, CRASH_GRACE_MS) : null;
    if (!view) return;
    send(me.socket, { t: 'round', round: view });
    watchRound(room, me, tx, true);
  }, Math.max(0, due - Date.now())).unref();
}

// ---------------------------------------------------------------- message handling
const startingDaily = new WeakSet<WebSocket>();

function handle(ws: WebSocket, msg: ClientMsg) {
  const info = socketInfo.get(ws);
  const room = info ? rooms.get(info.code) : undefined;
  const me = room?.players.find((p) => p.id === info?.playerId);

  if ((msg.t === 'create' || msg.t === 'join' || msg.t === 'rejoin' || msg.t === 'daily' || msg.t === 'board') && msg.v !== PROTOCOL_VERSION) {
    return send(ws, { t: 'error', message: 'Website und Spielserver haben verschiedene Versionen. Lade die Seite neu – hilft das nicht, muss der Server aktualisiert werden.', fatal: true });
  }

  switch (msg.t) {
    case 'create': {
      if (me) return send(ws, { t: 'error', message: 'Du bist schon in einem Raum.' });
      const r = newRoom(ws, cleanName(msg.name), msg.look);
      const { id, name } = r.players[0];
      feed(r, { player: id, playerName: name, kind: 'info', text: `${name} hat den Raum erstellt` });
      broadcast(r);
      return;
    }
    case 'board':
    case 'daily': {
      const given = typeof msg.name === 'string' ? cleanName(msg.name) : '';
      if (msg.t === 'board') {
        sendBoard(ws, dailyDef(dailyDate(Date.now())), given).catch((err) => console.error('leaderboard error', err));
        return;
      }
      if (me || startingDaily.has(ws)) return send(ws, { t: 'error', message: 'Du bist schon in einem Raum.' });
      if (!String(msg.name ?? '').trim()) return send(ws, { t: 'error', message: 'Gib zuerst deinen Namen ein.' });
      startingDaily.add(ws);
      startDaily(ws, given)
        .catch((err) => {
          console.error('daily error', err);
          send(ws, { t: 'error', message: 'Die Tages-Challenge konnte nicht gestartet werden.' });
        })
        .finally(() => startingDaily.delete(ws));
      return;
    }
    case 'join': {
      const r = rooms.get(String(msg.code).toUpperCase());
      if (!r || r.daily) return send(ws, { t: 'error', message: 'Raum nicht gefunden. Prüfe den Einladungscode.' });
      if (me) return send(ws, { t: 'error', message: 'Du bist schon in einem Raum.' });
      // Same name, connection gone (tab closed, phone restarted): give them their seat and tokens back.
      const name = cleanName(msg.name);
      const gone = r.players.find((p) => !p.socket && p.name.toLowerCase() === name.toLowerCase());
      if (gone) {
        closeRounds(r, gone);
        gone.socket = ws;
        gone.secret = randomUUID();
        Object.assign(gone, { skin: cleanLook(msg.look).skin, title: cleanLook(msg.look).title });
        socketInfo.set(ws, { code: r.code, playerId: gone.id });
        send(ws, { t: 'welcome', code: r.code, playerId: gone.id, secret: gone.secret });
        feed(r, { player: gone.id, playerName: gone.name, kind: 'info', text: `${gone.name} ist wieder da` });
        broadcast(r);
        return;
      }
      if (r.players.length >= MAX_PLAYERS) return send(ws, { t: 'error', message: 'Der Raum ist bereits voll.' });
      const player = newPlayer(ws, name, msg.look);
      r.players.push(player);
      socketInfo.set(ws, { code: r.code, playerId: player.id });
      send(ws, { t: 'welcome', code: r.code, playerId: player.id, secret: player.secret });
      feed(r, { player: player.id, playerName: player.name, kind: 'info', text: `${player.name} ist beigetreten` });
      broadcast(r);
      return;
    }
    case 'rejoin': {
      const r = rooms.get(String(msg.code).toUpperCase());
      const p = r?.players.find((x) => x.id === msg.playerId && x.secret === msg.secret);
      if (!r || !p) return send(ws, { t: 'error', message: 'Die Sitzung ist nicht mehr verfügbar.', fatal: true });
      if (p.socket && p.socket !== ws) p.socket.close();
      p.socket = ws;
      socketInfo.set(ws, { code: r.code, playerId: p.id });
      // After a short connection loss open rounds simply go on; after a page reload they are wrapped up.
      if (msg.fresh) closeRounds(r, p);
      send(ws, { t: 'welcome', code: r.code, playerId: p.id, secret: p.secret });
      feed(r, { player: p.id, playerName: p.name, kind: 'info', text: `${p.name} ist wieder verbunden` });
      broadcast(r);
      if (r.daily && r.phase === 'summary') sendBoard(ws, r.daily.def, p.name).catch((err) => console.error('leaderboard error', err));
      return;
    }
  }

  if (!room || !me) return send(ws, { t: 'error', message: 'Nicht in einem Raum.' });

  switch (msg.t) {
    case 'leave': {
      closeRounds(room, me);
      if (room.daily) void recordDaily(room); // giving up: the balance so far counts
      room.players = room.players.filter((p) => p.id !== me.id);
      socketInfo.delete(ws);
      if (room.players.length === 0) {
        rooms.delete(room.code);
        return;
      }
      if (room.hostId === me.id) room.hostId = room.players[0].id;
      feed(room, { player: me.id, playerName: me.name, kind: 'info', text: `${me.name} hat den Raum verlassen` });
      if (room.proposal?.by === me.id) room.proposal = null;
      countVotes(room);
      maybeStart(room); // everyone else may have been waiting for this player
      broadcast(room);
      return;
    }
    case 'ready': {
      if (room.phase !== 'lobby' && room.phase !== 'shop') return;
      me.ready = !!msg.ready;
      maybeStart(room);
      broadcast(room);
      return;
    }
    case 'play': {
      syncClock(room);
      if (room.phase !== 'playing' || !room.rt) {
        send(ws, { t: 'ack', req: msg.req, ok: false, reason: 'Kein aktives Level' });
        broadcast(room);
        return;
      }
      const tx = String(msg.tx).slice(0, 80);
      const game = (msg.input as { game?: unknown } | null)?.game;
      const now = Date.now();
      if (!room.rt.rounds.has(tx)) room.rt.closeBlocking(me.id, game, now).forEach((out) => credit(room, me, out));
      const res = room.rt.play(tx, me.id, Number(msg.wager), msg.input, now);
      room.run = room.rt.run;
      if (res.ok) me.game = res.view.game;
      broadcast(room); // state first, so the client already knows the round when the answer arrives
      if (!res.ok) return send(ws, { t: 'ack', req: msg.req, ok: false, reason: res.reason });
      send(ws, { t: 'ack', req: msg.req, ok: true, round: res.view });
      watchRound(room, me, tx, res.view.done);
      return;
    }
    case 'act': {
      syncClock(room);
      const tx = String(msg.tx);
      const before = room.rt?.rounds.get(tx)?.done;
      const res = room.rt && msg.action && typeof msg.action === 'object' ? room.rt.act(tx, me.id, msg.action, Date.now()) : null;
      if (!room.rt || !res || !res.ok) return send(ws, { t: 'ack', req: msg.req, ok: false, reason: res && !res.ok ? res.reason : 'Runde nicht aktiv' });
      const raised = room.run !== room.rt.run;
      room.run = room.rt.run;
      if (raised) broadcast(room);
      send(ws, { t: 'ack', req: msg.req, ok: true, round: res.view });
      if (res.view.done && !before) watchRound(room, me, tx, true);
      return;
    }
    case 'finish': {
      syncClock(room);
      if (room.phase === 'playing') finishRound(room, me, String(msg.tx));
      return;
    }
    case 'hardcore': {
      // Only between levels (lobby or shop), never during a running attempt.
      if (room.phase !== 'lobby' && room.phase !== 'shop') return send(ws, { t: 'error', message: 'Die Pille kann nur zwischen den Levels geändert werden.' });
      const on = msg.on === true;
      if (room.hardcore === on) return;
      if (on && room.levelIndex > 0) return send(ws, { t: 'error', message: 'Die rote Pille gibt es nur am Anfang, bei Level 1.' });
      room.hardcore = on;
      for (const p of room.players) p.ready = false; // everyone confirms again under the new rules
      feed(room, { player: me.id, playerName: me.name, kind: 'info', text: `${me.name} nimmt die ${on ? 'rote Pille (Hardcore)' : 'blaue Pille (Normal)'}` });
      broadcast(room);
      return;
    }
    case 'pos': {
      const x = Number(msg.x);
      const y = Number(msg.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      me.pos = { x: Math.max(0, Math.min(1600, Math.round(x))), y: Math.max(0, Math.min(1000, Math.round(y))) };
      const relay = JSON.stringify({ t: 'pos', id: me.id, ...me.pos } satisfies ServerMsg);
      for (const p of room.players) if (p !== me && p.socket && p.socket.readyState === p.socket.OPEN) p.socket.send(relay);
      return;
    }
    case 'look': {
      const { skin, title } = cleanLook(msg.look);
      if (skin === me.skin && title === me.title) return;
      Object.assign(me, { skin, title });
      broadcast(room);
      return;
    }
    case 'emote': {
      const history = isEmote(msg.e) ? allowEmote(me.emotes, Date.now()) : null;
      if (!history) return; // unknown or too many
      me.emotes = history;
      const relay = JSON.stringify({ t: 'emote', id: me.id, e: msg.e } satisfies ServerMsg);
      for (const p of present(room)) p.socket!.send(relay);
      feed(room, { player: me.id, playerName: me.name, kind: 'chat', text: `${me.name}: ${EMOTES[msg.e]}` });
      broadcast(room);
      return;
    }
    case 'game': {
      me.game = msg.game && isGameId(msg.game) ? msg.game : null;
      if (!me.game) closeRounds(room, me); // left the table
      broadcast(room);
      return;
    }
    case 'continue': {
      if (room.phase !== 'summary' || !room.summary || room.daily) return;
      if (room.summary.won) {
        room.levelIndex = room.summary.levelIndex + 1;
        room.highestLevelIndex = Math.max(room.highestLevelIndex, room.levelIndex);
        if (room.hardcore) room.hardcoreBest = Math.max(room.hardcoreBest, room.summary.levelIndex + 1);
      } else if (room.summary.hardcoreReset) {
        // Hardcore: the whole team starts over at level 1 (tokens and upgrades stay).
        room.levelIndex = 0;
        room.highestLevelIndex = 0;
        feed(room, { player: '', playerName: 'Team', kind: 'info', text: 'Rote Pille: Ihr wacht wieder bei Level 1 auf.' });
      }
      room.run = null;
      room.phase = 'shop';
      for (const p of room.players) p.ready = false;
      broadcast(room);
      return;
    }
    case 'propose': {
      if (room.phase !== 'shop' && room.phase !== 'lobby') return;
      const info2 = purchaseInfo(String(msg.key), room.upgrades, room.stock, room.levelIndex);
      if (!info2 || !info2.available) return send(ws, { t: 'error', message: info2?.reason ?? 'Nicht verfügbar' });
      if (room.proposal) return send(ws, { t: 'error', message: 'Stimmt erst über den laufenden Vorschlag ab.' });
      if (!splitCost(info2.cost, room.players.map((p) => p.tokens))) return send(ws, { t: 'error', message: 'Dafür habt ihr zusammen nicht genug Tokens.' });
      room.proposal = { key: info2.key, name: info2.name, cost: info2.cost, by: me.id, approvals: [me.id], rejections: [], needed: 1 };
      feed(room, { player: me.id, playerName: me.name, kind: 'info', text: `${me.name} schlägt vor: ${info2.name} (${info2.cost} Tokens)` });
      countVotes(room);
      broadcast(room);
      return;
    }
    case 'respond': {
      const prop = room.proposal;
      if (!prop) return;
      if (!msg.accept && prop.by === me.id) {
        room.proposal = null;
        feed(room, { player: me.id, playerName: me.name, kind: 'info', text: `${me.name} zieht den Vorschlag zurück` });
      } else {
        // Everyone can still change their mind while the vote is open.
        prop.approvals = prop.approvals.filter((id) => id !== me.id);
        prop.rejections = prop.rejections.filter((id) => id !== me.id);
        (msg.accept ? prop.approvals : prop.rejections).push(me.id);
        countVotes(room);
      }
      broadcast(room);
      return;
    }
  }
}

// ---------------------------------------------------------------- HTTP + WS
const DIST = resolve(import.meta.dirname, '..', 'dist');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const server = createServer((req, res) => {
  if (!existsSync(DIST)) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Escape the Matrix Simulator Co-op-Server läuft. Client mit "npm run build" bauen oder "npm run dev" nutzen.');
    return;
  }
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = normalize(join(DIST, urlPath));
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server, path: WS_PATH, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(String(data)) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    try {
      handle(ws, msg);
    } catch (err) {
      console.error('handler error', err);
      send(ws, { t: 'error', message: 'Serverfehler' });
    }
  });
  ws.on('close', () => {
    const info = socketInfo.get(ws);
    const room = info ? rooms.get(info.code) : undefined;
    const p = room?.players.find((x) => x.id === info?.playerId);
    if (room && p && p.socket === ws) {
      p.socket = null;
      p.ready = false;
      feed(room, { player: p.id, playerName: p.name, kind: 'info', text: `${p.name} hat die Verbindung verloren` });
      countVotes(room);
      broadcast(room);
      // Everyone else is ready and this player does not come back: start without them.
      setTimeout(() => {
        if (p.socket || !rooms.has(room.code)) return;
        const before = room.phase;
        maybeStart(room);
        if (room.phase !== before) broadcast(room);
      }, REJOIN_GRACE_MS).unref();
    }
  });
});

// Authoritative clock: fail levels on time-out and keep clients in sync.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.run?.status === 'running') {
      const before = room.phase;
      const glitch = room.run.glitch?.id;
      syncClock(room);
      if (room.phase !== before || room.run.glitch?.id !== glitch) broadcast(room);
    }
    const anyone = room.players.some((p) => p.socket);
    if (!anyone && now - room.lastActive > ROOM_TTL_MS) rooms.delete(room.code);
  }
}, 250);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Escape the Matrix Simulator co-op server on http://localhost:${PORT} (WebSocket ${WS_PATH})`);
});
