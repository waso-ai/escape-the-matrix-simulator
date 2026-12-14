import { GAME_BY_ID, GAME_META, type GameId } from '../shared/games';
import { getLevel } from '../shared/levels';
import {
  activeSoloQuests,
  applyQuestEvent,
  levelQuestDef,
  rewardWithBonus,
  tokenPct,
  type QuestDef,
  type QuestEvent,
  type QuestStates,
} from '../shared/quests';
import {
  createRun,
  openWagerOf,
  startRun,
  timeLeftMs,
  upgradeRun,
  type RunState,
  type SettleOutcome,
} from '../shared/run';
import { GLITCHES, glitchText } from '../shared/glitch';
import { cryptoRng } from '../shared/rng';
import type { RoundAction, RoundInput, RoundView } from '../shared/rounds';
import { RunRuntime } from '../shared/runtime';
import {
  applyPurchase,
  computeEffects,
  consumeStock,
  purchaseInfo,
  type ConsumableStock,
  type OwnedUpgrades,
} from '../shared/upgrades';
import { sfx, setSoundEnabled } from '../systems/SoundSystem';
import { newTxId, type CasinoSession, type CasinoView, type FeedItem, type LevelSummary } from './types';

export interface Settings {
  sound: boolean;
  fastAnimations: boolean;
}

export interface Stats {
  rounds: number;
  wagered: number;
  returned: number;
  biggestWin: number;
  levelsCleared: number;
  levelsFailed: number;
}

export interface Profile {
  version: 2;
  levelIndex: number;
  highestLevelIndex: number;
  tokens: number;
  tokensEarned: number;
  upgrades: OwnedUpgrades;
  stock: ConsumableStock;
  quests: QuestStates;
  seenUnlocks: GameId[];
  stats: Stats;
  settings: Settings;
  /** Active level attempt (paused while in the menu / after a reload). */
  run: RunState | null;
  /** Hardcore mode: a failed level restarts at level 1. */
  hardcore: boolean;
  /** Highest level cleared in hardcore mode. */
  hardcoreBest: number;
  /** The guided tour was finished or skipped. */
  tutorialDone: boolean;
  /** The story intro was shown (or skipped). */
  introSeen: boolean;
}

export interface QuestToast {
  id: number;
  title: string;
  reward: number;
}

const KEY = 'gilded-ascent:profile:v2';

function freshProfile(settings?: Settings): Profile {
  return {
    version: 2,
    levelIndex: 0,
    highestLevelIndex: 0,
    tokens: 0,
    tokensEarned: 0,
    upgrades: {},
    stock: {},
    quests: {},
    seenUnlocks: GAME_META.filter((g) => g.unlockLevel === 0).map((g) => g.id),
    stats: { rounds: 0, wagered: 0, returned: 0, biggestWin: 0, levelsCleared: 0, levelsFailed: 0 },
    settings: settings ?? { sound: true, fastAnimations: false },
    run: null,
    hardcore: false,
    hardcoreBest: 0,
    tutorialDone: false,
    introSeen: false,
  };
}

const played = (p: Profile) => (p.stats?.rounds ?? 0) > 0 || p.highestLevelIndex > 0;

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshProfile();
    const p = JSON.parse(raw) as Profile;
    if (p?.version !== 2 || typeof p.levelIndex !== 'number' || typeof p.tokens !== 'number') return freshProfile();
    const base = freshProfile();
    const run = p.run && typeof p.run.balance === 'number' ? { ...upgradeRun(p.run), open: {} } : null; // open rounds are lost on reload
    return {
      ...base,
      ...p,
      stats: { ...base.stats, ...p.stats },
      settings: { ...base.settings, ...p.settings },
      // Profiles from before the tutorial existed: whoever has played doesn't need it.
      tutorialDone: p.tutorialDone ?? played(p),
      introSeen: p.introSeen ?? played(p),
      run,
    };
  } catch {
    return freshProfile();
  }
}

const PLAYER = 'solo';

