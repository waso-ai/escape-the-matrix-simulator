/**
 * Behaviour tests for the shared run engine, quests and upgrades.
 * Run with: node scripts/test-engine.ts
 */
import assert from 'node:assert/strict';
import { createRun, placeBet, raiseBet, setPlayTime, settleBet, startRun, tickRun, upgradeRun, type RunState } from '../src/shared/run.ts';
import { computeEffects, purchaseInfo, applyPurchase, consumeStock } from '../src/shared/upgrades.ts';
import { activeSoloQuests, applyQuestEvent, RED_PILL_TOKEN_PCT, SOLO_QUESTS, COOP_QUESTS, rewardWithBonus, tokenPct, type QuestStates } from '../src/shared/quests.ts';
import { getLevel } from '../src/shared/levels.ts';
import { isUnlocked, GAME_META } from '../src/shared/games.ts';
import { REEL_STRIPS, SYMBOLS, anticipation, evaluateGrid, generateStrip, gridFromStops, reelPath, reelWindow, spinStops, validStrip } from '../src/shared/logic/slots.ts';
import { seededRng } from '../src/shared/rng.ts';
import { abandonRound, actRound, autoResolve, autoResolveAt, parseInput, startRound, viewRound, type RoundInput } from '../src/shared/rounds.ts';
import { RunRuntime } from '../src/shared/runtime.ts';
import { GLITCHES, GLITCH_CONFIG, GLITCH_KINDS, drawGlitch, glitchBonus, projectElapsed, type ActiveGlitch, type GlitchKind } from '../src/shared/glitch.ts';
import { EMOTE_LIMIT, allowEmote, getTeamLevel, inviteCode, inviteLink, isEmote, splitCost, teamFactors, votesNeeded } from '../src/shared/team.ts';
import { compareEntries, createDailyRun, dailyDate, dailyDef, dailyRngs } from '../src/shared/daily.ts';
import { MemoryStore } from '../server/leaderboard.ts';
import { ACHIEVEMENTS, trackAchievements, type AchievementEvent, type AchievementStates } from '../src/shared/achievements.ts';
import { CATALOG, DEFAULT_LOOK, cleanLook, cosmeticKey, titleText, type CosmeticKind } from '../src/shared/cosmetics.ts';
import { freshProfile, migrateProfile, ownedCount, owns } from '../src/session/profile.ts';
import { multiplierAt } from '../src/shared/logic/crash.ts';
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
  assert.equal(getLevel(6).name, 'Neustart I');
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

// ---------------------------------------------------------------- round engine (solo, co-op, daily)
const INPUTS: RoundInput[] = [
  { game: 'coinflip', pick: 'heads' },
  { game: 'slots' },
  { game: 'roulette', bets: { red: 60, 'n:7': 40 } },
  { game: 'wheel', bets: { 1: 50, 23: 50 } },
  { game: 'dice', mode: 'under', target: 50 },
  { game: 'plinko' },
  { game: 'blackjack' },
  { game: 'hilo' },
  { game: 'mines', count: 3 },
  { game: 'crash', auto: 2, fast: false },
];

test('Runden: gleicher Seed → gleiche Ergebnisse, alle Spiele liefern gültige Auszahlungen', () => {
  for (const input of INPUTS) {
    const run = () => {
      const rng = seededRng(`test-${input.game}`);
      return Array.from({ length: 50 }, () => {
        const s = startRound(input, 100, rng, 0);
        return s.returned + JSON.stringify(s.data).replace(/"id":("c\d+"|\d+)/g, '');
      });
    };
    assert.deepEqual(run(), run(), input.game);
    const again = seededRng('x');
    for (let i = 0; i < 200; i++) assert.ok(Number.isInteger(startRound(input, 100, again, 0).returned));
  }
});

test('Runden: ungültige Eingaben werden abgelehnt', () => {
  const bad: [unknown, number][] = [
    [null, 10],
    [{ game: 'poker' }, 10],
    [{ game: '__proto__' }, 10],
    [{ game: 'coinflip', pick: 'edge' }, 10],
    [{ game: 'slots' }, 12],
    [{ game: 'roulette', bets: { red: 10 } }, 20],
    [{ game: 'roulette', bets: { 'n:37': 10 } }, 10],
    [{ game: 'roulette', bets: { red: 20, black: -10 } }, 10],
    [{ game: 'wheel', bets: { 2: 10 } }, 10],
    [{ game: 'dice', mode: 'under', target: 99 }, 10],
    [{ game: 'mines', count: 25 }, 10],
    [{ game: 'coinflip', pick: 'heads' }, Number.NaN],
  ];
  for (const [input, wager] of bad) assert.equal(typeof parseInput(input, wager), 'string', JSON.stringify(input));
  for (const input of INPUTS) assert.equal(typeof parseInput(input, 100), 'object', input.game);
});

