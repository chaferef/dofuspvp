import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_THEMES, ARENA_THEME_BY_ID, pickNextArenaTheme } from '../data/arenas';
import { DOFUS_CLASSES, CLASS_BY_ID, STREAK_REWARD_THRESHOLD, STREAK_UNIQUE_TITLE } from '../data/classes';
import { WEATHER_BY_ID, WEATHER_CYCLE_MATCHES, WEATHER_DEFS } from '../data/weather';
import { isTwitchPingLine, normalizeTwitchChannel, parseTwitchIrcLine } from '../utils/twitchIrc';
import { buildPersonalizedObsHtml, isPrivatePreviewHost } from '../utils/obsExport';
import {
  buildWelcomeBotMessage,
  getAvailableClassNames,
  getLockedClassReasons,
  parsePvpCommand,
  validateJoinRequest,
} from './commands';
import {
  applyDamageWithShield,
  attemptStatRemoval,
  canDirectAttackHit,
  computeKingFatiguePct,
  computeSpellAmount,
  createCombatant,
  createInitialArenaState,
  enqueueOrSeatFighter,
  executeCombatTurn,
  removeQueuedFighter,
  FATIGUE_MAX_PCT,
  FATIGUE_STEP_PCT,
  FATIGUE_STREAK_THRESHOLD,
  getClassShieldCap,
  getEffectiveSpellMaxRange,
  getElementMultiplier,
  getFatigueMultiplier,
  getTerrainZoneConfig,
  getTileTerrainKind,
  hasLineOfSight,
  isMassiveDamageEvent,
  MASSIVE_DAMAGE_THRESHOLD,
  recordVictoryOnLeaderboard,
  SUDDEN_DEATH_TURN,
} from './combat';
import { buildCombatantSpellDeck } from './spellDeck';

test('all 19 Dofus Unity classes are defined with 5 spells and no common spells', () => {
  assert.equal(DOFUS_CLASSES.length, 19);
  const banned = ['chafer', 'arakna', 'zanahowia', 'cawotte', 'martillo moon', 'liberacion', 'llamilla'];
  for (const cls of DOFUS_CLASSES) {
    assert.equal(cls.spells.length, 5, `${cls.name} should have 5 class spells`);
    for (const sp of cls.spells) {
      assert.equal(
        banned.some((b) => sp.name.toLowerCase().includes(b)),
        false,
        `${sp.name} should not be a common spell`,
      );
    }
  }
});

test('parsePvpCommand parses standard commands and community aliases', () => {
  const r1 = parsePvpCommand('!pvp yopuka multi');
  assert.equal(r1.ok, true);
  if (r1.ok) {
    assert.equal(r1.classId, 'yopuka');
    assert.equal(r1.element, 'multi');
  }

  const r2 = parsePvpCommand('!pvp forjalanza fuego');
  assert.equal(r2.ok, true);
  if (r2.ok) {
    assert.equal(r2.classId, 'forjalanza');
    assert.equal(r2.element, 'fuego');
  }

  const r3 = parsePvpCommand('!pvp sacrógrito suerte');
  assert.equal(r3.ok, true);
  if (r3.ok) {
    assert.equal(r3.classId, 'sacrogrito');
    assert.equal(r3.element, 'agua');
  }

  const bad = parsePvpCommand('!pvp desconocido fuego');
  assert.equal(bad.ok, false);
});

test('class lock prevents picking active or queued classes and unlocks when defeated', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  // Seeded state has yopuka (king), ocra (challenger), forjalanza & xelor (queued)
  const locked = getLockedClassReasons(state);
  assert.equal(locked.get('yopuka'), 'king');
  assert.equal(locked.get('ocra'), 'challenger');
  assert.equal(locked.get('forjalanza'), 'queue');

  const blocked = validateJoinRequest(state, 'ViewerX', 'yopuka', 'multi');
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason ?? '', /no está disponible/i);
  assert.match(blocked.reason ?? '', /ocupada en la pelea/i);
  assert.match(blocked.reason ?? '', /Clases disponibles \(15\):/i);
  assert.match(blocked.reason ?? '', /Selotrop/i);

  const availableNames = getAvailableClassNames(state);
  assert.equal(availableNames.length, 15);
  assert.equal(availableNames.includes('Yopuka'), false);
  assert.equal(availableNames.includes('Sram'), true);

  const welcome = buildWelcomeBotMessage(state);
  assert.equal(welcome.author, 'Bot Colina');
  assert.equal(welcome.kind, 'bot');
  assert.match(welcome.text, /!pvp <clase> <elemento>/i);
  assert.match(welcome.text, /Clases disponibles \(15\):/i);

  const allowed = validateJoinRequest(state, 'ViewerX', 'sram', 'tierra', () => 0.2);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.fighter?.gender, 'male');

  const allowedFemale = validateJoinRequest(state, 'ViewerY', 'selotrop', 'aire', () => 0.8);
  assert.equal(allowedFemale.allowed, true);
  assert.equal(allowedFemale.fighter?.gender, 'female');

  // Simulate challenger (ocra) defeat: ocra must unlock
  state.challenger!.hp = 10;
  state.activeTurn = 'king';
  const { nextState } = executeCombatTurn(state, () => 0.5);
  assert.equal(nextState.lastWinnerUsername, 'DofusKing_ES');
  const postLocked = getLockedClassReasons(nextState);
  assert.equal(postLocked.has('ocra'), false);
});

