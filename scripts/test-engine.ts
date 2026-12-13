/**
 * Behaviour tests for the shared run engine, quests and upgrades.
 * Run with: node scripts/test-engine.ts
 */
import assert from 'node:assert/strict';
import { createRun, placeBet, raiseBet, settleBet, startRun, tickRun, type RunState } from '../src/shared/run.ts';
import { computeEffects, purchaseInfo, applyPurchase, consumeStock } from '../src/shared/upgrades.ts';
import { activeSoloQuests, applyQuestEvent, SOLO_QUESTS, COOP_QUESTS, type QuestStates } from '../src/shared/quests.ts';
import { getLevel } from '../src/shared/levels.ts';
import { isUnlocked, GAME_META } from '../src/shared/games.ts';
import { REEL_STRIPS, SYMBOLS, anticipation, evaluateGrid, generateStrip, gridFromStops, reelPath, reelWindow, spinStops, validStrip } from '../src/games/slots/slotsLogic.ts';
import { SPAWN, TABLES, findPath, frontSpot, isFree, moveWithCollision, nearbyTable } from '../src/world/layout.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

const noFx = computeEffects({});
const ok = (r: ReturnType<typeof placeBet>): RunState => {
  assert.ok(r.ok, !r.ok ? r.reason : '');
  return (r as { run: RunState }).run;
};

test('Level start uses start capital, 5-minute limit, not running yet', () => {
  const run = createRun(0, noFx, () => 0);
  assert.equal(run.balance, 100);
  assert.equal(run.target, 250);
  assert.equal(run.timeLimitMs, 300_000);
  assert.equal(run.status, 'ready');
  assert.equal(placeBet(run, 't', 10, 'slots', 'p').ok, false, 'no bets before start');
});

test('Bet debits immediately, settle credits once (no double payouts)', () => {
  let run = startRun(createRun(0, noFx, () => 0));
  run = ok(placeBet(run, 'a', 40, 'coinflip', 'p'));
  assert.equal(run.balance, 60);
  const again = placeBet(run, 'a', 40, 'coinflip', 'p');
  assert.ok(again.ok && again.run.balance === 60, 'retrying the same tx does not debit twice');
  const s1 = settleBet(run, 'a', 78, noFx);
  assert.equal(s1.run.balance, 138);
  const s2 = settleBet(s1.run, 'a', 78, noFx);
  assert.equal(s2.ok, false);
  assert.equal(s2.run.balance, 138);
  assert.equal(placeBet(s2.run, 'a', 10, 'coinflip', 'p').ok, false, 'closed tx cannot be reopened');
});

test('Cannot bet more than balance or below min bet; balance never negative', () => {
  const run = startRun(createRun(1, noFx, () => 0)); // min bet 5
  assert.equal(placeBet(run, 'x', 251, 'slots', 'p').ok, false);
  assert.equal(placeBet(run, 'x', 4, 'slots', 'p').ok, false);
  assert.equal(placeBet(run, 'x', 2.5, 'slots', 'p').ok, false);
});

test('Payout is capped at the game maximum', () => {
  let run = startRun(createRun(0, noFx, () => 0));
  run = ok(placeBet(run, 'c', 10, 'coinflip', 'p'));
  const s = settleBet(run, 'c', 1_000_000, noFx);
  assert.equal(s.returned, 19); // 10 × 1.96 floored
});

test('Reaching the target wins the level', () => {
  let run = startRun(createRun(0, noFx, () => 0));
  run = ok(placeBet(run, 'w', 100, 'roulette', 'p'));
  const s = settleBet(run, 'w', 3600, noFx);
  assert.equal(s.run.status, 'won');
  assert.ok(s.events.some((e) => e.type === 'levelComplete'));
});