test('Runden: verdeckte Informationen stehen nie in der Ansicht', () => {
  const rng = seededRng('secret');
  for (let i = 0; i < 100; i++) {
    const bj = viewRound('t', startRound({ game: 'blackjack' }, 10, rng, 0));
    if (!bj.done && bj.data.game === 'blackjack') assert.equal(bj.data.dealer.length, 1);
    const m = viewRound('t', startRound({ game: 'mines', count: 5 }, 10, rng, 0));
    assert.ok(m.data.game === 'mines' && m.data.mines === null);
    const c = viewRound('t', startRound({ game: 'crash', auto: null, fast: false }, 10, rng, 0));
    assert.ok(c.data.game === 'crash' && c.data.crashPoint === null);
  }
});

test('Runden: Blackjack läuft nach den Regeln (Dealer zieht bis 16, Auszahlung passt)', () => {
  const rng = seededRng('bj');
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) {
    let s = startRound({ game: 'blackjack' }, 100, rng, 0);
    let first = true;
    while (!s.done) {
      const r = actRound(s, { a: first && i % 5 === 0 ? 'double' : i % 2 ? 'hit' : 'stand' }, rng, 0);
      assert.ok(r.ok);
      s = r.state;
      first = false;
    }
    assert.ok(s.data.game === 'blackjack' && s.data.outcome);
    const factor = { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0, dealerBlackjack: 0 }[s.data.outcome];
    assert.equal(s.returned, s.wager * factor);
    seen.add(s.data.outcome);
  }
  assert.equal(seen.size, 6, 'every outcome occurs');
});

test('Runden: Crash zahlt nie einen Multiplikator, der noch nicht erreicht war', () => {
  const rng = seededRng('crash');
  for (let i = 0; i < 500; i++) {
    const s = startRound({ game: 'crash', auto: null, fast: false }, 100, rng, 0);
    const r = actRound(s, { a: 'cashout', at: 900 }, rng, 3000);
    assert.ok(r.ok && r.state.data.game === 'crash');
    const at = r.state.data.cashedAt;
    if (at !== null) assert.ok(at <= multiplierAt(3, r.state.data.growth) && at < r.state.data.crashPoint!);
    else assert.equal(r.state.returned, 0);
  }
  const s = startRound({ game: 'crash', auto: 1.5, fast: false }, 100, rng, 1000);
  assert.ok(autoResolveAt(s)! >= 1000);
  const end = autoResolve(s);
  assert.ok(end.done && (end.returned === 0 || end.returned === 150));
});

test('Laufzeit: Einsatz weg beim Start, Gutschrift genau einmal, verlassene Runden werden beendet', () => {
  const rt = new RunRuntime(startRun(createRun(5, noFx, () => 0)), noFx, 5);
  const start = rt.run.balance;
  const p = rt.play('a', 'p', 1000, { game: 'coinflip', pick: 'heads' }, 0);
  assert.ok(p.ok && p.view.done);
  assert.equal(rt.run.balance, start - 1000);
  assert.equal(rt.finish('a', 'fremd'), null);
  assert.ok(rt.finish('a', 'p')?.ok);
  assert.equal(rt.finish('a', 'p'), null);
  assert.equal(rt.run.balance, start - 1000 + p.view.returned);

  const m = rt.play('m', 'p', 100, { game: 'mines', count: 3 }, 0);
  assert.ok(m.ok && !m.view.done);
  assert.equal(rt.finish('m', 'p'), null, 'undecided rounds cannot be credited');
  assert.equal(rt.play('m2', 'p', 100, { game: 'mines', count: 3 }, 0).ok, false, 'one mines round at a time');
  const before = rt.run.balance;
  const outs = rt.closeOpen('p', 0);
  assert.equal(outs.length, 1);
  assert.equal(rt.run.balance, before + 100, 'nothing revealed → stake back');
  assert.equal(Object.keys(rt.run.open).length, 0);
  rt.highestLevelIndex = 2;
  assert.equal(rt.play('l', 'p', 100, { game: 'mines', count: 3 }, 0).ok, false, 'locked game');
});