test('applyDamageWithShield absorbs shield before HP', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  const target = state.challenger!;
  target.hp = 1000;
  target.shield = 300;
  const res = applyDamageWithShield(target, 450);
  assert.equal(res.shieldLost, 300);
  assert.equal(res.hpLost, 150);
  assert.equal(target.shield, 0);
  assert.equal(target.hp, 850);
});

test('line of sight detects obstacle pillars cleanly', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  // Pillar at (3,2) blocks (2,2) -> (4,2)
  assert.equal(hasLineOfSight({ x: 2, y: 2 }, { x: 4, y: 2 }, state.obstacles), false);
  assert.equal(hasLineOfSight({ x: 4, y: 4 }, { x: 6, y: 6 }, state.obstacles), true);
});

test('10-win streak awards unique stream title and updates leaderboard', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  const king = state.king!;
  king.streak = STREAK_REWARD_THRESHOLD - 1;

  const { updated, newStreak, newlyUnlockedTitle } = recordVictoryOnLeaderboard(state.leaderboard, king);
  assert.equal(newStreak, 10);
  assert.equal(newlyUnlockedTitle, STREAK_UNIQUE_TITLE);
  assert.equal(updated[0].specialTitle, STREAK_UNIQUE_TITLE);
});

test('full duel simulation completes cleanly without infinite loops', () => {
  let state = createInitialArenaState({ seedDemoBots: true });
  state.queue = [];
  let turns = 0;
  while (state.phase === 'fighting' && turns < 80) {
    state = executeCombatTurn(state, () => 0.5).nextState;
    turns += 1;
  }
  assert.equal(state.phase, 'awaiting');
  assert.ok(turns < 80);
  assert.ok(state.leaderboard.length >= 1);

  // Enqueueing a new challenger immediately starts next fight
  const join = validateJoinRequest(state, 'RetadorNuevo', 'steamer', 'agua');
  assert.equal(join.allowed, true);
  state = enqueueOrSeatFighter(state, join.fighter!);
  assert.equal(state.phase, 'fighting');
  assert.equal(state.challenger?.classId, 'steamer');
});

test('King fatigue activates after 5 consecutive wins, reduces damage and healing cumulatively by 10% per extra win, and grants Turn 1 to challenger from streak 2', () => {
  assert.equal(FATIGUE_STREAK_THRESHOLD, 5);
  assert.equal(FATIGUE_STEP_PCT, 10);
  assert.equal(computeKingFatiguePct(0), 0);
  assert.equal(computeKingFatiguePct(2), 0);
  assert.equal(computeKingFatiguePct(5), 0);
  assert.equal(computeKingFatiguePct(6), 10);
  assert.equal(computeKingFatiguePct(7), 20);
  assert.equal(computeKingFatiguePct(8), 30);
  assert.equal(computeKingFatiguePct(10), 50);
  assert.equal(computeKingFatiguePct(11), FATIGUE_MAX_PCT);
  assert.equal(computeKingFatiguePct(15), FATIGUE_MAX_PCT);

  const freshKing = createCombatant(
    { id: 'k0', username: 'Rey', classId: 'yopuka', element: 'fuego', gender: 'male' },
    'king',
    5,
  );
  const fatiguedKing = createCombatant(
    { id: 'k2', username: 'Rey', classId: 'yopuka', element: 'fuego', gender: 'male' },
    'king',
    7,
  );
  assert.equal(freshKing.fatiguePct, 0);
  assert.equal(fatiguedKing.fatiguePct, 20);
  assert.equal(fatiguedKing.maxHp, freshKing.maxHp);
  assert.equal(getFatigueMultiplier(20), 0.8);

  const fireSpell = CLASS_BY_ID.yopuka.spells.find((s) => s.element === 'fuego')!;
  const baseDmg = computeSpellAmount(freshKing, fireSpell, [], [], () => 0.5, 'despejado').amount;
  const fatiguedDmg = computeSpellAmount(fatiguedKing, fireSpell, [], [], () => 0.5, 'despejado').amount;
  assert.equal(fatiguedDmg, Math.round(baseDmg * 0.8));

  // Verify healing reduction under fatigue
  const freshHealer = createCombatant(
    { id: 'h0', username: 'Cura0', classId: 'aniripsa', element: 'fuego', gender: 'female' },
    'king',
    5,
  );
  freshHealer.hp = 400;
  freshHealer.pos = { x: 4, y: 5 };
  const fatiguedHealer = createCombatant(
    { id: 'h1', username: 'Cura1', classId: 'aniripsa', element: 'fuego', gender: 'female' },
    'king',
    8,
  );
  fatiguedHealer.hp = 400;
  fatiguedHealer.pos = { x: 4, y: 5 };

  const sFresh = createInitialArenaState({ seedDemoBots: true });
  sFresh.weatherId = 'despejado';
  sFresh.king = freshHealer;
  sFresh.challenger!.pos = { x: 8, y: 8 };
  sFresh.activeTurn = 'king';
  const rFresh = executeCombatTurn(sFresh, () => 0.5);

  const sFatigued = createInitialArenaState({ seedDemoBots: true });
  sFatigued.weatherId = 'despejado';
  sFatigued.king = fatiguedHealer;
  sFatigued.challenger!.pos = { x: 8, y: 8 };
  sFatigued.activeTurn = 'king';
  const rFatigued = executeCombatTurn(sFatigued, () => 0.5);

  const freshHeal = rFresh.events.find((e) => e.type === 'heal')?.value ?? 0;
  const fatiguedHeal = rFatigued.events.find((e) => e.type === 'heal')?.value ?? 0;
  assert.ok(freshHeal > 0 && fatiguedHeal > 0);
  assert.equal(fatiguedHeal, Math.round(freshHeal * 0.7));

  // Verify KO on 6th consecutive win sets fatiguePct=10 and announces it in chat
  const koState = createInitialArenaState({ seedDemoBots: true });
  koState.king = createCombatant(
    { id: 'k5', username: 'Rey5', classId: 'yopuka', element: 'multi', gender: 'male' },
    'king',
    5,
  );
  koState.challenger!.hp = 1;
  koState.activeTurn = 'king';
  const koRes = executeCombatTurn(koState, () => 0.5);
  assert.equal(koRes.nextState.king?.streak, 6);
  assert.equal(koRes.nextState.king?.fatiguePct, 10);
  assert.match(koRes.nextState.chat[koRes.nextState.chat.length - 2]?.text ?? '', /Fatiga acumulada: -10% Daño y Curas/);

  const state = createInitialArenaState({ seedDemoBots: true });
  state.challenger = null;
  state.king = fatiguedKing;
  const join = validateJoinRequest(state, 'NuevoRetador', 'ocra', 'aire');
  assert.equal(join.allowed, true);
  const seated = enqueueOrSeatFighter(state, join.fighter!);
  assert.equal(seated.activeTurn, 'challenger');
});