/**
 * Singleplayer state: profile (tokens, upgrades, quests, unlocks) plus the timed run.
 * Implements CasinoSession so the games work identically in solo and co-op.
 */
class SingleStore implements CasinoSession {
  readonly mode = 'single' as const;
  private profile: Profile;
  private listeners = new Set<() => void>();
  private clockListeners = new Set<() => void>();
  private clockActive = false;
  private lastTick = 0;
  private lastPersist = 0;
  private view!: CasinoView;
  feed: FeedItem[] = [];
  summary: LevelSummary | null = null;
  toasts: QuestToast[] = [];
  private levelLog: { def: QuestDef; reward: number }[] = [];
  private toastId = 0;
  private version = 0;
  /** Decides all rounds of the current attempt (same code as on the server). */
  private rt: RunRuntime | null = null;
  private roundListeners = new Map<string, (view: RoundView) => void>();
  /** Set while the tab was hidden, so the UI can say that the clock stood still. */
  awayNotice = false;
  /** Current step of the guided tour, null when it's closed. The clock stands still while it is open. */
  tutorialStep: number | null = null;
  /** Rounds played when the tour (re)started. */
  tutorialRounds = 0;

  constructor() {
    this.profile = loadProfile();
    this.restoreSummary();
    setSoundEnabled(this.profile.settings.sound);
    this.rebuildView();
    if (typeof window !== 'undefined') {
      this.lastTick = performance.now();
      window.setInterval(() => this.tick(), 200);
      document.addEventListener('visibilitychange', () => this.onVisibility());
    }
  }

  // ---------- subscriptions ----------
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  subscribeClock = (l: () => void) => {
    this.clockListeners.add(l);
    return () => this.clockListeners.delete(l);
  };
  getVersion = () => this.version;
  getProfile = () => this.profile;
  getView = () => this.view;

  private emit(persist = true) {
    this.version++;
    this.rebuildView();
    if (persist) this.persist();
    this.listeners.forEach((l) => l());
    this.clockListeners.forEach((l) => l());
  }