test('Runden: Aufgeben mitten in Higher or Lower zahlt den erreichten Stand', () => {
  const rng = seededRng('abandon');
  const s = startRound({ game: 'hilo' }, 100, rng, 0);
  assert.equal(abandonRound(s, rng, 0).returned, 0);
  assert.ok(s.data.game === 'hilo');
  const r = actRound(s, { a: s.data.card.rank <= 7 ? 'higher' : 'lower' }, rng, 0);
  assert.ok(r.ok);
  if (!r.state.done && r.state.data.game === 'hilo') assert.equal(abandonRound(r.state, rng, 0).returned, Math.floor(100 * r.state.data.mult + 1e-9));
});

const glitch = (kind: GlitchKind, over: Partial<ActiveGlitch> = {}): ActiveGlitch => ({ id: 1, kind, startsAt: 0, endsAt: 30_000, ...over });

test('Glitch: Gewichte ergeben 100, Termine liegen 60–90 s auseinander und überlappen nie', () => {
  assert.equal(GLITCH_KINDS.reduce((a, k) => a + GLITCHES[k].weight, 0), 100);
  const rng = seededRng('plan');
  let run: RunState = { ...startRun(createRun(5, noFx, () => 0), rng), timeLimitMs: 1e12 };
  const first = run.nextGlitchAt!;
  assert.ok(first >= 45_000 && first <= 75_000);
  const starts: number[] = [];
  const kinds = new Set<string>();
  let last = 0;
  for (let t = 0; t < 40_000_000; t += 250) {
    run = setPlayTime(run, t, 5, rng).run;
    if (run.glitch && run.glitchCount !== last) {
      last = run.glitchCount;
      starts.push(run.glitch.startsAt);
      kinds.add(run.glitch.kind);
    }
  }
  for (let i = 1; i < starts.length; i++) {
    const d = starts[i] - starts[i - 1];
    assert.ok(d >= 60_000 && d <= 90_000, `${d}`);
  }
  assert.equal(kinds.size, GLITCH_KINDS.length);
  assert.ok(starts.length > 450);
});

test('Glitch: Zeit eingefroren hält die Level-Uhr genau 20 s an, egal wie grob getaktet wird', () => {
  const base: RunState = { ...startRun(createRun(0, noFx, () => 0)), glitch: glitch('freeze', { startsAt: 10_000, endsAt: 30_000 }) };
  const big = setPlayTime(base, 50_000, 0, seededRng('x')).run;
  assert.equal(big.elapsedMs, 30_000);
  let small = base;
  for (let t = 0; t <= 50_000; t += 70) small = setPlayTime(small, t, 0, seededRng('x')).run;
  small = setPlayTime(small, 50_000, 0, seededRng('x')).run;
  assert.equal(small.elapsedMs, 30_000);
  assert.equal(projectElapsed(base, 25_000), 10_000, 'clients show the frozen clock too');
  assert.equal(setPlayTime(base, 5_000, 0, seededRng('x')).run.elapsedMs, 5_000);
});

test('Glitch: Bonus nach Art, mit Obergrenzen', () => {
  assert.equal(glitchBonus(glitch('doubleWin'), 'coinflip', 100, 196, 1000), 96);
  assert.equal(glitchBonus(glitch('doubleWin'), 'slots', 100, 50_000, 1000), 1000, 'capped at the start capital');
  assert.equal(glitchBonus(glitch('doubleWin'), 'slots', 100, 40, 1000), 0);
  assert.equal(glitchBonus(glitch('table', { game: 'slots' }), 'slots', 100, 200, 1000), 100 * GLITCH_CONFIG.tableBonus);
  assert.equal(glitchBonus(glitch('table', { game: 'slots' }), 'coinflip', 100, 196, 1000), 0);
  assert.equal(glitchBonus(glitch('halfWin'), 'coinflip', 100, 196, 1000), -48);
  assert.equal(glitchBonus(glitch('halfWin'), 'coinflip', 100, 0, 1000), 0);
  assert.equal(glitchBonus(glitch('refund'), 'coinflip', 100, 0, 1000), 100);
  assert.equal(glitchBonus(glitch('refund'), 'coinflip', 900, 0, 1000), 250, 'capped at a quarter of the start capital');
  const g = drawGlitch(1, 0, ['slots', 'coinflip'], seededRng('t'));
  assert.equal(g.startsAt, GLITCH_CONFIG.leadMs);
});