test('executeCombatTurn records spellHistory entries and caps recentMatches at 50 on KO', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  // Seed 50 existing matches to verify cap at 50 after KO
  state.recentMatches = Array.from({ length: 50 }, (_, i) => ({
    id: `m_${i}`,
    winnerUsername: 'Rey',
    winnerClassId: 'yopuka',
    loserUsername: `Loser_${i}`,
    loserClassId: 'ocra',
    timestamp: i,
  }));

  // First move closer or put in range so spells definitely cast
  state.king!.pos = { x: 4, y: 5 };
  state.challenger!.pos = { x: 5, y: 5 };
  state.activeTurn = 'king';
  const r1 = executeCombatTurn(state, () => 0.5);
  assert.ok(r1.nextState.spellHistory.length >= 1);
  assert.ok(r1.nextState.spellHistory[0].spellName.length > 0);

  // Force KO on next turn and verify recentMatches stays capped at 50
  r1.nextState.challenger!.hp = 1;
  r1.nextState.activeTurn = 'king';
  const r2 = executeCombatTurn(r1.nextState, () => 0.5);
  assert.equal(r2.nextState.recentMatches.length, 50);
  assert.equal(r2.nextState.recentMatches[49].winnerClassId, 'yopuka');
});

test('getTileTerrainKind partitions grid into hill, stone courtyard, and grass perimeter', () => {
  const state = createInitialArenaState({ seedDemoBots: true });
  assert.equal(getTileTerrainKind({ x: 5, y: 5 }, state.hillTiles, state.gridSize), 'hill');
  assert.equal(getTileTerrainKind({ x: 4, y: 6 }, state.hillTiles, state.gridSize), 'hill');
  assert.equal(getTileTerrainKind({ x: 2, y: 3 }, state.hillTiles, state.gridSize), 'stone');
  assert.equal(getTileTerrainKind({ x: 5, y: 0 }, state.hillTiles, state.gridSize), 'stone');
  assert.equal(getTileTerrainKind({ x: 0, y: 0 }, state.hillTiles, state.gridSize), 'grass');
  assert.equal(getTileTerrainKind({ x: 9, y: 1 }, state.hillTiles, state.gridSize), 'grass');
});

