import { AnimatePresence, motion } from 'framer-motion';
import { Pause } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeRain } from './components/CodeRain';
import { QuickChat } from './components/Emotes';
import { GlitchFlash } from './components/GlitchStrip';
import { LevelSummaryOverlay } from './components/LevelSummaryOverlay';
import { Navbar } from './components/Navbar';
import { QuestToasts, type Toast } from './components/QuestToasts';
import { SettingsModal } from './components/SettingsModal';
import { Ending, Intro } from './components/Story';
import { Tutorial } from './components/Tutorial';
import { UnlockOverlay } from './components/UnlockOverlay';
import { GAMES, getGame } from './data/games';
import { CasinoContext, useRemote, useSolo } from './hooks/useCasino';
import { CasinoFloor } from './pages/CasinoFloor';
import { CollectionPage } from './pages/CollectionPage';
import { CoopLobby, CoopRoom, CoopShop } from './pages/CoopPages';
import { DailyLeaveModal, DailyPage, DailyResult } from './pages/DailyPage';
import { GamePage } from './pages/GamePage';
import { MainMenu } from './pages/MainMenu';
import { SoloShop } from './pages/SoloShop';
import { remoteSession } from './session/RemoteSession';
import { singleStore } from './session/SingleStore';
import type { GameId } from './shared/games';
import { getTableDesign } from './shared/cosmetics';
import { ESCAPE_LEVEL_INDEX, getLevel } from './shared/levels';
import { inviteCode } from './shared/team';
import { rainOpacity } from './world/cracks';

type Screen = 'menu' | 'floor' | 'game' | 'shop' | 'coop' | 'daily' | 'collection';

const NAV_KEY = 'gilded-ascent:nav';
const SCREENS: Screen[] = ['menu', 'floor', 'game', 'shop', 'coop', 'daily', 'collection'];

function readNav(): { screen?: Screen; gameId?: GameId } {
  try {
    const raw = JSON.parse(sessionStorage.getItem(NAV_KEY) ?? '{}') as { screen?: string; gameId?: string };
    return {
      screen: SCREENS.includes(raw.screen as Screen) ? (raw.screen as Screen) : undefined,
      gameId: raw.gameId && getGame(raw.gameId) ? (raw.gameId as GameId) : undefined,
    };
  } catch {
    return {};
  }
}

