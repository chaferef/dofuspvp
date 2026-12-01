export type ClassId =
  | 'feca'
  | 'osamodas'
  | 'anutrof'
  | 'sram'
  | 'xelor'
  | 'zurcarak'
  | 'aniripsa'
  | 'yopuka'
  | 'ocra'
  | 'sadida'
  | 'sacrogrito'
  | 'pandawa'
  | 'tymador'
  | 'zobal'
  | 'steamer'
  | 'selotrop'
  | 'hipermago'
  | 'uginak'
  | 'forjalanza';

export type ElementType = 'fuego' | 'agua' | 'tierra' | 'aire' | 'multi';

export type SpellElement = 'fuego' | 'agua' | 'tierra' | 'aire';

export type Gender = 'male' | 'female';

export type SpellEffectKind =
  | 'damage'
  | 'lifesteal'
  | 'shield'
  | 'heal'
  | 'push'
  | 'pull'
  | 'leap'
  | 'glyph'
  | 'trap'
  | 'bomb'
  | 'turret'
  | 'portal'
  | 'summon'
  | 'ap_steal'
  | 'mp_steal'
  | 'range_steal'
  | 'invuln_melee'
  | 'invuln_ranged'
  | 'invisibility';

export interface SpellDef {
  id: string;
  name: string;
  element: SpellElement;
  apCost: number;
  minRange: number;
  maxRange: number;
  minDamage: number;
  maxDamage: number;
  cooldown: number;
  maxCastPerTurn?: number;
  effectKind: SpellEffectKind;
  secondaryValue?: number; // shield amount, heal amount, push/pull cells, poison dmg, AP/PM/AL amount
  aoeRadius?: number;
  rangeDelta?: number;
  revealsInvisible?: boolean;
  appliesErosion?: boolean;
  requiresLos: boolean;
  description: string;
  dofusDbId?: number;
  iconUrl?: string;
  isUtility?: boolean;
  isMultiElement?: boolean;
  slot?: 'base' | 'variant';
  pairIndex?: number;
}

export interface SpellVariantPair {
  pairIndex: number;
  base: SpellDef;
  variant: SpellDef;
}

export interface ClassDef {
  id: ClassId;
  dofusDbBreedId?: number;
  name: string;
  role: string;
  archetype: 'tank' | 'bruiser' | 'ranged' | 'tactical' | 'summoner' | 'support';
  imagePath: string;
  accentColor: string;
  baseHp: number;
  baseAp: number;
  baseMp: number;
  initiative: number;
  aliases: string[];
  spells: SpellDef[];
  spellPairs?: SpellVariantPair[];
}

export interface GridPos {
  x: number;
  y: number;
}

export interface Combatant {
  id: string;
  username: string;
  classId: ClassId;
  element: ElementType;
  gender: Gender;
  team: 'king' | 'challenger';
  pos: GridPos;
  hp: number;
  maxHp: number;
  shield: number;
  ap: number;
  maxAp: number;
  mp: number;
  maxMp: number;
  resistances: Record<SpellElement, number>;
  apParry: number;
  mpParry: number;
  nextApPenalty: number;
  nextMpPenalty: number;
  rangePenalty: number;
  rangePenaltyTurns: number;
  invulnMeleeTurns: number;
  invulnRangedTurns: number;
  invisibleTurns: number;
  erosionPct: number;
  poisonTicks: number;
  poisonDmg: number;
  damageBuffPct: number;
  cooldowns: Record<string, number>;
  activeSpells?: SpellDef[];
  streak: number;
  fatiguePct: number;
  titleUnlocked: string | null;
  facing: 1 | -1;
}

export interface MatchRecord {
  id: string;
  winnerUsername: string;
  winnerClassId: ClassId;
  loserUsername: string;
  loserClassId: ClassId;
  timestamp: number;
}

export interface SpellLogEntry {
  id: string;
  turn: number;
  casterName: string;
  casterClassId: ClassId;
  targetName: string;
  spellName: string;
  element: SpellElement;
  effectKind: SpellEffectKind;
  amount: number;
  isCrit: boolean;
  isHeal?: boolean;
  isShield?: boolean;
  statusTag?: string;
  iconUrl?: string;
  timestamp: number;
}

export type BoardEntityKind = 'glyph' | 'trap' | 'bomb' | 'turret' | 'portal' | 'summon';

export interface BoardEntity {
  id: string;
  kind: BoardEntityKind;
  ownerId: string;
  ownerTeam: 'king' | 'challenger';
  element: SpellElement;
  name: string;
  pos: GridPos;
  ttl: number;
  power: number;
  radius: number;
}

export interface QueuedFighter {
  id: string;
  username: string;
  classId: ClassId;
  element: ElementType;
  gender: Gender;
  joinedAt: number;
}

export interface LeaderboardEntry {
  username: string;
  wins: number;
  currentStreak: number;
  bestStreak: number;
  lastClassId: ClassId;
  lastElement: ElementType;
  specialTitle: string | null;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  author: string;
  text: string;
  kind: 'viewer' | 'bot' | 'reward' | 'combat';
  timestamp: number;
}

export interface CombatEvent {
  id: string;
  type:
    | 'move'
    | 'spell'
    | 'damage'
    | 'heal'
    | 'shield'
    | 'status'
    | 'entity_spawn'
    | 'entity_trigger'
    | 'push'
    | 'ko'
    | 'turn_start'
    | 'king_aura'
    | 'streak_reward'
    | 'weather_change'
    | 'personal_record';
  actorId?: string;
  targetId?: string;
  from?: GridPos;
  to?: GridPos;
  spell?: SpellDef;
  value?: number;
  isCrit?: boolean;
  label?: string;
  element?: SpellElement;
  entityKind?: BoardEntityKind;
}

export type ArenaPhase = 'awaiting' | 'fighting' | 'intermission';

export type ArenaThemeId =
  | 'pradera'
  | 'brakmar'
  | 'bonta'
  | 'sufokia'
  | 'espacio'
  | 'bosque'
  | 'playa'
  | 'anutropia'
  | 'xelorium'
  | 'osavora'
  | 'zurcalia'
  | 'sramvil';

export type WeatherId = 'lluvia' | 'niebla' | 'viento' | 'tormenta' | 'despejado';

export interface PersonalRecordNotice {
  id: string;
  username: string;
  newStreak: number;
  previousBest: number;
  timestamp: number;
}

export interface ArenaState {
  gridSize: number;
  arenaThemeId: ArenaThemeId;
  weatherId: WeatherId;
  weatherEnabled: boolean;
  matchesCompleted: number;
  obstacles: GridPos[];
  hillTiles: GridPos[];
  king: Combatant | null;
  challenger: Combatant | null;
  activeTurn: 'king' | 'challenger';
  turnNumber: number;
  phase: ArenaPhase;
  entities: BoardEntity[];
  queue: QueuedFighter[];
  leaderboard: LeaderboardEntry[];
  recentMatches: MatchRecord[];
  spellHistory: SpellLogEntry[];
  chat: ChatMessage[];
  lastWinnerUsername: string | null;
  lastPersonalRecord: PersonalRecordNotice | null;
  recentBanner: {
    title: string;
    subtitle: string;
    kind: 'victory' | 'streak10' | 'unlock';
    expiresAt: number;
  } | null;
}

export type SimSpeed = 1 | 2 | 4;