test('summoning classes deploy summon, bomb, or turret entities onto the arena board', () => {
  for (const [classId, expectedKind] of [
    ['osamodas', 'summon'],
    ['sadida', 'summon'],
    ['anutrof', 'summon'],
    ['tymador', 'bomb'],
    ['steamer', 'turret'],
  ] as const) {
    const state = createInitialArenaState({ seedDemoBots: true });
    state.king = createCombatant(
      { id: 'k_sum', username: 'Invocador', classId, element: 'multi', gender: 'male' },
      'king',
      0,
    );
    state.king.pos = { x: 4, y: 5 };
    state.challenger!.pos = { x: 7, y: 5 };
    state.activeTurn = 'king';
    const res = executeCombatTurn(state, () => 0.5);
    assert.ok(
      res.nextState.entities.some((e) => e.kind === expectedKind),
      `${classId} should deploy a ${expectedKind} entity`,
    );
  }
});

test('terrain zone configs distinguish hill buff from stone/grass debuff and massive damage trigger', () => {
  assert.equal(getTerrainZoneConfig('hill').aestheticEffect, 'buff');
  assert.equal(getTerrainZoneConfig('stone').aestheticEffect, 'debuff');
  assert.equal(getTerrainZoneConfig('grass').aestheticEffect, 'debuff');
  assert.match(getTerrainZoneConfig('hill', 'espacio').label, /Galaxia Astral/i);

  assert.equal(isMassiveDamageEvent(MASSIVE_DAMAGE_THRESHOLD - 1, false), false);
  assert.equal(isMassiveDamageEvent(MASSIVE_DAMAGE_THRESHOLD, false), true);
  assert.equal(isMassiveDamageEvent(180, true), true);
});

test('all 12 thematic arenas exist and rotate automatically when seating next duel', () => {
  assert.equal(ARENA_THEMES.length, 12);
  const expectedIds = [
    'pradera',
    'brakmar',
    'bonta',
    'sufokia',
    'espacio',
    'bosque',
    'playa',
    'anutropia',
    'xelorium',
    'osavora',
    'zurcalia',
    'sramvil',
  ] as const;
  for (const id of expectedIds) {
    assert.ok(ARENA_THEME_BY_ID[id], `Theme ${id} should be registered`);
  }

  for (const t of ARENA_THEMES) {
    const nextId = pickNextArenaTheme(t.id, () => 0.35);
    assert.notEqual(nextId, t.id);
    assert.ok(ARENA_THEME_BY_ID[nextId]);
  }

  // KO with queued challenger rotates arenaThemeId
  const state = createInitialArenaState({ seedDemoBots: true });
  const initialTheme = state.arenaThemeId;
  state.challenger!.hp = 1;
  state.activeTurn = 'king';
  const { nextState } = executeCombatTurn(state, () => 0.4);
  assert.notEqual(nextState.arenaThemeId, initialTheme);
  assert.ok(ARENA_THEME_BY_ID[nextState.arenaThemeId]);

  for (const id of ['brakmar', 'bonta', 'espacio', 'anutropia', 'bosque'] as const) {
    const url = ARENA_THEME_BY_ID[id].backdropImageUrl;
    assert.ok(url && url.startsWith('/src/assets/images/') && url.endsWith('.jpg'), `${id} should have backdropImageUrl`);
  }
});

test('weather modifiers adjust crit/elemental damage/healing and rotate every 5 combats', () => {
  assert.equal(WEATHER_DEFS.length, 5);
  assert.equal(WEATHER_CYCLE_MATCHES, 5);

  const caster = createCombatant(
    { id: 'w1', username: 'PruebaClima', classId: 'yopuka', element: 'fuego', gender: 'male' },
    'king',
    0,
  );
  const fireSpell = CLASS_BY_ID.yopuka.spells.find((s) => s.element === 'fuego')!;
  const clearDmg = computeSpellAmount(caster, fireSpell, [], [], () => 0.5, 'despejado');
  const rainDmg = computeSpellAmount(caster, fireSpell, [], [], () => 0.5, 'lluvia');
  assert.ok(rainDmg.amount < clearDmg.amount, 'Lluvia should slightly reduce fire spell damage');

  // At rng=0.10: base crit is 0.14 (crits in despejado), niebla lowers crit by -8% -> 0.06 (no crit in niebla)
  const clearCrit = computeSpellAmount(caster, fireSpell, [], [], () => 0.1, 'despejado');
  const fogCrit = computeSpellAmount(caster, fireSpell, [], [], () => 0.1, 'niebla');
  assert.equal(clearCrit.isCrit, true);
  assert.equal(fogCrit.isCrit, false);

  // Reduced heal under lluvia vs despejado
  const aniripsa = createCombatant(
    { id: 'w_heal', username: 'Curandero', classId: 'aniripsa', element: 'fuego', gender: 'female' },
    'king',
    0,
  );
  aniripsa.hp = 500;
  const sClear = createInitialArenaState({ seedDemoBots: true });
  sClear.weatherId = 'despejado';
  sClear.king = { ...aniripsa, pos: { x: 4, y: 5 }, cooldowns: {} };
  sClear.challenger!.pos = { x: 8, y: 8 };
  sClear.activeTurn = 'king';
  const rClear = executeCombatTurn(sClear, () => 0.5);

  const sRain = createInitialArenaState({ seedDemoBots: true });
  sRain.weatherId = 'lluvia';
  sRain.king = { ...aniripsa, pos: { x: 4, y: 5 }, cooldowns: {} };
  sRain.challenger!.pos = { x: 8, y: 8 };
  sRain.activeTurn = 'king';
  const rRain = executeCombatTurn(sRain, () => 0.5);

  const healClear = rClear.events.find((e) => e.type === 'heal')?.value ?? 0;
  const healRain = rRain.events.find((e) => e.type === 'heal')?.value ?? 0;
  assert.ok(healClear > 0 && healRain > 0);
  assert.ok(healRain < healClear, 'Lluvia should reduce healing compared to Despejado');

  // Verify rotation triggers strictly on 5th match
  let state = createInitialArenaState({ seedDemoBots: true });
  state.weatherId = 'lluvia';
  state.matchesCompleted = 3;
  state.challenger!.hp = 1;
  state.activeTurn = 'king';
  const match4 = executeCombatTurn(state, () => 0.3);
  assert.equal(match4.nextState.matchesCompleted, 4);
  assert.equal(match4.nextState.weatherId, 'lluvia');

  // 5th match triggers weather change when weatherEnabled=true
  match4.nextState.challenger!.hp = 1;
  match4.nextState.activeTurn = 'king';
  const match5 = executeCombatTurn(match4.nextState, () => 0.3);
  assert.equal(match5.nextState.matchesCompleted, 5);
  assert.notEqual(match5.nextState.weatherId, 'lluvia');
  assert.ok(WEATHER_BY_ID[match5.nextState.weatherId]);
  assert.ok(match5.events.some((e) => e.type === 'weather_change'));
});