test('Losing everything fails the level (bust)', () => {
  let run = startRun(createRun(0, noFx, () => 0));
  run = ok(placeBet(run, 'l', 100, 'slots', 'p'));
  const s = settleBet(run, 'l', 0, noFx);
  assert.equal(s.run.status, 'failed');
  assert.equal(s.run.failReason, 'bust');
});

test('Timer runs out → failed; open rounds are voided afterwards', () => {
  let run = startRun(createRun(0, noFx, () => 0));
  run = ok(placeBet(run, 'o', 10, 'slots', 'p'));
  const t = tickRun(run, 300_001);
  assert.equal(t.run.status, 'failed');
  assert.equal(t.run.failReason, 'time');
  const s = settleBet(t.run, 'o', 1000, noFx);
  assert.equal(s.ok, false);
});

test('Double down (raise) adds stake to an open round', () => {
  let run = startRun(createRun(2, noFx, () => 0));
  run = ok(placeBet(run, 'b', 50, 'blackjack', 'p'));
  run = ok(raiseBet(run, 'b', 50));
  assert.equal(run.balance, 650);
  const s = settleBet(run, 'b', 200, noFx);
  assert.equal(s.run.balance, 850);
});

test('Upgrades: time, start capital, cashback, streak bonus', () => {
  let owned = {};
  for (const key of ['line:time', 'line:start', 'line:cashback']) owned = applyPurchase(key as never, owned, {}).owned;
  const fx = computeEffects(owned, { timeCapsule: 1 });
  let run = startRun(createRun(0, fx, () => 0));
  assert.equal(run.timeLimitMs, 300_000 + 15_000 + 60_000);
  assert.equal(run.balance, 110);
  run = ok(placeBet(run, 'z', 100, 'slots', 'p'));
  const s = settleBet(run, 'z', 0, fx);
  assert.equal(s.cashback, 5);
  assert.equal(s.run.balance, 15);

  const streakFx = computeEffects({ streak: 1 });
  let r2 = startRun(createRun(1, streakFx, () => 0));
  let bonus = 0;
  for (let i = 0; i < 3; i++) {
    r2 = ok(placeBet(r2, `s${i}`, 5, 'coinflip', 'p'));
    const out = settleBet(r2, `s${i}`, 9, streakFx);
    r2 = out.run;
    bonus += out.streakBonus;
  }
  assert.equal(bonus, Math.floor(250 * 0.05));
});

test('Shop rules: tier order, level locks, consumables used once', () => {
  assert.equal(purchaseInfo('line:time', {}, {}, 0)?.name, 'Time Extension I');
  assert.equal(purchaseInfo('line:time', { time: 1 }, {}, 0)?.available, false, 'tier II locked on level 1');
  assert.equal(purchaseInfo('line:time', { time: 1 }, {}, 1)?.available, true);
  assert.equal(purchaseInfo('line:time', { time: 3 }, {}, 9)?.available, false, 'maxed');
  assert.equal(purchaseInfo('item:timeCapsule', {}, { timeCapsule: 1 }, 0)?.available, false);
  assert.deepEqual(consumeStock({ timeCapsule: 1 }), {});
});

test('Quests: progress, completion exactly once, streak reset', () => {
  let states: QuestStates = {};
  const slots = SOLO_QUESTS.find((q) => q.id === 'e-slots5')!;
  let completed = 0;
  for (let i = 0; i < 7; i++) {
    const r = applyQuestEvent([slots], states, { type: 'round', game: 'slots', wager: 1, returned: 0 });
    states = r.states;
    completed += r.completed.length;
  }
  assert.equal(completed, 1);
  assert.equal(states['e-slots5'].done, true);

  const streak = SOLO_QUESTS.find((q) => q.id === 'm-streak3')!;
  let s: QuestStates = {};
  for (const ret of [2, 2, 0, 2, 2, 2]) s = applyQuestEvent([streak], s, { type: 'round', game: 'dice', wager: 1, returned: ret }).states;
  assert.equal(s['m-streak3'].done, true);

  const active = activeSoloQuests({}, 0);
  assert.equal(active.filter((q) => q.tier === 'easy').length, 2);
  assert.equal(active.filter((q) => q.tier === 'hard').length, 1);
  assert.ok(active.every((q) => !q.game || q.game === 'slots' || q.game === 'coinflip'), 'no quests for locked games');
});

