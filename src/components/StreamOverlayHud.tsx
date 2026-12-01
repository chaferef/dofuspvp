import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Crown, LogOut, Maximize2, Minimize2, Sparkles, Users } from 'lucide-react';
import { CLASS_BY_ID, ELEMENT_LABELS } from '../data/classes';
import type { ArenaState, PersonalRecordNotice } from '../types/game';

interface StreamOverlayHudProps {
  arenaState: ArenaState;
  isMapFullscreen: boolean;
  onToggleMapFullscreen: () => void;
  onExitStreamMode: () => void;
}

const CONFETTI_PALETTE = ['#FACC15', '#F97316', '#38BDF8', '#34D399', '#F472B6', '#A78BFA'];

const CONFETTI_PIECES = Array.from({ length: 20 }, (_, i) => {
  const angle = -0.35 + (i / 19) * 1.95; // spray down & right from top-left Mayor Racha badge
  const dist = 58 + (i % 5) * 28;
  return {
    idx: i,
    cx: Math.round(Math.cos(angle) * dist + (i % 2 === 0 ? 18 : -6)),
    cy: Math.round(Math.sin(angle) * dist + 14),
    cr: (i % 2 === 0 ? 1 : -1) * (160 + (i % 4) * 75),
    w: 5 + (i % 3) * 2,
    h: 4 + ((i + 1) % 2) * 3,
    color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
    leftPct: 12 + ((i * 19) % 76),
    topPct: 18 + ((i * 23) % 55),
  };
});