test('disabling weather permanently skips modifiers and 5-match weather rotation', () => {
  const caster = createCombatant(
    { id: 'wd1', username: 'SinClima', classId: 'yopuka', element: 'fuego', gender: 'male' },
    'king',
    0,
  );
  const fireSpell = CLASS_BY_ID.yopuka.spells.find((s) => s.element === 'fuego')!;
  const clearDmg = computeSpellAmount(caster, fireSpell, [], [], () => 0.5, 'despejado', true);
  const disabledRainDmg = computeSpellAmount(caster, fireSpell, [], [], () => 0.5, 'lluvia', false);
  assert.equal(disabledRainDmg.amount, clearDmg.amount);

  const state = createInitialArenaState({ weatherEnabled: false, seedDemoBots: true });
  state.weatherId = 'lluvia';
  state.matchesCompleted = 4;
  state.challenger!.hp = 1;
  state.activeTurn = 'king';
  const res = executeCombatTurn(state, () => 0.3);
  assert.equal(res.nextState.weatherEnabled, false);
  assert.equal(res.nextState.matchesCompleted, 5);
  assert.equal(res.nextState.weatherId, 'lluvia');
  assert.equal(res.events.some((e) => e.type === 'weather_change'), false);
});

test('parseTwitchIrcLine extracts username, channel, and !pvp command from Twitch IRCv3 PRIVMSG lines', () => {
  assert.equal(normalizeTwitchChannel('https://www.twitch.tv/MiCanal_ES/'), 'micanal_es');
  assert.equal(normalizeTwitchChannel('#DofusStreamer'), 'dofusstreamer');
  assert.equal(isTwitchPingLine('PING :tmi.twitch.tv'), true);

  const lineWithTags =
    '@badge-info=;badges=broadcaster/1;color=#FF0000;display-name=Goultard_ES;emotes= :goultard_es!goultard_es@goultard_es.tmi.twitch.tv PRIVMSG #dofus_arena :!pvp yopuka multi';
  const parsed = parseTwitchIrcLine(lineWithTags);
  assert.deepEqual(parsed, {
    channel: 'dofus_arena',
    username: 'Goultard_ES',
    message: '!pvp yopuka multi',
  });

  const plainLine = ':flechaletal!flechaletal@flechaletal.tmi.twitch.tv PRIVMSG #dofus_arena :!pvp ocra aire';
  assert.deepEqual(parseTwitchIrcLine(plainLine), {
    channel: 'dofus_arena',
    username: 'flechaletal',
    message: '!pvp ocra aire',
  });

  assert.equal(parseTwitchIrcLine(':tmi.twitch.tv 001 justinfan123 :Welcome, GLHF!'), null);
});