test('Co-op quest: shared net win of 500', () => {
  const q = COOP_QUESTS.find((d) => d.id === 'c-net500')!;
  let s: QuestStates = {};
  s = applyQuestEvent([q], s, { type: 'round', game: 'roulette', wager: 100, returned: 400 }).states;
  const r = applyQuestEvent([q], s, { type: 'round', game: 'blackjack', wager: 100, returned: 300 });
  assert.equal(r.completed.length, 1);
});

test('Unlock table and endless levels', () => {
  assert.ok(isUnlocked('coinflip', 0) && isUnlocked('slots', 0));
  assert.ok(!isUnlocked('roulette', 0) && isUnlocked('roulette', 1));
  assert.ok(isUnlocked('blackjack', 2) && isUnlocked('hilo', 2) && !isUnlocked('dice', 2));
  assert.ok(isUnlocked('plinko', 4) && !isUnlocked('mines', 4) && isUnlocked('mines', 5));
  assert.ok(!isUnlocked('wheel', 0) && isUnlocked('wheel', 1), 'Glücksrad ab Level 2');
  assert.ok(!isUnlocked('crash', 2) && isUnlocked('crash', 3), 'Crash ab Level 4');
  assert.equal(getLevel(6).startCapital, 50_000);
  assert.equal(getLevel(6).name, 'Legend II');
});

test('Casino floor: spawn free, every table reachable on foot from the entrance', () => {
  assert.ok(isFree(SPAWN.x, SPAWN.y), 'spawn is blocked');
  // Flood fill over a 10-unit grid using the same collision rules as the avatar.
  const STEP = 10;
  const key = (x: number, y: number) => `${x},${y}`;
  const start = { x: Math.round(SPAWN.x / STEP) * STEP, y: Math.round(SPAWN.y / STEP) * STEP };
  const seen = new Set([key(start.x, start.y)]);
  const queue = [start];
  while (queue.length) {
    const c = queue.pop()!;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const n = { x: c.x + dx, y: c.y + dy };
      const k = key(n.x, n.y);
      if (!seen.has(k) && isFree(n.x, n.y)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  for (const t of TABLES) {
    const spot = frontSpot(t);
    assert.ok(isFree(spot.x, spot.y), `front spot of ${t.game} is blocked`);
    const near = [...seen].some((k) => {
      const [x, y] = k.split(',').map(Number);
      return Math.hypot(x - spot.x, y - spot.y) <= STEP;
    });
    assert.ok(near, `${t.game} is not reachable from the entrance`);
    assert.equal(nearbyTable(spot.x, spot.y)?.game, t.game, `standing at ${t.game} does not select it`);
  }
  assert.equal(new Set(TABLES.map((t) => t.game)).size, GAME_META.length, 'every game has exactly one table');
});

test('Click-to-walk: avatar walks from every table to every other table without getting stuck', () => {
  const walk = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    let p = { ...from };
    const path = findPath(p, to);
    for (const wp of path) {
      for (let i = 0; i < 2000; i++) {
        const dx = wp.x - p.x;
        const dy = wp.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 6) break;
        const s = Math.min(7, d); // ≈ 420 units/s at 60 fps
        const next = moveWithCollision(p.x, p.y, (dx / d) * s, (dy / d) * s);
        if (next.x === p.x && next.y === p.y) return p; // stuck
        p = next;
      }
    }
    return p;
  };
  const starts = [SPAWN, ...TABLES.map(frontSpot)];
  for (const s of starts)
    for (const t of TABLES) {
      const end = walk(s, frontSpot(t));
      assert.equal(nearbyTable(end.x, end.y)?.game, t.game, `walk ${JSON.stringify(s)} → ${t.game} ended at ${Math.round(end.x)},${Math.round(end.y)}`);
    }
});

