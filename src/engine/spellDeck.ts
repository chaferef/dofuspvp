import { CLASS_BY_ID } from '../data/classes';
import type { ClassId, Combatant, ElementType, SpellDef, SpellVariantPair } from '../types/game';

function scoreSpellImpact(sp: SpellDef): number {
  const avgDmg = (sp.minDamage + sp.maxDamage) / 2;
  if (avgDmg > 0) {
    const apEff = avgDmg / Math.max(1, sp.apCost);
    const cdPenalty = sp.cooldown > 0 ? sp.cooldown * 18 : 0;
    const utilityBonus =
      sp.effectKind === 'lifesteal'
        ? 45
        : sp.effectKind === 'ap_steal' || sp.effectKind === 'mp_steal' || sp.effectKind === 'range_steal'
          ? 42
          : sp.effectKind === 'push' || sp.effectKind === 'pull' || sp.effectKind === 'leap'
            ? 22
            : sp.rangeDelta
              ? 20
              : 0;
    return avgDmg + apEff * 2.2 + utilityBonus - cdPenalty;
  }

  if (sp.effectKind === 'invuln_melee' || sp.effectKind === 'invuln_ranged' || sp.effectKind === 'invisibility') {
    return 330;
  }
  if (sp.effectKind === 'shield' || sp.effectKind === 'heal') {
    return (sp.secondaryValue ?? 280) * 0.85;
  }
  if (
    sp.effectKind === 'summon' ||
    sp.effectKind === 'turret' ||
    sp.effectKind === 'bomb' ||
    sp.effectKind === 'glyph' ||
    sp.effectKind === 'trap' ||
    sp.effectKind === 'portal'
  ) {
    return 255;
  }
  return 180;
}

/**
 * Selects 1 spell from each (Base, Variant) pair in a class's DofusDB spell pairs:
 * - Mono-element: prioritizes spells matching the chosen element; for utility/multi/off-element pairs,
 *   picks randomly between Base and Variant with slight preference for higher-impact variants.
 * - Multi: selects the highest-damage / highest-impact spell per pair across all 4 elements.
 */
export function selectSpellFromPair(
  pair: SpellVariantPair,
  element: ElementType,
  rng: () => number = Math.random,
): SpellDef {
  const { base, variant } = pair;

  if (element === 'multi') {
    const baseScore = scoreSpellImpact(base);
    const varScore = scoreSpellImpact(variant);
    if (Math.abs(varScore - baseScore) < 12) {
      return rng() < 0.55 ? variant : base;
    }
    return varScore >= baseScore ? variant : base;
  }

  const baseIsMonoMatch = !base.isUtility && !base.isMultiElement && base.element === element;
  const varIsMonoMatch = !variant.isUtility && !variant.isMultiElement && variant.element === element;

  if (baseIsMonoMatch && !varIsMonoMatch) return base;
  if (varIsMonoMatch && !baseIsMonoMatch) return variant;

  if (baseIsMonoMatch && varIsMonoMatch) {
    const baseAvg = (base.minDamage + base.maxDamage) / 2;
    const varAvg = (variant.minDamage + variant.maxDamage) / 2;
    if (Math.abs(varAvg - baseAvg) <= 35) {
      return rng() < 0.5 ? base : variant;
    }
    return varAvg >= baseAvg ? variant : base;
  }

  // Utility / buff / multi-element / off-element pairs:
  // Random choice between Base & Variant, leaning slightly toward whichever has higher impact/damage
  const baseScore = scoreSpellImpact(base);
  const varScore = scoreSpellImpact(variant);
  if (varScore > baseScore * 1.15) {
    return rng() < 0.72 ? variant : base;
  }
  if (baseScore > varScore * 1.15) {
    return rng() < 0.72 ? base : variant;
  }
  return rng() < 0.5 ? base : variant;
}

export function buildCombatantSpellDeck(
  classId: ClassId,
  element: ElementType,
  rng: () => number = Math.random,
  overridePairs?: SpellVariantPair[],
): SpellDef[] {
  const cls = CLASS_BY_ID[classId];
  const pairs = overridePairs && overridePairs.length > 0 ? overridePairs : cls.spellPairs;

  if (!pairs || pairs.length === 0) {
    return cls.spells.map((s) => ({ ...s }));
  }

  const chosen = pairs.map((pair) => ({ ...selectSpellFromPair(pair, element, rng) }));

  // Ensure class archetype signature mechanic is always represented if available in pairs
  if (cls.archetype === 'support' && !chosen.some((s) => s.effectKind === 'heal')) {
    const healCand = pairs.flatMap((p) => [p.base, p.variant]).find((s) => s.effectKind === 'heal');
    if (healCand && chosen.length > 0) {
      chosen[0] = { ...healCand };
    }
  }
  if (cls.archetype === 'tank' && !chosen.some((s) => s.effectKind === 'shield')) {
    const shieldCand = pairs.flatMap((p) => [p.base, p.variant]).find((s) => s.effectKind === 'shield');
    if (shieldCand && chosen.length > 0) {
      chosen[0] = { ...shieldCand };
    }
  }
  if (
    classId === 'feca' &&
    !chosen.some((s) => s.effectKind === 'invuln_melee' || s.effectKind === 'invuln_ranged')
  ) {
    const invPair = pairs.find(
      (p) =>
        p.base.effectKind === 'invuln_melee' ||
        p.base.effectKind === 'invuln_ranged' ||
        p.variant.effectKind === 'invuln_melee' ||
        p.variant.effectKind === 'invuln_ranged',
    );
    if (invPair) {
      const invSpell =
        invPair.base.effectKind === 'invuln_melee' || invPair.base.effectKind === 'invuln_ranged'
          ? invPair.base
          : invPair.variant;
      chosen[invPair.pairIndex] = { ...invSpell };
    }
  }
  if (classId === 'sram' && !chosen.some((s) => s.effectKind === 'invisibility')) {
    const invPair = pairs.find(
      (p) => p.base.effectKind === 'invisibility' || p.variant.effectKind === 'invisibility',
    );
    if (invPair) {
      const invSpell = invPair.base.effectKind === 'invisibility' ? invPair.base : invPair.variant;
      chosen[invPair.pairIndex] = { ...invSpell };
    }
  }
  if (
    cls.archetype === 'summoner' &&
    !chosen.some((s) => s.effectKind === 'summon' || s.effectKind === 'turret' || s.effectKind === 'bomb')
  ) {
    const sumCand = pairs
      .flatMap((p) => [p.base, p.variant])
      .find((s) => s.effectKind === 'summon' || s.effectKind === 'turret' || s.effectKind === 'bomb');
    if (sumCand && chosen.length > 0) {
      chosen[0] = { ...sumCand };
    }
  }

  // Order mono-element decks with matching-element spells first, then utility/multi, then off-element
  if (element !== 'multi') {
    chosen.sort((a, b) => {
      const rank = (s: SpellDef): number => {
        if (!s.isUtility && !s.isMultiElement && s.element === element) return 0;
        if (s.isMultiElement) return 1;
        if (s.isUtility) return 2;
        return 3;
      };
      return rank(a) - rank(b);
    });
  } else {
    chosen.sort((a, b) => scoreSpellImpact(b) - scoreSpellImpact(a));
  }

  return chosen;
}

export function getCombatantSpells(combatant: Pick<Combatant, 'classId' | 'activeSpells'>): SpellDef[] {
  if (combatant.activeSpells && combatant.activeSpells.length > 0) {
    return combatant.activeSpells;
  }
  return CLASS_BY_ID[combatant.classId].spells;
}