test('Glitch: gilt für Runden, die währenddessen gestartet wurden – Erstattung nur einmal', () => {
  let run: RunState = { ...startRun(createRun(0, computeEffects({ cashback: 2 }), () => 0)), glitch: glitch('refund', { startsAt: 1000 }) };
  const fx = computeEffects({ cashback: 2 });
  run = ok(placeBet(run, 'early', 5, 'plinko', 'p'));
  assert.equal(run.open.early.glitch, undefined, 'announced but not active yet');
  run = setPlayTime(run, 2000, 0, seededRng('x')).run;
  run = ok(placeBet(run, 'a', 10, 'plinko', 'p'));
  run = ok(placeBet(run, 'b', 10, 'plinko', 'p'));
  const first = settleBet(run, 'a', 0, fx);
  assert.equal(first.glitchBonus, 10);
  assert.equal(first.cashback, 0, 'no cashback on a refunded loss');
  assert.equal(first.run.glitch, null, 'used up');
  const second = settleBet(first.run, 'b', 0, fx);
  assert.equal(second.glitchBonus, 0);
  assert.equal(second.cashback, 1);

  let dbl: RunState = { ...startRun(createRun(0, noFx, () => 0)), glitch: glitch('doubleWin', { endsAt: 5000 }) };
  dbl = ok(placeBet(dbl, 'w', 50, 'coinflip', 'p'));
  dbl = setPlayTime(dbl, 9000, 0, seededRng('x')).run;
  assert.equal(dbl.glitch, null);
  const won = settleBet(dbl, 'w', 98, noFx);
  assert.equal(won.run.balance, 50 + 98 + 48, 'a round keeps the glitch it was started with');
});

test('Alte Spielstände: laufendes Level ohne Glitch-Felder läuft weiter', () => {
  const { playMs, glitch: _g, nextGlitchAt, glitchCount, glitchTotal, lastGlitchBonus, refundedGlitch, ...old } = { ...startRun(createRun(1, noFx, () => 0)), elapsedMs: 42_000 };
  void [playMs, nextGlitchAt, glitchCount, glitchTotal, lastGlitchBonus, refundedGlitch];
  const run = upgradeRun(old as RunState);
  assert.equal(run.playMs, 42_000);
  assert.ok(run.nextGlitchAt! > 42_000);
  assert.equal(setPlayTime(run, 43_000, 1, seededRng('x')).run.elapsedMs, 43_000);
});

test('Rote Pille: 50 % mehr Tokens, zusätzlich zum Quest Hunter', () => {
  assert.equal(rewardWithBonus(10, tokenPct(noFx, false)), 10);
  assert.equal(rewardWithBonus(10, tokenPct(noFx, true)), 10 + RED_PILL_TOKEN_PCT / 10);
  assert.equal(rewardWithBonus(10, tokenPct(computeEffects({ hunter: 1 }), true)), 18);
});

test('Koop: Startkapital und Ziel wachsen mit der Spielerzahl', () => {
  for (let i = 0; i < 8; i++) {
    assert.deepEqual(getTeamLevel(i, 1), getLevel(i));
    assert.deepEqual(getTeamLevel(i, 2), getLevel(i), 'two players play the normal numbers');
    const [two, three, four] = [2, 3, 4].map((n) => getTeamLevel(i, n));
    assert.ok(two.startCapital < three.startCapital && three.startCapital < four.startCapital);
    const ratio = (l: typeof two) => l.target / l.startCapital;
    assert.ok(ratio(two) < ratio(three) && ratio(three) < ratio(four), 'bigger teams have to multiply a bit more');
    assert.ok(ratio(four) / ratio(two) < 1.25);
    assert.equal(four.startCapital % 5 + (four.target % 5), 0);
  }
  assert.deepEqual([getTeamLevel(0, 3).startCapital, getTeamLevel(0, 3).target], [150, 415]);
  assert.deepEqual([getTeamLevel(0, 4).startCapital, getTeamLevel(0, 4).target], [200, 600]);
  assert.deepEqual(teamFactors(9), teamFactors(4));
  assert.equal(createRun(0, noFx, () => 0, 4).balance, 200);
});