test('Slots: real reel strips — counts, spacing, consecutive windows, animation path', () => {
  for (let r = 0; r < REEL_STRIPS.length; r++) {
    const strip = REEL_STRIPS[r];
    for (const s of SYMBOLS) assert.equal(strip.filter((x) => x === s.id).length, s.weight, `reel ${r + 1}: ${s.id} count`);
    assert.ok(validStrip(strip), `reel ${r + 1}: equal symbols too close`);
    assert.deepEqual(strip, generateStrip(r), `reel ${r + 1}: stored strip differs from generator`);
    // visible column = stop and its two neighbours on the strip
    const L = strip.length;
    for (let stop = 0; stop < L; stop++)
      assert.deepEqual(reelWindow(r, stop), [strip[(stop - 1 + L) % L], strip[stop], strip[(stop + 1) % L]]);
  }
  assert.notDeepEqual(REEL_STRIPS[0], REEL_STRIPS[1], 'reels differ from each other');
  const path = reelPath(2, 30, 5, 3);
  assert.deepEqual(path.slice(0, 3), reelWindow(2, 5), 'animation ends on the result');
  assert.deepEqual(path.slice(-3), reelWindow(2, 30), 'animation starts at the previous stop');
  // Every spin result is a real strip window
  for (let i = 0; i < 200; i++) {
    const stops = spinStops();
    const grid = gridFromStops(stops);
    grid.forEach((col, r) => assert.deepEqual(col, reelWindow(r, stops[r])));
  }
});

test('Slots: with stakes in steps of 5 every line win is paid in full (no rounding loss)', () => {
  const grid = [
    ['lemon', 'cherry', 'bell'],
    ['bell', 'cherry', 'lemon'],
    ['lemon', 'cherry', 'bell'],
    ['bell', 'gem', 'lemon'],
    ['clover', 'lemon', 'bell'],
  ] as never;
  const out = evaluateGrid(grid, 5);
  assert.equal(out.wins.length, 1);
  assert.equal(out.returned, 4, '3 cherries × 4 at 1 coin per line');
  for (let stake = 5; stake <= 500; stake += 5) assert.equal(evaluateGrid(grid, stake).returned, (stake / 5) * 4);
});

test('Slots: suspense only when the first two reels line up something valuable', () => {
  const g = (a: string[], b: string[]) => [a, b, ['lemon', 'bell', 'cherry'], ['bell', 'cherry', 'lemon'], ['cherry', 'lemon', 'bell']] as never;
  assert.equal(anticipation(g(['lemon', 'seven', 'bell'], ['bell', 'seven', 'lemon'])), true, 'two sevens on the middle line');
  assert.equal(anticipation(g(['lemon', 'crown', 'bell'], ['bell', 'gem', 'lemon'])), true, 'wild + diamond');
  assert.equal(anticipation(g(['lemon', 'cherry', 'bell'], ['bell', 'cherry', 'lemon'])), false, 'cherries are not exciting');
  assert.equal(anticipation(g(['lemon', 'seven', 'bell'], ['bell', 'gem', 'lemon'])), false, 'different symbols');
});

test('New games: Glücksrad and Crash payouts are capped correctly', () => {
  let run = startRun(createRun(3, noFx, () => 0));
  run = ok(placeBet(run, 'w1', 100, 'wheel', 'p'));
  assert.equal(settleBet(run, 'w1', 99999, noFx).returned, 2400);
  run = ok(placeBet(run, 'c1', 100, 'crash', 'p'));
  assert.equal(settleBet(run, 'c1', 10_000_000, noFx).returned, 100_000);
});

console.log(`\n${passed} Tests bestanden`);