  private persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.profile));
    } catch {
      /* storage unavailable */
    }
    this.lastPersist = performance.now();
  }

  private previewRun(): RunState {
    return createRun(this.profile.levelIndex, computeEffects(this.profile.upgrades, this.profile.stock), () => 0);
  }

  private rebuildView() {
    const run = this.profile.run ?? this.previewRun();
    this.view = {
      mode: 'single',
      run,
      level: getLevel(run.levelIndex),
      highestLevelIndex: this.profile.highestLevelIndex,
      me: PLAYER,
      players: [],
      feed: this.feed,
      hardcore: this.profile.hardcore,
    };
  }

  // ---------- clock ----------
  /** The clock only runs while the player is inside the casino (not in menu or shop). */
  setClockActive(active: boolean) {
    this.clockActive = active;
    this.lastTick = performance.now();
  }

  /** The clock stands still while the page is in the background. */
  private onVisibility() {
    if (document.visibilityState === 'hidden') {
      this.tick(true); // count the time up to this moment
      this.awayNotice = this.clockActive && this.profile.run?.status === 'running';
      this.persist();
      return;
    }
    this.lastTick = performance.now(); // time spent away is not counted
    if (this.awayNotice) {
      this.emit(false);
      window.setTimeout(() => {
        this.awayNotice = false;
        this.emit(false);
      }, 4000);
    }
  }

  private runtime(): RunRuntime | null {
    const run = this.profile.run;
    if (!run) return (this.rt = null);
    if (!this.rt) this.rt = new RunRuntime(run, computeEffects(this.profile.upgrades), this.profile.highestLevelIndex);
    return this.rt;
  }

  private tick(force = false) {
    const now = performance.now();
    const delta = now - this.lastTick;
    this.lastTick = now;
    if (!force && document.visibilityState === 'hidden') return;
    const run = this.profile.run;
    const rt = this.runtime();
    if (!this.clockActive || this.tutorialStep !== null || !run || !rt || run.status !== 'running') return;
    // Some phones freeze a page without telling it: a huge gap means nobody was playing.
    const { events, glitch } = rt.setPlayTime(run.playMs + (delta > 3000 ? 0 : delta));
    const glitchOver = !!run.glitch && !rt.run.glitch;
    this.profile = { ...this.profile, run: rt.run };
    if (glitch) this.pushInfo('info', `Glitch: ${GLITCHES[glitch.kind].title}. ${glitchText(glitch)}`);
    if (events.length) {
      this.handleEvents(events);
      this.finishLevel();
      this.emit();
      return;
    }
    if (glitch || glitchOver) return this.emit();
    // Pure clock ticks don't re-render the whole app; only clock subscribers are notified.
    if (now - this.lastPersist > 1000) this.persist();
    this.clockListeners.forEach((l) => l());
  }

  getTimeLeft = () => timeLeftMs(this.profile.run ?? this.view.run);

  getPlayMs = () => this.profile.run?.playMs ?? 0;

  // ---------- CasinoSession ----------
  async play(input: RoundInput, wager: number): Promise<RoundView | null> {
    const rt = this.runtime();
    if (!rt) return null;
    this.closeRounds(input.game); // a round that was never finished
    const tx = newTxId('s');
    const res = rt.play(tx, PLAYER, wager, input, Date.now());
    if (!res.ok) return null;
    this.profile = { ...this.profile, run: rt.run };
    this.emit();
    const due = rt.dueAt(tx);
    if (due !== null) window.setTimeout(() => this.resolveDue(tx), Math.max(0, due - Date.now()));
    return res.view;
  }

  private resolveDue(tx: string) {
    const view = this.rt?.resolveDue(tx, Date.now() + 5);
    if (view) this.roundListeners.get(tx)?.(view);
  }

  async act(tx: string, action: RoundAction): Promise<RoundView | null> {
    const rt = this.runtime();
    const res = rt?.act(tx, PLAYER, action, Date.now());
    if (!rt || !res?.ok) return null;
    this.profile = { ...this.profile, run: rt.run };
    this.emit();
    return res.view;
  }

  onRound(tx: string, cb: (view: RoundView) => void) {
    this.roundListeners.set(tx, cb);
    return () => void this.roundListeners.delete(tx);
  }

  finish(tx: string) {
    const rt = this.runtime();
    const out = rt?.finish(tx, PLAYER);
    if (!rt || !out) return;
    this.credit(out, rt);
    this.emit();
  }

  private closeRounds(game?: GameId) {
    const rt = this.runtime();
    if (!rt || rt.roundsOf(PLAYER, game).length === 0) return;
    const outs = game ? rt.closeBlocking(PLAYER, game, Date.now()) : rt.closeOpen(PLAYER, Date.now());
    outs.forEach((out) => this.credit(out, rt));
    if (outs.length) this.emit();
  }

  private credit(out: SettleOutcome, rt: RunRuntime) {
    this.profile = { ...this.profile, run: rt.run };
    if (out.ok && out.game) {
      const s = this.profile.stats;
      this.profile.stats = {
        ...s,
        rounds: s.rounds + 1,
        wagered: s.wagered + out.wager,
        returned: s.returned + out.returned,
        biggestWin: Math.max(s.biggestWin, out.returned - out.wager),
      };
      this.pushFeed(out.game, out.wager, out.returned, out.run.balance);
      if (out.cashback > 0) this.pushInfo('bonus', `Cashback: ${out.cashback} Coins zurück`, out.cashback);
      if (out.streakBonus > 0) this.pushInfo('bonus', `Lucky Streak! +${out.streakBonus} Coins`, out.streakBonus);
      if (out.glitchBonus !== 0) this.pushInfo('bonus', out.glitchBonus > 0 ? `Glitch: +${out.glitchBonus} Coins` : `Glitch: Gewinn halbiert (${out.glitchBonus} Coins)`, out.glitchBonus);
      this.handleEvents(out.events);
      if (out.run.status !== 'running') this.finishLevel();
    }
  }

  setCurrentGame(game: GameId | null) {
    if (game === null) this.closeRounds(); // left the table
  }

  // ---------- feed / quests ----------
  private pushFeed(game: GameId, wager: number, returned: number, balance: number) {
    const net = returned - wager;
    const name = GAME_BY_ID[game].name;
    const item: FeedItem = {
      id: newTxId('f'),
      ts: Date.now(),
      player: PLAYER,
      playerName: 'Du',
      kind: net > 0 ? 'win' : net < 0 ? 'lose' : 'push',
      text: net > 0 ? `Du hast bei ${name} ${net} Coins gewonnen` : net < 0 ? `Du hast bei ${name} ${-net} Coins verloren` : `${name}: Einsatz zurück`,
      amount: net,
      balance,
    };
    this.feed = [item, ...this.feed].slice(0, 30);
  }

  private pushInfo(kind: FeedItem['kind'], text: string, amount?: number) {
    this.feed = [{ id: newTxId('f'), ts: Date.now(), player: PLAYER, playerName: 'Du', kind, text, amount }, ...this.feed].slice(0, 30);
  }

  private award(def: QuestDef, base: number) {
    const reward = rewardWithBonus(base, tokenPct(computeEffects(this.profile.upgrades), this.profile.hardcore));
    this.profile = { ...this.profile, tokens: this.profile.tokens + reward, tokensEarned: this.profile.tokensEarned + reward };
    this.levelLog.push({ def, reward });
    this.toasts = [...this.toasts, { id: ++this.toastId, title: def.title, reward }];
    this.pushInfo('quest', `Quest erfüllt: ${def.title} (+${reward} Tokens)`, reward);
    sfx.win();
  }

  private handleEvents(events: QuestEvent[]) {
    let states = this.profile.quests;
    for (const e of events) {
      const res = applyQuestEvent(activeSoloQuests(states, this.profile.highestLevelIndex), states, e);
      states = res.states;
      this.profile = { ...this.profile, quests: states };
      res.completed.forEach((d) => this.award(d, d.reward));
      if (e.type === 'levelComplete') {
        const level = getLevel(e.levelIndex);
        const def = levelQuestDef(e.levelIndex, level.name);
        this.award(def, def.reward + computeEffects(this.profile.upgrades).levelBonusTokens);
      }
    }
  }

  private finishLevel() {
    const run = this.profile.run;
    if (!run || (run.status !== 'won' && run.status !== 'failed')) return;
    const won = run.status === 'won';
    const s = this.profile.stats;
    this.profile.stats = { ...s, levelsCleared: s.levelsCleared + (won ? 1 : 0), levelsFailed: s.levelsFailed + (won ? 0 : 1) };
    this.summary = this.buildSummary(run);
    this.levelLog = [];
    this.tutorialStep = null;
    won ? sfx.levelUp() : sfx.lose();
  }

  /** The page was reloaded on the result screen: show it again, so the result still counts. */
  private restoreSummary() {
    const run = this.profile.run;
    if (run && (run.status === 'won' || run.status === 'failed')) this.summary = this.buildSummary(run);
  }

  private buildSummary(run: RunState): LevelSummary {
    const won = run.status === 'won';
    return {
      id: Date.now(),
      won,
      failReason: run.failReason,
      levelIndex: run.levelIndex,
      timeUsedMs: run.elapsedMs,
      timeLimitMs: run.timeLimitMs,
      balance: run.balance,
      target: run.target,
      startCapital: run.startCapital,
      rounds: run.rounds,
      quests: this.levelLog,
      tokensEarned: this.levelLog.reduce((a, q) => a + q.reward, 0),
      hardcoreReset: !won && this.profile.hardcore,
    };
  }

  // ---------- level flow ----------
  get myOpenWager() {
    return this.profile.run ? openWagerOf(this.profile.run) : 0;
  }

  /** Start (or restart) an attempt of the current level. */
  startLevel() {
    const cur = this.profile.run;
    if (cur && cur.status === 'running') return;
    const fx = computeEffects(this.profile.upgrades, this.profile.stock);
    const run = startRun(createRun(this.profile.levelIndex, fx, Math.random), cryptoRng);
    this.rt = null;
    this.profile = { ...this.profile, run, stock: consumeStock(this.profile.stock) };
    this.summary = null;
    this.levelLog = [];
    this.feed = [];
    if (!this.profile.tutorialDone) this.openTutorial();
    if (run.luckyBonus > 0) this.pushInfo('bonus', `Lucky Start: +${run.luckyBonus} Coins`, run.luckyBonus);
    this.lastTick = performance.now();
    this.emit();
  }

  /** Close the result screen. After a win the next level becomes current. */
  closeSummary() {
    const s = this.summary;
    if (!s) return;
    if (s.won) {
      const next = s.levelIndex + 1;
      this.profile = {
        ...this.profile,
        levelIndex: next,
        highestLevelIndex: Math.max(this.profile.highestLevelIndex, next),
        hardcoreBest: this.profile.hardcore ? Math.max(this.profile.hardcoreBest, s.levelIndex + 1) : this.profile.hardcoreBest,
        run: null,
      };
    } else if (s.hardcoreReset) {
      // Hardcore: back to level 1 — games unlock again as you climb. Tokens, upgrades and quests stay.
      this.profile = { ...this.profile, levelIndex: 0, highestLevelIndex: 0, run: null };
    } else {
      this.profile = { ...this.profile, run: null };
    }
    this.summary = null;
    this.rt = null;
    this.emit();
  }

  buy(key: string): boolean {
    const info = purchaseInfo(key, this.profile.upgrades, this.profile.stock, this.profile.levelIndex);
    if (!info || !info.available || info.cost > this.profile.tokens) return false;
    const { owned, stock } = applyPurchase(info.key, this.profile.upgrades, this.profile.stock);
    this.profile = { ...this.profile, tokens: this.profile.tokens - info.cost, upgrades: owned, stock };
    sfx.levelUp();
    this.emit();
    return true;
  }

  dismissToast(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emit(false);
  }

  markUnlockSeen(id: GameId) {
    if (this.profile.seenUnlocks.includes(id)) return;
    this.profile = { ...this.profile, seenUnlocks: [...this.profile.seenUnlocks, id] };
    this.emit();
  }

  /**
   * Blue pill (normal) or red pill (hardcore) — only between levels. The red pill always
   * starts at level 1, so taking it later begins a new run.
   */
  setHardcore(on: boolean) {
    if (this.profile.run?.status === 'running' || this.profile.hardcore === on) return;
    this.profile = on
      ? { ...this.profile, hardcore: true, levelIndex: 0, highestLevelIndex: 0, run: null }
      : { ...this.profile, hardcore: false };
    this.emit();
  }

  finishIntro(redPill: boolean) {
    this.profile = { ...this.profile, introSeen: true };
    this.setHardcore(redPill);
    this.emit();
  }

  private openTutorial() {
    this.tutorialStep = 0;
    this.tutorialRounds = this.profile.run?.rounds ?? 0;
  }

  /** From the settings: right now if a level is running, otherwise with the next level. */
  restartTutorial() {
    this.profile = { ...this.profile, tutorialDone: false };
    if (this.profile.run?.status === 'running') this.openTutorial();
    this.emit();
  }

  setTutorialStep(step: number) {
    this.tutorialStep = step;
    this.emit(false);
  }

  endTutorial() {
    this.tutorialStep = null;
    this.profile = { ...this.profile, tutorialDone: true };
    this.emit();
  }

  updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.profile.settings, ...patch };
    setSoundEnabled(settings.sound);
    this.profile = { ...this.profile, settings };
    this.emit();
  }

  newGame() {
    this.profile = freshProfile(this.profile.settings);
    this.rt = null;
    this.summary = null;
    this.toasts = [];
    this.tutorialStep = null;
    this.feed = [];
    this.levelLog = [];
    this.emit();
  }
}

export const singleStore = new SingleStore();
export type { SingleStore };