test('Koop: Mehrheit für Käufe, Kosten werden fair geteilt', () => {
  assert.deepEqual([1, 2, 3, 4].map(votesNeeded), [1, 2, 2, 3]);
  assert.deepEqual(splitCost(5, [10, 10]), [3, 2]);
  assert.deepEqual(splitCost(10, [10, 10, 0]), [5, 5, 0], 'late joiner without tokens');
  assert.deepEqual(splitCost(12, [2, 20, 20, 1]), [2, 5, 4, 1]);
  assert.equal(splitCost(30, [10, 10]), null);
  for (let i = 0; i < 300; i++) {
    const tokens = Array.from({ length: 2 + (i % 3) }, (_, k) => (i * 7 + k * 13) % 23);
    const cost = 1 + (i % 40);
    const s = splitCost(cost, tokens);
    if (!s) assert.ok(tokens.reduce((a, b) => a + b, 0) < cost);
    else assert.ok(s.reduce((a, b) => a + b, 0) === cost && s.every((x, k) => x >= 0 && x <= tokens[k]));
  }
});

test('Schnellchat: nur feste Sprüche, begrenzte Anzahl', () => {
  assert.ok(isEmote('nice'));
  assert.ok(!isEmote('toString') && !isEmote('Hallo') && !isEmote(null));
  let h: number[] = [];
  let sent = 0;
  for (let t = 0; t < EMOTE_LIMIT.windowMs; t += 100) {
    const next = allowEmote(h, t);
    if (next) {
      h = next;
      sent++;
    }
  }
  assert.equal(sent, EMOTE_LIMIT.count);
  assert.ok(allowEmote(h, EMOTE_LIMIT.windowMs * 2));
});

test('Einladungslink: Code rein, derselbe Code raus, Unsinn wird ignoriert', () => {
  const link = inviteLink('https://escape-the-matrix-simulator.vercel.app', 'C7PQA');
  assert.equal(link, 'https://escape-the-matrix-simulator.vercel.app/?raum=C7PQA');
  assert.equal(inviteCode(link.slice(link.indexOf('?'))), 'C7PQA');
  assert.equal(inviteCode('?raum=c7pqa&x=1'), 'C7PQA');
  for (const bad of ['', '?raum=', '?raum=ABC', '?raum=<b>xx', '?code=C7PQA']) assert.equal(inviteCode(bad), null);
});

test('Tages-Challenge: feste Werte pro Tag, sinnvoll und abwechslungsreich', () => {
  assert.equal(dailyDate(Date.UTC(2026, 11, 14, 23, 30)), '2026-12-15', 'midnight in Vienna, not UTC');
  assert.equal(dailyDate(Date.UTC(2026, 6, 14, 21, 59)), '2026-07-14');
  const seen = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const date = dailyDate(Date.UTC(2027, 0, 1 + i, 12));
    const def = dailyDef(date);
    assert.deepEqual(def, dailyDef(date));
    const ratio = def.target / def.startCapital;
    assert.ok(def.levelIndex >= 2 && def.levelIndex <= 5 && ratio >= 1.9 && ratio <= 3.1 && def.startCapital >= def.minBet * 10, JSON.stringify(def));
    seen.add(`${def.levelIndex}/${def.startCapital}/${def.target}/${def.timeLimitMs}`);
  }
  assert.ok(seen.size > 40);
  const run = createDailyRun(dailyDef('2026-12-15'));
  assert.equal(run.balance, dailyDef('2026-12-15').startCapital);
});

