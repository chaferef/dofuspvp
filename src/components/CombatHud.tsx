import { MonitorPlay, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { CLASS_BY_ID, ELEMENT_LABELS } from '../data/classes';
import type { Combatant, SimSpeed } from '../types/game';
import { getClassSpriteUrl } from '../utils/sprites';

interface CombatHudProps {
  king: Combatant | null;
  challenger: Combatant | null;
  activeTurn: 'king' | 'challenger';
  turnNumber: number;
  isPaused: boolean;
  isMuted: boolean;
  speed: SimSpeed;
  spriteTick: number;
  onTogglePause: () => void;
  onStepTurn: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onResetArena: () => void;
  onEnterStreamMode: () => void;
}

function FighterCard({
  fighter,
  isTurn,
  side,
}: {
  fighter: Combatant | null;
  isTurn: boolean;
  side: 'king' | 'challenger';
}) {
  if (!fighter) {
    return (
      <div className="flex h-20 flex-1 items-center justify-center rounded-lg border border-slate-700/60 bg-[#151C26] px-4 text-center text-xs text-slate-400">
        {side === 'king' ? 'Sin Rey en la Colina (!pvp clase elemento)' : 'Esperando Retador (!pvp clase elemento)'}
      </div>
    );
  }

  const cls = CLASS_BY_ID[fighter.classId];
  const elem = ELEMENT_LABELS[fighter.element];
  const spriteUrl = getClassSpriteUrl(fighter.classId, fighter.gender);
  const hpPct = Math.max(0, Math.min(100, (fighter.hp / fighter.maxHp) * 100));
  const shieldMax = fighter.classId === 'feca' || fighter.classId === 'zobal' ? 1600 : 1000;
  const shieldPct = Math.min(100, (fighter.shield / shieldMax) * 100);
  const avgRes = Math.round(
    (fighter.resistances.fuego +
      fighter.resistances.agua +
      fighter.resistances.tierra +
      fighter.resistances.aire) /
      4,
  );

  const statusTags: { label: string; tone: string }[] = [];
  if (fighter.invisibleTurns > 0) statusTags.push({ label: 'Invisible', tone: 'bg-purple-500/25 text-purple-200' });
  if (fighter.invulnMeleeTurns > 0) statusTags.push({ label: 'Invuln CaC', tone: 'bg-amber-500/25 text-amber-200' });
  if (fighter.invulnRangedTurns > 0) statusTags.push({ label: 'Invuln Dist', tone: 'bg-sky-500/25 text-sky-200' });
  if (fighter.nextApPenalty > 0) statusTags.push({ label: `-${fighter.nextApPenalty} PA próx.`, tone: 'bg-rose-500/25 text-rose-200' });
  if (fighter.nextMpPenalty > 0) statusTags.push({ label: `-${fighter.nextMpPenalty} PM próx.`, tone: 'bg-rose-500/25 text-rose-200' });
  if (fighter.rangePenalty > 0) statusTags.push({ label: `-${fighter.rangePenalty} Alc`, tone: 'bg-orange-500/25 text-orange-200' });
  if (fighter.erosionPct > 0) statusTags.push({ label: `Erosión ${fighter.erosionPct}%`, tone: 'bg-rose-500/20 text-rose-300' });

  return (
    <div
      className={`flex flex-1 items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${
        isTurn
          ? side === 'king'
            ? 'border-amber-400/70 bg-[#1A222E]'
            : 'border-sky-400/70 bg-[#1A222E]'
          : 'border-slate-700/60 bg-[#151C26]'
      }`}
    >
      {/* Portrait thumbnail */}
      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-700 bg-[#0D1218]">
        {spriteUrl ? (
          <img
            src={spriteUrl}
            alt={`${cls.name} ${fighter.gender === 'male' ? 'Masculino' : 'Femenino'}`}
            referrerPolicy="no-referrer"
            className={`h-13 w-13 object-contain transition-opacity ${fighter.invisibleTurns > 0 ? 'opacity-40' : ''}`}
          />
        ) : (
          <span className="text-xs font-bold text-slate-300">{cls.name.slice(0, 3)}</span>
        )}
      </div>

      {/* Info & Vitality */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-100">
            <span className="truncate">{fighter.username}</span>
            {side === 'king' && (
              <span className="font-mono-num shrink-0 text-xs font-bold text-amber-400">
                · Racha {fighter.streak}
                {fighter.fatiguePct > 0 && (
                  <span
                    title={`Factor de fatiga tras >5 victorias seguidas: -${fighter.fatiguePct}% Daño y Curas`}
                    className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                  >
                    Fatiga -{fighter.fatiguePct}% Daño/Curas
                  </span>
                )}
              </span>
            )}
          </div>
          <span className="font-mono-num shrink-0 text-xs text-slate-300">
            {fighter.hp}/{fighter.maxHp} PV
          </span>
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">
            {side === 'king' ? 'Rey' : 'Retador'} · {cls.name} ({fighter.gender === 'male' ? '♂' : '♀'}) ·{' '}
            <span style={{ color: elem.color }}>{elem.label}</span> · Res {avgRes}%
          </span>
          <span
            className="font-mono-num shrink-0 text-[11px] text-slate-300"
            title={`Esquiva PA: ${fighter.apParry} · Esquiva PM: ${fighter.mpParry}`}
          >
            {fighter.ap} PA · {fighter.mp} PM
          </span>
        </div>

        {/* Vitality + Shield Bar */}
        <div className="mt-1.5 flex flex-col gap-0.5">
          <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-800">
            <div
              className={`h-full transition-all duration-200 ${side === 'king' ? 'bg-amber-500' : 'bg-rose-500'}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          {fighter.shield > 0 && (
            <div className="flex items-center gap-2">
              <div className="h-1 flex-1 overflow-hidden rounded-sm bg-slate-800">
                <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${shieldPct}%` }} />
              </div>
              <span className="font-mono-num text-[10px] text-sky-300">+{fighter.shield} Escudo</span>
            </div>
          )}
          {statusTags.length > 0 && (
            <div className="mt-0.5 flex flex-wrap gap-1">
              {statusTags.map((st) => (
                <span key={st.label} className={`rounded px-1 py-0.5 text-[10px] font-semibold ${st.tone}`}>
                  {st.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CombatHud({
  king,
  challenger,
  activeTurn,
  turnNumber,
  isPaused,
  isMuted,
  speed,
  spriteTick,
  onTogglePause,
  onStepTurn,
  onCycleSpeed,
  onToggleMute,
  onResetArena,
  onEnterStreamMode,
}: CombatHudProps) {
  void spriteTick;

  return (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-stretch">
      <FighterCard fighter={king} isTurn={activeTurn === 'king'} side="king" />

      {/* Center Simulation Controls */}
      <div className="flex shrink-0 flex-col items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-[#151C26] px-3 py-2 sm:flex-row lg:flex-col lg:justify-center">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          {!king || !challenger ? (
            <>
              <span className="font-mono-num font-bold text-amber-300">Arena Lista</span>
              <span aria-hidden="true">·</span>
              <span>Esperando !pvp</span>
            </>
          ) : (
            <>
              <span className="font-mono-num font-bold text-amber-300">Turno {turnNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{isPaused ? 'Pausado' : activeTurn === 'king' ? 'Juega Rey' : 'Juega Retador'}</span>
              {turnNumber >= 12 && (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                  Erosión
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label={isPaused ? 'Reanudar combate' : 'Pausar combate'}
            title={isPaused ? 'Reanudar (P)' : 'Pausar (P)'}
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-600 bg-[#1E2734] px-2.5 text-xs font-medium text-slate-100 transition-colors hover:border-amber-400/70 hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{isPaused ? 'Reanudar' : 'Pausar'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStepTurn();
            }}
            aria-label="Avanzar un turno"
            title="Avanzar un turno"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 bg-[#1E2734] text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200 cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleSpeed();
            }}
            aria-label={`Velocidad ${speed}x`}
            title="Cambiar velocidad"
            className="font-mono-num flex h-8 items-center justify-center rounded-md border border-slate-600 bg-[#1E2734] px-2 text-xs font-bold text-amber-300 transition-colors hover:border-amber-400/70 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Activar sonido' : 'Silenciar sonido'}
            title="Silenciar / Activar audio (M)"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 bg-[#1E2734] text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200 cursor-pointer"
          >
            {isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetArena();
            }}
            aria-label="Reiniciar arena"
            title="Reiniciar arena"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-600 bg-[#1E2734] text-slate-200 transition-colors hover:border-rose-400/70 hover:text-rose-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onEnterStreamMode();
            }}
            aria-label="Activar modo stream OBS"
            title="Solo mapa + mayor racha + fila (OBS)"
            className="flex h-8 items-center gap-1 rounded-md border border-purple-500/60 bg-purple-500/15 px-2 text-xs font-semibold text-purple-200 transition-colors hover:border-purple-400 hover:bg-purple-500/25 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MonitorPlay className="h-3.5 w-3.5" />
            <span>OBS</span>
          </button>
        </div>
      </div>

      <FighterCard fighter={challenger} isTurn={activeTurn === 'challenger'} side="challenger" />
    </div>
  );
}
