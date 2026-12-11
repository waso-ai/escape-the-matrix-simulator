/**
 * End-to-end test of the co-op server with two simulated players.
 * Needs the server running (npm run server). Run with: node scripts/test-coop.ts
 */
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import type { RoomSnapshot, ServerMsg } from '../src/shared/protocol.ts';

const URL = process.env.WS_URL ?? 'ws://localhost:8787/ws';

class Client {
  ws: WebSocket;
  room: RoomSnapshot | null = null;
  id = '';
  secret = '';
  code = '';
  errors: string[] = [];
  lastPos: { id: string; x: number; y: number } | null = null;
  private acks = new Map<string, (ok: boolean) => void>();
  private waiters: (() => void)[] = [];

  constructor() {
    this.ws = new WebSocket(URL);
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMsg;
      if (m.t === 'welcome') Object.assign(this, { id: m.playerId, secret: m.secret, code: m.code });
      if (m.t === 'state') this.room = m.room;
      if (m.t === 'ack') this.acks.get(m.req)?.(m.ok);
      if (m.t === 'error') this.errors.push(m.message);
      if (m.t === 'pos') this.lastPos = m;
      this.waiters.splice(0).forEach((w) => w());
    });
  }
  open() {
    return new Promise<void>((r) => this.ws.once('open', () => r()));
  }
  send(m: object) {
    this.ws.send(JSON.stringify(m));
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
  bet(tx: string, game: string, wager: number) {
    return new Promise<boolean>((r) => {
      this.acks.set(tx, r);
      this.send({ t: 'bet', req: tx, tx, game, wager });
    });
  }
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
const [okA, okB] = await Promise.all([a.bet('ta', 'coinflip', 60), b.bet('tb', 'slots', 30)]);
assert.ok(okA && okB);
await b.until((c) => c.room!.run!.balance === 10);
step('Beide setzen gleichzeitig vom gemeinsamen Konto (100 − 60 − 30 = 10)');

assert.equal(await a.bet('tc', 'coinflip', 20), false, 'overdraft rejected');
assert.equal(await b.bet('td', 'roulette', 5), false, 'locked game rejected');
step('Überziehen und gesperrte Spiele werden serverseitig abgelehnt');

a.send({ t: 'settle', tx: 'ta', returned: 117 });
a.send({ t: 'settle', tx: 'ta', returned: 117 }); // duplicate
b.send({ t: 'settle', tx: 'ta', returned: 117 }); // foreign tx
await b.until((c) => c.room!.run!.balance === 127);
await new Promise((r) => setTimeout(r, 200));
assert.equal(b.room!.run!.balance, 127);
step('Gewinn wird genau einmal gutgeschrieben (doppelte/fremde Abrechnung ignoriert)');

a.send({ t: 'settle', tx: 'xx', returned: 9999 });
await new Promise((r) => setTimeout(r, 150));
assert.equal(a.room!.run!.balance, 127);
step('Unbekannte Transaktionen erzeugen kein Geld');

assert.ok(b.room!.feed.some((f) => f.text.includes('Anna hat bei Coinflip 57 Coins gewonnen')));
step('Aktivitätsfeed zeigt die Aktion des Partners');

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
assert.equal(b2.room!.run!.balance, 127);
assert.equal(Object.keys(b2.room!.run!.open).length, 0, "Ben's open round was forfeited");
step('Wiederverbinden nach Abbruch: gleicher Spielstand, offene Runde verfällt');

// Win the level together → summary for both, co-op quest tokens for both.
assert.ok(await a.bet('tw', 'slots', 120));
a.send({ t: 'settle', tx: 'tw', returned: 400 });
await b2.until((c) => c.room!.phase === 'summary');
await a.until((c) => c.room!.phase === 'summary');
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
  step('Hardcore-Modus in der Lobby eingeschaltet – beide sehen ihn');

  h1.send({ t: 'ready', ready: true });
  h2.send({ t: 'ready', ready: true });
  await h1.until((c) => c.room!.phase === 'playing');
  h2.send({ t: 'hardcore', on: false });
  await h2.until((c) => c.errors.some((e) => e.includes('zwischen den Levels')));
  assert.equal(h1.room!.hardcore, true);
  step('Während eines laufenden Levels lässt sich Hardcore nicht abschalten');

  // Clear level 1, move on to level 2.
  assert.ok(await h1.bet('hw', 'slots', 100));
  h1.send({ t: 'settle', tx: 'hw', returned: 400 });
  await h1.until((c) => c.room!.phase === 'summary');
  h1.send({ t: 'continue' });
  await h2.until((c) => c.room!.phase === 'shop' && c.room!.levelIndex === 1 && c.room!.hardcoreBest === 1);
  h1.send({ t: 'ready', ready: true });
  h2.send({ t: 'ready', ready: true });
  await h1.until((c) => c.room!.phase === 'playing' && c.room!.levelIndex === 1);

  // Go broke in level 2 → hardcore failure.
  const all = h1.room!.run!.balance;
  assert.ok(await h2.bet('hl', 'slots', all));
  h2.send({ t: 'settle', tx: 'hl', returned: 0 });
  await h1.until((c) => c.room!.phase === 'summary');
  assert.equal(h1.room!.summary!.won, false);
  assert.equal(h1.room!.summary!.hardcoreReset, true);
  step('Level 2 gescheitert (pleite) – Ergebnis meldet „Hardcore: zurück zu Level 1“');

  const tokensBefore = h1.room!.players.map((p) => p.tokens);
  h2.send({ t: 'continue' });
  await h1.until((c) => c.room!.phase === 'shop');
  assert.equal(h1.room!.levelIndex, 0);
  assert.equal(h1.room!.highestLevelIndex, 0);
  assert.equal(h1.room!.hardcoreBest, 1);
  assert.deepEqual(h1.room!.players.map((p) => p.tokens), tokensBefore, 'tokens stay');
  h1.send({ t: 'ready', ready: true });
  h2.send({ t: 'ready', ready: true });
  await h2.until((c) => c.room!.phase === 'playing');
  assert.equal(h2.room!.run!.levelIndex, 0);
  assert.equal(h2.room!.run!.balance, 100);
  assert.equal(await h1.bet('hr', 'roulette', 10), false, 'Roulette is locked again on level 1');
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
  assert.ok(await n1.bet('nw', 'slots', 100));
  n1.send({ t: 'settle', tx: 'nw', returned: 400 });
  await n1.until((c) => c.room!.phase === 'summary');
  n1.send({ t: 'continue' });
  await n1.until((c) => c.room!.phase === 'shop' && c.room!.levelIndex === 1);
  n1.send({ t: 'ready', ready: true });
  n2.send({ t: 'ready', ready: true });
  await n1.until((c) => c.room!.phase === 'playing');
  assert.ok(await n1.bet('nl', 'slots', n1.room!.run!.balance));
  n1.send({ t: 'settle', tx: 'nl', returned: 0 });
  await n1.until((c) => c.room!.phase === 'summary');
  assert.ok(!n1.room!.summary!.hardcoreReset);
  n1.send({ t: 'continue' });
  await n1.until((c) => c.room!.phase === 'shop');
  assert.equal(n1.room!.levelIndex, 1);
  step('Ohne Hardcore bleibt das Team nach dem Scheitern auf Level 2');
  n1.send({ t: 'leave' });
  n2.send({ t: 'leave' });
  n1.ws.close();
  n2.ws.close();
}
console.log(`\n${passed} Koop-Tests bestanden`);
process.exit(0);