test('Tages-Challenge: gleicher Zufall für alle, egal in welcher Reihenfolge gespielt wird', () => {
  const def = dailyDef('2026-12-15');
  const attempt = (order: RoundInput[]) => {
    const { rngFor, glitchRng } = dailyRngs(def.date, 'geheim');
    const rt = new RunRuntime(startRun({ ...createDailyRun(def), balance: 1_000_000, target: 1e12 }, glitchRng), noFx, def.levelIndex, rngFor, glitchRng);
    const results: Record<string, number[]> = {};
    order.forEach((input, i) => {
      const r = rt.play(`t${i}`, 'p', 100, input, 0);
      assert.ok(r.ok);
      (results[input.game] ??= []).push(r.view.returned);
      rt.finish(`t${i}`, 'p');
    });
    rt.setPlayTime(170_000);
    return { results, glitch: [rt.run.glitchCount, rt.run.nextGlitchAt] };
  };
  const coin: RoundInput = { game: 'coinflip', pick: 'heads' };
  const slot: RoundInput = { game: 'slots' };
  const x = attempt([coin, coin, coin, slot, slot, slot, coin, slot]);
  const y = attempt([slot, coin, slot, coin, coin, slot, slot, coin]);
  assert.deepEqual(x, y);
  const other = dailyRngs('2026-12-16', 'geheim').rngFor('coinflip', 0).int(1e9);
  assert.notEqual(other, dailyRngs('2026-12-15', 'geheim').rngFor('coinflip', 0).int(1e9));
  assert.notEqual(other, dailyRngs('2026-12-16', 'anderes').rngFor('coinflip', 0).int(1e9), 'needs the server secret');
});

const store = new MemoryStore();
assert.equal(await store.claim('d', 'Anna'), true);
assert.equal(await store.claim('d', ' anna'), false, 'one scored attempt per name');
assert.equal(await store.claim('e', 'Anna'), true, 'new day, new attempt');
await store.save('d', { name: 'Anna', won: false, balance: 900, timeMs: 1000 });
await store.save('d', { name: 'Ben', won: true, balance: 2000, timeMs: 90_000 });
await store.save('d', { name: 'Cem', won: true, balance: 2100, timeMs: 80_000 });
await store.save('d', { name: 'Dora', won: false, balance: 1500, timeMs: 200_000 });
await store.save('d', { name: 'ben', won: true, balance: 9999, timeMs: 1 });
const top = await store.top('d', 3);
const anna = await store.find('d', 'ANNA');
const nobody = await store.find('d', 'Eva');
test('Rangliste: Ziel erreicht vor Kontostand, ein Eintrag pro Name, eigener Platz', () => {
  assert.deepEqual(top.entries.map((e) => e.name), ['Cem', 'Ben', 'Dora']);
  assert.equal(top.total, 4);
  assert.equal(anna.own?.rank, 4);
  assert.equal(anna.used, true);
  assert.deepEqual(nobody, { used: false, own: null });
  assert.ok(compareEntries({ name: 'a', won: false, balance: 5, timeMs: 1 }, { name: 'b', won: false, balance: 5, timeMs: 2 }) < 0);
});