test('personal win-streak record triggers celebration notice only when beating previous personal best', () => {
  const newWinner = createCombatant(
    { id: 'r_new', username: 'RetadorNuevo', classId: 'sram', element: 'tierra', gender: 'male' },
    'challenger',
    0,
  );
  const firstWin = recordVictoryOnLeaderboard([], newWinner);
  assert.equal(firstWin.newStreak, 1);
  assert.equal(firstWin.brokePersonalRecord, false);

  // Returning player with bestStreak=2 winning match #1 (streak 1 <= 2) does not break record
  const returningWinner = createCombatant(
    { id: 'r_ret', username: 'RetadorNuevo', classId: 'sram', element: 'tierra', gender: 'male' },
    'challenger',
    0,
  );
  const boardWithBest2 = [{ ...firstWin.updated[0], bestStreak: 2, currentStreak: 0 }];
  const tieAttempt = recordVictoryOnLeaderboard(boardWithBest2, returningWinner);
  assert.equal(tieAttempt.newStreak, 1);
  assert.equal(tieAttempt.brokePersonalRecord, false);

  // Active King with previous bestStreak=2 winning match #3 breaks personal record
  const state = createInitialArenaState({ seedDemoBots: true });
  state.challenger!.hp = 1;
  state.activeTurn = 'king';
  const koRes = executeCombatTurn(state, () => 0.5);
  assert.equal(koRes.nextState.king?.streak, 3);
  assert.ok(koRes.nextState.lastPersonalRecord);
  assert.equal(koRes.nextState.lastPersonalRecord?.username, 'DofusKing_ES');
  assert.equal(koRes.nextState.lastPersonalRecord?.newStreak, 3);
  assert.equal(koRes.nextState.lastPersonalRecord?.previousBest, 2);
  assert.ok(koRes.events.some((e) => e.type === 'personal_record'));
});

