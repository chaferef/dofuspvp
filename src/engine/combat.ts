import { ARENA_THEME_BY_ID, pickNextArenaTheme } from '../data/arenas';
import { CLASS_BY_ID, ELEMENT_LABELS, STREAK_REWARD_THRESHOLD, STREAK_UNIQUE_TITLE } from '../data/classes';
import { pickNextWeather, WEATHER_BY_ID, WEATHER_CYCLE_MATCHES } from '../data/weather';
import { buildWelcomeBotMessage } from './commands';
import { buildCombatantSpellDeck, getCombatantSpells } from './spellDeck';
import type {
  ArenaState,
  ArenaThemeId,
  BoardEntity,
  ClassId,
  Combatant,
  CombatEvent,
  ElementType,
  Gender,
  GridPos,
  LeaderboardEntry,
  QueuedFighter,
  SpellDef,
  SpellElement,
  WeatherId,
} from '../types/game';

export const GRID_SIZE = 11;

export const DEFAULT_OBSTACLES: GridPos[] = [
  { x: 3, y: 2 },
  { x: 7, y: 2 },
  { x: 2, y: 5 },
  { x: 8, y: 5 },
  { x: 3, y: 8 },
  { x: 7, y: 8 },
];

// Central 3x3 gilded King of the Hill plateau
export const DEFAULT_HILL_TILES: GridPos[] = [
  { x: 4, y: 4 },
  { x: 5, y: 4 },
  { x: 6, y: 4 },
  { x: 4, y: 5 },
  { x: 5, y: 5 },
  { x: 6, y: 5 },
  { x: 4, y: 6 },
  { x: 5, y: 6 },
  { x: 6, y: 6 },
];

export const KING_SPAWN: GridPos = { x: 2, y: 3 };
export const CHALLENGER_SPAWN: GridPos = { x: 8, y: 7 };