test('Erfolge: jeder ist erreichbar, schaltet genau einmal frei und bringt gültige Belohnungen', () => {
  const lvl = (o: object): AchievementEvent => ({ type: 'level', mode: 'solo', won: true, levelIndex: 0, red: false, minBalance: 50, timeUsedMs: 100_000, players: 1, ...o });
  const rnd = (o: object): AchievementEvent => ({ type: 'round', game: 'coinflip', wager: 100, returned: 0, data: { game: 'coinflip', result: 'tails' }, allIn: false, glitch: false, ...o });
  let states: AchievementStates = {};
  const order: string[] = [];
  const run = (e: AchievementEvent, times = 1) => {
    for (let i = 0; i < times; i++) {
      const r = trackAchievements(states, e);
      states = r.states;
      order.push(...r.unlocked.map((a) => a.id));
    }
  };
  run(lvl({ won: false }));
  run(lvl({ mode: 'daily' }));
  assert.equal(order.length, 0, 'losing and the daily level do not count for the ladder');
  run(lvl({}));
  assert.equal(order.join(), 'level-1');
  run(lvl({ levelIndex: 2, red: true }));
  run(lvl({ levelIndex: 3 }));
  run(lvl({ levelIndex: 5 }));
  assert.ok(order.includes('legend') && !order.includes('red-legend'));
  run(lvl({ levelIndex: 5, red: true }));
  run(lvl({ levelIndex: 6, minBalance: 9, timeUsedMs: 59_000 }));
  run(lvl({ mode: 'coop', players: 4 }));
  run(lvl({}), 3);
  run(rnd({ allIn: true, returned: 196, glitch: true }), 10);
  run(rnd({ game: 'blackjack', returned: 250, data: { game: 'blackjack', player: [], dealer: [], hole: false, outcome: 'blackjack' } }), 9);
  assert.ok(!order.includes('blackjack-10'));
  run(rnd({ game: 'blackjack', returned: 250, data: { game: 'blackjack', player: [], dealer: [], hole: false, outcome: 'blackjack' } }));
  run(rnd({ game: 'crash', returned: 1000, data: { game: 'crash', growth: 0, crashPoint: 12, cashedAt: 10 } }));
  run(rnd({ game: 'mines', returned: 900, data: { game: 'mines', count: 3, revealed: Array.from({ length: 10 }, (_, i) => i), hit: null, mines: [] } }));
  run(rnd({ game: 'hilo', returned: 900, data: { game: 'hilo', card: { rank: 1, suit: '♠' }, mult: 9, steps: 5, end: 'cashout' } }));
  for (const g of GAME_META) run(rnd({ game: g.id }));
  run(rnd({ returned: 10_000 }));
  run(rnd({}), 1000);
  run({ type: 'daily', rank: 1, won: false });
  assert.ok(!order.includes('daily-top10'));
  run({ type: 'daily', rank: 1, won: true }, 4);
  run({ type: 'quest' }, 15);
  run({ type: 'cosmetics', owned: 12 });
  assert.deepEqual([...order].sort(), ACHIEVEMENTS.map((a) => a.id).sort());
  assert.ok(ACHIEVEMENTS.length >= 20 && ACHIEVEMENTS.length <= 30);

  const keys = ACHIEVEMENTS.flatMap((a) => a.unlocks ?? []);
  assert.equal(new Set(keys).size, keys.length);
  const all = { bought: [] as string[], achievements: states };
  for (const kind of Object.keys(CATALOG) as CosmeticKind[])
    for (const [i, x] of CATALOG[kind].entries()) {
      const key = cosmeticKey(kind, x.id);
      assert.equal([i === 0, !!x.cost, keys.includes(key)].filter(Boolean).length, 1, `${key} has exactly one way to get it`);
      assert.equal(owns(all, kind, x.id), !x.cost);
    }
  for (const k of keys) assert.ok(CATALOG[k.split(':')[0] as CosmeticKind].some((x) => cosmeticKey(k.split(':')[0] as CosmeticKind, x.id) === k), k);
});

test('Profil: alte Spielstände werden übernommen, Erfolge nachgetragen, Aussehen geprüft', () => {
  const old = {
    version: 2, levelIndex: 4, highestLevelIndex: 4, tokens: 37, tokensEarned: 90, upgrades: { time: 2 }, stock: {}, quests: { 'e-slots5': { progress: 5, done: true } },
    seenUnlocks: ['slots'], stats: { rounds: 250, wagered: 5000, returned: 4900, biggestWin: 800, levelsCleared: 6, levelsFailed: 2 }, settings: { sound: false, fastAnimations: true }, run: null,
  };
  const p = migrateProfile(JSON.parse(JSON.stringify(old)));
  for (const [k, v] of Object.entries(old)) assert.deepEqual((p as unknown as Record<string, unknown>)[k], v, k);
  assert.ok(p.tutorialDone && p.introSeen && !p.hardcore);
  assert.ok(p.achievements['level-1'].done && p.achievements['level-4'].done && p.achievements['rounds-100'].done);
  assert.deepEqual(p.achievements['rounds-1000'], { progress: 250, done: false });
  assert.deepEqual(p.achievements['levels-10'], { progress: 6, done: false });
  assert.equal(p.achievements.legend, undefined);
  assert.ok(owns(p, 'table', 'matrix') && !owns(p, 'skin', 'neon'));
  assert.equal(ownedCount(p), 2);
  assert.deepEqual(p.look, DEFAULT_LOOK);
  assert.deepEqual(migrateProfile(JSON.parse(JSON.stringify(p))), p, 'loading twice changes nothing');
  const cheat = migrateProfile({ ...p, look: { skin: 'neon', table: 'matrix', title: 'gibtsnicht' } });
  assert.deepEqual(cheat.look, { skin: 'classic', table: 'matrix', title: 'none' });
  for (const bad of [null, 5, 'x', {}, { version: 1 }, { version: 2 }]) assert.deepEqual(migrateProfile(bad), freshProfile());
  assert.deepEqual(cleanLook({ skin: '<script>', title: 7 }), DEFAULT_LOOK);
  assert.equal(titleText('none'), '');
  assert.equal(titleText('legend'), 'Legende');
});

console.log(`\n${passed} Tests bestanden`);