export function StreamOverlayHud({
  arenaState,
  isMapFullscreen,
  onToggleMapFullscreen,
  onExitStreamMode,
}: StreamOverlayHudProps) {
  const { king, leaderboard, queue, lastPersonalRecord } = arenaState;
  const [activeCelebration, setActiveCelebration] = useState<PersonalRecordNotice | null>(null);
  const seenRecordIdRef = useRef<string | null>(lastPersonalRecord?.id ?? null);

  useEffect(() => {
    if (!lastPersonalRecord) return;
    if (lastPersonalRecord.id === seenRecordIdRef.current) return;
    seenRecordIdRef.current = lastPersonalRecord.id;
    setActiveCelebration(lastPersonalRecord);
    const timer = window.setTimeout(() => {
      setActiveCelebration((cur) => (cur?.id === lastPersonalRecord.id ? null : cur));
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [lastPersonalRecord]);

  // Determine whoever currently holds the highest streak (comparing leaderboard bestStreak and active king)
  const topBoardEntry =
    leaderboard.length > 0
      ? [...leaderboard].sort((a, b) => b.bestStreak - a.bestStreak || b.currentStreak - a.currentStreak || b.wins - a.wins)[0]
      : null;

  const kingBest = king ? king.streak : 0;
  const boardBest = topBoardEntry ? topBoardEntry.bestStreak : 0;

  const hasLeader = Boolean(king) || Boolean(topBoardEntry);
  const leaderName = kingBest >= boardBest && king ? king.username : (topBoardEntry?.username ?? king?.username ?? 'Vacante');
  const leaderClassId =
    kingBest >= boardBest && king ? king.classId : (topBoardEntry?.lastClassId ?? king?.classId ?? 'yopuka');
  const leaderStreak = Math.max(kingBest, boardBest);
  const leaderTitle =
    kingBest >= boardBest && king ? king.titleUnlocked : (topBoardEntry?.specialTitle ?? king?.titleUnlocked ?? null);
  const leaderClass = CLASS_BY_ID[leaderClassId];

  const topThreeQueue = queue.slice(0, 3);
  const extraQueue = Math.max(0, queue.length - 3);

  return (
    <>
      {!isMapFullscreen && (
        <>
          {/* Top-Left: Top Streak Sign (+ Confetti/Flash when someone breaks their personal streak record) */}
          <section
            aria-label="Mayor racha del stream"
            data-celebrating={activeCelebration ? 'true' : 'false'}
            className={`pointer-events-none fixed top-3 left-3 z-30 min-w-[230px] max-w-[300px] overflow-visible rounded-lg border bg-[#0D1219]/94 px-3 py-2 shadow-lg transition-colors ${
              activeCelebration ? 'obs-record-flash border-amber-300' : 'border-amber-400/60'
            }`}
          >
            {activeCelebration && (
              <div
                aria-hidden="true"
                data-testid="record-confetti-layer"
                className="pointer-events-none absolute inset-0 overflow-visible"
              >
                {CONFETTI_PIECES.map((p) => (
                  <span
                    key={`${activeCelebration.id}_${p.idx}`}
                    className="obs-confetti-piece"
                    style={
                      {
                        left: `${p.leftPct}%`,
                        top: `${p.topPct}%`,
                        width: `${p.w}px`,
                        height: `${p.h}px`,
                        backgroundColor: p.color,
                        '--cx': `${p.cx}px`,
                        '--cy': `${p.cy}px`,
                        '--cr': `${p.cr}deg`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide text-amber-300 uppercase">
              <span className="flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5 text-amber-400" />
                Mayor Racha
              </span>
              <span className="font-mono-num rounded bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200">
                {leaderStreak} {leaderStreak === 1 ? 'victoria' : 'victorias'}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 text-sm font-bold text-slate-100">
              <span className="truncate">{leaderName}</span>
              <span className="shrink-0 text-xs font-medium text-slate-300">
                {hasLeader ? leaderClass.name : 'Esperando !pvp'}
              </span>
            </div>

            {leaderTitle && (
              <div className="mt-0.5 text-[11px] font-semibold text-amber-300">✦ {leaderTitle}</div>
            )}

            {king && king.username.toLowerCase() !== leaderName.toLowerCase() && (
              <div className="font-mono-num mt-1 border-t border-slate-700/70 pt-1 text-[11px] text-slate-300">
                Rey actual: <span className="font-semibold text-amber-200">{king.username}</span> · Racha {king.streak}
                {king.fatiguePct > 0 ? ` (-${king.fatiguePct}%)` : ''}
              </div>
            )}

            {activeCelebration && (
              <div
                role="status"
                className="mt-1.5 flex items-center gap-1 rounded border border-amber-300/60 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200"
              >
                <Sparkles className="h-3 w-3 shrink-0 text-amber-300" />
                <span className="truncate">
                  ¡Récord personal de {activeCelebration.username}! ({activeCelebration.newStreak})
                </span>
              </div>
            )}
          </section>

          {/* Top-Right: First 3 Challengers in Queue */}
          <section
            aria-label="Primeros 3 en fila"
            className="pointer-events-none fixed top-3 right-3 z-30 min-w-[230px] max-w-[290px] rounded-lg border border-slate-600/75 bg-[#0D1219]/94 px-3 py-2 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide text-sky-300 uppercase">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                En Fila (1–3)
              </span>
              <span className="font-mono-num text-[11px] font-semibold text-slate-300">
                {queue.length === 0 ? 'Libre' : extraQueue > 0 ? `${queue.length} total (+${extraQueue})` : `${queue.length} en espera`}
              </span>
            </div>

            {topThreeQueue.length === 0 ? (
              <p className="mt-1 text-xs text-slate-300">Usa !pvp &lt;clase&gt; &lt;elemento&gt;</p>
            ) : (
              <ol className="mt-1.5 flex flex-col gap-1">
                {topThreeQueue.map((q, idx) => {
                  const cls = CLASS_BY_ID[q.classId];
                  const elem = ELEMENT_LABELS[q.element];
                  return (
                    <li key={q.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-100">
                        <span className="font-mono-num text-[11px] text-amber-300">{idx + 1}.</span>
                        <span className="truncate">{q.username}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-300">
                        {cls.name} · <span style={{ color: elem.color }}>{elem.label}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}

      {/* Discreet bottom-right OBS overlay controls */}
      <div className="fixed right-3 bottom-3 z-30 flex items-center gap-2">
        <button
          type="button"
          aria-pressed={isMapFullscreen}
          onClick={onToggleMapFullscreen}
          aria-label={isMapFullscreen ? 'Mostrar overlay del stream' : 'Pantalla completa solo mapa'}
          title={isMapFullscreen ? 'Restaurar Mayor Racha y Fila (Esc)' : 'Ocultar todo excepto el mapa para OBS'}
          className={`flex items-center gap-1.5 rounded-md border border-slate-600/80 bg-[#0D1219]/85 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-opacity hover:opacity-100 focus:opacity-100 cursor-pointer ${
            isMapFullscreen ? 'opacity-15' : 'opacity-45'
          }`}
        >
          {isMapFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span>{isMapFullscreen ? 'Mostrar HUD' : 'Pantalla Completa'}</span>
        </button>

        {!isMapFullscreen && (
          <button
            type="button"
            onClick={onExitStreamMode}
            aria-label="Salir del modo stream"
            title="Volver a la interfaz completa (Esc)"
            className="flex items-center gap-1.5 rounded-md border border-slate-600/80 bg-[#0D1219]/85 px-2.5 py-1.5 text-xs font-semibold text-slate-200 opacity-45 transition-opacity hover:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Salir Modo Stream</span>
          </button>
        )}
      </div>
    </>
  );
}
