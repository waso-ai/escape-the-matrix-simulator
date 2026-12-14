/**
 * End-to-end test of the co-op server with two simulated players.
 * Needs the server running (npm run server). Run with: node scripts/test-coop.ts
 */
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import type { DailyBoard } from '../src/shared/daily.ts';
import { PROTOCOL_VERSION, type RoomSnapshot, type ServerMsg } from '../src/shared/protocol.ts';
import type { RoundAction, RoundInput, RoundView } from '../src/shared/rounds.ts';

const URL = process.env.WS_URL ?? 'ws://localhost:8787/ws';

class Client {
  ws: WebSocket;
  room: RoomSnapshot | null = null;
  id = '';
  secret = '';
  code = '';
  errors: string[] = [];
  lastPos: { id: string; x: number; y: number } | null = null;
  emotes: { id: string; e: string }[] = [];
  board: DailyBoard | null = null;
  raw: string[] = [];
  ended: RoundView[] = [];
  private acks = new Map<string, (r: RoundView | null) => void>();
  private serial = 0;
  private waiters: (() => void)[] = [];

  constructor() {
    this.ws = new WebSocket(URL);
    this.ws.on('message', (d) => {
      this.raw.push(String(d));
      const m = JSON.parse(String(d)) as ServerMsg;
      if (m.t === 'welcome') Object.assign(this, { id: m.playerId, secret: m.secret, code: m.code });
      if (m.t === 'state') this.room = m.room;
      if (m.t === 'ack') this.acks.get(m.req)?.(m.ok ? (m.round ?? null) : null);
      if (m.t === 'round') this.ended.push(m.round);
      if (m.t === 'error') this.errors.push(m.message);
      if (m.t === 'pos') this.lastPos = m;
      if (m.t === 'emote') this.emotes.push(m);
      if (m.t === 'board') this.board = m.board;
      this.waiters.splice(0).forEach((w) => w());
    });
  }
  open() {
    return new Promise<void>((r) => this.ws.once('open', () => r()));
  }
  send(m: object) {
    this.ws.send(JSON.stringify({ v: PROTOCOL_VERSION, ...m }));
  }
  async until(pred: (c: Client) => boolean, ms = 3000) {
    const end = Date.now() + ms;
    while (!pred(this)) {
      if (Date.now() > end) throw new Error('timeout waiting for condition');
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }
  play(tx: string, input: RoundInput, wager: number) {
    return new Promise<RoundView | null>((r) => {
      this.acks.set(tx, r);
      this.send({ t: 'play', req: tx, tx, wager, input });
    });
  }
  act(tx: string, action: RoundAction) {
    const req = `act${++this.serial}`;
    return new Promise<RoundView | null>((r) => {
      this.acks.set(req, r);
      this.send({ t: 'act', req, tx, action });
    });
  }
}

const COIN: RoundInput = { game: 'coinflip', pick: 'heads' };
let txSerial = 0;

/** Play honest coinflips until the level is won or lost (all-in, capped at what is needed). */
async function playOut(c: Client, allIn = false) {
  while (c.room!.phase === 'playing') {
    const { balance, target, minBet } = c.room!.run!;
    const need = Math.ceil((target - balance) / 0.96) + 1;
    const bet = allIn ? balance : Math.max(minBet, Math.min(balance, need));
    const tx = `p${++txSerial}`;
    const round = await c.play(tx, COIN, bet);
    if (!round) break;
    const rounds = c.room!.run!.rounds;
    c.send({ t: 'finish', tx });
    await c.until((x) => x.room!.phase !== 'playing' || x.room!.run!.rounds > rounds);
  }
  await c.until((x) => x.room!.phase === 'summary');
  return c.room!.summary!.won;
}

/** Everybody ready → level runs. */
async function startLevel(team: Client[]) {
  team.forEach((c) => c.send({ t: 'ready', ready: true }));
  for (const c of team) await c.until((x) => x.room!.phase === 'playing');
}

async function toShop(team: Client[]) {
  team[0].send({ t: 'continue' });
  for (const c of team) await c.until((x) => x.room!.phase === 'shop');
}

/** Repeat the current level until the team wins it. */
async function winLevel(team: Client[]) {
  while (!(await playOut(team[0]))) {
    await toShop(team);
    await startLevel(team);
  }
  for (const c of team) await c.until((x) => x.room!.phase === 'summary');
}

let passed = 0;
const step = (name: string) => {
  passed++;
  console.log(`✓ ${name}`);
};

const a = new Client();
const b = new Client();
await Promise.all([a.open(), b.open()]);

a.send({ t: 'create', name: 'Anna' });
await a.until((c) => !!c.room);
assert.equal(a.room!.phase, 'lobby');
assert.equal(a.room!.code.length, 5);
step(`Raum erstellt (${a.code})`);

b.send({ t: 'join', code: a.code.toLowerCase(), name: 'Ben' });
await b.until((c) => !!c.room && c.room.players.length === 2);
await a.until((c) => c.room!.players.length === 2);
step('Zweiter Spieler tritt per Einladungscode bei – beide sehen 2 Spieler');

a.send({ t: 'ready', ready: true });
await a.until((c) => c.room!.players.some((p) => p.ready));
assert.equal(a.room!.phase, 'lobby', 'not started with only one ready');
b.send({ t: 'ready', ready: true });
await a.until((c) => c.room!.phase === 'playing');
await b.until((c) => c.room!.phase === 'playing');
assert.equal(a.room!.run!.balance, 100);
assert.equal(a.room!.run!.status, 'running');
step('Run startet erst, wenn beide bereit sind – gemeinsames Startkapital 100');

// Both bet at the same time from the shared balance.
const [rA, rB] = await Promise.all([a.play('ta', COIN, 60), b.play('tb', { game: 'slots' }, 30)]);
assert.ok(rA && rB);
await b.until((c) => c.room!.run!.balance === 10);
step('Beide setzen gleichzeitig vom gemeinsamen Konto (100 − 60 − 30 = 10)');

assert.equal(await a.play('tc', { game: 'slots' }, 20), null, 'overdraft rejected');
assert.equal(await b.play('td', { game: 'roulette', bets: { red: 5 } }, 5), null, 'locked game rejected');
step('Überziehen und gesperrte Spiele werden serverseitig abgelehnt');

// Forged wins: old-style "settle", invented amounts, foreign and duplicate reports.
a.send({ t: 'settle', tx: 'ta', returned: 9999 });
a.send({ t: 'finish', tx: 'ta', returned: 9999, round: { returned: 9999, done: true } });
a.send({ t: 'finish', tx: 'ta', returned: 9999 });
b.send({ t: 'finish', tx: 'ta', returned: 9999 });
a.send({ t: 'finish', tx: 'erfunden', returned: 9999 });
await b.until((c) => c.room!.run!.balance === 10 + rA.returned || c.room!.phase !== 'playing');
await new Promise((r) => setTimeout(r, 200));
assert.equal(b.room!.run!.balance, 10 + rA.returned);
assert.ok(rA.returned === 0 || rA.returned === 117, 'only the two honest outcomes are possible');
step(`Gefälschter Gewinn (9999) wird abgelehnt – gutgeschrieben wird nur das Server-Ergebnis (${rA.returned}), und das genau einmal`);

assert.ok(b.room!.feed.some((f) => f.text.startsWith('Anna hat bei Coinflip')));
step('Aktivitätsfeed zeigt die Aktion des Partners');

// Invalid input
for (const [input, wager] of [
  [{ game: 'coinflip', pick: 'beides' }, 1],
  [{ game: 'slots' }, 7],
  [{ game: 'coinflip', pick: 'heads' }, -5],
  [{ game: 'coinflip', pick: 'heads' }, 0.5],
  [null, 1],
] as [RoundInput, number][])
  assert.equal(await a.play(`bad${++txSerial}`, input, wager), null);
step('Ungültige Einsätze und Entscheidungen werden abgelehnt');

a.send({ t: 'pos', x: 412.6, y: 655 });
await b.until((c) => c.lastPos?.id === a.id && c.lastPos.x === 413 && c.lastPos.y === 655);
a.send({ t: 'pos', x: 99999, y: -50 });
await b.until((c) => c.lastPos?.x === 1600 && c.lastPos.y === 0);
step('Spielfigur-Position wird an den Partner weitergeleitet (und auf den Saal begrenzt)');

// Reconnect: Ben drops and rejoins with his secret, still sees the same state.
const { id: benId, secret: benSecret, code } = b;
b.ws.close();
await a.until((c) => c.room!.players.some((p) => p.id === benId && !p.connected));
const b2 = new Client();
await b2.open();
b2.send({ t: 'rejoin', code, playerId: benId, secret: benSecret });
await b2.until((c) => !!c.room && c.room.players.every((p) => p.connected));
assert.deepEqual(b2.room!.run!.balance, a.room!.run!.balance);
assert.ok(b2.room!.run!.open.tb, "Ben's round survives a short connection loss");
b2.send({ t: 'finish', tx: 'tb' });
await a.until((c) => !c.room!.run!.open.tb);
step('Wiederverbinden nach Abbruch: gleicher Spielstand, offene Runde läuft weiter');

// Win the level together → summary for both, co-op quest tokens for both.
if ((a.room!.phase as string) === 'playing') await playOut(a);
await a.until((c) => c.room!.phase === 'summary');
await b2.until((c) => c.room!.phase === 'summary');
if (!a.room!.summary!.won) {
  await toShop([a, b2]);
  await startLevel([a, b2]);
  await winLevel([a, b2]);
}
assert.equal(b2.room!.summary!.won, true);
const tokensA = a.room!.players.map((p) => p.tokens);
assert.ok(tokensA[0] > 0 && tokensA[0] === tokensA[1], `both got the same tokens ${tokensA}`);
step(`Level gemeinsam geschafft – beide erhalten ${tokensA[0]} Tokens`);

a.send({ t: 'continue' });
await b2.until((c) => c.room!.phase === 'shop' && c.room!.levelIndex === 1);
step('Beide wechseln in den gemeinsamen Shop, Level 2 ist freigeschaltet');

// Shared purchase needs both approvals and splits the cost.
const before = b2.room!.players.map((p) => p.tokens);
a.send({ t: 'propose', key: 'line:time' });
await b2.until((c) => !!c.room!.proposal);
assert.equal(b2.room!.upgrades.time ?? 0, 0, 'not bought before approval');
b2.send({ t: 'respond', accept: true });
await a.until((c) => (c.room!.upgrades.time ?? 0) === 1);
const after = a.room!.players.map((p) => p.tokens);
assert.equal(before[0] + before[1] - after[0] - after[1], 5);
step('Gemeinsamer Kauf erst nach Zustimmung beider, Kosten geteilt (3 + 2 Tokens)');

a.send({ t: 'ready', ready: true });
b2.send({ t: 'ready', ready: true });
await a.until((c) => c.room!.phase === 'playing');
assert.equal(a.room!.run!.timeLimitMs, 315_000);
assert.equal(a.room!.run!.balance, 250);
step('Level 2 startet für beide mit Upgrade (+15 s)');

await b2.until((c) => c.room!.phase === 'playing');
assert.equal(a.room!.run!.balance, b2.room!.run!.balance);
assert.equal(a.room!.run!.target, b2.room!.run!.target);
assert.deepEqual(a.room!.upgrades, b2.room!.upgrades);
step('Beide Spieler haben denselben Spielstand');

a.send({ t: 'leave' });
b2.send({ t: 'leave' });
a.ws.close();
b2.ws.close();

// ---------------------------------------------------------------- hardcore mode
{
  const h1 = new Client();
  const h2 = new Client();
  await Promise.all([h1.open(), h2.open()]);
  h1.send({ t: 'create', name: 'Hard' });
  await h1.until((c) => !!c.room);
  h2.send({ t: 'join', code: h1.code, name: 'Core' });
  await h1.until((c) => c.room!.players.length === 2);
  await h2.until((c) => c.room?.players.length === 2);
  h1.send({ t: 'hardcore', on: true });
  await h2.until((c) => c.room?.hardcore === true);
  step('Rote Pille in der Lobby genommen – beide sehen es');

  h1.send({ t: 'ready', ready: true });
  h2.send({ t: 'ready', ready: true });
  await h1.until((c) => c.room!.phase === 'playing');
  h2.send({ t: 'hardcore', on: false });
  await h2.until((c) => c.errors.some((e) => e.includes('zwischen den Levels')));
  assert.equal(h1.room!.hardcore, true);
  step('Während eines laufenden Levels lässt sich Hardcore nicht abschalten');

  // Clear level 1 (a hardcore failure on level 1 simply restarts it), move on to level 2.
  await winLevel([h1, h2]);
  await toShop([h1, h2]);
  assert.equal(h2.room!.levelIndex, 1);
  assert.equal(h2.room!.hardcoreBest, 1);
  // Go broke in level 2 → hardcore failure. (Winning it by luck: climb again until it fails.)
  do {
    await startLevel([h1, h2]);
    if (await playOut(h2, true)) await toShop([h1, h2]);
  } while (h2.room!.phase !== 'summary');
  await h1.until((c) => c.room!.phase === 'summary');  assert.equal(h1.room!.summary!.won, false);
  assert.equal(h1.room!.summary!.hardcoreReset, true);
  step('Hohes Level gescheitert (pleite) – Ergebnis meldet „Hardcore: zurück zu Level 1“');

  const tokensBefore = h1.room!.players.map((p) => p.tokens);
  h2.send({ t: 'continue' });
  await h1.until((c) => c.room!.phase === 'shop');
  assert.equal(h1.room!.levelIndex, 0);
  assert.equal(h1.room!.highestLevelIndex, 0);
  assert.ok(h1.room!.hardcoreBest >= 1);
  assert.deepEqual(h1.room!.players.map((p) => p.tokens), tokensBefore, 'tokens stay');
  h1.send({ t: 'ready', ready: true });
  h2.send({ t: 'ready', ready: true });
  await h2.until((c) => c.room!.phase === 'playing');
  assert.equal(h2.room!.run!.levelIndex, 0);
  assert.equal(h2.room!.run!.balance, 100);
  assert.equal(await h1.play('hr', { game: 'roulette', bets: { red: 10 } }, 10), null, 'Roulette is locked again on level 1');
  step('Team startet wieder bei Level 1 mit 100 Coins, Roulette wieder gesperrt, Tokens bleiben');

  h1.send({ t: 'leave' });
  h2.send({ t: 'leave' });
  h1.ws.close();
  h2.ws.close();
}

// Normal mode: a failure keeps the level.
{
  const n1 = new Client();
  const n2 = new Client();
  await Promise.all([n1.open(), n2.open()]);
  n1.send({ t: 'create', name: 'Norm' });
  await n1.until((c) => !!c.room);
  n2.send({ t: 'join', code: n1.code, name: 'Al' });
  await n1.until((c) => c.room!.players.length === 2);
  await n2.until((c) => c.room?.players.length === 2);
  n1.send({ t: 'ready', ready: true });
  n2.send({ t: 'ready', ready: true });
  await n1.until((c) => c.room!.phase === 'playing');
  await winLevel([n1, n2]);
  await toShop([n1, n2]);
  let lvl = n1.room!.levelIndex;
  assert.equal(lvl, 1);
  for (;;) {
    await startLevel([n1, n2]);
    if (!(await playOut(n1, true))) break;
    await toShop([n1, n2]);
    lvl = n1.room!.levelIndex;
  }  assert.ok(!n1.room!.summary!.hardcoreReset);
  n1.send({ t: 'continue' });
  await n1.until((c) => c.room!.phase === 'shop');
  assert.equal(n1.room!.levelIndex, lvl);
  // The red pill is only offered at level 1.
  n1.send({ t: 'hardcore', on: true });
  await n1.until((c) => c.errors.some((e) => e.includes('rote Pille')));
  assert.equal(n1.room!.hardcore, false);
  step('Ohne rote Pille bleibt das Team nach dem Scheitern auf demselben Level, später gibt es sie nicht mehr');
  n1.send({ t: 'leave' });
  n2.send({ t: 'leave' });
  n1.ws.close();
  n2.ws.close();
}
// Multi-step rounds: the server keeps the state and never leaks hidden information.
{
  const m1 = new Client();
  const m2 = new Client();
  await Promise.all([m1.open(), m2.open()]);
  m1.send({ t: 'create', name: 'Maxi' });
  await m1.until((c) => !!c.room);
  m2.send({ t: 'join', code: m1.code, name: 'Moni' });
  await m2.until((c) => c.room?.players.length === 2);
  const team = [m1, m2];
  await startLevel(team);
  for (let l = 0; l < 3; l++) {
    await winLevel(team);
    await toShop(team);
    await startLevel(team);
  }
  assert.equal(m1.room!.levelIndex, 3);

  let open: RoundView | null = null;
  for (let i = 0; i < 30 && !open; i++) {
    const r = await m1.play(`bj${i}`, { game: 'blackjack' }, 25);
    if (r && !r.done) open = r;
    else m1.send({ t: 'finish', tx: `bj${i}` });
  }
  assert.ok(open && open.data.game === 'blackjack');
  assert.equal(open.data.dealer.length, 1);
  assert.equal(open.data.hole, true);
  m1.send({ t: 'finish', tx: open.tx });
  assert.equal(await m2.act(open.tx, { a: 'hit' }), null, 'partner cannot play my hand');
  const stood = await m1.act(open.tx, { a: 'stand' });
  assert.ok(stood?.done && stood.data.game === 'blackjack' && stood.data.dealer.length >= 2 && stood.data.outcome);
  const beforeBj = m1.room!.run!.rounds;
  m1.send({ t: 'finish', tx: open.tx });
  await m1.until((c) => c.room!.run!.rounds === beforeBj + 1);
  step('Blackjack: verdeckte Karte bleibt geheim, Zug des Partners und vorzeitiges Abrechnen werden abgelehnt');

  const hi = await m1.play('hl1', { game: 'hilo' }, 25);
  assert.ok(hi && !hi.done && hi.data.game === 'hilo');
  assert.equal(await m1.act('hl1', { a: 'cashout' }), null, 'nothing to cash out yet');
  const g = await m1.act('hl1', { a: hi.data.card.rank <= 7 ? 'higher' : 'lower' });
  assert.ok(g);
  if (!g.done) {
    const cash = await m1.act('hl1', { a: 'cashout' });
    assert.ok(cash?.done && g.data.game === 'hilo' && cash.returned === Math.floor(25 * g.data.mult + 1e-9));
  } else assert.equal(g.returned, 0);
  m1.send({ t: 'finish', tx: 'hl1' });
  step('Higher or Lower: Karten und Auszahlung kommen vom Server');

  // Crash: claiming a multiplier that was never reached
  let cheated = false;
  for (let i = 0; i < 12 && !cheated; i++) {
    const tx = `cr${i}`;
    const c = await m1.play(tx, { game: 'crash', auto: null, fast: true }, 25);
    assert.ok(c?.data.game === 'crash' && c.data.crashPoint === null, 'crash point is secret');
    const r = await m1.act(tx, { a: 'cashout', at: 900 });
    assert.ok(r?.done && r.data.game === 'crash');
    if (r.data.cashedAt !== null) {
      assert.ok(r.data.cashedAt < 1.2 && r.returned < 25 * 1.2, `claimed ×900, got ×${r.data.cashedAt}`);
      cheated = true;
    }
    m1.send({ t: 'finish', tx });
  }
  assert.ok(cheated);
  const auto = await m1.play('crA', { game: 'crash', auto: 1.05, fast: true }, 25);
  assert.ok(auto);
  await m1.until((c) => c.ended.some((r) => r.tx === 'crA'), 8000);
  const end = m1.ended.find((r) => r.tx === 'crA')!;
  assert.ok(end.data.game === 'crash' && (end.returned === 26 || end.returned === 0));
  m1.send({ t: 'finish', tx: 'crA' });
  step('Crash: erfundener Multiplikator (×900) wirkungslos, automatischer Ausstieg läuft auf dem Server');
  assert.ok(!m1.raw.some((r) => r.includes('"secret":{') || r.includes('"deck"')), 'no hidden state on the wire');
  team.forEach((c) => {
    c.send({ t: 'leave' });
    c.ws.close();
  });
}

// Four players: lobby, scaled level, quick chat, majority votes, taking a seat back.
{
  const team = [new Client(), new Client(), new Client(), new Client()];
  const [p1, p2, p3, p4] = team;
  const extra = new Client();
  await Promise.all([...team, extra].map((c) => c.open()));
  p1.send({ t: 'create', name: 'Eins', look: { skin: 'neon', title: 'gefälscht' } });
  await p1.until((c) => !!c.room);
  for (const [i, c] of [p2, p3, p4].entries()) {
    c.send({ t: 'join', code: p1.code, name: ['Zwei', 'Drei', 'Vier'][i] });
    await c.until((x) => x.room?.players.length === i + 2);
  }
  extra.send({ t: 'join', code: p1.code, name: 'Fünf' });
  await extra.until((c) => c.errors.some((e) => e.includes('voll')));
  extra.ws.close();
  [p1, p2, p3].forEach((c) => c.send({ t: 'ready', ready: true }));
  await p4.until((c) => c.room!.players.filter((p) => p.ready).length === 3);
  assert.equal(p4.room!.phase, 'lobby');
  p4.send({ t: 'ready', ready: true });
  for (const c of team) await c.until((x) => x.room!.phase === 'playing');
  assert.equal(p3.room!.run!.balance, 200);
  assert.equal(p3.room!.run!.target, 600);
  step('Vier Spieler: Raum voll ab dem fünften, Start erst wenn alle bereit sind, 200 → 600 Coins');

  const seen = () => p4.room!.players.map((p) => `${p.skin}/${p.title}`);
  assert.deepEqual(seen(), ['neon/none', 'classic/none', 'classic/none', 'classic/none'], 'unknown ids are dropped');
  p3.send({ t: 'look', look: { skin: 'gold', title: 'legend' } });
  await p4.until(() => seen()[2] === 'gold/legend');
  step('Skin und Titel sind für alle sichtbar, unbekannte Werte werden verworfen');

  p2.send({ t: 'emote', e: 'roulette' });
  await p4.until((c) => c.emotes.some((x) => x.id === p2.id && x.e === 'roulette'));
  await p1.until((c) => c.room!.feed.some((f) => f.kind === 'chat' && f.text === 'Zwei: Ich geh zum Roulette'));
  for (let i = 0; i < 20; i++) p2.send({ t: 'emote', e: 'nice' });
  p2.send({ t: 'emote', e: 'Freitext' });
  p3.send({ t: 'emote', e: 'help' });
  await p4.until((c) => c.emotes.some((x) => x.id === p3.id));
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(p4.emotes.length, 2, 'spam and free text never reach the others');
  step('Schnellchat kommt bei allen an, Spam und Freitext werden verworfen');

  await winLevel(team);
  await toShop(team);
  const sum = () => p1.room!.players.reduce((a, p) => a + p.tokens, 0);
  const tokens0 = sum();
  p1.send({ t: 'propose', key: 'line:time' });
  await p4.until((c) => !!c.room!.proposal);
  assert.equal(p4.room!.proposal!.needed, 3);
  p2.send({ t: 'respond', accept: true });
  await p1.until((c) => c.room!.proposal!.approvals.length === 2);
  assert.equal(p1.room!.upgrades.time ?? 0, 0, 'two of four is not a majority');
  p3.send({ t: 'respond', accept: true });
  await p1.until((c) => c.room!.upgrades.time === 1);
  assert.equal(tokens0 - sum(), 5);
  p1.send({ t: 'propose', key: 'line:time' });
  await p1.until((c) => c.errors.length > 0 || !!c.room!.proposal);
  if (p1.room!.proposal) {
    p3.send({ t: 'respond', accept: false });
    p4.send({ t: 'respond', accept: false });
    await p1.until((c) => !c.room!.proposal);
  }
  assert.equal(p1.room!.upgrades.time, 1);
  step('Shop: Kauf mit 3 von 4 Stimmen, abgelehnt sobald keine Mehrheit mehr möglich ist');

  // Vier closes the tab and comes back through the invite link.
  const seat = p4.room!.players.find((p) => p.id === p4.id)!.tokens;
  p4.ws.close();
  await p1.until((c) => c.room!.players.some((p) => !p.connected));
  const back = new Client();
  await back.open();
  back.send({ t: 'join', code: p1.code, name: 'vier' });
  await back.until((c) => !!c.room && c.room.players.length === 4 && c.room.players.every((p) => p.connected));
  assert.equal(back.room!.players.find((p) => p.id === back.id)!.tokens, seat);
  step('Wer den Tab schließt, bekommt mit demselben Namen seinen Platz samt Tokens zurück');

  // Two leave, the others are already ready → the level starts with the numbers for two.
  p1.send({ t: 'ready', ready: true });
  p2.send({ t: 'ready', ready: true });
  p3.send({ t: 'leave' });
  back.send({ t: 'leave' });
  await p1.until((c) => c.room!.phase === 'playing');
  assert.equal(p1.room!.run!.startCapital, 250);
  assert.equal(p1.room!.players.length, 2);
  step('Gehen Spieler weg, passt sich das nächste Level an und niemand wartet umsonst');
  [p1, p2].forEach((c) => c.send({ t: 'leave' }));
  [p1, p2, p3, back].forEach((c) => c.ws.close());
}

// Daily challenge: same draws for everyone, one scored attempt per name, results from the server.
{
  const suffix = Math.random().toString(36).slice(2, 7);
  const [d1, d2, d3, spy] = [new Client(), new Client(), new Client(), new Client()];
  await Promise.all([d1, d2, d3, spy].map((c) => c.open()));
  d1.send({ t: 'board', name: `Tag1${suffix}` });
  await d1.until((c) => !!c.board);
  const def = d1.board!.def;
  assert.equal(d1.board!.used, false);
  const before = d1.board!.total;
  d1.send({ t: 'daily', name: `Tag1${suffix}` });
  d2.send({ t: 'daily', name: `Tag2${suffix}` });
  for (const c of [d1, d2]) await c.until((x) => x.room?.phase === 'playing');
  assert.equal(d1.room!.daily!.ranked, true);
  assert.equal(d1.room!.run!.balance, def.startCapital);
  assert.equal(d1.room!.run!.target, def.target);
  assert.equal(d1.room!.run!.timeLimitMs, def.timeLimitMs);
  const draws = async (c: Client, games: RoundInput[]) => {
    const out: Record<string, string[]> = {};
    for (const [i, input] of games.entries()) {
      const r = await c.play(`dd${i}`, input, def.minBet);
      assert.ok(r);
      (out[input.game] ??= []).push(JSON.stringify(r.data));
      c.send({ t: 'finish', tx: `dd${i}` });
    }
    return out;
  };
  const slot: RoundInput = { game: 'slots' };
  assert.deepEqual(await draws(d1, [COIN, COIN, slot, COIN, slot, COIN]), await draws(d2, [slot, COIN, slot, COIN, COIN, COIN]));
  step('Tages-Challenge: gleiche Werte und gleicher Zufall für zwei verschiedene Spieler');

  spy.send({ t: 'join', code: d1.code, name: 'Spion' });
  await spy.until((c) => c.errors.some((e) => e.includes('nicht gefunden')));
  assert.equal(d1.room!.players[0].tokens, 0);
  d1.send({ t: 'leave' });
  await new Promise((r) => setTimeout(r, 100));
  d3.send({ t: 'daily', name: `TAG1${suffix}` });
  await d3.until((c) => !!c.room);
  assert.equal(d3.room!.daily!.ranked, false, 'the same name can not score twice');
  while (d2.room!.phase === 'playing') await playOut(d2, true);
  await d2.until((c) => c.board?.own?.entry.name === `Tag2${suffix}`);
  assert.equal(d2.board!.own!.entry.balance, d2.room!.summary!.balance);
  assert.equal(d2.board!.own!.entry.won, d2.room!.summary!.won);
  assert.equal(d2.board!.total, before + 2);
  d3.send({ t: 'leave' });
  spy.send({ t: 'board', name: `Tag1${suffix}` });
  await spy.until((c) => !!c.board);
  assert.equal(spy.board!.used, true);
  assert.equal(spy.board!.total, before + 2, 'the unscored attempt is not listed');
  step('Rangliste: Ergebnis kommt vom Server, zweiter Versuch außer Konkurrenz, Raum nicht betretbar');
  [d1, d2, d3, spy].forEach((c) => c.ws.close());
}

// Old page versions get a clear message instead of strange errors.
{
  const old = new Client();
  await old.open();
  old.send({ t: 'create', name: 'Alt', v: 1 });
  await old.until((c) => c.errors.some((e) => e.includes('verschiedene Versionen')));
  assert.equal(old.room, null);
  old.ws.close();
  step('Veraltete Website-Version wird mit verständlicher Meldung abgewiesen');
}
console.log(`\n${passed} Koop-Tests bestanden`);
process.exit(0);