export default function App() {
  const solo = useSolo();
  const remote = useRemote();
  const room = remote.room;
  const inCoop = !!room;
  const inDaily = !!room?.daily; // also a room on the server, but with one player
  const [leavingDaily, setLeavingDaily] = useState(false);
  const session = inCoop ? remoteSession : singleStore;
  const profile = solo.getProfile();

  // Screen and open game survive a page reload (per browser tab).
  // An invite link goes straight to the join dialog.
  const [invited] = useState(() => inviteCode(window.location.search));
  const [screen, setScreen] = useState<Screen>(() => (remoteSession.identity || invited ? 'coop' : (readNav().screen ?? 'menu')));
  useEffect(() => {
    if (invited) window.history.replaceState(null, '', window.location.pathname); // clean address bar
  }, [invited]);
  const [gameId, setGameId] = useState<GameId | null>(() => readNav().gameId ?? null);
  useEffect(() => {
    try {
      sessionStorage.setItem(NAV_KEY, JSON.stringify({ screen, gameId }));
    } catch {
      /* storage unavailable */
    }
  }, [screen, gameId]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [coopToasts, setCoopToasts] = useState<Toast[]>([]);
  const [coopSeenUnlocks, setCoopSeenUnlocks] = useState<GameId[] | null>(null);

  // ---------- which level colours the UI ----------
  const view = session.getView();
  const level = inCoop && room.phase === 'shop' ? getLevel(room.levelIndex) : view.level;
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--level-accent', level.theme.accent);
    root.style.setProperty('--level-soft', level.theme.accentSoft);
  }, [level]);

  // ---------- table design chosen by the player ----------
  const table = profile.look.table;
  useEffect(() => {
    const root = document.documentElement;
    const { felt } = getTableDesign(table);
    root.dataset.felt = table;
    if (felt) {
      root.style.setProperty('--felt-1', `color-mix(in oklab, ${felt} 88%, white)`);
      root.style.setProperty('--felt-2', felt);
      root.style.setProperty('--felt-3', `color-mix(in oklab, ${felt} 55%, black)`);
    } else for (const n of [1, 2, 3]) root.style.removeProperty(`--felt-${n}`);
  }, [table]);

  // ---------- solo clock runs only inside the casino ----------
  const soloInCasino = !inCoop && (screen === 'floor' || screen === 'game') && !solo.summary;
  useEffect(() => {
    singleStore.setClockActive(soloInCasino);
  }, [soloInCasino]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen, gameId, room?.phase]);

  // A solo run that is not running can't be on the floor (e.g. after reload).
  useEffect(() => {
    if (!inCoop && (screen === 'floor' || screen === 'game') && view.run.status === 'ready') setScreen('menu');
  }, [inCoop, screen, view.run.status]);

  // ---------- co-op quest toasts derived from the shared feed ----------
  const seenFeed = useRef<Set<string>>(new Set());
  const feedPrimed = useRef(false);
  useEffect(() => {
    if (!room) {
      feedPrimed.current = false;
      seenFeed.current.clear();
      return;
    }
    const fresh = room.feed.filter((f) => !seenFeed.current.has(f.id));
    fresh.forEach((f) => seenFeed.current.add(f.id));
    if (!feedPrimed.current) {
      feedPrimed.current = true;
      return;
    }
    const quests = fresh.filter((f) => f.kind === 'quest');
    if (quests.length) {
      setCoopToasts((t) => [...t, ...quests.map((q) => ({ id: q.id, title: q.text.replace(/^Gemeinsame Quest erfüllt: /, '').replace(/ \(.*\)$/, ''), reward: q.amount ?? 0 }))]);
    }
  }, [room]);

  // ---------- unlock reveal ----------
  useEffect(() => {
    if (room && coopSeenUnlocks === null) setCoopSeenUnlocks(GAMES.filter((g) => g.unlockLevel <= room.highestLevelIndex).map((g) => g.id));
    if (!room && coopSeenUnlocks !== null) setCoopSeenUnlocks(null);
  }, [room, coopSeenUnlocks]);
  const seenUnlocks = inCoop ? coopSeenUnlocks ?? [] : profile.seenUnlocks;
  const highest = inCoop ? room.highestLevelIndex : profile.highestLevelIndex;
  const summaryOpen = inCoop ? room.phase === 'summary' : !!solo.summary;
  const unlockGame = useMemo(
    () =>
      summaryOpen || (inCoop && coopSeenUnlocks === null) ? null : GAMES.find((g) => g.unlockLevel <= highest && !seenUnlocks.includes(g.id)) ?? null,
    [summaryOpen, highest, seenUnlocks, inCoop, coopSeenUnlocks],
  );
  const markUnlockSeen = (id: GameId) => (inCoop ? setCoopSeenUnlocks((s) => [...(s ?? []), id]) : solo.markUnlockSeen(id));
  const newGames = GAMES.filter((g) => g.unlockLevel === highest && highest > 0).map((g) => g.id);

  // ---------- story ----------
  const summary = inCoop ? (room.phase === 'summary' ? room.summary : null) : solo.summary;
  const [endingSeen, setEndingSeen] = useState(0);
  const showEnding = !inDaily && !!summary?.won && summary.levelIndex === ESCAPE_LEVEL_INDEX && endingSeen !== summary.id;
  const showIntro = !inCoop && screen === 'menu' && !profile.introSeen;

  // ---------- navigation ----------
  const startSolo = () => {
    solo.startLevel();
    setGameId(null);
    setScreen('floor');
  };
  const leaveCoop = () => {
    remote.leave();
    setGameId(null);
    setScreen('menu');
  };
  const leaveDaily = () => {
    setLeavingDaily(false);
    remote.leave();
    setGameId(null);
    setScreen('daily');
  };
  const goMenu = () => {
    if (inCoop) return; // in co-op the logo does not leave the room
    if (view.run.status === 'running' && Object.keys(view.run.open).length > 0) return;
    setGameId(null);
    setScreen('menu');
  };

  // ---------- render the current page ----------
  let page: React.ReactNode;
  let pageKey: string;
  const game = gameId ? getGame(gameId) : undefined;
  const gameUsable = game && game.unlockLevel <= highest;

  if (inCoop) {
    if (room.phase === 'lobby') {
      page = <CoopRoom onLeave={leaveCoop} />;
      pageKey = 'coop-room';
    } else if (room.phase === 'shop') {
      page = <CoopShop onLeave={leaveCoop} />;
      pageKey = 'coop-shop';
    } else if (game && gameUsable) {
      page = <GamePage game={game} onBack={() => setGameId(null)} />;
      pageKey = `coop-game-${game.id}`;
    } else {
      page = <CasinoFloor onOpenGame={setGameId} onLeave={inDaily ? () => setLeavingDaily(true) : leaveCoop} newGames={inDaily ? [] : newGames} />;
      pageKey = 'coop-floor';
    }
  } else if (screen === 'coop') {
    page = <CoopLobby invited={invited} onBack={() => setScreen('menu')} />;
    pageKey = 'coop-lobby';
  } else if (screen === 'daily') {
    page = <DailyPage onBack={() => setScreen('menu')} />;
    pageKey = 'daily';
  } else if (screen === 'collection') {
    page = <CollectionPage onBack={() => setScreen('menu')} />;
    pageKey = 'collection';
  } else if (screen === 'shop') {
    page = <SoloShop onStart={startSolo} onBack={() => setScreen('menu')} />;
    pageKey = 'shop';
  } else if (screen === 'game' && game && gameUsable) {
    page = (
      <GamePage
        game={game}
        onBack={() => {
          setGameId(null);
          setScreen('floor');
        }}
      />
    );
    pageKey = `game-${game.id}`;
  } else if (screen === 'floor' || screen === 'game') {
    page = (
      <CasinoFloor
        onOpenGame={(id) => {
          setGameId(id);
          setScreen('game');
        }}
        onLeave={goMenu}
        newGames={newGames}
      />
    );
    pageKey = 'floor';
  } else {
    page = <MainMenu onStartSolo={startSolo} onShop={() => setScreen('shop')} onCoop={() => setScreen('coop')} onDaily={() => setScreen('daily')} onCollection={() => setScreen('collection')} />;
    pageKey = 'menu';
  }

  const tokens = inCoop && !inDaily ? room.players.find((p) => p.id === remote.identity?.playerId)?.tokens ?? 0 : profile.tokens;

  return (
    <CasinoContext.Provider value={session}>
      <div className="relative min-h-screen">
        <div className="ambient" />
        <CodeRain opacity={rainOpacity(level.index) * (screen === 'game' ? 0.5 : 1)} className="!fixed inset-0 z-0" />
        <div className="relative z-10">
          <Navbar onHome={goMenu} onSettings={() => setSettingsOpen(true)} tokens={tokens} coopCode={inDaily ? undefined : room?.code} />
          {inCoop && remote.status !== 'open' && (
            <div className="bg-lose/15 py-2 text-center text-sm text-lose">Verbindung unterbrochen – verbinde neu …</div>
          )}
          <AnimatePresence mode="wait">
            <motion.main key={pageKey} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
              {page}
            </motion.main>
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {!inCoop && solo.awayNotice && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4"
              role="status"
            >
              <span className="flex items-center gap-2 rounded-2xl border border-gold/40 bg-ink/95 px-4 py-2.5 text-sm font-semibold text-gold-bright shadow-[0_14px_40px_rgb(0_0_0/0.7)]">
                <Pause size={15} /> Pausiert, während du weg warst
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {inCoop && !inDaily && <QuickChat />}
        <AnimatePresence>{inDaily && room.phase === 'summary' && <DailyResult key="daily-result" onDone={leaveDaily} />}</AnimatePresence>
        <DailyLeaveModal open={leavingDaily && inDaily && room.phase === 'playing'} ranked={!!room?.daily?.ranked} onClose={() => setLeavingDaily(false)} onLeave={leaveDaily} />

        {/* Solo result */}
        {!inCoop && (
          <LevelSummaryOverlay
            summary={showEnding ? null : solo.summary}
            primary={
              solo.summary?.won
                ? {
                    label: 'Zum Upgrade-Shop',
                    onClick: () => {
                      solo.closeSummary();
                      setGameId(null);
                      setScreen('shop');
                    },
                  }
                : {
                    label: solo.summary?.hardcoreReset ? 'Neu bei Level 1 starten' : 'Neuer Versuch',
                    onClick: () => {
                      solo.closeSummary();
                      startSolo();
                    },
                  }
            }
            secondary={{
              label: solo.summary?.won ? 'Hauptmenü' : 'Zum Shop',
              onClick: () => {
                const won = solo.summary?.won;
                solo.closeSummary();
                setGameId(null);
                setScreen(won ? 'menu' : 'shop');
              },
            }}
          />
        )}

        {/* Co-op result */}
        {inCoop && !inDaily && (
          <LevelSummaryOverlay
            summary={showEnding ? null : summary}
            primary={{
              label: room.summary?.won ? 'Gemeinsam zum Shop' : room.summary?.hardcoreReset ? 'Zum Shop · neu bei Level 1' : 'Zum Shop & neuer Versuch',
              onClick: () => {
                setGameId(null);
                remote.continueFromSummary();
              },
            }}
            players={room.players.filter((p) => p.connected).length}
            note="Tokens aus gemeinsamen Quests haben alle im Raum erhalten."
          />
        )}

        <UnlockOverlay
          game={unlockGame}
          onClose={() => unlockGame && markUnlockSeen(unlockGame.id)}
          onPlay={() => {
            if (!unlockGame) return;
            markUnlockSeen(unlockGame.id);
            const running = view.run.status === 'running';
            if (running) {
              setGameId(unlockGame.id);
              if (!inCoop) setScreen('game');
            }
          }}
        />

        <AnimatePresence>
          {showIntro && <Intro key="intro" onDone={(red) => solo.finishIntro(red)} />}
          {showEnding && <Ending key="ending" coop={inCoop} onDone={() => setEndingSeen(summary!.id)} />}
        </AnimatePresence>
        <GlitchFlash signal={`${level.index}:${view.run.glitch?.id ?? 0}:${view.run.status === 'running'}`} />

        <Tutorial place={soloInCasino && view.run.status === 'running' ? (screen === 'game' ? 'game' : 'floor') : null} />

        <QuestToasts
          toasts={inCoop ? [...coopToasts, ...solo.toasts] : solo.toasts}
          onDismiss={(id) => (typeof id === 'number' ? solo.dismissToast(id) : setCoopToasts((t) => t.filter((x) => x.id !== id)))}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onReset={() => setScreen('menu')} canReset={!inCoop && view.run.status !== 'running'} coop={inCoop} />
      </div>
    </CasinoContext.Provider>
  );
}
