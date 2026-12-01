import type { ClassId, SpellDef, SpellEffectKind, SpellElement, SpellVariantPair } from '../types/game';

export const DOFUSDB_BREED_ID_BY_CLASS: Record<ClassId, number> = {
  feca: 1,
  osamodas: 2,
  anutrof: 3,
  sram: 4,
  xelor: 5,
  zurcarak: 6,
  aniripsa: 7,
  yopuka: 8,
  ocra: 9,
  sadida: 10,
  sacrogrito: 11,
  pandawa: 12,
  tymador: 13,
  zobal: 14,
  steamer: 15,
  selotrop: 16,
  hipermago: 17,
  uginak: 18,
  forjalanza: 20,
};

export interface DofusDbCatalog {
  syncedAt: string;
  source: string;
  breeds: Record<ClassId, SpellVariantPair[]>;
}

interface RawDofusDbEffect {
  effectId: number;
  effectElement?: number;
  diceNum?: number;
  diceSide?: number;
  value?: number;
  zoneDescr?: {
    param1?: number;
  };
}

interface RawDofusDbSpellLevel {
  id: number;
  spellId: number;
  apCost?: number;
  minRange?: number;
  range?: number;
  minCastInterval?: number;
  maxCastPerTurn?: number;
  maxCastPerTarget?: number;
  castTestLos?: boolean;
  effects?: RawDofusDbEffect[];
}

interface RawDofusDbSpell {
  id: number;
  img?: string;
  spellLevels?: number[];
  name?: { es?: string; en?: string; fr?: string };
  description?: { es?: string; en?: string; fr?: string };
}

interface RawDofusDbVariant {
  id: number;
  breedId: number;
  spells: RawDofusDbSpell[];
}

const DAMAGE_EFFECT_TO_ELEMENT: Record<number, SpellElement | 'neutral'> = {
  96: 'agua',
  97: 'tierra',
  98: 'aire',
  99: 'fuego',
  100: 'neutral',
};

const LIFESTEAL_EFFECT_TO_ELEMENT: Record<number, SpellElement | 'neutral'> = {
  91: 'agua',
  92: 'tierra',
  93: 'aire',
  94: 'fuego',
  95: 'neutral',
};

const FALLBACK_CLASS_ELEMENT: Record<ClassId, SpellElement> = {
  feca: 'fuego',
  osamodas: 'fuego',
  anutrof: 'agua',
  sram: 'tierra',
  xelor: 'agua',
  zurcarak: 'fuego',
  aniripsa: 'fuego',
  yopuka: 'tierra',
  ocra: 'aire',
  sadida: 'tierra',
  sacrogrito: 'fuego',
  pandawa: 'tierra',
  tymador: 'fuego',
  zobal: 'tierra',
  steamer: 'fuego',
  selotrop: 'aire',
  hipermago: 'fuego',
  uginak: 'tierra',
  forjalanza: 'agua',
};