test('all 19 DofusDB breeds carry 22 Base/Variant spell pairs with Spanish names and icons', () => {
  for (const cls of DOFUS_CLASSES) {
    assert.equal(cls.spellPairs?.length, 22, `${cls.name} should have 22 DofusDB Base/Variant pairs`);
    for (const pair of cls.spellPairs ?? []) {
      assert.ok(pair.base.name.length > 0);
      assert.ok(pair.variant.name.length > 0);
      assert.match(pair.base.iconUrl ?? '', /^https:\/\/api\.dofusdb\.fr\/img\/spells\//);
      assert.match(pair.variant.iconUrl ?? '', /^https:\/\/api\.dofusdb\.fr\/img\/spells\//);
    }
  }
});

test('buildCombatantSpellDeck prioritizes mono-element spells first and strongest variants for multi builds', () => {
  const hupperAgua = buildCombatantSpellDeck('hipermago', 'agua', () => 0.15);
  assert.equal(hupperAgua.length, 22);
  // Every pair where one option is mono-agua and the other isn't must pick the agua option
  const hupperPairs = CLASS_BY_ID.hipermago.spellPairs ?? [];
  for (const pair of hupperPairs) {
    const baseAgua = !pair.base.isUtility && !pair.base.isMultiElement && pair.base.element === 'agua';
    const varAgua = !pair.variant.isUtility && !pair.variant.isMultiElement && pair.variant.element === 'agua';
    if (baseAgua !== varAgua) {
      const expected = baseAgua ? pair.base.id : pair.variant.id;
      assert.ok(
        hupperAgua.some((s) => s.id === expected),
        `Expected Agua spell ${expected} to be chosen in pair ${pair.pairIndex}`,
      );
    }
  }
  // Mono-element spells are ordered ahead of utility/off-element spells
  assert.equal(hupperAgua[0].element, 'agua');

  // Utility/multi pairs respond to random roll
  const rollLow = buildCombatantSpellDeck('hipermago', 'agua', () => 0.05);
  const rollHigh = buildCombatantSpellDeck('hipermago', 'agua', () => 0.95);
  assert.notDeepEqual(
    rollLow.map((s) => s.id),
    rollHigh.map((s) => s.id),
  );

  // Multi build carries spells across multiple elements and populates activeSpells in combat
  const multiYop = buildCombatantSpellDeck('yopuka', 'multi', () => 0.5);
  const distinctElements = new Set(multiYop.filter((s) => !s.isUtility).map((s) => s.element));
  assert.ok(distinctElements.size >= 3, 'Multi build should span at least 3 elements');

  const state = createInitialArenaState({ seedDemoBots: true });
  state.king!.pos = { x: 4, y: 5 };
  state.challenger!.pos = { x: 5, y: 5 };
  state.activeTurn = 'king';
  const res = executeCombatTurn(state, () => 0.5);
  assert.ok(res.nextState.spellHistory.length > 0);
  assert.ok(res.nextState.spellHistory.every((h) => Boolean(h.iconUrl)));
});

test('mono-element casters suffer a clear off-element damage penalty and target resistances reduce damage', () => {
  assert.equal(getElementMultiplier('fuego', 'fuego', false), 1.38);
  assert.equal(getElementMultiplier('fuego', 'tierra', false), 0.56);
  assert.equal(getElementMultiplier('multi', 'tierra', false), 1.18);

  const pyro = createCombatant(
    { id: 'pyro', username: 'Pyro', classId: 'yopuka', element: 'fuego', gender: 'male' },
    'king',
    0,
  );
  const fireSpell = CLASS_BY_ID.yopuka.spells.find((s) => s.element === 'fuego')!;
  const earthSpell = { ...fireSpell, id: 'test_earth', element: 'tierra' as const };
  const dummy = createCombatant(
    { id: 'dummy', username: 'Dummy', classId: 'ocra', element: 'aire', gender: 'female' },
    'challenger',
    0,
  );

  const onElem = computeSpellAmount(pyro, fireSpell, [], [], () => 0.5, 'despejado', false, dummy).amount;
  const offElem = computeSpellAmount(pyro, earthSpell, [], [], () => 0.5, 'despejado', false, dummy).amount;
  assert.ok(offElem < onElem * 0.5, `Off-element (${offElem}) should be well under half of on-element (${onElem})`);

  // Feca has higher base resistance than Ocra
  const fecaTank = createCombatant(
    { id: 'feca', username: 'Tank', classId: 'feca', element: 'fuego', gender: 'male' },
    'challenger',
    0,
  );
  assert.ok(fecaTank.resistances.fuego > dummy.resistances.fuego);
  const vsOcra = computeSpellAmount(pyro, fireSpell, [], [], () => 0.5, 'despejado', false, dummy).amount;
  const vsFeca = computeSpellAmount(pyro, fireSpell, [], [], () => 0.5, 'despejado', false, fecaTank).amount;
  assert.ok(vsFeca < vsOcra);
});

test('Feca & Zobal shields scale stronger, Feca invuln blocks CaC/Ranged by distance, and Sram invisibility blocks direct damage', () => {
  assert.equal(getClassShieldCap('feca'), 1600);
  assert.equal(getClassShieldCap('zobal'), 1600);
  assert.equal(getClassShieldCap('yopuka'), 1000);

  const attacker = createCombatant(
    { id: 'atk', username: 'Atacante', classId: 'yopuka', element: 'tierra', gender: 'male' },
    'king',
    0,
  );
  const feca = createCombatant(
    { id: 'def', username: 'FecaDef', classId: 'feca', element: 'fuego', gender: 'female' },
    'challenger',
    0,
  );

  attacker.pos = { x: 4, y: 5 };
  feca.pos = { x: 5, y: 5 }; // CaC (dist 1)
  feca.invulnMeleeTurns = 1;
  assert.deepEqual(canDirectAttackHit(attacker, feca, { aoeRadius: undefined }), {
    hit: false,
    reason: 'invuln_melee',
  });
  attacker.pos = { x: 2, y: 5 }; // Ranged (dist 3) bypasses CaC invuln
  assert.deepEqual(canDirectAttackHit(attacker, feca, { aoeRadius: undefined }), { hit: true });

  feca.invulnMeleeTurns = 0;
  feca.invulnRangedTurns = 1;
  assert.deepEqual(canDirectAttackHit(attacker, feca, { aoeRadius: undefined }), {
    hit: false,
    reason: 'invuln_ranged',
  });
  attacker.pos = { x: 4, y: 5 }; // CaC bypasses Ranged invuln
  assert.deepEqual(canDirectAttackHit(attacker, feca, { aoeRadius: undefined }), { hit: true });

  // Sram invisibility blocks direct single-target hits, while AoE / reveal reveals Sram
  const sram = createCombatant(
    { id: 'sram1', username: 'Sombra', classId: 'sram', element: 'aire', gender: 'male' },
    'challenger',
    0,
  );
  sram.pos = { x: 5, y: 5 };
  sram.invisibleTurns = 2;
  assert.deepEqual(canDirectAttackHit(attacker, sram, { aoeRadius: undefined }), {
    hit: false,
    reason: 'invisible',
  });
  assert.deepEqual(canDirectAttackHit(attacker, sram, { aoeRadius: 1 }), {
    hit: true,
    revealed: true,
  });
  assert.deepEqual(canDirectAttackHit(attacker, sram, { revealsInvisible: true }), {
    hit: true,
    revealed: true,
  });
});

test('AP/MP/Range removal, dodge diminishing returns, auto-pass at 0 AP, and Turn 12+ Sudden Death erosion work properly', () => {
  const firstTry = attemptStatRemoval(30, 0, () => 0.4);
  const thirdTry = attemptStatRemoval(42, 2, () => 0.4);
  assert.equal(firstTry.success, true);
  assert.equal(thirdTry.success, false);
  assert.ok(thirdTry.chance < firstTry.chance);

  const actor = createCombatant(
    { id: 'ap0', username: 'SinPA', classId: 'yopuka', element: 'tierra', gender: 'male' },
    'king',
    0,
  );
  actor.rangePenalty = 3;
  assert.equal(
    getEffectiveSpellMaxRange(actor, {
      ...CLASS_BY_ID.yopuka.spells[0],
      minRange: 1,
      maxRange: 5,
    }),
    2,
  );

  // 0 PA forces auto-pass and 0 PM immobilizes movement
  const state = createInitialArenaState({ seedDemoBots: true });
  state.king!.nextApPenalty = state.king!.maxAp;
  state.king!.nextMpPenalty = state.king!.maxMp;
  const startPos = { ...state.king!.pos };
  state.activeTurn = 'king';
  const passTurn = executeCombatTurn(state, () => 0.5);
  assert.deepEqual(passTurn.nextState.king?.pos, startPos);
  assert.equal(passTurn.nextState.spellHistory.length, 0);
  assert.ok(passTurn.events.some((e) => e.label === '0 PA · Pasa turno'));
  assert.ok(passTurn.events.some((e) => e.label === '0 PM · Inmovilizado'));

  // Turn 12+ Sudden Death applies arena erosion + unavoidable damage even through invuln/shield
  const sdState = createInitialArenaState({ seedDemoBots: true });
  sdState.turnNumber = SUDDEN_DEATH_TURN;
  sdState.king!.shield = 1000;
  sdState.king!.invulnMeleeTurns = 2;
  sdState.king!.invulnRangedTurns = 2;
  const beforeMaxHp = sdState.king!.maxHp;
  const beforeHp = sdState.king!.hp;
  sdState.activeTurn = 'king';
  const sdRes = executeCombatTurn(sdState, () => 0.5);
  assert.ok(sdRes.nextState.king!.maxHp < beforeMaxHp, 'Sudden Death should erode maxHp');
  assert.ok(sdRes.nextState.king!.hp < beforeHp, 'Sudden Death should damage HP through shields/invuln');
  assert.ok(sdRes.events.some((e) => e.label === 'Muerte Súbita (Erosión)'));
});

test('live stream state starts empty without bots, seats 1st/2nd viewers, fills queue list, and supports removeQueuedFighter', () => {
  let state = createInitialArenaState();
  assert.equal(state.king, null);
  assert.equal(state.challenger, null);
  assert.equal(state.queue.length, 0);
  assert.equal(state.leaderboard.length, 0);
  assert.equal(state.phase, 'awaiting');
  assert.equal(getAvailableClassNames(state).length, 19);

  // 1st viewer becomes King (still awaiting 2nd viewer)
  const j1 = validateJoinRequest(state, 'ViewerUno', 'yopuka', 'fuego');
  assert.equal(j1.allowed, true);
  state = enqueueOrSeatFighter(state, j1.fighter!);
  assert.equal(state.king?.username, 'ViewerUno');
  assert.equal(state.challenger, null);
  assert.equal(state.phase, 'awaiting');

  // 2nd viewer becomes Challenger and starts fight
  const j2 = validateJoinRequest(state, 'ViewerDos', 'ocra', 'aire');
  assert.equal(j2.allowed, true);
  state = enqueueOrSeatFighter(state, j2.fighter!);
  assert.equal(state.challenger?.username, 'ViewerDos');
  assert.equal(state.phase, 'fighting');

  // 3rd and 4th viewers fill the live queue list with their class & element
  const j3 = validateJoinRequest(state, 'ViewerTres', 'sram', 'tierra');
  assert.equal(j3.allowed, true);
  state = enqueueOrSeatFighter(state, j3.fighter!);

  const j4 = validateJoinRequest(state, 'ViewerCuatro', 'feca', 'agua');
  assert.equal(j4.allowed, true);
  state = enqueueOrSeatFighter(state, j4.fighter!);

  assert.equal(state.queue.length, 2);
  assert.equal(state.queue[0].username, 'ViewerTres');
  assert.equal(state.queue[0].classId, 'sram');
  assert.equal(state.queue[0].element, 'tierra');
  assert.equal(state.queue[1].username, 'ViewerCuatro');
  assert.equal(state.queue[1].classId, 'feca');
  assert.equal(state.queue[1].element, 'agua');

  // Removing a queued viewer frees their class immediately
  state = removeQueuedFighter(state, state.queue[0].id);
  assert.equal(state.queue.length, 1);
  assert.equal(state.queue[0].username, 'ViewerCuatro');
  assert.equal(getLockedClassReasons(state).has('sram'), false);
});

test('isPrivatePreviewHost detects AI Studio Run hosts and buildPersonalizedObsHtml safely embeds OBS preset', () => {
  assert.equal(isPrivatePreviewHost('ais-dev-abc123-xyz.us-west1.run.app'), true);
  assert.equal(isPrivatePreviewHost('ais-pre-abc123.run.app'), true);
  assert.equal(isPrivatePreviewHost('localhost'), false);
  assert.equal(isPrivatePreviewHost('colina-krosmoz.vercel.app'), false);

  const sampleHtml = '<!doctype html><html><head><title>Test</title></head><body><script>const x = "$&";</script></body></html>';
  const result = buildPersonalizedObsHtml(sampleHtml, {
    obs: true,
    map: true,
    channel: '  #Chaferef </script> ',
  });

  assert.ok(result.includes('window.__OBS_PRESET__ = '));
  assert.ok(result.includes('"obs":true'));
  assert.ok(result.includes('"map":true'));
  assert.ok(result.includes('<\\/script'));
  assert.ok(result.indexOf('window.__OBS_PRESET__') < result.indexOf('</head>'));
  assert.ok(result.includes('const x = "$&";'), 'Existing script payload should remain intact');
});



