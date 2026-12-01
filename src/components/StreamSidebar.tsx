import { useMemo, useState } from 'react';
import { Award, Crown, Flame, Lock, MonitorPlay, RefreshCw, Shield, Swords, Tv, UserPlus, Users, X } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CLASS_BY_ID, DOFUS_CLASSES, ELEMENT_LABELS, STREAK_REWARD_THRESHOLD } from '../data/classes';
import { getLockedClassReasons } from '../engine/commands';
import type { ArenaState, ClassId, ElementType, SpellDef, SpellVariantPair } from '../types/game';
import { fetchBreedSpellPairsFromDofusDb } from '../utils/dofusdbSync';
import { getClassSpriteUrl } from '../utils/sprites';
import type { TwitchConnectionStatus } from '../utils/twitchIrc';

interface StreamSidebarProps {
  arenaState: ArenaState;
  spriteTick: number;
  twitchStatus: TwitchConnectionStatus;
  twitchChannel: string;
  onManualJoin: (username: string, classId: ClassId, element: ElementType) => void;
  onRemoveFromQueue: (fighterId: string) => void;
  onOpenStreamSetup: () => void;
  onEnterStreamMode: () => void;
}

type SidebarTab = 'list' | 'spells' | 'leaderboard' | 'classes';

export function StreamSidebar({
  arenaState,
  spriteTick,
  twitchStatus,
  twitchChannel,
  onManualJoin,
  onRemoveFromQueue,
  onOpenStreamSetup,
  onEnterStreamMode,
}: StreamSidebarProps) {
  void spriteTick;
  const [activeTab, setActiveTab] = useState<SidebarTab>('list');
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [customUser, setCustomUser] = useState('');
  const [customClass, setCustomClass] = useState<ClassId>('yopuka');
  const [customElement, setCustomElement] = useState<ElementType>('multi');
  const [inspectedClass, setInspectedClass] = useState<ClassId>('yopuka');
  const [livePairsByClass, setLivePairsByClass] = useState<Partial<Record<ClassId, SpellVariantPair[]>>>({});
  const [syncingDofusDb, setSyncingDofusDb] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const handleSyncDofusDbClass = async (classId: ClassId) => {
    const cls = CLASS_BY_ID[classId];
    if (!cls.dofusDbBreedId || syncingDofusDb) return;
    setSyncingDofusDb(true);
    setSyncNotice(null);
    try {
      const pairs = await fetchBreedSpellPairsFromDofusDb(cls.dofusDbBreedId, classId);
      if (pairs.length > 0) {
        cls.spellPairs = pairs;
        setLivePairsByClass((prev) => ({ ...prev, [classId]: pairs }));
        setSyncNotice(`Sincronizados ${pairs.length} pares desde DofusDB`);
      }
    } catch {
      setSyncNotice('Sin conexión con DofusDB; usando catálogo local');
    } finally {
      setSyncingDofusDb(false);
    }
  };

  const lockedMap = getLockedClassReasons(arenaState);
  const availableCount = DOFUS_CLASSES.length - lockedMap.size;
  const latestNotice = arenaState.chat.length > 0 ? arenaState.chat[arenaState.chat.length - 1] : null;

  // Aggregate win distribution by class over the last 50 matches for Recharts PieChart
  const classWinChartData = useMemo(() => {
    const recent = arenaState.recentMatches.slice(-50);
    const counts = new Map<ClassId, number>();
    for (const m of recent) {
      counts.set(m.winnerClassId, (counts.get(m.winnerClassId) ?? 0) + 1);
    }
    const total = recent.length || 1;
    return Array.from(counts.entries())
      .map(([classId, wins]) => {
        const cls = CLASS_BY_ID[classId];
        return {
          classId,
          name: cls.name,
          wins,
          pct: Math.round((wins / total) * 100),
          color: cls.accentColor,
        };
      })
      .sort((a, b) => b.wins - a.wins);
  }, [arenaState.recentMatches]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUser.trim();
    if (!trimmed) return;
    onManualJoin(trimmed, customClass, customElement);
    setCustomUser('');
  };

  return (
    <aside className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-700/60 bg-[#131922]">
      {/* 4 Single-Line Segmented Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-700/60 bg-[#0F141C] p-1.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'list'}
          onClick={() => setActiveTab('list')}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-2 sm:text-xs ${
            activeTab === 'list' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Lista ({arenaState.queue.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'spells'}
          onClick={() => setActiveTab('spells')}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-2 sm:text-xs ${
            activeTab === 'spells'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          <span>Hechizos</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'leaderboard'}
          onClick={() => setActiveTab('leaderboard')}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-2 sm:text-xs ${
            activeTab === 'leaderboard'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>Ranking</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'classes'}
          onClick={() => setActiveTab('classes')}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-2 sm:text-xs ${
            activeTab === 'classes'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          <span>Clases ({availableCount})</span>
        </button>
      </div>

      {/* TAB 1: LIVE STREAM PARTICIPANTS LIST */}
      {activeTab === 'list' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Stream Controls (Twitch IRC, OBS Mode, Optional Manual Entry) */}
          <div className="flex flex-col gap-2 border-b border-slate-700/60 bg-[#161E29] p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenStreamSetup}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  twitchStatus === 'connected'
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                    : 'border-purple-500/70 bg-purple-600/20 text-purple-100 hover:bg-purple-600/35'
                }`}
              >
                <Tv className="h-3.5 w-3.5" />
                <span>
                  {twitchStatus === 'connected' ? `Twitch: #${twitchChannel}` : 'Conectar Twitch'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEnterStreamMode}
                className="flex items-center justify-center gap-1.5 rounded-md border border-slate-600 bg-[#1E2734] px-2.5 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400/70 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MonitorPlay className="h-3.5 w-3.5" />
                <span>Modo Stream</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualAdd((v) => !v)}
                aria-expanded={showManualAdd}
                className={`flex items-center justify-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showManualAdd
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-600 bg-[#1E2734] text-slate-200 hover:border-slate-500'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </div>

            {showManualAdd && (
              <form onSubmit={handleCustomSubmit} className="grid grid-cols-2 gap-2 pt-1">
                <input
                  type="text"
                  value={customUser}
                  onChange={(e) => setCustomUser(e.target.value)}
                  aria-label="Nombre del participante"
                  placeholder="Nombre del viewer"
                  className="col-span-2 rounded-md border border-slate-600 bg-[#0D1218] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                />
                <select
                  value={customClass}
                  onChange={(e) => setCustomClass(e.target.value as ClassId)}
                  aria-label="Seleccionar clase Dofus"
                  className="rounded-md border border-slate-600 bg-[#0D1218] px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                >
                  {DOFUS_CLASSES.map((c) => {
                    const lock = lockedMap.get(c.id);
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} {lock ? '(Ocupada)' : ''}
                      </option>
                    );
                  })}
                </select>
                <select
                  value={customElement}
                  onChange={(e) => setCustomElement(e.target.value as ElementType)}
                  aria-label="Seleccionar elemento"
                  className="rounded-md border border-slate-600 bg-[#0D1218] px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                >
                  {(['multi', 'fuego', 'agua', 'tierra', 'aire'] as ElementType[]).map((el) => (
                    <option key={el} value={el}>
                      {ELEMENT_LABELS[el].label} ({ELEMENT_LABELS[el].stat})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="col-span-2 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
                >
                  Agregar a la Lista
                </button>
              </form>
            )}
          </div>

          {/* Active Combatants Summary (King vs Challenger) */}
          <div className="border-b border-slate-700/60 bg-[#10161E] px-3 py-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <span>En Arena Ahora</span>
              <span className="font-mono-num text-amber-300">
                {arenaState.phase === 'fighting' ? `Turno ${arenaState.turnNumber}` : 'Esperando'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {[
                { label: 'Rey', fighter: arenaState.king, icon: <Crown className="h-3 w-3 text-amber-400" /> },
                { label: 'Retador', fighter: arenaState.challenger, icon: <Swords className="h-3 w-3 text-sky-400" /> },
              ].map(({ label, fighter, icon }) => {
                if (!fighter) {
                  return (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-md border border-dashed border-slate-700/80 bg-[#0D1219] px-2.5 py-1.5 text-xs text-slate-400"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        {icon}
                        <span>{label}</span>
                      </span>
                      <span className="text-[11px] text-slate-500">Vacante (!pvp clase elemento)</span>
                    </div>
                  );
                }
                const cls = CLASS_BY_ID[fighter.classId];
                const elem = ELEMENT_LABELS[fighter.element];
                const thumb = getClassSpriteUrl(fighter.classId, fighter.gender);
                return (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-700/70 bg-[#151D28] px-2 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded bg-[#0C1016]">
                        {thumb ? (
                          <img src={thumb} alt={cls.name} referrerPolicy="no-referrer" className="h-7 w-7 object-contain" />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-300">{cls.name.slice(0, 2)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate font-semibold text-slate-100">
                          {icon}
                          <span className="truncate">{fighter.username}</span>
                          {label === 'Rey' && fighter.streak > 0 && (
                            <span className="font-mono-num shrink-0 rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">
                              Racha {fighter.streak}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {cls.name} ({fighter.gender === 'male' ? '♂' : '♀'})
                        </div>
                      </div>
                    </div>
                    <span
                      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ color: elem.color, backgroundColor: `${elem.color}18` }}
                    >
                      {elem.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Growing Queue List */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-200">Lista de Espera</span>
              <span className="font-mono-num rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                {arenaState.queue.length} {arenaState.queue.length === 1 ? 'participante' : 'participantes'}
              </span>
            </div>

            <div
              data-testid="participant-queue-list"
              className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3"
            >
              {arenaState.queue.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/70 bg-[#0F141C] px-4 py-6 text-center">
                  <Users className="mb-2 h-6 w-6 text-slate-500" />
                  <p className="text-xs font-semibold text-slate-200">La lista está esperando participantes</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    Conforme los chicos escriban{' '}
                    <code className="font-mono-num text-amber-300">!pvp &lt;clase&gt; &lt;elemento&gt;</code> en el chat del stream, irán apareciendo aquí en orden.
                  </p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Ej: <span className="font-mono-num text-slate-300">!pvp yopuka multi</span> ·{' '}
                    <span className="font-mono-num text-slate-300">!pvp sram fuego</span>
                  </p>
                </div>
              ) : (
                <ol className="flex flex-col gap-1.5">
                  {arenaState.queue.map((q, idx) => {
                    const cls = CLASS_BY_ID[q.classId];
                    const el = ELEMENT_LABELS[q.element];
                    const thumb = getClassSpriteUrl(q.classId, q.gender);
                    return (
                      <li
                        key={q.id}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-[#171F2B] px-2.5 py-2 text-xs transition-colors hover:border-slate-500/80"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono-num w-5 shrink-0 text-[11px] font-bold text-amber-300">
                            #{idx + 1}
                          </span>
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded bg-[#0E1319]">
                            {thumb ? (
                              <img src={thumb} alt={cls.name} referrerPolicy="no-referrer" className="h-7 w-7 object-contain" />
                            ) : (
                              <span className="text-[10px] font-bold text-slate-300">{cls.name.slice(0, 2)}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-100">{q.username}</div>
                            <div className="text-[11px] text-slate-400">
                              {cls.name} ({q.gender === 'male' ? '♂' : '♀'})
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ color: el.color, backgroundColor: `${el.color}18` }}
                          >
                            {el.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveFromQueue(q.id)}
                            aria-label={`Quitar a ${q.username} de la lista`}
                            title={`Quitar a ${q.username}`}
                            className="rounded p-1 text-slate-500 transition-colors hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>

          {/* Discreet 1-line referee feedback / command status */}
          <div className="border-t border-slate-700/60 bg-[#0F141C] px-3 py-2 text-[11px] text-slate-400">
            {latestNotice ? (
              <p className="line-clamp-2 leading-snug" title={latestNotice.text}>
                <span className="font-semibold text-amber-300">{latestNotice.author}:</span>{' '}
                <span className="text-slate-300">{latestNotice.text}</span>
              </p>
            ) : (
              <p>
                Comando del chat: <span className="font-mono-num text-amber-300">!pvp &lt;clase&gt; &lt;elemento&gt;</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE SPELL & DAMAGE LOG */}
      {activeTab === 'spells' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3" data-testid="spell-history-panel">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Historial de Hechizos y Daños</span>
            <span className="font-mono-num">{arenaState.spellHistory.length} registros</span>
          </div>

          {arenaState.spellHistory.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Los hechizos lanzados aparecerán aquí en tiempo real durante el combate.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-700/80 text-[11px] text-slate-400">
                    <th className="py-1.5 pr-2 font-medium">Turno</th>
                    <th className="py-1.5 pr-2 font-medium">Lanzador</th>
                    <th className="py-1.5 pr-2 font-medium">Hechizo</th>
                    <th className="py-1.5 text-right font-medium">Efecto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {[...arenaState.spellHistory].reverse().map((entry) => {
                    const el = ELEMENT_LABELS[entry.element];
                    const cls = CLASS_BY_ID[entry.casterClassId];
                    return (
                      <tr key={entry.id} className="align-top">
                        <td className="font-mono-num py-1.5 pr-2 text-[11px] text-slate-400">T{entry.turn}</td>
                        <td className="py-1.5 pr-2">
                          <div className="font-semibold text-slate-100">{entry.casterName}</div>
                          <div className="text-[10px] text-slate-400">{cls.name}</div>
                        </td>
                        <td className="py-1.5 pr-2">
                          <div className="flex items-center gap-1.5 font-medium text-slate-200">
                            {entry.iconUrl && (
                              <img
                                src={entry.iconUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-4 w-4 shrink-0 rounded-sm border border-slate-700 bg-[#0B0F15] object-cover"
                              />
                            )}
                            <span>{entry.spellName}</span>
                          </div>
                          <div className="text-[10px]" style={{ color: el.color }}>
                            {el.label} · → {entry.targetName}
                          </div>
                        </td>
                        <td className="font-mono-num py-1.5 text-right font-bold">
                          {entry.isHeal ? (
                            <span className="text-emerald-400">+{entry.amount} PV</span>
                          ) : entry.isShield ? (
                            <span className="text-sky-400">+{entry.amount} Esc</span>
                          ) : entry.amount > 0 ? (
                            <div className="flex flex-col items-end">
                              <span className={entry.isCrit ? 'text-amber-300' : 'text-rose-400'}>
                                -{entry.amount} {entry.isCrit ? 'CRIT' : ''}
                              </span>
                              {entry.statusTag && (
                                <span className="text-[10px] font-medium text-sky-300">{entry.statusTag}</span>
                              )}
                            </div>
                          ) : entry.statusTag ? (
                            <span className="text-amber-200">{entry.statusTag}</span>
                          ) : (
                            <span className="text-slate-400">Invoc.</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REAL-TIME LEADERBOARD + RECHARTS PIE CHART (LAST 50 MATCHES) */}
      {activeTab === 'leaderboard' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3" data-testid="leaderboard-panel">
          {/* Recharts Win Distribution Pie Chart (Last 50 Matches) */}
          <div className="mb-3 rounded-lg border border-slate-700/60 bg-[#0F141C] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-100">Victorias por Clase</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                Últimos {arenaState.recentMatches.length} / 50 combates
              </span>
            </div>

            {classWinChartData.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Sin combates completados aún.</p>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <div className="h-[168px] w-full overflow-hidden">
                  <ResponsiveContainer width="100%" height={168} minWidth={180} debounce={60}>
                    <PieChart>
                      <Pie
                        data={classWinChartData}
                        dataKey="wins"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={38}
                        outerRadius={66}
                        paddingAngle={2}
                        stroke="#0F141C"
                        strokeWidth={2}
                        isAnimationActive={false}
                      >
                        {classWinChartData.map((entry) => (
                          <Cell key={entry.classId} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#131922',
                          borderColor: '#334155',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: '#F1ECE1',
                        }}
                        formatter={(value, name) => [`${value ?? 0} victorias`, String(name ?? '')]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  {classWinChartData.map((item) => (
                    <div key={item.classId} className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-slate-200">{item.name}</span>
                      </div>
                      <span className="font-mono-num shrink-0 text-slate-400">
                        {item.wins} ({item.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>Meta de Título Único</span>
            <span className="font-mono-num font-semibold text-amber-300">
              {STREAK_REWARD_THRESHOLD} victorias seguidas
            </span>
          </div>

          {arenaState.leaderboard.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Aún no hay victorias registradas. ¡Inicia el primer combate!
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-slate-800">
              {arenaState.leaderboard.map((entry, idx) => {
                const cls = CLASS_BY_ID[entry.lastClassId];
                return (
                  <div key={entry.username} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num w-5 shrink-0 font-bold text-slate-400">#{idx + 1}</span>
                        <span className="truncate font-semibold text-slate-100">{entry.username}</span>
                      </div>
                      <div className="mt-0.5 pl-7 text-[11px] text-slate-400">
                        {cls.name} · {ELEMENT_LABELS[entry.lastElement].label}
                        {entry.specialTitle && (
                          <span className="ml-1.5 font-semibold text-amber-300">· ★ {entry.specialTitle}</span>
                        )}
                      </div>
                    </div>

                    <div className="font-mono-num flex shrink-0 items-center gap-3 text-right">
                      <div>
                        <div className="font-bold text-slate-100">{entry.wins}</div>
                        <div className="text-[10px] text-slate-400">Victorias</div>
                      </div>
                      <div>
                        <div className={`font-bold ${entry.currentStreak >= 10 ? 'text-amber-300' : 'text-emerald-400'}`}>
                          {entry.currentStreak}
                        </div>
                        <div className="text-[10px] text-slate-400">Racha</div>
                      </div>
                      <div>
                        <div className="font-bold text-slate-300">{entry.bestStreak}</div>
                        <div className="text-[10px] text-slate-400">Máx</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: 19 CLASSES & SPELLS INSPECTOR */}
      {activeTab === 'classes' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2">
            {DOFUS_CLASSES.map((cls) => {
              const lock = lockedMap.get(cls.id);
              const selected = inspectedClass === cls.id;
              const thumb = getClassSpriteUrl(cls.id, 'male');

              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setInspectedClass(cls.id)}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-amber-400 bg-amber-500/10'
                      : 'border-slate-700/60 bg-[#171F2B] hover:border-slate-500'
                  }`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-[#0E1319]">
                    {thumb ? (
                      <img src={thumb} alt={cls.name} referrerPolicy="no-referrer" className="h-8 w-8 object-contain" />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-300">{cls.name.slice(0, 2)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-slate-100">{cls.name}</span>
                      {lock && <Lock className="h-3 w-3 shrink-0 text-rose-400" />}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {lock === 'king'
                        ? 'En combate (Rey)'
                        : lock === 'challenger'
                          ? 'En combate (Retador)'
                          : lock === 'queue'
                            ? 'Reservada en cola'
                            : 'Disponible'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {(() => {
            const cls = CLASS_BY_ID[inspectedClass];
            const pairs = livePairsByClass[inspectedClass] ?? cls.spellPairs ?? [];
            const activeFighter =
              arenaState.king?.classId === inspectedClass
                ? arenaState.king
                : arenaState.challenger?.classId === inspectedClass
                  ? arenaState.challenger
                  : null;
            const equippedIds = new Set((activeFighter?.activeSpells ?? []).map((s) => s.id));

            const renderSpellRow = (sp: SpellDef, label: 'Base' | 'Variante') => {
              const isEquipped = equippedIds.has(sp.id);
              const badgeColor = sp.isUtility ? '#FACC15' : ELEMENT_LABELS[sp.element].color;
              const badgeText = sp.isMultiElement
                ? 'Multi / Utilidad'
                : sp.isUtility
                  ? 'Utilidad / Bufo'
                  : ELEMENT_LABELS[sp.element].label;

              return (
                <div
                  key={sp.id}
                  className={`flex items-start gap-2 rounded px-1.5 py-1 text-xs ${
                    isEquipped ? 'bg-amber-500/12 ring-1 ring-amber-400/50' : ''
                  }`}
                >
                  {sp.iconUrl ? (
                    <img
                      src={sp.iconUrl}
                      alt={sp.name}
                      referrerPolicy="no-referrer"
                      className="mt-0.5 h-7 w-7 shrink-0 rounded border border-slate-700 bg-[#0B0F15] object-cover"
                    />
                  ) : (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#0B0F15] text-[10px] font-bold text-slate-300">
                      {sp.name.slice(0, 2)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                        <span className="rounded bg-slate-800 px-1 py-0.2 text-[9px] font-bold tracking-wide text-slate-400 uppercase">
                          {label}
                        </span>
                        <span className="truncate">{sp.name}</span>
                        {isEquipped && (
                          <span className="rounded bg-amber-500/25 px-1 text-[9px] font-bold text-amber-200">
                            Activo
                          </span>
                        )}
                      </span>
                      <span className="font-mono-num shrink-0 text-[10px] text-slate-300">
                        <span style={{ color: badgeColor }}>{badgeText}</span> · {sp.apCost} PA · {sp.minRange}-
                        {sp.maxRange}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">{sp.description}</p>
                  </div>
                </div>
              );
            };

            return (
              <div className="mt-3 rounded-lg border border-slate-700/70 bg-[#0F141C] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-amber-300">{cls.name}</h3>
                    <p className="text-xs text-slate-400">
                      {cls.role} · {cls.baseHp} PV · {cls.baseAp} PA · {cls.baseMp} PM
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingDofusDb}
                    onClick={() => handleSyncDofusDbClass(cls.id)}
                    aria-label={`Sincronizar hechizos de ${cls.name} desde DofusDB`}
                    className="flex cursor-pointer items-center gap-1 rounded border border-slate-600 bg-[#171F2C] px-2 py-1 text-[11px] font-semibold text-sky-200 hover:border-sky-400 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncingDofusDb ? 'animate-spin' : ''}`} />
                    <span>{syncingDofusDb ? 'Sincronizando...' : 'DofusDB'}</span>
                  </button>
                </div>

                {syncNotice && <p className="mt-1 text-[11px] text-sky-300">{syncNotice}</p>}

                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                  <span>
                    {pairs.length} pares Base / Variante {activeFighter ? `· Baraja de ${activeFighter.username} (${ELEMENT_LABELS[activeFighter.element].label})` : ''}
                  </span>
                  <span>vía DofusDB</span>
                </div>

                {pairs.length > 0 ? (
                  <div className="mt-2 flex flex-col gap-2">
                    {pairs.map((pair) => (
                      <div
                        key={`${cls.id}_pair_${pair.pairIndex}`}
                        className="flex flex-col gap-1 rounded-md border border-slate-800 bg-[#121923] p-1.5"
                      >
                        {renderSpellRow(pair.base, 'Base')}
                        <div className="border-t border-slate-800/80 pt-1">{renderSpellRow(pair.variant, 'Variante')}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-col divide-y divide-slate-800/80">
                    {cls.spells.map((sp) => (
                      <div key={sp.id} className="py-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">{sp.name}</span>
                          <span className="font-mono-num text-[11px] text-slate-300">
                            <span style={{ color: ELEMENT_LABELS[sp.element].color }}>
                              {ELEMENT_LABELS[sp.element].label}
                            </span>{' '}
                            · {sp.apCost} PA · Alc {sp.minRange}-{sp.maxRange}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{sp.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </aside>
  );
}
