import type { GameId } from '../shared/games';
import { isActive, projectElapsed } from '../shared/glitch';
import { singleStore } from './SingleStore';
import { getLevel } from '../shared/levels';
import type { RoundAction, RoundInput, RoundView } from '../shared/rounds';
import { PROTOCOL_VERSION, WS_PATH, type ClientMsg, type RoomSnapshot, type ServerMsg } from '../shared/protocol';
import { createRun, timeLeftMs, type RunState } from '../shared/run';
import type { DailyBoard } from '../shared/daily';
import type { EmoteId } from '../shared/team';
import { computeEffects } from '../shared/upgrades';
import { newTxId, type CasinoSession, type CasinoView } from './types';

type Status = 'idle' | 'connecting' | 'open' | 'reconnecting';

interface Identity {
  code: string;
  playerId: string;
  secret: string;
}

/**
 * Where the co-op server lives. Set VITE_WS_URL (e.g. wss://mein-server.onrender.com/ws) when the
 * page is hosted separately from the server (Vercel). Otherwise the page's own host is used.
 */
function serverUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured && configured.trim()) return configured.trim();
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`;
}

const ID_KEY = 'gilded-ascent:coop-identity';
const NAME_KEY = 'gilded-ascent:player-name';

function readIdentity(): Identity | null {
  try {
    const raw = sessionStorage.getItem(ID_KEY);
    return raw ? (JSON.parse(raw) as Identity) : null;
  } catch {
    return null;
  }
}

export function savedPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

/** True the first time a key is used in this tab, so a page reload doesn't count a result twice. */
function once(key: string): boolean {
  const k = 'escape-matrix:counted';
  try {
    const seen = JSON.parse(sessionStorage.getItem(k) ?? '[]') as string[];
    if (seen.includes(key)) return false;
    sessionStorage.setItem(k, JSON.stringify([...seen.slice(-20), key]));
  } catch {
    /* storage unavailable */
  }
  return true;
}

/**
 * Co-op client. The server owns balance, timer, quests and shop; this class only
 * mirrors the room snapshot and forwards actions. Reconnects automatically.
 */
class RemoteSession implements CasinoSession {
  readonly mode = 'multi' as const;
  status: Status = 'idle';
  room: RoomSnapshot | null = null;
  error: string | null = null;
  identity: Identity | null = readIdentity();
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private pending = new Map<string, (view: RoundView | null) => void>();
  private roundListeners = new Map<string, (view: RoundView) => void>();
  private endedRounds = new Map<string, RoundView>();
  private clockOffset = 0; // serverNow - Date.now()
  private receivedAt = 0;
  private view: CasinoView | null = null;
  private version = 0;
  private retry = 0;
  private wantOpen = false;
  private queue: ClientMsg[] = [];

  constructor() {
    if (this.identity) this.connect();
    let look = singleStore.getProfile().look;
    singleStore.subscribe(() => {
      const now = singleStore.getProfile().look;
      if (now === look) return;
      look = now;
      if (this.room) this.send({ t: 'look', look });
    });
    document.addEventListener('visibilitychange', () => {
      // Phones cut the connection in the background: reconnect at once instead of waiting for the next retry.
      if (document.visibilityState === 'visible' && this.wantOpen && !this.ws) this.connect();
    });
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;

  // ---------- avatar positions (separate channel, no full re-render) ----------
  private positions = new Map<string, { x: number; y: number }>();
  private posListeners = new Set<() => void>();
  private posVersion = 0;
  subscribePos = (l: () => void) => {
    this.posListeners.add(l);
    return () => this.posListeners.delete(l);
  };
  getPosVersion = () => this.posVersion;
  getPosition = (id: string) => this.positions.get(id);
  sendPos(x: number, y: number) {
    if (this.room && this.ws?.readyState === WebSocket.OPEN) this.raw({ t: 'pos', x, y });
  }

  // ---------- quick chat ----------
  private bubbles: Record<string, EmoteId> = {};
  private bubbleTimers = new Map<string, number>();
  private emoteListeners = new Set<() => void>();
  subscribeEmotes = (l: () => void) => {
    this.emoteListeners.add(l);
    return () => this.emoteListeners.delete(l);
  };
  getBubbles = () => this.bubbles;
  sendEmote(e: EmoteId) {
    if (this.room && this.ws?.readyState === WebSocket.OPEN) this.raw({ t: 'emote', e });
  }
  private showBubble(id: string, e: EmoteId) {
    const set = (b: Record<string, EmoteId>) => {
      this.bubbles = b;
      this.emoteListeners.forEach((l) => l());
    };
    set({ ...this.bubbles, [id]: e });
    window.clearTimeout(this.bubbleTimers.get(id));
    this.bubbleTimers.set(
      id,
      window.setTimeout(() => {
        const { [id]: _, ...rest } = this.bubbles;
        set(rest);
      }, 4500),
    );
  }

  private emit() {
    this.version++;
    this.view = null;
    this.listeners.forEach((l) => l());
  }

  // ---------- connection ----------
  private connect() {
    this.wantOpen = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
    this.status = this.retry > 0 ? 'reconnecting' : 'connecting';
    this.emit();
    let ws: WebSocket;
    try {
      ws = new WebSocket(serverUrl());
    } catch {
      this.giveUp();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.status = 'open';
      this.retry = 0;
      this.error = null;
      if (this.identity) this.raw({ t: 'rejoin', ...this.identity, v: PROTOCOL_VERSION, fresh: !this.room });
      const q = this.queue;
      this.queue = [];
      q.forEach((m) => this.raw(m));
      this.emit();
    };
    ws.onmessage = (ev) => this.onMessage(JSON.parse(String(ev.data)) as ServerMsg);
    ws.onclose = () => {
      if (this.ws !== ws) return; // an old connection, a new one is already open
      this.ws = null;
      this.pending.forEach((resolve) => resolve(null));
      this.pending.clear();
      if (!this.wantOpen) {
        this.status = 'idle';
        this.emit();
        return;
      }
      this.retry++;
      // Never connected and not in a room yet → there is no server (e.g. static hosting on Vercel).
      if (!this.room && this.retry >= 3) {
        this.giveUp();
        return;
      }
      this.status = 'reconnecting';
      this.emit();
      setTimeout(() => this.wantOpen && this.connect(), Math.min(5000, 400 * this.retry));
    };
  }

  private giveUp() {
    this.wantOpen = false;
    this.ws = null;
    this.queue = [];
    this.retry = 0;
    this.status = 'idle';
    this.forget();
    this.error = 'Der Spielserver ist nicht erreichbar. Koop und Tages-Challenge brauchen ihn, der Solo-Modus funktioniert trotzdem.';
    this.emit();
  }

  private raw(msg: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
    else this.queue.push(msg);
  }

  private send(msg: ClientMsg) {
    if (!this.ws) this.connect();
    this.raw(msg);
  }

  private onMessage(msg: ServerMsg) {
    switch (msg.t) {
      case 'welcome':
        this.identity = { code: msg.code, playerId: msg.playerId, secret: msg.secret };
        try {
          sessionStorage.setItem(ID_KEY, JSON.stringify(this.identity));
        } catch {
          /* ignore */
        }
        break;
      case 'state':
        this.room = msg.room;
        for (const p of msg.room.players) if (p.pos && p.id !== this.identity?.playerId && !this.positions.has(p.id)) this.positions.set(p.id, p.pos);
        this.receivedAt = Date.now();
        this.clockOffset = msg.room.serverNow - this.receivedAt;
        this.emit();
        this.trackLevel(msg.room);
        break;
      case 'pos':
        this.positions.set(msg.id, { x: msg.x, y: msg.y });
        this.posVersion++;
        this.posListeners.forEach((l) => l());
        break;
      case 'emote':
        this.showBubble(msg.id, msg.e);
        break;
      case 'board':
        this.board = msg.board;
        this.emit();
        if (this.room?.daily?.ranked && this.room.phase === 'summary' && msg.board.own && once(`daily:${msg.board.def.date}:${msg.board.own.entry.name}`)) singleStore.track({ type: 'daily', rank: msg.board.own.rank, won: msg.board.own.entry.won });
        break;
      case 'ack': {
        const resolve = this.pending.get(msg.req);
        this.pending.delete(msg.req);
        if (msg.ok && msg.round) this.keepView(msg.round);
        resolve?.(msg.ok ? (msg.round ?? null) : null);
        if (!msg.ok && msg.reason) {
          this.error = msg.reason;
          this.emit();
        }
        break;
      }
      case 'round': {
        this.keepView(msg.round);
        const cb = this.roundListeners.get(msg.round.tx);
        if (cb) cb(msg.round);
        else this.endedRounds.set(msg.round.tx, msg.round);
        break;
      }
      case 'error':
        this.error = msg.message;
        if (msg.fatal) this.forget();
        this.emit();
        break;
    }
  }

  private forget() {
    this.identity = null;
    this.room = null;
    try {
      sessionStorage.removeItem(ID_KEY);
    } catch {
      /* ignore */
    }
  }

  private request(msg: Extract<ClientMsg, { req: string }>): Promise<RoundView | null> {
    return new Promise((resolve) => {
      this.pending.set(msg.req, resolve);
      this.send(msg);
      setTimeout(() => {
        if (this.pending.has(msg.req)) {
          this.pending.delete(msg.req);
          resolve(null);
        }
      }, 6000);
    });
  }

  // ---------- lobby actions ----------
  create(name: string) {
    saveName(name);
    this.forget();
    this.error = null;
    this.send({ t: 'create', name, v: PROTOCOL_VERSION, look: singleStore.getProfile().look });
  }

  join(code: string, name: string) {
    saveName(name);
    this.forget();
    this.error = null;
    this.send({ t: 'join', code: code.trim().toUpperCase(), name, v: PROTOCOL_VERSION, look: singleStore.getProfile().look });
  }

  leave() {
    this.raw({ t: 'leave' });
    this.forget();
    this.disconnect();
  }

  private disconnect() {
    const ws = this.ws;
    this.wantOpen = false;
    this.ws = null;
    this.queue = [];
    this.retry = 0;
    this.status = 'idle';
    this.pending.forEach((resolve) => resolve(null));
    this.pending.clear();
    ws?.close();
    this.emit();
  }

  // ---------- achievements: they live in the solo profile ----------
  private views = new Map<string, RoundView>();
  private keepView(view: RoundView) {
    if (!view.done) return;
    this.views.set(view.tx, view);
    if (this.views.size > 30) this.views.delete(this.views.keys().next().value!);
  }

  private trackLevel(room: RoomSnapshot) {
    const s = room.summary;
    if (room.phase !== 'summary' || !s || !room.run || !once(`level:${room.code}:${s.id}`)) return;
    singleStore.track({
      type: 'level',
      mode: room.daily ? 'daily' : 'coop',
      won: s.won,
      levelIndex: s.levelIndex,
      red: room.hardcore,
      minBalance: room.run.minBalance,
      timeUsedMs: s.timeUsedMs,
      players: room.players.filter((p) => p.connected).length,
    });
  }

  // ---------- daily challenge ----------
  /** Today's challenge and leaderboard, null until the server has answered. */
  board: DailyBoard | null = null;

  loadBoard(name: string) {
    this.error = null;
    this.send({ t: 'board', name, v: PROTOCOL_VERSION });
  }

  startDaily(name: string) {
    saveName(name);
    this.forget();
    this.error = null;
    this.send({ t: 'daily', name, v: PROTOCOL_VERSION });
  }

  /** Leaving a page that only needed the connection for the leaderboard. */
  release() {
    if (!this.room && !this.identity && this.ws) this.disconnect();
  }

  setReady(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  setHardcore(on: boolean) {
    this.send({ t: 'hardcore', on });
  }
  continueFromSummary() {
    this.send({ t: 'continue' });
  }
  propose(key: string) {
    this.send({ t: 'propose', key });
  }
  respond(accept: boolean) {
    this.send({ t: 'respond', accept });
  }
  clearError() {
    this.error = null;
    this.emit();
  }

  // ---------- CasinoSession ----------
  private serverNow() {
    return Date.now() + this.clockOffset;
  }

  /** Run with elapsed time extrapolated to "now". */
  private liveRun(): RunState | null {
    const r = this.room?.run;
    if (!r || !this.room) return r ?? null;
    if (r.status !== 'running') return r;
    const dt = Math.max(0, this.serverNow() - this.room.serverNow);
    return { ...r, elapsedMs: Math.min(r.timeLimitMs, projectElapsed(r, dt)), playMs: r.playMs + dt };
  }

  getTimeLeft = () => {
    const run = this.liveRun();
    return run ? timeLeftMs(run) : 0;
  };

  getPlayMs = () => this.liveRun()?.playMs ?? 0;

  getView = (): CasinoView => {
    if (this.view) return this.view;
    const room = this.room;
    const levelIndex = room?.levelIndex ?? 0;
    const run = room?.run ?? createRun(levelIndex, computeEffects(room?.upgrades ?? {}, room?.stock ?? {}), () => 0, room?.players.filter((p) => p.connected).length ?? 1);
    this.view = {
      mode: 'multi',
      run,
      level: getLevel(run.levelIndex),
      highestLevelIndex: room?.highestLevelIndex ?? 0,
      me: this.identity?.playerId ?? '',
      players: room?.players ?? [],
      feed: room?.feed ?? [],
      hardcore: room?.hardcore ?? false,
      daily: !!room?.daily,
    };
    return this.view;
  };

  play(input: RoundInput, wager: number): Promise<RoundView | null> {
    const tx = newTxId('m');
    const run = this.liveRun();
    if (run) singleStore.noteBet(tx, wager >= run.balance, isActive(run.glitch, run.playMs));
    return this.request({ t: 'play', req: tx, tx, wager, input });
  }

  act(tx: string, action: RoundAction): Promise<RoundView | null> {
    return this.request({ t: 'act', req: newTxId('a'), tx, action });
  }

  onRound(tx: string, cb: (view: RoundView) => void) {
    const ended = this.endedRounds.get(tx);
    if (ended) {
      this.endedRounds.delete(tx);
      cb(ended);
      return () => {};
    }
    this.roundListeners.set(tx, cb);
    return () => void this.roundListeners.delete(tx);
  }

  finish(tx: string) {
    this.send({ t: 'finish', tx });
    const view = this.views.get(tx);
    if (view) singleStore.trackRound(tx, view);
    this.views.delete(tx);
  }
  setCurrentGame(game: GameId | null) {
    if (this.room) this.send({ t: 'game', game });
  }
}

export const remoteSession = new RemoteSession();
export type { RemoteSession };