export function posEq(a: GridPos, b: GridPos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function manhattan(a: GridPos, b: GridPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function isInsideGrid(p: GridPos, size = GRID_SIZE): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

export function isObstacle(p: GridPos, obstacles: GridPos[]): boolean {
  return obstacles.some((o) => posEq(o, p));
}

export function isHillTile(p: GridPos, hillTiles: GridPos[]): boolean {
  return hillTiles.some((h) => posEq(h, p));
}

export type TileTerrainKind = 'hill' | 'stone' | 'grass';

export function getTileTerrainKind(p: GridPos, hillTiles: GridPos[], size = GRID_SIZE): TileTerrainKind {
  if (isHillTile(p, hillTiles)) return 'hill';
  // Inner 7x7 carved stone Koliseo courtyard + cardinal stone causeways
  const inCourtyard = p.x >= 2 && p.x <= size - 3 && p.y >= 2 && p.y <= size - 3;
  const onCauseway = p.x === Math.floor(size / 2) || p.y === Math.floor(size / 2);
  if (inCourtyard || onCauseway) return 'stone';
  return 'grass';
}

export const MASSIVE_DAMAGE_THRESHOLD = 360;

export interface TerrainZoneConfig {
  kind: TileTerrainKind;
  label: string;
  aestheticEffect: 'buff' | 'debuff';
  crackColor: string;
  particleColor: string;
  glowColor: string;
}

export function getTerrainZoneConfig(kind: TileTerrainKind, themeId: ArenaThemeId = 'pradera'): TerrainZoneConfig {
  const theme = ARENA_THEME_BY_ID[themeId] ?? ARENA_THEME_BY_ID.pradera;
  if (kind === 'hill') {
    return {
      kind: 'hill',
      label: `Colina de ${theme.name} (Bufo)`,
      aestheticEffect: 'buff',
      crackColor: theme.hillTile.rune,
      particleColor: theme.brazierCore,
      glowColor: theme.hillTile.bevel,
    };
  }
  if (kind === 'stone') {
    return {
      kind: 'stone',
      label: `Losa de ${theme.name}`,
      aestheticEffect: 'debuff',
      crackColor: theme.innerTile.crack,
      particleColor: theme.pillar.top,
      glowColor: theme.innerTile.stroke,
    };
  }
  return {
    kind: 'grass',
    label: `Terreno de ${theme.name}`,
    aestheticEffect: 'debuff',
    crackColor: theme.outerTile.rightSide,
    particleColor: theme.outerTile.speckA,
    glowColor: theme.outerTile.stroke,
  };
}

export function isMassiveDamageEvent(value?: number, isCrit?: boolean): boolean {
  return Boolean(isCrit) || (value ?? 0) >= MASSIVE_DAMAGE_THRESHOLD;
}

export function hasLineOfSight(from: GridPos, to: GridPos, obstacles: GridPos[]): boolean {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const sx = from.x < to.x ? 1 : -1;
  const sy = from.y < to.y ? 1 : -1;
  let err = dx - dy;
  let x = from.x;
  let y = from.y;

  while (!(x === to.x && y === to.y)) {
    if (!(x === from.x && y === from.y) && isObstacle({ x, y }, obstacles)) {
      return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return true;
}

export function findPath(
  start: GridPos,
  goal: GridPos,
  obstacles: GridPos[],
  blockedPos: GridPos | null,
  size = GRID_SIZE,
): GridPos[] {
  if (posEq(start, goal)) return [];
  const queue: GridPos[] = [start];
  const visited = new Set<string>([`${start.x},${start.y}`]);
  const parent = new Map<string, GridPos>();

  const dirs: GridPos[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (posEq(curr, goal)) {
      const path: GridPos[] = [];
      let step: GridPos | undefined = curr;
      while (step && !posEq(step, start)) {
        path.unshift(step);
        step = parent.get(`${step.x},${step.y}`);
      }
      return path;
    }

    for (const d of dirs) {
      const next = { x: curr.x + d.x, y: curr.y + d.y };
      const key = `${next.x},${next.y}`;
      if (!isInsideGrid(next, size)) continue;
      if (visited.has(key)) continue;
      if (isObstacle(next, obstacles)) continue;
      if (blockedPos && posEq(next, blockedPos) && !posEq(next, goal)) continue;

      visited.add(key);
      parent.set(key, curr);
      queue.push(next);
    }
  }

  return [];
}

export const FATIGUE_STREAK_THRESHOLD = 5;
export const FATIGUE_STEP_PCT = 10;
export const FATIGUE_MAX_PCT = 60;
export const SUDDEN_DEATH_TURN = 12;

export function computeKingFatiguePct(streak: number): number {
  if (streak <= FATIGUE_STREAK_THRESHOLD) return 0;
  return Math.min(FATIGUE_MAX_PCT, (streak - FATIGUE_STREAK_THRESHOLD) * FATIGUE_STEP_PCT);
}

export function getFatigueMultiplier(fatiguePct: number): number {
  if (fatiguePct <= 0) return 1;
  return Math.max(0.25, 1 - fatiguePct / 100);
}

export function isShieldSpecialistClass(classId: ClassId): boolean {
  return classId === 'feca' || classId === 'zobal';
}

export function getClassShieldCap(classId: ClassId): number {
  return isShieldSpecialistClass(classId) ? 1600 : 1000;
}

export function buildCombatantResistances(classId: ClassId, element: ElementType): Record<SpellElement, number> {
  const classBonus =
    classId === 'feca'
      ? 8
      : classId === 'zobal'
        ? 4
        : classId === 'sacrogrito' || classId === 'forjalanza' || classId === 'pandawa'
          ? 2
          : 0;
  const base = 10 + classBonus;
  const res: Record<SpellElement, number> = {
    fuego: base,
    agua: base,
    tierra: base,
    aire: base,
  };
  if (element === 'multi') {
    res.fuego = Math.min(30, res.fuego + 4);
    res.agua = Math.min(30, res.agua + 4);
    res.tierra = Math.min(30, res.tierra + 4);
    res.aire = Math.min(30, res.aire + 4);
  } else {
    res[element] = Math.min(30, res[element] + 6);
  }
  return res;
}

export function createCombatant(
  fighter: Pick<QueuedFighter, 'id' | 'username' | 'classId' | 'element' | 'gender'>,
  team: 'king' | 'challenger',
  streak = 0,
  titleUnlocked: string | null = null,
  rng: () => number = Math.random,
): Combatant {
  const cls = CLASS_BY_ID[fighter.classId];
  const maxHp = fighter.element === 'tierra' ? Math.round(cls.baseHp * 1.1) : cls.baseHp;
  const fatiguePct = team === 'king' ? computeKingFatiguePct(streak) : 0;
  const maxMp = fighter.element === 'aire' ? cls.baseMp + 1 : cls.baseMp;
  const activeSpells = buildCombatantSpellDeck(fighter.classId, fighter.element, rng);
  const tacticalParryBonus =
    fighter.classId === 'xelor' ||
    fighter.classId === 'feca' ||
    fighter.classId === 'anutrof' ||
    fighter.classId === 'sadida' ||
    fighter.classId === 'steamer' ||
    fighter.classId === 'aniripsa'
      ? 12
      : 0;

  return {
    id: fighter.id,
    username: fighter.username,
    classId: fighter.classId,
    element: fighter.element,
    gender: fighter.gender,
    team,
    pos: team === 'king' ? { ...KING_SPAWN } : { ...CHALLENGER_SPAWN },
    hp: maxHp,
    maxHp,
    shield: 0,
    ap: cls.baseAp,
    maxAp: cls.baseAp,
    mp: maxMp,
    maxMp,
    resistances: buildCombatantResistances(fighter.classId, fighter.element),
    apParry: 30 + tacticalParryBonus + (fighter.element === 'tierra' ? 8 : fighter.element === 'multi' ? 5 : 0),
    mpParry: 30 + tacticalParryBonus + (fighter.element === 'aire' ? 10 : fighter.element === 'multi' ? 5 : 0),
    nextApPenalty: 0,
    nextMpPenalty: 0,
    rangePenalty: 0,
    rangePenaltyTurns: 0,
    invulnMeleeTurns: 0,
    invulnRangedTurns: 0,
    invisibleTurns: 0,
    erosionPct: 0,
    poisonTicks: 0,
    poisonDmg: 0,
    damageBuffPct: 0,
    cooldowns: {},
    activeSpells,
    streak,
    fatiguePct,
    titleUnlocked,
    facing: team === 'king' ? 1 : -1,
  };
}

export function createInitialArenaState(options?: {
  weatherEnabled?: boolean;
  seedDemoBots?: boolean;
}): ArenaState {
  const weatherEnabled = options?.weatherEnabled ?? true;
  const seedDemoBots = options?.seedDemoBots ?? false;
  const now = Date.now();

  if (!seedDemoBots) {
    const emptyState = {
      king: null,
      challenger: null,
      queue: [] as QueuedFighter[],
    };
    return {
      arenaThemeId: 'pradera',
      weatherId: 'lluvia',
      weatherEnabled,
      matchesCompleted: 0,
      gridSize: GRID_SIZE,
      obstacles: DEFAULT_OBSTACLES.map((o) => ({ ...o })),
      hillTiles: DEFAULT_HILL_TILES.map((h) => ({ ...h })),
      king: null,
      challenger: null,
      activeTurn: 'king',
      turnNumber: 1,
      phase: 'awaiting',
      entities: [],
      queue: [],
      leaderboard: [],
      recentMatches: [],
      spellHistory: [],
      chat: [buildWelcomeBotMessage(emptyState)],
      lastWinnerUsername: null,
      lastPersonalRecord: null,
      recentBanner: null,
    };
  }

  const king = createCombatant(
    {
      id: 'seed_king',
      username: 'DofusKing_ES',
      classId: 'yopuka',
      element: 'multi',
      gender: 'male',
    },
    'king',
    2,
    null,
  );

  const challenger = createCombatant(
    {
      id: 'seed_challenger',
      username: 'FlechaLetal',
      classId: 'ocra',
      element: 'aire',
      gender: 'female',
    },
    'challenger',
    0,
    null,
  );

  const queue: QueuedFighter[] = [
    {
      id: 'seed_q1',
      username: 'LanzaAstral',
      classId: 'forjalanza',
      element: 'fuego',
      gender: 'female',
      joinedAt: now - 3000,
    },
    {
      id: 'seed_q2',
      username: 'CronosXel',
      classId: 'xelor',
      element: 'agua',
      gender: 'male',
      joinedAt: now - 2000,
    },
  ];

  const welcomeMsg = buildWelcomeBotMessage({ king, challenger, queue });

  return {
    arenaThemeId: 'pradera',
    weatherId: 'lluvia',
    weatherEnabled,
    matchesCompleted: 0,
    gridSize: GRID_SIZE,
    obstacles: DEFAULT_OBSTACLES.map((o) => ({ ...o })),
    hillTiles: DEFAULT_HILL_TILES.map((h) => ({ ...h })),
    king,
    challenger,
    activeTurn: 'king',
    turnNumber: 1,
    phase: 'fighting',
    entities: [],
    queue,
    leaderboard: [
      {
        username: 'DofusKing_ES',
        wins: 2,
        currentStreak: 2,
        bestStreak: 2,
        lastClassId: 'yopuka',
        lastElement: 'multi',
        specialTitle: null,
        updatedAt: now - 5000,
      },
    ],
    recentMatches: [
      {
        id: 'seed_m1',
        winnerUsername: 'DofusKing_ES',
        winnerClassId: 'yopuka',
        loserUsername: 'SramOscuro',
        loserClassId: 'sram',
        timestamp: now - 14000,
      },
      {
        id: 'seed_m2',
        winnerUsername: 'DofusKing_ES',
        winnerClassId: 'yopuka',
        loserUsername: 'FecaShield',
        loserClassId: 'feca',
        timestamp: now - 9000,
      },
    ],
    spellHistory: [],
    chat: [
      welcomeMsg,
      {
        id: 'chat_seed_2',
        author: 'DofusKing_ES',
        text: '!pvp yopuka multi',
        kind: 'viewer',
        timestamp: now - 5500,
      },
      {
        id: 'chat_seed_3',
        author: 'FlechaLetal',
        text: '!pvp ocra aire',
        kind: 'viewer',
        timestamp: now - 4500,
      },
      {
        id: 'chat_seed_4',
        author: 'LanzaAstral',
        text: '!pvp forjalanza fuego',
        kind: 'viewer',
        timestamp: now - 3000,
      },
    ],
    lastWinnerUsername: null,
    lastPersonalRecord: null,
    recentBanner: null,
  };
}

export function getElementMultiplier(
  buildElement: ElementType,
  spellElement: SpellElement,
  isMultiElement = false,
): number {
  if (buildElement === 'multi') return 1.18;
  if (isMultiElement) return 1.24;
  return buildElement === spellElement ? 1.38 : 0.56;
}

export function getEffectiveSpellMaxRange(actor: Pick<Combatant, 'rangePenalty'>, spell: SpellDef): number {
  if (spell.maxRange <= 0) return 0;
  return Math.max(spell.minRange, spell.maxRange - actor.rangePenalty);
}

export function attemptStatRemoval(
  targetParry: number,
  consecutiveAttempts: number,
  rng: () => number = Math.random,
): { success: boolean; chance: number } {
  const raw = 0.75 - targetParry / 220 - consecutiveAttempts * 0.22;
  const chance = Math.max(0.2, Math.min(0.88, raw));
  return { success: rng() < chance, chance };
}

export function canDirectAttackHit(
  attacker: Pick<Combatant, 'pos'>,
  target: Pick<Combatant, 'pos' | 'invisibleTurns' | 'invulnMeleeTurns' | 'invulnRangedTurns'>,
  spell: Pick<SpellDef, 'aoeRadius' | 'revealsInvisible'>,
): { hit: boolean; revealed?: boolean; reason?: 'invisible' | 'invuln_melee' | 'invuln_ranged' } {
  if (target.invisibleTurns > 0) {
    if (spell.revealsInvisible || (spell.aoeRadius && spell.aoeRadius >= 1)) {
      return { hit: true, revealed: true };
    }
    return { hit: false, reason: 'invisible' };
  }
  const dist = manhattan(attacker.pos, target.pos);
  if (target.invulnMeleeTurns > 0 && dist <= 1) {
    return { hit: false, reason: 'invuln_melee' };
  }
  if (target.invulnRangedTurns > 0 && dist >= 2) {
    return { hit: false, reason: 'invuln_ranged' };
  }
  return { hit: true };
}

export function computeSpellAmount(
  caster: Combatant,
  spell: SpellDef,
  hillTiles: GridPos[],
  entities: BoardEntity[],
  rng: () => number = Math.random,
  weatherId: WeatherId = 'despejado',
  weatherEnabled = true,
  target?: Combatant,
): { amount: number; isCrit: boolean } {
  const weather = weatherEnabled ? (WEATHER_BY_ID[weatherId] ?? WEATHER_BY_ID.despejado) : WEATHER_BY_ID.despejado;
  const base = spell.minDamage + rng() * (spell.maxDamage - spell.minDamage);
  const elemMult = getElementMultiplier(caster.element, spell.element, Boolean(spell.isMultiElement));
  const hillMult = isHillTile(caster.pos, hillTiles) ? 1.12 : 1.0;

  // Selotrop portal proximity boost
  const nearPortal = entities.some(
    (e) =>
      e.kind === 'portal' &&
      e.ownerTeam === caster.team &&
      manhattan(e.pos, caster.pos) <= 2,
  );
  const portalMult = nearPortal ? 1.2 : 1.0;

  const buffMult = 1 + caster.damageBuffPct / 100;
  const fatigueMult = getFatigueMultiplier(caster.fatiguePct);
  const weatherElemPct = weather.elementDamagePct[spell.element] ?? 0;
  const weatherElemMult = 1 + weatherElemPct / 100;

  const targetResPct = target?.resistances?.[spell.element] ?? 0;
  const resistMult = Math.max(0.5, 1 - targetResPct / 100);

  const baseCrit = caster.element === 'agua' ? 0.24 : caster.classId === 'zurcarak' ? 0.28 : 0.14;
  const critChance = Math.max(0.02, Math.min(0.75, baseCrit + weather.critDeltaPct / 100));
  const isCrit = rng() < critChance;
  const critMult = isCrit ? 1.32 : 1.0;

  return {
    amount: Math.max(
      1,
      Math.round(
        base * elemMult * hillMult * portalMult * buffMult * fatigueMult * weatherElemMult * resistMult * critMult,
      ),
    ),
    isCrit,
  };
}

export function applyDamageWithShield(target: Combatant, dmg: number): { hpLost: number; shieldLost: number } {
  let remaining = Math.max(0, Math.round(dmg));
  let shieldLost = 0;
  if (target.shield > 0) {
    shieldLost = Math.min(target.shield, remaining);
    target.shield -= shieldLost;
    remaining -= shieldLost;
  }
  const hpLost = Math.min(target.hp, remaining);
  target.hp = Math.max(0, target.hp - hpLost);
  return { hpLost, shieldLost };
}

function getPushDirection(from: GridPos, to: GridPos): GridPos {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: dx >= 0 ? 1 : -1, y: 0 };
  }
  return { x: 0, y: dy >= 0 ? 1 : -1 };
}

function moveTargetByPush(
  target: Combatant,
  dir: GridPos,
  cells: number,
  obstacles: GridPos[],
  other: Combatant,
  gridSize: number,
): { newPos: GridPos; collisionDamage: number } {
  let pos = { ...target.pos };
  let collisionDamage = 0;
  for (let i = 0; i < cells; i++) {
    const next = { x: pos.x + dir.x, y: pos.y + dir.y };
    if (!isInsideGrid(next, gridSize) || isObstacle(next, obstacles) || posEq(next, other.pos)) {
      collisionDamage += 95;
      break;
    }
    pos = next;
  }
  return { newPos: pos, collisionDamage };
}

export function findBestAdjacentCell(
  origin: GridPos,
  target: GridPos,
  obstacles: GridPos[],
  gridSize: number,
): GridPos | null {
  const candidates: GridPos[] = [
    { x: target.x + 1, y: target.y },
    { x: target.x - 1, y: target.y },
    { x: target.x, y: target.y + 1 },
    { x: target.x, y: target.y - 1 },
  ].filter((c) => isInsideGrid(c, gridSize) && !isObstacle(c, obstacles) && !posEq(c, origin));

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => manhattan(a, origin) - manhattan(b, origin));
  return candidates[0];
}

function chooseBestMoveCell(
  actor: Combatant,
  enemy: Combatant,
  clsArchetype: string,
  obstacles: GridPos[],
  hillTiles: GridPos[],
  entities: BoardEntity[],
  gridSize: number,
): GridPos[] {
  if (actor.mp <= 0) return [];
  const dist = manhattan(actor.pos, enemy.pos);

  // Desired engagement distance by archetype
  const desiredDist = clsArchetype === 'ranged' ? 5 : clsArchetype === 'tactical' || clsArchetype === 'support' ? 4 : 1;

  // Evaluate reachable cells within actor.mp using BFS
  const queue: { pos: GridPos; path: GridPos[] }[] = [{ pos: actor.pos, path: [] }];
  const visited = new Set<string>([`${actor.pos.x},${actor.pos.y}`]);
  const reachable: { pos: GridPos; path: GridPos[] }[] = [{ pos: actor.pos, path: [] }];
  const dirs: GridPos[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.path.length >= actor.mp) continue;
    for (const d of dirs) {
      const next = { x: curr.pos.x + d.x, y: curr.pos.y + d.y };
      const key = `${next.x},${next.y}`;
      if (!isInsideGrid(next, gridSize)) continue;
      if (visited.has(key)) continue;
      if (isObstacle(next, obstacles) || posEq(next, enemy.pos)) continue;
      visited.add(key);
      const nextPath = [...curr.path, next];
      const entry = { pos: next, path: nextPath };
      reachable.push(entry);
      queue.push(entry);
    }
  }

  let best = reachable[0];
  let bestScore = -Infinity;

  for (const cand of reachable) {
    const dEnemy = manhattan(cand.pos, enemy.pos);
    let score = 0;

    // Approach desired distance
    score -= Math.abs(dEnemy - desiredDist) * 14;
    // Prefer Line of Sight
    if (hasLineOfSight(cand.pos, enemy.pos, obstacles)) {
      score += 24;
    }
    // Prefer standing on the gilded King's Hill plateau!
    if (isHillTile(cand.pos, hillTiles)) {
      score += 18;
    }
    // Avoid stepping on enemy traps/glyphs/bombs
    for (const ent of entities) {
      if (ent.ownerTeam !== actor.team && manhattan(cand.pos, ent.pos) <= ent.radius) {
        score -= 45;
      }
    }
    // Slight preference to close distance if already far
    if (dist > desiredDist + 1 && dEnemy < dist) {
      score += 8;
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best.path;
}

function chooseBestSpell(
  actor: Combatant,
  enemy: Combatant,
  obstacles: GridPos[],
  entities: BoardEntity[] = [],
  castsBySpellId: Record<string, number> = {},
): SpellDef | null {
  const deck = getCombatantSpells(actor);
  const dist = manhattan(actor.pos, enemy.pos);
  const los = hasLineOfSight(actor.pos, enemy.pos, obstacles);
  const ownedEntities = entities.filter((e) => e.ownerTeam === actor.team).length;
  const shieldCap = getClassShieldCap(actor.classId);

  const usable = deck.filter((sp) => {
    if (actor.ap < sp.apCost) return false;
    if ((actor.cooldowns[sp.id] ?? 0) > 0) return false;
    const castCount = castsBySpellId[sp.id] ?? 0;
    const maxCasts = sp.maxCastPerTurn ?? (sp.effectKind === 'shield' ? 1 : 2);
    if (castCount >= maxCasts) return false;

    if (sp.effectKind === 'invuln_melee') {
      return actor.invulnMeleeTurns === 0 && (dist <= 3 || actor.hp < actor.maxHp * 0.85);
    }
    if (sp.effectKind === 'invuln_ranged') {
      return actor.invulnRangedTurns === 0 && (dist >= 2 || actor.hp < actor.maxHp * 0.85);
    }
    if (sp.effectKind === 'invisibility') {
      return actor.invisibleTurns === 0;
    }
    if (sp.effectKind === 'heal' || sp.effectKind === 'shield') {
      if (sp.effectKind === 'heal' && actor.hp > actor.maxHp * 0.85) return false;
      if (sp.effectKind === 'shield' && actor.shield >= shieldCap * 0.65) return false;
      return true;
    }
    if (sp.effectKind === 'summon' || sp.effectKind === 'turret' || sp.effectKind === 'portal') {
      return dist >= 1 && ownedEntities < 2;
    }
    const effMaxRange = getEffectiveSpellMaxRange(actor, sp);
    if (sp.effectKind === 'glyph' || sp.effectKind === 'bomb' || sp.effectKind === 'trap') {
      if (ownedEntities >= 3) return false;
      return dist >= sp.minRange && dist <= effMaxRange && (!sp.requiresLos || los);
    }
    if (sp.effectKind === 'leap' && sp.maxDamage === 0 && dist <= 2) {
      return false;
    }
    if (dist < sp.minRange || dist > effMaxRange) return false;
    if (sp.requiresLos && !los) return false;
    return true;
  });

  if (usable.length === 0) return null;

  usable.sort((a, b) => {
    const scoreSpell = (sp: SpellDef): number => {
      if (sp.effectKind === 'invuln_melee') return dist <= 2 ? 950 : 740;
      if (sp.effectKind === 'invuln_ranged') return dist >= 2 ? 950 : 720;
      if (sp.effectKind === 'invisibility') return actor.hp < actor.maxHp * 0.85 ? 920 : 780;
      if (sp.effectKind === 'heal' && actor.hp < actor.maxHp * 0.55) return 900;
      if (sp.effectKind === 'shield') {
        if (isShieldSpecialistClass(actor.classId) && actor.shield < 500) return 875;
        if (actor.hp < actor.maxHp * 0.72 && actor.shield === 0) return 850;
        return 620;
      }
      if (sp.effectKind === 'leap' && dist > 2) return 760;
      if (sp.effectKind === 'summon' || sp.effectKind === 'turret') return 720;
      if (sp.effectKind === 'glyph' || sp.effectKind === 'bomb' || sp.effectKind === 'trap') return 690;
      if (sp.effectKind === 'portal') return 640;

      const hitCheck = canDirectAttackHit(actor, enemy, sp);
      if (!hitCheck.hit) {
        return 45; // Avoid wasting AP into active invulnerability or invisibility when alternatives exist
      }

      const avg = (sp.minDamage + sp.maxDamage) / 2;
      const elemBonus = getElementMultiplier(actor.element, sp.element, Boolean(sp.isMultiElement));
      const revealBonus = enemy.invisibleTurns > 0 && hitCheck.revealed ? 360 : 0;
      const stealBonus =
        sp.effectKind === 'ap_steal' || sp.effectKind === 'mp_steal' || sp.effectKind === 'range_steal'
          ? 70
          : sp.rangeDelta
            ? 35
            : 0;
      return avg * elemBonus + revealBonus + stealBonus;
    };
    return scoreSpell(b) - scoreSpell(a);
  });

  return usable[0];
}

export function cloneState(state: ArenaState): ArenaState {
  return {
    ...state,
    obstacles: state.obstacles.map((o) => ({ ...o })),
    hillTiles: state.hillTiles.map((h) => ({ ...h })),
    king: state.king
      ? {
          ...state.king,
          pos: { ...state.king.pos },
          resistances: { ...state.king.resistances },
          cooldowns: { ...state.king.cooldowns },
          activeSpells: state.king.activeSpells ? [...state.king.activeSpells] : undefined,
        }
      : null,
    challenger: state.challenger
      ? {
          ...state.challenger,
          pos: { ...state.challenger.pos },
          resistances: { ...state.challenger.resistances },
          cooldowns: { ...state.challenger.cooldowns },
          activeSpells: state.challenger.activeSpells ? [...state.challenger.activeSpells] : undefined,
        }
      : null,
    entities: state.entities.map((e) => ({ ...e, pos: { ...e.pos } })),
    queue: state.queue.map((q) => ({ ...q })),
    leaderboard: state.leaderboard.map((l) => ({ ...l })),
    recentMatches: state.recentMatches.slice(-50).map((m) => ({ ...m })),
    spellHistory: state.spellHistory.slice(-60).map((s) => ({ ...s })),
    chat: state.chat.slice(-60),
  };
}

export function recordVictoryOnLeaderboard(
  leaderboard: LeaderboardEntry[],
  winner: Combatant,
  now = Date.now(),
): {
  updated: LeaderboardEntry[];
  newStreak: number;
  newlyUnlockedTitle: string | null;
  brokePersonalRecord: boolean;
  previousBestStreak: number;
} {
  const nextList = leaderboard.map((e) => ({ ...e }));

  const idx = nextList.findIndex((e) => e.username.toLowerCase() === winner.username.toLowerCase());
  const newStreak = winner.streak + 1;
  const reachedTen = newStreak >= STREAK_REWARD_THRESHOLD;
  const titleReward = reachedTen ? STREAK_UNIQUE_TITLE : null;

  if (idx >= 0) {
    const prev = nextList[idx];
    const hadTitle = prev.specialTitle;
    const finalTitle = hadTitle ?? titleReward;
    const previousBestStreak = prev.bestStreak;
    const brokePersonalRecord = previousBestStreak >= 1 && newStreak > previousBestStreak;
    nextList[idx] = {
      ...prev,
      wins: prev.wins + 1,
      currentStreak: newStreak,
      bestStreak: Math.max(prev.bestStreak, newStreak),
      lastClassId: winner.classId,
      lastElement: winner.element,
      specialTitle: finalTitle,
      updatedAt: now,
    };
    nextList.sort((a, b) => b.wins - a.wins || b.bestStreak - a.bestStreak || a.username.localeCompare(b.username));
    return {
      updated: nextList,
      newStreak,
      newlyUnlockedTitle: !hadTitle && reachedTen ? STREAK_UNIQUE_TITLE : null,
      brokePersonalRecord,
      previousBestStreak,
    };
  }

  nextList.push({
    username: winner.username,
    wins: 1,
    currentStreak: newStreak,
    bestStreak: newStreak,
    lastClassId: winner.classId,
    lastElement: winner.element,
    specialTitle: titleReward,
    updatedAt: now,
  });
  nextList.sort((a, b) => b.wins - a.wins || b.bestStreak - a.bestStreak || a.username.localeCompare(b.username));
  return {
    updated: nextList,
    newStreak,
    newlyUnlockedTitle: reachedTen ? STREAK_UNIQUE_TITLE : null,
    brokePersonalRecord: false,
    previousBestStreak: 0,
  };
}

export function resetLoserStreakOnLeaderboard(leaderboard: LeaderboardEntry[], loserUsername: string): LeaderboardEntry[] {
  return leaderboard.map((entry) =>
    entry.username.toLowerCase() === loserUsername.toLowerCase()
      ? { ...entry, currentStreak: 0 }
      : entry,
  );
}

export function enqueueOrSeatFighter(state: ArenaState, fighter: QueuedFighter): ArenaState {
  const next = cloneState(state);
  const clsName = CLASS_BY_ID[fighter.classId].name;
  const elemLabel = ELEMENT_LABELS[fighter.element].label;
  const genderLabel = fighter.gender === 'male' ? '♂' : '♀';

  if (!next.king) {
    next.king = createCombatant(fighter, 'king', 0, null);
    next.phase = next.challenger ? 'fighting' : 'awaiting';
    next.chat.push({
      id: `bot_${Date.now()}_${Math.random()}`,
      author: 'Árbitro Colina',
      text: `👑 @${fighter.username} toma la Colina como ${clsName} (${elemLabel} ${genderLabel}).`,
      kind: 'bot',
      timestamp: Date.now(),
    });
    return next;
  }

  if (!next.challenger) {
    next.challenger = createCombatant(fighter, 'challenger', 0, null);
    next.phase = 'fighting';
    next.activeTurn = next.king.streak >= 2 ? 'challenger' : 'king';
    next.turnNumber = 1;
    next.entities = [];
    next.arenaThemeId = pickNextArenaTheme(next.arenaThemeId);
    const themeName = ARENA_THEME_BY_ID[next.arenaThemeId].name;
    next.chat.push({
      id: `bot_${Date.now()}_${Math.random()}`,
      author: 'Árbitro Colina',
      text: `⚔️ ¡Duelo en ${themeName}! @${fighter.username} (${clsName} ${elemLabel} ${genderLabel}) desafía a @${next.king.username}.`,
      kind: 'bot',
      timestamp: Date.now(),
    });
    return next;
  }

  next.queue.push(fighter);
  next.chat.push({
    id: `bot_${Date.now()}_${Math.random()}`,
    author: 'Árbitro Colina',
    text: `📋 @${fighter.username} entra en cola (#${next.queue.length}) con ${clsName} ${elemLabel} ${genderLabel}.`,
    kind: 'bot',
    timestamp: Date.now(),
  });
  return next;
}

export function removeQueuedFighter(state: ArenaState, fighterId: string): ArenaState {
  const target = state.queue.find((q) => q.id === fighterId);
  if (!target) return state;
  const next = cloneState(state);
  next.queue = next.queue.filter((q) => q.id !== fighterId);
  next.chat.push({
    id: `rm_${Date.now()}_${Math.random()}`,
    author: 'Árbitro Colina',
    text: `✖️ @${target.username} salió de la cola (${CLASS_BY_ID[target.classId].name} liberada).`,
    kind: 'bot',
    timestamp: Date.now(),
  });
  return next;
}

export interface TurnExecutionResult {
  nextState: ArenaState;
  events: CombatEvent[];
}

export function executeCombatTurn(state: ArenaState, rng: () => number = Math.random): TurnExecutionResult {
  const next = cloneState(state);
  const events: CombatEvent[] = [];

  if (next.phase !== 'fighting' || !next.king || !next.challenger) {
    return { nextState: next, events };
  }

  const actor = next.activeTurn === 'king' ? next.king : next.challenger;
  const enemy = next.activeTurn === 'king' ? next.challenger : next.king;
  const cls = CLASS_BY_ID[actor.classId];

  // 1. Turn start: tick temporary states, apply PA/PM removals, tick cooldowns
  actor.invulnMeleeTurns = Math.max(0, actor.invulnMeleeTurns - 1);
  actor.invulnRangedTurns = Math.max(0, actor.invulnRangedTurns - 1);
  actor.invisibleTurns = Math.max(0, actor.invisibleTurns - 1);
  if (actor.rangePenaltyTurns > 0) {
    actor.rangePenaltyTurns -= 1;
    if (actor.rangePenaltyTurns === 0) {
      actor.rangePenalty = 0;
    }
  }

  const apPen = actor.nextApPenalty;
  const mpPen = actor.nextMpPenalty;
  actor.ap = Math.max(0, actor.maxAp - apPen);
  actor.mp = Math.max(0, actor.maxMp - mpPen);
  actor.nextApPenalty = 0;
  actor.nextMpPenalty = 0;

  for (const spId of Object.keys(actor.cooldowns)) {
    if (actor.cooldowns[spId] > 0) {
      actor.cooldowns[spId] -= 1;
    }
  }
  events.push({
    id: `ev_turn_${Date.now()}_${Math.random()}`,
    type: 'turn_start',
    actorId: actor.id,
    label: `Turno ${next.turnNumber} · ${actor.username}`,
  });

  if (apPen > 0) {
    events.push({
      id: `ev_appen_${Date.now()}_${Math.random()}`,
      type: 'status',
      targetId: actor.id,
      to: { ...actor.pos },
      label: actor.ap <= 0 ? '0 PA · Pasa turno' : `-${apPen} PA`,
    });
  }
  if (mpPen > 0) {
    events.push({
      id: `ev_mppen_${Date.now()}_${Math.random()}`,
      type: 'status',
      targetId: actor.id,
      to: { ...actor.pos },
      label: actor.mp <= 0 ? '0 PM · Inmovilizado' : `-${mpPen} PM`,
    });
  }

  // 2. King of the Hill center plateau bonus
  if (isHillTile(actor.pos, next.hillTiles)) {
    const hillShieldCap = getClassShieldCap(actor.classId);
    const hillShieldGain = isShieldSpecialistClass(actor.classId) ? 90 : 65;
    actor.shield = Math.min(hillShieldCap, actor.shield + hillShieldGain);
    events.push({
      id: `ev_hill_${Date.now()}_${Math.random()}`,
      type: 'king_aura',
      actorId: actor.id,
      to: { ...actor.pos },
      value: hillShieldGain,
      label: `Colina +${hillShieldGain} Escudo`,
    });
  }

  // 2.5 Sudden Death Arena Erosion from Turn 12+ so stalemates cannot drag infinitely
  if (next.turnNumber >= SUDDEN_DEATH_TURN && actor.hp > 0) {
    actor.erosionPct = Math.min(60, actor.erosionPct + 10);
    actor.maxHp = Math.max(450, Math.round(actor.maxHp * 0.92));
    actor.hp = Math.min(actor.hp, actor.maxHp);
    const suddenDmg = 135 + (next.turnNumber - SUDDEN_DEATH_TURN) * 65;
    actor.hp = Math.max(0, actor.hp - suddenDmg);
    events.push({
      id: `ev_sd_${Date.now()}_${Math.random()}`,
      type: 'damage',
      targetId: actor.id,
      to: { ...actor.pos },
      value: suddenDmg,
      element: 'fuego',
      label: 'Muerte Súbita (Erosión)',
    });
  }

  // 3. Apply poison if ticking
  if (actor.poisonTicks > 0 && actor.hp > 0) {
    actor.poisonTicks -= 1;
    const { hpLost } = applyDamageWithShield(actor, actor.poisonDmg);
    events.push({
      id: `ev_psn_${Date.now()}_${Math.random()}`,
      type: 'damage',
      targetId: actor.id,
      to: { ...actor.pos },
      value: hpLost || actor.poisonDmg,
      element: 'aire',
      label: 'Veneno',
    });
  }

  // 4. Trigger own summons / turrets on arena
  const actorFatigueMult = getFatigueMultiplier(actor.fatiguePct);
  for (const ent of next.entities) {
    if (actor.hp <= 0 || enemy.hp <= 0) break;
    if (ent.ownerTeam === actor.team && (ent.kind === 'summon' || ent.kind === 'turret')) {
      const d = manhattan(ent.pos, enemy.pos);
      if (d <= 6) {
        const dmg = Math.max(1, Math.round(ent.power * (0.9 + rng() * 0.2) * actorFatigueMult));
        applyDamageWithShield(enemy, dmg);
        events.push({
          id: `ev_ent_${Date.now()}_${Math.random()}`,
          type: 'entity_trigger',
          actorId: actor.id,
          targetId: enemy.id,
          from: { ...ent.pos },
          to: { ...enemy.pos },
          value: dmg,
          element: ent.element,
          entityKind: ent.kind,
          label: ent.name,
        });
      }
    }
    // Check glyphs/bombs hitting enemy if enemy stands near them
    if (ent.ownerTeam === actor.team && (ent.kind === 'glyph' || ent.kind === 'bomb')) {
      if (manhattan(ent.pos, enemy.pos) <= ent.radius) {
        const dmg = Math.max(1, Math.round(ent.power * (0.9 + rng() * 0.2) * actorFatigueMult));
        applyDamageWithShield(enemy, dmg);
        events.push({
          id: `ev_trig_${Date.now()}_${Math.random()}`,
          type: 'entity_trigger',
          actorId: actor.id,
          targetId: enemy.id,
          from: { ...ent.pos },
          to: { ...enemy.pos },
          value: dmg,
          element: ent.element,
          entityKind: ent.kind,
          label: ent.name,
        });
        if (ent.kind === 'bomb') ent.ttl = 0;
      }
    }
  }

  // 5. Tactical Movement (skipped automatically if actor.mp <= 0)
  if (actor.hp > 0 && enemy.hp > 0 && actor.mp > 0) {
    const movePath = chooseBestMoveCell(
      actor,
      enemy,
      cls.archetype,
      next.obstacles,
      next.hillTiles,
      next.entities,
      next.gridSize,
    );
    if (movePath.length > 0) {
      const fromPos = { ...actor.pos };
      const dest = movePath[movePath.length - 1];
      actor.mp = Math.max(0, actor.mp - movePath.length);
      actor.pos = { ...dest };
      actor.facing = enemy.pos.x >= actor.pos.x ? 1 : -1;

      events.push({
        id: `ev_mv_${Date.now()}_${Math.random()}`,
        type: 'move',
        actorId: actor.id,
        from: fromPos,
        to: { ...dest },
      });

      // Check stepping on enemy trap (triggers even while invisible!)
      for (const ent of next.entities) {
        if (ent.ownerTeam !== actor.team && ent.kind === 'trap' && ent.ttl > 0 && manhattan(actor.pos, ent.pos) <= ent.radius) {
          applyDamageWithShield(actor, ent.power);
          ent.ttl = 0;
          events.push({
            id: `ev_trap_${Date.now()}_${Math.random()}`,
            type: 'entity_trigger',
            targetId: actor.id,
            from: { ...ent.pos },
            to: { ...actor.pos },
            value: ent.power,
            element: ent.element,
            entityKind: 'trap',
            label: ent.name,
          });
        }
      }
    }
  }

  // 6. Cast spells while PA allows (automatically skipped if actor.ap <= 0)
  let casts = 0;
  let apStealAttempts = 0;
  let mpStealAttempts = 0;
  const castsBySpellId: Record<string, number> = {};

  while (actor.hp > 0 && enemy.hp > 0 && actor.ap > 0 && casts < 4) {
    const spell = chooseBestSpell(actor, enemy, next.obstacles, next.entities, castsBySpellId);
    if (!spell) break;
    casts += 1;
    castsBySpellId[spell.id] = (castsBySpellId[spell.id] ?? 0) + 1;
    actor.ap -= spell.apCost;
    if (spell.cooldown > 0) {
      actor.cooldowns[spell.id] = spell.cooldown;
    }
    actor.facing = enemy.pos.x >= actor.pos.x ? 1 : -1;

    events.push({
      id: `ev_sp_${Date.now()}_${Math.random()}`,
      type: 'spell',
      actorId: actor.id,
      targetId: enemy.id,
      from: { ...actor.pos },
      to: { ...enemy.pos },
      spell,
      element: spell.element,
      label: spell.name,
    });

    const weather = next.weatherEnabled
      ? (WEATHER_BY_ID[next.weatherId] ?? WEATHER_BY_ID.despejado)
      : WEATHER_BY_ID.despejado;
    const shieldCap = getClassShieldCap(actor.classId);
    const specialistShieldMult = isShieldSpecialistClass(actor.classId) ? 1.45 : 1.15;

    if (spell.effectKind === 'invuln_melee') {
      actor.invulnMeleeTurns = 2;
      actor.shield = Math.min(shieldCap, actor.shield + 140);
      events.push({
        id: `ev_invm_${Date.now()}_${Math.random()}`,
        type: 'status',
        targetId: actor.id,
        to: { ...actor.pos },
        label: 'Invuln. CaC',
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: actor.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: 0,
        isCrit: false,
        statusTag: 'Invuln CaC',
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'invuln_ranged') {
      actor.invulnRangedTurns = 2;
      actor.shield = Math.min(shieldCap, actor.shield + 140);
      events.push({
        id: `ev_invr_${Date.now()}_${Math.random()}`,
        type: 'status',
        targetId: actor.id,
        to: { ...actor.pos },
        label: 'Invuln. Dist.',
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: actor.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: 0,
        isCrit: false,
        statusTag: 'Invuln Dist',
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'invisibility') {
      actor.invisibleTurns = 2;
      actor.mp = Math.min(actor.maxMp + 2, actor.mp + 1);
      events.push({
        id: `ev_invis_${Date.now()}_${Math.random()}`,
        type: 'status',
        targetId: actor.id,
        to: { ...actor.pos },
        label: '¡Invisible! +1 PM',
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: actor.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: 0,
        isCrit: false,
        statusTag: 'Invisible',
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'heal') {
      const baseHeal = spell.secondaryValue ?? 380;
      const mult = actor.element === 'fuego' || actor.element === 'agua' ? 1.2 : 1.05;
      const fatigueMult = getFatigueMultiplier(actor.fatiguePct);
      const healAmt = Math.max(1, Math.round(baseHeal * mult * weather.healMult * fatigueMult));
      actor.hp = Math.min(actor.maxHp, actor.hp + healAmt);
      events.push({
        id: `ev_heal_${Date.now()}_${Math.random()}`,
        type: 'heal',
        targetId: actor.id,
        to: { ...actor.pos },
        value: healAmt,
        element: spell.element,
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: actor.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: healAmt,
        isCrit: false,
        isHeal: true,
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'shield') {
      const shieldAmt = Math.max(
        1,
        Math.round((spell.secondaryValue ?? 320) * specialistShieldMult * weather.shieldMult),
      );
      actor.shield = Math.min(shieldCap, actor.shield + shieldAmt);
      events.push({
        id: `ev_sh_${Date.now()}_${Math.random()}`,
        type: 'shield',
        targetId: actor.id,
        to: { ...actor.pos },
        value: shieldAmt,
        element: spell.element,
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: actor.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: shieldAmt,
        isCrit: false,
        isShield: true,
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'glyph' || spell.effectKind === 'trap' || spell.effectKind === 'bomb') {
      const entPos = { ...enemy.pos };
      next.entities.push({
        id: `ent_${Date.now()}_${Math.random()}`,
        kind: spell.effectKind,
        ownerId: actor.id,
        ownerTeam: actor.team,
        element: spell.element,
        name: spell.name,
        pos: entPos,
        ttl: 3,
        power: spell.secondaryValue ?? 240,
        radius: spell.aoeRadius ?? 1,
      });
      events.push({
        id: `ev_es_${Date.now()}_${Math.random()}`,
        type: 'entity_spawn',
        actorId: actor.id,
        to: entPos,
        element: spell.element,
        entityKind: spell.effectKind,
        label: spell.name,
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: enemy.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: spell.secondaryValue ?? 240,
        isCrit: false,
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'summon' || spell.effectKind === 'turret' || spell.effectKind === 'portal') {
      const spawnCell = findBestAdjacentCell(actor.pos, actor.pos, next.obstacles, next.gridSize) ?? { ...actor.pos };
      next.entities.push({
        id: `ent_${Date.now()}_${Math.random()}`,
        kind: spell.effectKind,
        ownerId: actor.id,
        ownerTeam: actor.team,
        element: spell.element,
        name: spell.name,
        pos: spawnCell,
        ttl: 4,
        power: spell.secondaryValue ?? 200,
        radius: 1,
      });
      events.push({
        id: `ev_es_${Date.now()}_${Math.random()}`,
        type: 'entity_spawn',
        actorId: actor.id,
        to: spawnCell,
        element: spell.element,
        entityKind: spell.effectKind,
        label: spell.name,
      });
      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: enemy.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount: spell.secondaryValue ?? 0,
        isCrit: false,
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });
    } else if (spell.effectKind === 'leap') {
      const dest = findBestAdjacentCell(actor.pos, enemy.pos, next.obstacles, next.gridSize);
      if (dest && !posEq(dest, enemy.pos)) {
        const oldPos = { ...actor.pos };
        actor.pos = dest;
        events.push({
          id: `ev_leap_${Date.now()}_${Math.random()}`,
          type: 'move',
          actorId: actor.id,
          from: oldPos,
          to: dest,
        });
      }
      if (spell.secondaryValue && spell.id === 'forja_carga') {
        actor.shield = Math.min(shieldCap, actor.shield + Math.round(spell.secondaryValue * weather.shieldMult));
      }
      if (spell.maxDamage > 0) {
        if (actor.invisibleTurns > 0) {
          actor.invisibleTurns = 0;
        }
        const hitCheck = canDirectAttackHit(actor, enemy, spell);
        if (!hitCheck.hit) {
          const reasonLabel =
            hitCheck.reason === 'invisible'
              ? '¡Invisible!'
              : hitCheck.reason === 'invuln_melee'
                ? 'Invuln. CaC'
                : 'Invuln. Dist.';
          events.push({
            id: `ev_blk_${Date.now()}_${Math.random()}`,
            type: 'status',
            targetId: enemy.id,
            to: { ...enemy.pos },
            label: reasonLabel,
          });
          next.spellHistory.push({
            id: `sh_${Date.now()}_${Math.random()}`,
            turn: next.turnNumber,
            casterName: actor.username,
            casterClassId: actor.classId,
            targetName: enemy.username,
            spellName: spell.name,
            element: spell.element,
            effectKind: spell.effectKind,
            amount: 0,
            isCrit: false,
            statusTag: reasonLabel,
            iconUrl: spell.iconUrl,
            timestamp: Date.now(),
          });
        } else {
          if (hitCheck.revealed) {
            enemy.invisibleTurns = 0;
            events.push({
              id: `ev_rev_${Date.now()}_${Math.random()}`,
              type: 'status',
              targetId: enemy.id,
              to: { ...enemy.pos },
              label: '¡Revelado!',
            });
          }
          const { amount, isCrit } = computeSpellAmount(
            actor,
            spell,
            next.hillTiles,
            next.entities,
            rng,
            next.weatherId,
            next.weatherEnabled,
            enemy,
          );
          applyDamageWithShield(enemy, amount);
          events.push({
            id: `ev_dmg_${Date.now()}_${Math.random()}`,
            type: 'damage',
            actorId: actor.id,
            targetId: enemy.id,
            from: { ...actor.pos },
            to: { ...enemy.pos },
            value: amount,
            isCrit,
            element: spell.element,
          });
          next.spellHistory.push({
            id: `sh_${Date.now()}_${Math.random()}`,
            turn: next.turnNumber,
            casterName: actor.username,
            casterClassId: actor.classId,
            targetName: enemy.username,
            spellName: spell.name,
            element: spell.element,
            effectKind: spell.effectKind,
            amount,
            isCrit,
            iconUrl: spell.iconUrl,
            timestamp: Date.now(),
          });
        }
      } else {
        next.spellHistory.push({
          id: `sh_${Date.now()}_${Math.random()}`,
          turn: next.turnNumber,
          casterName: actor.username,
          casterClassId: actor.classId,
          targetName: actor.username,
          spellName: spell.name,
          element: spell.element,
          effectKind: spell.effectKind,
          amount: 0,
          isCrit: false,
          statusTag: 'Salto',
          iconUrl: spell.iconUrl,
          timestamp: Date.now(),
        });
      }
    } else {
      // Standard offensive damage / lifesteal / push / pull / ap_steal / mp_steal / range_steal
      if (actor.invisibleTurns > 0) {
        actor.invisibleTurns = 0;
      }
      const hitCheck = canDirectAttackHit(actor, enemy, spell);
      if (!hitCheck.hit) {
        const reasonLabel =
          hitCheck.reason === 'invisible'
            ? '¡Invisible!'
            : hitCheck.reason === 'invuln_melee'
              ? 'Invuln. CaC'
              : 'Invuln. Dist.';
        events.push({
          id: `ev_blk_${Date.now()}_${Math.random()}`,
          type: 'status',
          targetId: enemy.id,
          to: { ...enemy.pos },
          label: reasonLabel,
        });
        next.spellHistory.push({
          id: `sh_${Date.now()}_${Math.random()}`,
          turn: next.turnNumber,
          casterName: actor.username,
          casterClassId: actor.classId,
          targetName: enemy.username,
          spellName: spell.name,
          element: spell.element,
          effectKind: spell.effectKind,
          amount: 0,
          isCrit: false,
          statusTag: reasonLabel,
          iconUrl: spell.iconUrl,
          timestamp: Date.now(),
        });
        continue;
      }

      if (hitCheck.revealed) {
        enemy.invisibleTurns = 0;
        events.push({
          id: `ev_rev_${Date.now()}_${Math.random()}`,
          type: 'status',
          targetId: enemy.id,
          to: { ...enemy.pos },
          label: '¡Revelado!',
        });
      }

      const { amount, isCrit } = computeSpellAmount(
        actor,
        spell,
        next.hillTiles,
        next.entities,
        rng,
        next.weatherId,
        next.weatherEnabled,
        enemy,
      );
      applyDamageWithShield(enemy, amount);
      events.push({
        id: `ev_dmg_${Date.now()}_${Math.random()}`,
        type: 'damage',
        actorId: actor.id,
        targetId: enemy.id,
        from: { ...actor.pos },
        to: { ...enemy.pos },
        value: amount,
        isCrit,
        element: spell.element,
      });

      const statusNotes: string[] = [];

      if (spell.appliesErosion && enemy.hp > 0) {
        enemy.erosionPct = Math.min(55, enemy.erosionPct + 6);
        enemy.maxHp = Math.max(550, Math.round(enemy.maxHp * 0.94));
        enemy.hp = Math.min(enemy.hp, enemy.maxHp);
        statusNotes.push('Erosión');
      }

      if (spell.effectKind === 'ap_steal' && enemy.hp > 0) {
        const res = attemptStatRemoval(enemy.apParry, apStealAttempts, rng);
        apStealAttempts += 1;
        if (res.success) {
          const stealAmt = spell.secondaryValue ?? 1;
          enemy.nextApPenalty = Math.min(5, enemy.nextApPenalty + stealAmt);
          statusNotes.push(`-${stealAmt} PA`);
          events.push({
            id: `ev_aps_${Date.now()}_${Math.random()}`,
            type: 'status',
            targetId: enemy.id,
            to: { ...enemy.pos },
            label: `-${stealAmt} PA`,
          });
        } else {
          statusNotes.push('Esquiva PA');
          events.push({
            id: `ev_apdog_${Date.now()}_${Math.random()}`,
            type: 'status',
            targetId: enemy.id,
            to: { ...enemy.pos },
            label: 'Esquiva PA',
          });
        }
      } else if (spell.effectKind === 'mp_steal' && enemy.hp > 0) {
        const res = attemptStatRemoval(enemy.mpParry, mpStealAttempts, rng);
        mpStealAttempts += 1;
        if (res.success) {
          const stealAmt = spell.secondaryValue ?? 1;
          enemy.nextMpPenalty = Math.min(4, enemy.nextMpPenalty + stealAmt);
          statusNotes.push(`-${stealAmt} PM`);
          events.push({
            id: `ev_mps_${Date.now()}_${Math.random()}`,
            type: 'status',
            targetId: enemy.id,
            to: { ...enemy.pos },
            label: `-${stealAmt} PM`,
          });
        } else {
          statusNotes.push('Esquiva PM');
          events.push({
            id: `ev_mpdog_${Date.now()}_${Math.random()}`,
            type: 'status',
            targetId: enemy.id,
            to: { ...enemy.pos },
            label: 'Esquiva PM',
          });
        }
      }

      const rangeCut =
        spell.effectKind === 'range_steal'
          ? (spell.secondaryValue ?? spell.rangeDelta ?? 2)
          : (spell.rangeDelta ?? 0);
      if (rangeCut > 0 && enemy.hp > 0) {
        enemy.rangePenalty = Math.min(4, enemy.rangePenalty + rangeCut);
        enemy.rangePenaltyTurns = 2;
        statusNotes.push(`-${rangeCut} Alc`);
        events.push({
          id: `ev_rngs_${Date.now()}_${Math.random()}`,
          type: 'status',
          targetId: enemy.id,
          to: { ...enemy.pos },
          label: `-${rangeCut} Alc`,
        });
      }

      next.spellHistory.push({
        id: `sh_${Date.now()}_${Math.random()}`,
        turn: next.turnNumber,
        casterName: actor.username,
        casterClassId: actor.classId,
        targetName: enemy.username,
        spellName: spell.name,
        element: spell.element,
        effectKind: spell.effectKind,
        amount,
        isCrit,
        statusTag: statusNotes.length > 0 ? statusNotes.join(' · ') : undefined,
        iconUrl: spell.iconUrl,
        timestamp: Date.now(),
      });

      if (spell.effectKind === 'lifesteal') {
        const healAmt = Math.max(1, Math.round(amount * 0.42 * weather.healMult));
        actor.hp = Math.min(actor.maxHp, actor.hp + healAmt);
        events.push({
          id: `ev_ls_${Date.now()}_${Math.random()}`,
          type: 'heal',
          targetId: actor.id,
          to: { ...actor.pos },
          value: healAmt,
          element: spell.element,
        });
      } else if (spell.effectKind === 'push' && enemy.hp > 0) {
        const dir = getPushDirection(actor.pos, enemy.pos);
        const { newPos, collisionDamage } = moveTargetByPush(
          enemy,
          dir,
          spell.secondaryValue ?? 1,
          next.obstacles,
          actor,
          next.gridSize,
        );
        if (!posEq(newPos, enemy.pos)) {
          enemy.pos = newPos;
          events.push({
            id: `ev_push_${Date.now()}_${Math.random()}`,
            type: 'push',
            targetId: enemy.id,
            to: newPos,
          });
        }
        if (collisionDamage > 0) {
          applyDamageWithShield(enemy, collisionDamage);
          events.push({
            id: `ev_col_${Date.now()}_${Math.random()}`,
            type: 'damage',
            targetId: enemy.id,
            to: { ...enemy.pos },
            value: collisionDamage,
            element: 'tierra',
            label: 'Daño de empuje',
          });
        }
      } else if (spell.effectKind === 'pull' && enemy.hp > 0) {
        const dir = getPushDirection(enemy.pos, actor.pos);
        const { newPos } = moveTargetByPush(
          enemy,
          dir,
          spell.secondaryValue ?? 1,
          next.obstacles,
          actor,
          next.gridSize,
        );
        if (!posEq(newPos, enemy.pos)) {
          enemy.pos = newPos;
          events.push({
            id: `ev_pull_${Date.now()}_${Math.random()}`,
            type: 'push',
            targetId: enemy.id,
            to: newPos,
          });
        }
      } else if (spell.secondaryValue && (spell.id === 'sram_veneno' || spell.id === 'sadi_viento')) {
        enemy.poisonTicks = 2;
        enemy.poisonDmg = Math.max(1, Math.round(spell.secondaryValue * actorFatigueMult));
      }
    }
  }

  // 7. Decay entities TTL
  next.entities = next.entities
    .map((e) => ({ ...e, ttl: e.ttl - 1 }))
    .filter((e) => e.ttl > 0);

  // 8. Check KO & King of the Hill Resolution!
  if (next.king.hp <= 0 || next.challenger.hp <= 0) {
    const kingWon = next.challenger.hp <= 0;
    const winner = kingWon ? next.king : next.challenger;
    const loser = kingWon ? next.challenger : next.king;
    const loserCls = CLASS_BY_ID[loser.classId].name;
    const winnerCls = CLASS_BY_ID[winner.classId].name;

    events.push({
      id: `ev_ko_${Date.now()}_${Math.random()}`,
      type: 'ko',
      actorId: winner.id,
      targetId: loser.id,
      to: { ...loser.pos },
      label: `${loser.username} derrotado`,
    });

    // Update leaderboard, recent 50 matches & streak
    let updatedBoard = resetLoserStreakOnLeaderboard(next.leaderboard, loser.username);
    const lbResult = recordVictoryOnLeaderboard(updatedBoard, winner);
    updatedBoard = lbResult.updated;
    next.leaderboard = updatedBoard;
    next.lastWinnerUsername = winner.username;
    next.recentMatches = [
      ...next.recentMatches,
      {
        id: `m_${Date.now()}_${Math.random()}`,
        winnerUsername: winner.username,
        winnerClassId: winner.classId,
        loserUsername: loser.username,
        loserClassId: loser.classId,
        timestamp: Date.now(),
      },
    ].slice(-50);

    // Winner remains/becomes King with King's Fatigue applied based on streak
    const refreshedKing = createCombatant(
      {
        id: winner.id,
        username: winner.username,
        classId: winner.classId,
        element: winner.element,
        gender: winner.gender,
      },
      'king',
      lbResult.newStreak,
      lbResult.newlyUnlockedTitle ?? winner.titleUnlocked,
    );

    next.king = refreshedKing;
    next.entities = [];
    next.matchesCompleted += 1;

    const fatigueSuffix =
      refreshedKing.fatiguePct > 0
        ? ` 😮‍💨 Fatiga acumulada: -${refreshedKing.fatiguePct}% Daño y Curas.`
        : '';

    next.chat.push({
      id: `bot_ko_${Date.now()}_${Math.random()}`,
      author: 'Árbitro Colina',
      text: `🏆 @${winner.username} (${winnerCls}) derrota a @${loser.username} — Racha: ${lbResult.newStreak}. 🔓 ¡Clase ${loserCls} desbloqueada!${fatigueSuffix}`,
      kind: 'combat',
      timestamp: Date.now(),
    });

    if (lbResult.brokePersonalRecord) {
      const nowTs = Date.now();
      next.lastPersonalRecord = {
        id: `rec_${nowTs}_${Math.random()}`,
        username: winner.username,
        newStreak: lbResult.newStreak,
        previousBest: lbResult.previousBestStreak,
        timestamp: nowTs,
      };
      events.push({
        id: `ev_rec_${nowTs}_${Math.random()}`,
        type: 'personal_record',
        actorId: winner.id,
        value: lbResult.newStreak,
        label: `Nuevo récord personal: ${lbResult.newStreak}`,
      });
      next.chat.push({
        id: `bot_rec_${nowTs}_${Math.random()}`,
        author: 'Bot Colina',
        text: `✨ ¡Nuevo récord personal para @${winner.username}: ${lbResult.newStreak} victorias seguidas (marca anterior: ${lbResult.previousBestStreak})!`,
        kind: 'reward',
        timestamp: nowTs,
      });
    }

    if (next.weatherEnabled && next.matchesCompleted > 0 && next.matchesCompleted % WEATHER_CYCLE_MATCHES === 0) {
      next.weatherId = pickNextWeather(next.weatherId, rng);
      const nextWeather = WEATHER_BY_ID[next.weatherId];
      events.push({
        id: `ev_weather_${Date.now()}_${Math.random()}`,
        type: 'weather_change',
        label: nextWeather.name,
      });
      next.chat.push({
        id: `bot_wx_${Date.now()}_${Math.random()}`,
        author: 'Clima Krosmoz',
        text: `🌦️ ¡Cambio de clima tras ${next.matchesCompleted} combates! Nuevo clima: ${nextWeather.name} (${nextWeather.effectSummary}).`,
        kind: 'bot',
        timestamp: Date.now(),
      });
    }

    if (lbResult.newlyUnlockedTitle) {
      events.push({
        id: `ev_streak10_${Date.now()}_${Math.random()}`,
        type: 'streak_reward',
        actorId: winner.id,
        value: lbResult.newStreak,
        label: lbResult.newlyUnlockedTitle,
      });
      next.chat.push({
        id: `bot_r10_${Date.now()}_${Math.random()}`,
        author: 'Anuncio Krosmoz',
        text: `👑 ¡RACHA DE 10! @${winner.username} desbloquea el título único "${lbResult.newlyUnlockedTitle}" en el stream!`,
        kind: 'reward',
        timestamp: Date.now(),
      });
      next.recentBanner = {
        title: `¡${winner.username} alcanza 10 victorias!`,
        subtitle: `Título único desbloqueado: ${lbResult.newlyUnlockedTitle}`,
        kind: 'streak10',
        expiresAt: Date.now() + 5500,
      };
    } else {
      next.recentBanner = {
        title: `${winner.username} mantiene la Colina (${lbResult.newStreak} racha)`,
        subtitle: `${loserCls} desbloqueada para el chat`,
        kind: 'victory',
        expiresAt: Date.now() + 3000,
      };
    }

    // Pull next challenger from queue if available & rotate thematic arena
    if (next.queue.length > 0) {
      const [nextFighter, ...rest] = next.queue;
      next.queue = rest;
      next.challenger = createCombatant(nextFighter, 'challenger', 0, null);
      next.phase = 'fighting';
      next.activeTurn = refreshedKing.streak >= 2 ? 'challenger' : 'king';
      next.turnNumber = 1;
      next.arenaThemeId = pickNextArenaTheme(next.arenaThemeId, rng);
      const nextCls = CLASS_BY_ID[nextFighter.classId].name;
      const nextThemeName = ARENA_THEME_BY_ID[next.arenaThemeId].name;
      next.chat.push({
        id: `bot_next_${Date.now()}_${Math.random()}`,
        author: 'Árbitro Colina',
        text: `⚔️ Arena: ${nextThemeName} · Entra @${nextFighter.username} (${nextCls} ${ELEMENT_LABELS[nextFighter.element].label}) a desafiar al Rey.`,
        kind: 'bot',
        timestamp: Date.now(),
      });
    } else {
      next.challenger = null;
      next.phase = 'awaiting';
      next.turnNumber = 1;
    }

    return { nextState: next, events };
  }

  // 9. Advance turn
  if (next.activeTurn === 'king') {
    next.activeTurn = 'challenger';
  } else {
    next.activeTurn = 'king';
    next.turnNumber += 1;
  }

  return { nextState: next, events };
}
