import { useCallback, useEffect, useRef, useState } from 'react';
import { ArenaCanvas } from './components/ArenaCanvas';
import { CombatHud } from './components/CombatHud';
import { StreamOverlayHud } from './components/StreamOverlayHud';
import { StreamSetupModal } from './components/StreamSetupModal';
import { StreamSidebar } from './components/StreamSidebar';
import { TitleOverlay } from './components/TitleOverlay';
import { createInitialArenaState, enqueueOrSeatFighter, executeCombatTurn, removeQueuedFighter } from './engine/combat';
import {
  buildWelcomeBotMessage,
  getAvailableClassNames,
  parsePvpCommand,
  validateJoinRequest,
} from './engine/commands';
import type { ArenaState, ArenaThemeId, ClassId, CombatEvent, ElementType, SimSpeed, WeatherId } from './types/game';
import { soundEngine } from './utils/audio';
import { getObsPreset } from './utils/assetUrl';
import { preloadAllSprites } from './utils/sprites';
import { TwitchChatBridge, normalizeTwitchChannel, type TwitchConnectionStatus } from './utils/twitchIrc';

const WEATHER_PREF_KEY = 'colina_weather_enabled';
const AUTO_HIDE_SIDEBAR_KEY = 'colina_auto_hide_sidebar';

function loadBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function saveBoolPref(key: string, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

type ShellMode = 'title' | 'playing';

export default function App() {
  const [shellMode, setShellMode] = useState<ShellMode>(() => {
    if (typeof window !== 'undefined') {
      const preset = getObsPreset();
      const params = new URLSearchParams(window.location.search);
      if (
        preset.obs ||
        params.get('autostart') === '1' ||
        params.get('obs') === '1' ||
        params.get('stream') === '1'
      ) {
        return 'playing';
      }
    }
    return 'title';
  });

  const [streamMode, setStreamMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const preset = getObsPreset();
      const params = new URLSearchParams(window.location.search);
      return Boolean(preset.obs) || params.get('obs') === '1' || params.get('stream') === '1';
    }
    return false;
  });

  const [isMapFullscreen, setIsMapFullscreen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const preset = getObsPreset();
      const params = new URLSearchParams(window.location.search);
      return Boolean(preset.map) || params.get('map') === '1' || params.get('clean') === '1';
    }
    return false;
  });

  const [showStreamSetup, setShowStreamSetup] = useState(false);
  const [autoHideSidebar, setAutoHideSidebar] = useState<boolean>(() => loadBoolPref(AUTO_HIDE_SIDEBAR_KEY, false));
  const [isCursorInsideApp, setIsCursorInsideApp] = useState<boolean>(true);
  const [twitchChannel, setTwitchChannel] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const preset = getObsPreset();
      const params = new URLSearchParams(window.location.search);
      return normalizeTwitchChannel(params.get('channel') ?? preset.channel ?? '');
    }
    return '';
  });
  const [twitchStatus, setTwitchStatus] = useState<TwitchConnectionStatus>('disconnected');
  const [twitchError, setTwitchError] = useState<string | null>(null);

  const [arenaState, setArenaState] = useState<ArenaState>(() =>
    createInitialArenaState({ weatherEnabled: loadBoolPref(WEATHER_PREF_KEY, true) }),
  );
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [pendingEvents, setPendingEvents] = useState<CombatEvent[]>([]);
  const [spriteTick, setSpriteTick] = useState(0);

  const twitchBridgeRef = useRef<TwitchChatBridge | null>(null);
  const handleSubmitCommandRef = useRef<(username: string, rawCommand: string) => void>(() => {});

  // Sync document.body.dataset.state & transparent OBS class
  useEffect(() => {
    if (shellMode === 'title') {
      document.body.dataset.state = 'title';
    } else if (streamMode) {
      document.body.dataset.state = 'stream';
    } else if (isPaused) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }

    const activeOverlay = shellMode === 'playing' && streamMode;
    document.body.classList.toggle('stream-overlay', activeOverlay);
    document.documentElement.classList.toggle('stream-overlay-root', activeOverlay);
  }, [shellMode, isPaused, streamMode]);

  // Preload & extract male/female sprites from all 19 attached PNGs
  useEffect(() => {
    preloadAllSprites(() => {
      setSpriteTick((t) => t + 1);
    });
  }, []);

  const playEventsAudio = useCallback((events: CombatEvent[]) => {
    for (const ev of events) {
      if (ev.type === 'move') soundEngine.playStep();
      else if (ev.type === 'turn_start') soundEngine.playTurnStart();
      else if (ev.type === 'damage') soundEngine.playSpell(ev.element ?? 'tierra', ev.isCrit);
      else if (ev.type === 'heal') soundEngine.playHeal();
      else if (ev.type === 'shield' || ev.type === 'king_aura') soundEngine.playShield();
      else if (ev.type === 'entity_spawn') soundEngine.playSpawn();
      else if (ev.type === 'ko') soundEngine.playKo();
      else if (ev.type === 'streak_reward') soundEngine.playStreakTenFanfare();
    }
  }, []);

  const stepOneTurn = useCallback(() => {
    setArenaState((prev) => {
      if (prev.phase !== 'fighting') return prev;
      const { nextState, events } = executeCombatTurn(prev);
      if (events.length > 0) {
        setPendingEvents((cur) => [...cur, ...events]);
        playEventsAudio(events);
      }
      return nextState;
    });
  }, [playEventsAudio]);

  // Turn simulation loop
  useEffect(() => {
    if (shellMode !== 'playing' || isPaused) return;
    const intervalMs = speed === 4 ? 360 : speed === 2 ? 720 : 1400;
    const id = window.setInterval(() => {
      stepOneTurn();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [shellMode, isPaused, speed, stepOneTurn]);

  // Clear expired victory/streak banners
  useEffect(() => {
    if (!arenaState.recentBanner) return;
    const remaining = Math.max(200, arenaState.recentBanner.expiresAt - Date.now());
    const t = window.setTimeout(() => {
      setArenaState((prev) => ({ ...prev, recentBanner: null }));
    }, remaining);
    return () => window.clearTimeout(t);
  }, [arenaState.recentBanner]);

  const handleStart = useCallback(() => {
    soundEngine.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setArenaState((prev) => {
      const lastMsg = prev.chat[prev.chat.length - 1];
      if (lastMsg && lastMsg.author === 'Bot Colina') return prev;
      return {
        ...prev,
        chat: [...prev.chat.slice(-55), buildWelcomeBotMessage(prev)],
      };
    });
    setShellMode('playing');
  }, []);

  const handleTogglePause = useCallback(() => {
    soundEngine.unlock();
    setIsPaused((p) => !p);
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((m) => {
      const next = !m;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleCycleSpeed = useCallback(() => {
    setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1));
  }, []);

  const handleResetArena = useCallback(() => {
    soundEngine.unlock();
    setArenaState((prev) => createInitialArenaState({ weatherEnabled: prev.weatherEnabled }));
    setPendingEvents([]);
    setIsPaused(false);
  }, []);

  const processJoin = useCallback((username: string, classId: ClassId, element: ElementType, rawChatLine: string) => {
    soundEngine.unlock();
    setArenaState((prev) => {
      const withChat = {
        ...prev,
        chat: [
          ...prev.chat.slice(-55),
          {
            id: `v_${Date.now()}_${Math.random()}`,
            author: username,
            text: rawChatLine,
            kind: 'viewer' as const,
            timestamp: Date.now(),
          },
        ],
      };

      const validation = validateJoinRequest(withChat, username, classId, element);
      if (!validation.allowed || !validation.fighter) {
        return {
          ...withChat,
          chat: [
            ...withChat.chat.slice(-55),
            {
              id: `err_${Date.now()}_${Math.random()}`,
              author: 'Árbitro Colina',
              text: `⛔ ${validation.reason}`,
              kind: 'bot' as const,
              timestamp: Date.now(),
            },
          ],
        };
      }

      soundEngine.playJoin();
      return enqueueOrSeatFighter(withChat, validation.fighter);
    });
  }, []);

  const handleSubmitCommand = useCallback(
    (username: string, rawCommand: string) => {
      soundEngine.unlock();
      const cleanUser = username.trim() || 'Espectador';
      const parsed = parsePvpCommand(rawCommand);
      if (!parsed.ok) {
        setArenaState((prev) => {
          const avail = getAvailableClassNames(prev);
          const availHint =
            avail.length > 0 ? ` Clases disponibles (${avail.length}): ${avail.join(', ')}.` : '';
          return {
            ...prev,
            chat: [
              ...prev.chat.slice(-55),
              {
                id: `v_${Date.now()}_${Math.random()}`,
                author: cleanUser,
                text: rawCommand,
                kind: 'viewer',
                timestamp: Date.now(),
              },
              {
                id: `bot_${Date.now()}_${Math.random()}`,
                author: 'Bot Colina',
                text: `⚠️ ${parsed.reason}${availHint}`,
                kind: 'bot',
                timestamp: Date.now(),
              },
            ],
          };
        });
        return;
      }

      processJoin(cleanUser, parsed.classId, parsed.element, rawCommand);
    },
    [processJoin],
  );
  handleSubmitCommandRef.current = handleSubmitCommand;

  // Initialize Twitch IRC WebSocket bridge (and auto-connect if ?channel=... is present)
  useEffect(() => {
    const bridge = new TwitchChatBridge({
      onStatusChange: (status, detail) => {
        setTwitchStatus(status);
        if (status === 'error') {
          setTwitchError(detail ?? 'Error de conexión.');
        } else {
          setTwitchError(null);
          if (detail) setTwitchChannel(detail);
        }
      },
      onPvpMessage: (username, message) => {
        handleSubmitCommandRef.current(username, message);
      },
    });
    twitchBridgeRef.current = bridge;

    if (twitchChannel) {
      bridge.connect(twitchChannel);
    }

    return () => {
      bridge.disconnect(false);
      twitchBridgeRef.current = null;
    };
    // Only run once on mount for ?channel= auto-connect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnectTwitch = useCallback((channel: string) => {
    const clean = normalizeTwitchChannel(channel);
    setTwitchChannel(clean);
    twitchBridgeRef.current?.connect(clean);
  }, []);

  const handleDisconnectTwitch = useCallback(() => {
    twitchBridgeRef.current?.disconnect(true);
  }, []);

  const handleManualJoin = useCallback(
    (username: string, classId: ClassId, element: ElementType) => {
      const cmdText = `!pvp ${classId} ${element}`;
      processJoin(username.trim() || 'Participante', classId, element, cmdText);
    },
    [processJoin],
  );

  const handleRemoveFromQueue = useCallback((fighterId: string) => {
    setArenaState((prev) => removeQueuedFighter(prev, fighterId));
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, P pause, M mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (shellMode === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === 'Escape' && streamMode) {
        e.preventDefault();
        if (isMapFullscreen) {
          setIsMapFullscreen(false);
        } else {
          setStreamMode(false);
        }
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shellMode, streamMode, isMapFullscreen, handleStart, handleTogglePause, handleToggleMute]);

  const consumeEvents = useCallback(() => {
    setPendingEvents([]);
  }, []);

  const handleSelectTheme = useCallback((themeId: ArenaThemeId) => {
    soundEngine.unlock();
    setArenaState((prev) => ({
      ...prev,
      arenaThemeId: themeId,
    }));
  }, []);

  const handleSelectWeather = useCallback((weatherId: WeatherId) => {
    soundEngine.unlock();
    setArenaState((prev) => ({
      ...prev,
      weatherId,
    }));
  }, []);

  const handleToggleWeatherEnabled = useCallback(() => {
    soundEngine.unlock();
    setArenaState((prev) => {
      const nextEnabled = !prev.weatherEnabled;
      saveBoolPref(WEATHER_PREF_KEY, nextEnabled);
      return {
        ...prev,
        weatherEnabled: nextEnabled,
      };
    });
  }, []);

  const handleToggleAutoHideSidebar = useCallback(() => {
    setAutoHideSidebar((prev) => {
      const next = !prev;
      saveBoolPref(AUTO_HIDE_SIDEBAR_KEY, next);
      return next;
    });
  }, []);

  const isStreamOverlay = shellMode === 'playing' && streamMode;
  const hideSidebarForObs = shellMode === 'playing' && !streamMode && autoHideSidebar && !isCursorInsideApp && !showStreamSetup;

  return (
    <main
      data-sidebar-hidden={hideSidebarForObs ? 'true' : 'false'}
      onMouseEnter={() => setIsCursorInsideApp(true)}
      onMouseLeave={() => setIsCursorInsideApp(false)}
      className={`relative flex w-full flex-col text-[#F1ECE1] ${
        isStreamOverlay
          ? 'h-screen w-screen overflow-hidden bg-transparent p-0'
          : 'min-h-screen overflow-x-hidden bg-[#0E1319] p-2.5 sm:p-3 lg:h-screen lg:overflow-hidden'
      }`}
    >
      {shellMode === 'title' && <TitleOverlay onStart={handleStart} />}

      {/* Compact Top Combat HUD (hidden in Stream/OBS Mode) */}
      {shellMode === 'playing' && !streamMode && (
        <header className="mb-3 shrink-0">
          <CombatHud
            king={arenaState.king}
            challenger={arenaState.challenger}
            activeTurn={arenaState.activeTurn}
            turnNumber={arenaState.turnNumber}
            isPaused={isPaused}
            isMuted={isMuted}
            speed={speed}
            spriteTick={spriteTick}
            onTogglePause={handleTogglePause}
            onStepTurn={() => {
              soundEngine.unlock();
              stepOneTurn();
            }}
            onCycleSpeed={handleCycleSpeed}
            onToggleMute={handleToggleMute}
            onResetArena={handleResetArena}
            onEnterStreamMode={() => setStreamMode(true)}
          />
        </header>
      )}

      {/* Main Split: Isometric Tactical Arena (Full-screen in OBS/Auto-Hide Mode, Left ~68% in Simulator) */}
      <section
        className={`grid min-h-0 flex-1 grid-cols-1 gap-3 ${
          shellMode === 'playing' && !streamMode && !hideSidebarForObs ? 'lg:grid-cols-12' : ''
        }`}
      >
        <div
          className={`relative ${
            isStreamOverlay || hideSidebarForObs || shellMode === 'title'
              ? 'min-h-[340px] flex-1'
              : 'h-[380px] sm:h-[460px] lg:h-auto lg:min-h-[340px] lg:col-span-8'
          }`}
        >
          <ArenaCanvas
            arenaState={arenaState}
            pendingEvents={pendingEvents}
            onEventsConsumed={consumeEvents}
            isPaused={isPaused || shellMode === 'title'}
            spriteTick={spriteTick}
            streamMode={isStreamOverlay}
            onSelectTheme={shellMode === 'playing' && !streamMode ? handleSelectTheme : undefined}
            onSelectWeather={shellMode === 'playing' && !streamMode ? handleSelectWeather : undefined}
            onToggleWeatherEnabled={shellMode === 'playing' && !streamMode ? handleToggleWeatherEnabled : undefined}
          />

          {/* Non-blocking Stream Event Banner (hidden when map-only fullscreen is enabled) */}
          {!(isStreamOverlay && isMapFullscreen) && arenaState.recentBanner && (
            <div
              role="status"
              className={`pointer-events-none absolute ${
                isStreamOverlay ? 'top-3' : 'bottom-9'
              } left-1/2 z-20 -translate-x-1/2 rounded-lg border px-4 py-2 text-center shadow-lg ${
                arenaState.recentBanner.kind === 'streak10'
                  ? 'border-amber-300 bg-[#291D06]/95 text-amber-100'
                  : 'border-slate-500/70 bg-[#121821]/95 text-slate-100'
              }`}
            >
              <div className="font-display text-sm font-bold tracking-wide">{arenaState.recentBanner.title}</div>
              <div className="text-xs text-amber-300">{arenaState.recentBanner.subtitle}</div>
            </div>
          )}

          {/* Paused indicator overlay (hidden in Stream/OBS Mode) */}
          {isPaused && shellMode === 'playing' && !streamMode && (
            <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-md border border-amber-400/60 bg-[#121821]/95 px-3 py-1 text-xs font-semibold text-amber-300">
              Simulación en Pausa
            </div>
          )}
        </div>

        {shellMode === 'playing' && !streamMode && !hideSidebarForObs && (
          <div className="h-[540px] min-h-0 lg:col-span-4 lg:h-auto">
            <StreamSidebar
              arenaState={arenaState}
              spriteTick={spriteTick}
              twitchStatus={twitchStatus}
              twitchChannel={twitchChannel}
              onManualJoin={handleManualJoin}
              onRemoveFromQueue={handleRemoveFromQueue}
              onOpenStreamSetup={() => setShowStreamSetup(true)}
              onEnterStreamMode={() => setStreamMode(true)}
            />
          </div>
        )}
      </section>

      {/* OBS Stream Overlay HUD: Top Streak Leader + Top 3 in Queue + Map-Only Fullscreen Toggle */}
      {isStreamOverlay && (
        <StreamOverlayHud
          arenaState={arenaState}
          isMapFullscreen={isMapFullscreen}
          onToggleMapFullscreen={() => setIsMapFullscreen((v) => !v)}
          onExitStreamMode={() => {
            setIsMapFullscreen(false);
            setStreamMode(false);
          }}
        />
      )}

      {/* Twitch IRC & OBS Setup Modal */}
      <StreamSetupModal
        isOpen={showStreamSetup}
        twitchChannel={twitchChannel}
        twitchStatus={twitchStatus}
        twitchError={twitchError}
        autoHideSidebar={autoHideSidebar}
        onClose={() => setShowStreamSetup(false)}
        onConnectTwitch={handleConnectTwitch}
        onDisconnectTwitch={handleDisconnectTwitch}
        onToggleAutoHideSidebar={handleToggleAutoHideSidebar}
        onEnterStreamMode={() => setStreamMode(true)}
      />
    </main>
  );
}