export function sanitizeDofusDbDescription(raw: string): string {
  return raw
    .replace(/\{\{spell,\d+,\d+::([^}]+)\}\}/g, '$1')
    .replace(/<sprite[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[#?\d+\]/g, '')
    .replace(/•/g, '·')
    .replace(/\s+/g, ' ')
    .trim();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function inferElementFromText(text: string, fallback: SpellElement): SpellElement {
  const lower = text.toLowerCase();
  if (/\bfuego\b/.test(lower)) return 'fuego';
  if (/\bagua\b/.test(lower)) return 'agua';
  if (/\btierra\b|\bneutral\b/.test(lower)) return 'tierra';
  if (/\baire\b/.test(lower)) return 'aire';
  return fallback;
}

export function mapDofusDbSpellToSpellDef(
  rawSpell: RawDofusDbSpell,
  rawLevel: RawDofusDbSpellLevel | undefined,
  classId: ClassId,
  slot: 'base' | 'variant',
  pairIndex: number,
): SpellDef {
  const name = (rawSpell.name?.es || rawSpell.name?.en || rawSpell.name?.fr || `Hechizo ${rawSpell.id}`).trim();
  const rawDesc = rawSpell.description?.es || rawSpell.description?.en || rawSpell.description?.fr || '';
  const description = sanitizeDofusDbDescription(rawDesc) || `${name} de ${classId}.`;
  const lowerDesc = description.toLowerCase();
  const lowerName = name.toLowerCase();
  const effects = rawLevel?.effects ?? [];

  const damageElements = new Set<SpellElement>();
  let totalRawMinDmg = 0;
  let totalRawMaxDmg = 0;
  let hasLifesteal = false;
  let hasHeal = false;
  let hasShield = false;
  let hasInvulnMelee = false;
  let hasInvulnRanged = false;
  let hasInvisibility = false;
  let revealsInvisible = false;
  let appliesErosion = false;
  let hasApSteal = false;
  let hasMpSteal = false;
  let rangeStealAmount = 0;
  let pushCells = 0;
  let pullCells = 0;
  let hasLeap = false;
  let hasSummon = false;
  let hasGlyph = false;
  let hasTrap = false;
  let hasBomb = false;
  let hasPortal = false;
  let hasTurret = false;
  let maxAoe = 0;

  for (const ef of effects) {
    const eid = ef.effectId;
    const d1 = ef.diceNum ?? ef.value ?? 0;
    const d2 = ef.diceSide && ef.diceSide > d1 ? ef.diceSide : d1;

    if (ef.zoneDescr?.param1 && ef.zoneDescr.param1 >= 1 && ef.zoneDescr.param1 <= 4) {
      maxAoe = Math.max(maxAoe, Math.min(2, ef.zoneDescr.param1));
    }

    const dmgEl = DAMAGE_EFFECT_TO_ELEMENT[eid];
    if (dmgEl) {
      const resolved = dmgEl === 'neutral' ? FALLBACK_CLASS_ELEMENT[classId] : dmgEl;
      damageElements.add(resolved);
      if (d1 > 0) {
        totalRawMinDmg += d1;
        totalRawMaxDmg += d2;
      }
      continue;
    }

    const lsEl = LIFESTEAL_EFFECT_TO_ELEMENT[eid];
    if (lsEl) {
      const resolved = lsEl === 'neutral' ? FALLBACK_CLASS_ELEMENT[classId] : lsEl;
      damageElements.add(resolved);
      hasLifesteal = true;
      if (d1 > 0) {
        totalRawMinDmg += d1;
        totalRawMaxDmg += d2;
      }
      continue;
    }

    if (eid === 108 || eid === 81 || eid === 1109) {
      hasHeal = true;
    } else if (eid === 1020 || eid === 1039 || eid === 1040) {
      hasShield = true;
    } else if (eid === 150) {
      hasInvisibility = true;
    } else if (eid === 101 || eid === 168 || eid === 1079) {
      hasApSteal = true;
    } else if (eid === 127 || eid === 77 || eid === 1080) {
      hasMpSteal = true;
    } else if (eid === 116 || eid === 320) {
      rangeStealAmount = Math.max(rangeStealAmount, clamp(d1 || 2, 1, 3));
    } else if (eid === 5) {
      pushCells = Math.max(pushCells, clamp(d1 || 1, 1, 3));
    } else if (eid === 6) {
      pullCells = Math.max(pullCells, clamp(d1 || 1, 1, 3));
    } else if (eid === 4 || eid === 8 || eid === 783) {
      hasLeap = true;
    } else if (eid === 401) {
      hasGlyph = true;
    } else if (eid === 400) {
      hasTrap = true;
    } else if (eid === 1008) {
      hasBomb = true;
    } else if (eid === 1099) {
      hasPortal = true;
    } else if (eid === 181 || eid === 405) {
      hasSummon = true;
    }
  }

  // Text cues for DofusDB spells whose mechanics sit inside sub-scripts
  if (lowerDesc.includes('invulnerable en cuerpo a cuerpo') || lowerName === 'barricada') {
    hasInvulnMelee = true;
  }
  if (lowerDesc.includes('invulnerable a distancia') || lowerName === 'bastión') {
    hasInvulnRanged = true;
  }
  if (lowerDesc.includes('revela a las entidades invisibles') || lowerDesc.includes('desvela a las entidades invisibles')) {
    revealsInvisible = true;
  }
  if (
    !revealsInvisible &&
    (lowerDesc.includes('vuelve invisible') ||
      lowerDesc.includes('vuelve a los aliados invisibles') ||
      lowerName === 'invisibilidad' ||
      lowerName === 'bruma' ||
      lowerName === 'túnel de fortuna')
  ) {
    hasInvisibility = true;
  }
  if (lowerDesc.includes('erosiona')) {
    appliesErosion = true;
  }
  if (lowerDesc.includes('escudo') || lowerDesc.includes('reduce los daños') || lowerDesc.includes('reduce todo tipo de daños')) {
    hasShield = true;
  }
  if (lowerDesc.includes('cura') || lowerDesc.includes('devuelve pdv') || lowerDesc.includes('restaura pdv') || lowerDesc.includes('regenera')) {
    hasHeal = true;
  }
  if (lowerDesc.includes('retira pa')) hasApSteal = true;
  if (lowerDesc.includes('retira pm') || lowerDesc.includes('inmoviliza')) hasMpSteal = true;
  if (lowerDesc.includes('retira alcance') || lowerDesc.includes('disminuye el alcance')) {
    rangeStealAmount = Math.max(rangeStealAmount, 2);
  }
  if (lowerDesc.includes('glifo')) hasGlyph = true;
  if (lowerDesc.includes('trampa')) hasTrap = true;
  if (lowerDesc.includes('bomba')) hasBomb = true;
  if (lowerDesc.includes('torreta') || lowerDesc.includes('arponeadora') || lowerDesc.includes('guardiana')) {
    hasTurret = true;
  }
  if (lowerDesc.includes('portal') && classId === 'selotrop') hasPortal = true;
  if (
    (/\binvoca\b/i.test(lowerDesc) || lowerDesc.includes('invocación')) &&
    !hasBomb &&
    !hasTurret &&
    !hasPortal &&
    !lowerDesc.includes('desinvoca')
  ) {
    hasSummon = true;
  }
  if (
    (lowerDesc.includes('teletransporta') || lowerDesc.includes('salta') || lowerDesc.includes('acerca el lanzador') || lowerDesc.includes('aleja al lanzador')) &&
    totalRawMaxDmg === 0
  ) {
    hasLeap = true;
  }

  const isMultiElement =
    damageElements.size > 1 ||
    lowerDesc.includes('mejor elemento') ||
    lowerDesc.includes('todos los elementos');

  const isUtility = totalRawMaxDmg === 0 || isMultiElement;

  const element: SpellElement =
    damageElements.size >= 1
      ? Array.from(damageElements)[0]
      : inferElementFromText(description, FALLBACK_CLASS_ELEMENT[classId]);

  const apCost = clamp(rawLevel?.apCost ?? 3, 1, 6);
  const minRange = clamp(rawLevel?.minRange ?? 1, 0, 8);
  const maxRange = Math.max(minRange, clamp(rawLevel?.range ?? 5, 0, 9));
  const cooldown = clamp(rawLevel?.minCastInterval ?? 0, 0, 6);
  const requiresLos = rawLevel?.castTestLos ?? true;

  const elemDivisor = damageElements.size > 1 ? damageElements.size : 1;
  const avgRawMin = totalRawMinDmg / elemDivisor;
  const avgRawMax = totalRawMaxDmg / elemDivisor;
  const hasDamage = totalRawMaxDmg > 0;
  let minDamage = 0;
  let maxDamage = 0;
  if (hasDamage) {
    minDamage = clamp(Math.round(avgRawMin * 10.2), 140, 420);
    maxDamage = clamp(Math.round(avgRawMax * 10.6), minDamage + 20, 470);
  }

  const isShieldSpecialist = classId === 'feca' || classId === 'zobal';
  let effectKind: SpellEffectKind = 'damage';
  let secondaryValue: number | undefined;

  if (hasInvulnMelee) {
    effectKind = 'invuln_melee';
    secondaryValue = 1;
  } else if (hasInvulnRanged) {
    effectKind = 'invuln_ranged';
    secondaryValue = 1;
  } else if (hasInvisibility && !hasDamage) {
    effectKind = 'invisibility';
    secondaryValue = 2;
  } else if (hasBomb && classId === 'tymador') {
    effectKind = 'bomb';
    secondaryValue = clamp(Math.max(210, minDamage || 230), 190, 290);
  } else if (hasTurret && classId === 'steamer') {
    effectKind = 'turret';
    secondaryValue = 195;
  } else if (hasPortal && classId === 'selotrop') {
    effectKind = 'portal';
    secondaryValue = 25;
  } else if (hasTrap && (lowerName.includes('trampa') || !hasDamage)) {
    effectKind = 'trap';
    secondaryValue = clamp(Math.max(200, minDamage || 235), 190, 290);
  } else if (hasShield && !hasDamage && !lowerName.includes('glifo')) {
    effectKind = 'shield';
    secondaryValue = isShieldSpecialist
      ? clamp(380 + apCost * 48, 380, 580)
      : clamp(270 + apCost * 32, 270, 420);
  } else if (hasGlyph) {
    effectKind = 'glyph';
    secondaryValue = clamp(Math.max(195, minDamage || 215), 180, 270);
  } else if (hasSummon && !hasDamage) {
    effectKind = 'summon';
    secondaryValue = 190;
  } else if (hasHeal && !hasDamage) {
    effectKind = 'heal';
    secondaryValue = clamp(290 + apCost * 30, 280, 430);
  } else if (hasLeap && !hasDamage) {
    effectKind = 'leap';
  } else if (hasLifesteal) {
    effectKind = 'lifesteal';
  } else if (hasApSteal) {
    effectKind = 'ap_steal';
    secondaryValue = 1;
    if (!hasDamage) {
      minDamage = 175;
      maxDamage = 215;
    }
  } else if (hasMpSteal) {
    effectKind = 'mp_steal';
    secondaryValue = 1;
    if (!hasDamage) {
      minDamage = 175;
      maxDamage = 215;
    }
  } else if (rangeStealAmount > 0 && !hasDamage) {
    effectKind = 'range_steal';
    secondaryValue = rangeStealAmount;
    minDamage = 155;
    maxDamage = 190;
  } else if (pushCells > 0) {
    effectKind = 'push';
    secondaryValue = pushCells;
  } else if (pullCells > 0) {
    effectKind = 'pull';
    secondaryValue = pullCells;
  } else if (!hasDamage) {
    if (appliesErosion) {
      effectKind = 'damage';
      minDamage = 145;
      maxDamage = 180;
    } else {
      // Protective/utility buff (e.g. power, AP/PM/range boost)
      effectKind = 'shield';
      secondaryValue = isShieldSpecialist ? 360 : 250;
    }
  }

  // Respect authentic DofusDB per-turn / per-target limits (capped to prevent spam in 1v1 auto-combat)
  const rawPerTurn = rawLevel?.maxCastPerTurn && rawLevel.maxCastPerTurn > 0 ? rawLevel.maxCastPerTurn : 99;
  const rawPerTarget = rawLevel?.maxCastPerTarget && rawLevel.maxCastPerTarget > 0 ? rawLevel.maxCastPerTarget : 99;
  const authenticLimit = Math.min(rawPerTurn, rawPerTarget);
  const isOnePerTurnUtility =
    effectKind === 'shield' ||
    effectKind === 'invuln_melee' ||
    effectKind === 'invuln_ranged' ||
    effectKind === 'invisibility' ||
    effectKind === 'summon' ||
    effectKind === 'turret' ||
    effectKind === 'portal' ||
    effectKind === 'glyph' ||
    effectKind === 'trap' ||
    effectKind === 'bomb' ||
    (!hasDamage && appliesErosion);
  const maxCastPerTurn = isOnePerTurnUtility
    ? 1
    : clamp(authenticLimit < 99 ? authenticLimit : apCost <= 2 ? 3 : 2, 1, 3);

  const effectiveCooldown =
    effectKind === 'invuln_melee' || effectKind === 'invuln_ranged'
      ? Math.max(cooldown, 3)
      : effectKind === 'invisibility'
        ? Math.max(cooldown, 3)
        : cooldown;

  return {
    id: `ddb_${classId}_${rawSpell.id}`,
    dofusDbId: rawSpell.id,
    iconUrl: rawSpell.img,
    name,
    element,
    apCost,
    minRange,
    maxRange,
    minDamage,
    maxDamage,
    cooldown: effectiveCooldown,
    maxCastPerTurn,
    effectKind,
    secondaryValue,
    aoeRadius: maxAoe > 0 ? maxAoe : undefined,
    rangeDelta: rangeStealAmount > 0 ? rangeStealAmount : undefined,
    revealsInvisible: revealsInvisible || undefined,
    appliesErosion: appliesErosion || undefined,
    requiresLos,
    description,
    isUtility,
    isMultiElement,
    slot,
    pairIndex,
  };
}

export async function fetchBreedSpellPairsFromDofusDb(
  breedId: number,
  classId: ClassId,
): Promise<SpellVariantPair[]> {
  const variantsRes = await fetch(`https://api.dofusdb.fr/spell-variants?breedId=${breedId}&$limit=50`);
  if (!variantsRes.ok) {
    throw new Error(`DofusDB spell-variants HTTP ${variantsRes.status}`);
  }
  const variantsJson = (await variantsRes.json()) as { data: RawDofusDbVariant[] };
  const rawPairs = variantsJson.data ?? [];

  const levelIds: number[] = [];
  for (const pair of rawPairs) {
    for (const sp of pair.spells ?? []) {
      const lastLvl = sp.spellLevels?.[sp.spellLevels.length - 1];
      if (typeof lastLvl === 'number') {
        levelIds.push(lastLvl);
      }
    }
  }

  const levelsById = new Map<number, RawDofusDbSpellLevel>();
  for (let i = 0; i < levelIds.length; i += 40) {
    const chunk = levelIds.slice(i, i + 40);
    const qs = chunk.map((id) => `id[$in]=${id}`).join('&');
    const lvlRes = await fetch(`https://api.dofusdb.fr/spell-levels?$limit=50&${qs}`);
    if (!lvlRes.ok) {
      throw new Error(`DofusDB spell-levels HTTP ${lvlRes.status}`);
    }
    const lvlJson = (await lvlRes.json()) as { data: RawDofusDbSpellLevel[] };
    for (const lvl of lvlJson.data ?? []) {
      levelsById.set(lvl.id, lvl);
    }
  }

  return rawPairs
    .filter((pair) => Array.isArray(pair.spells) && pair.spells.length >= 2)
    .map((pair, idx) => {
      const baseRaw = pair.spells[0];
      const varRaw = pair.spells[1];
      const baseLvl = baseRaw.spellLevels?.length
        ? levelsById.get(baseRaw.spellLevels[baseRaw.spellLevels.length - 1])
        : undefined;
      const varLvl = varRaw.spellLevels?.length
        ? levelsById.get(varRaw.spellLevels[varRaw.spellLevels.length - 1])
        : undefined;

      return {
        pairIndex: idx,
        base: mapDofusDbSpellToSpellDef(baseRaw, baseLvl, classId, 'base', idx),
        variant: mapDofusDbSpellToSpellDef(varRaw, varLvl, classId, 'variant', idx),
      };
    });
}

export async function syncAllClassesFromDofusDb(): Promise<DofusDbCatalog> {
  const entries = Object.entries(DOFUSDB_BREED_ID_BY_CLASS) as [ClassId, number][];
  const breeds = {} as Record<ClassId, SpellVariantPair[]>;

  await Promise.all(
    entries.map(async ([classId, breedId]) => {
      breeds[classId] = await fetchBreedSpellPairsFromDofusDb(breedId, classId);
    }),
  );

  return {
    syncedAt: new Date().toISOString(),
    source: 'https://api.dofusdb.fr',
    breeds,
  };
}
