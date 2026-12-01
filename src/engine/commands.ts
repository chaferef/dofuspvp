import { CLASS_BY_ID, DOFUS_CLASSES } from '../data/classes';
import type { ArenaState, ChatMessage, ClassId, ElementType, Gender, QueuedFighter } from '../types/game';

export interface ParsedPvpCommand {
  ok: true;
  classId: ClassId;
  element: ElementType;
}

export interface ParsedPvpCommandError {
  ok: false;
  reason: string;
}

export function normalizeToken(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const ELEMENT_ALIASES: Record<string, ElementType> = {
  fuego: 'fuego',
  int: 'fuego',
  inteligencia: 'fuego',
  fire: 'fuego',
  agua: 'agua',
  cha: 'agua',
  suerte: 'agua',
  water: 'agua',
  tierra: 'tierra',
  str: 'tierra',
  fuerza: 'tierra',
  earth: 'tierra',
  aire: 'aire',
  agi: 'aire',
  agilidad: 'aire',
  air: 'aire',
  multi: 'multi',
  omni: 'multi',
  multielemental: 'multi',
};

export function parsePvpCommand(rawText: string): ParsedPvpCommand | ParsedPvpCommandError {
  const trimmed = rawText.trim();
  if (!trimmed.toLowerCase().startsWith('!pvp')) {
    return { ok: false, reason: 'Usa el formato: !pvp <clase> <elemento>' };
  }

  const parts = trimmed.split(/\s+/).slice(1);
  if (parts.length === 0) {
    return {
      ok: false,
      reason: 'Indica una clase y elemento. Ejemplo: !pvp yopuka multi',
    };
  }

  const classToken = normalizeToken(parts[0]);
  const matchedClass = DOFUS_CLASSES.find(
    (c) => normalizeToken(c.id) === classToken || c.aliases.some((a) => normalizeToken(a) === classToken),
  );

  if (!matchedClass) {
    return {
      ok: false,
      reason: `Clase "${parts[0]}" no reconocida. Elige entre las 19 clases de Dofus Unity.`,
    };
  }

  let element: ElementType = 'multi';
  if (parts.length >= 2) {
    const elemToken = normalizeToken(parts[1]);
    const matchedElem = ELEMENT_ALIASES[elemToken];
    if (!matchedElem) {
      return {
        ok: false,
        reason: `Elemento "${parts[1]}" no válido. Usa: fuego, agua, tierra, aire o multi.`,
      };
    }
    element = matchedElem;
  }

  return { ok: true, classId: matchedClass.id, element };
}

export function getLockedClassReasons(state: ArenaState): Map<ClassId, 'king' | 'challenger' | 'queue'> {
  const map = new Map<ClassId, 'king' | 'challenger' | 'queue'>();
  if (state.king && state.king.hp > 0) {
    map.set(state.king.classId, 'king');
  }
  if (state.challenger && state.challenger.hp > 0) {
    map.set(state.challenger.classId, 'challenger');
  }
  for (const q of state.queue) {
    if (!map.has(q.classId)) {
      map.set(q.classId, 'queue');
    }
  }
  return map;
}

export function getAvailableClassNames(state: Pick<ArenaState, 'king' | 'challenger' | 'queue'>): string[] {
  const locked = getLockedClassReasons(state as ArenaState);
  return DOFUS_CLASSES.filter((c) => !locked.has(c.id)).map((c) => c.name);
}

export function buildWelcomeBotMessage(state: Pick<ArenaState, 'king' | 'challenger' | 'queue'>): ChatMessage {
  const available = getAvailableClassNames(state);
  const availableText =
    available.length > 0
      ? `Clases disponibles (${available.length}): ${available.join(', ')}.`
      : 'Todas las clases están ocupadas ahora; espera al siguiente KO.';

  return {
    id: `bot_welcome_${Date.now()}_${Math.random()}`,
    author: 'Bot Colina',
    text: `🤖 ¡Bienvenido al Rey de la Colina PvP! Para participar escribe !pvp <clase> <elemento> (ej: !pvp sram multi · elementos: multi, fuego, agua, tierra, aire). ¡10 victorias seguidas = título único! ${availableText}`,
    kind: 'bot',
    timestamp: Date.now(),
  };
}

export function isUserActiveOrQueued(state: ArenaState, username: string): boolean {
  const norm = normalizeToken(username);
  if (state.king && normalizeToken(state.king.username) === norm && state.king.hp > 0) return true;
  if (state.challenger && normalizeToken(state.challenger.username) === norm && state.challenger.hp > 0) return true;
  return state.queue.some((q) => normalizeToken(q.username) === norm);
}

export interface JoinValidationResult {
  allowed: boolean;
  reason?: string;
  fighter?: QueuedFighter;
}

export function validateJoinRequest(
  state: ArenaState,
  username: string,
  classId: ClassId,
  element: ElementType,
  rng: () => number = Math.random,
): JoinValidationResult {
  const cleanName = username.trim().replace(/^@/, '');
  if (!cleanName) {
    return { allowed: false, reason: 'El nombre de usuario no puede estar vacío.' };
  }

  if (isUserActiveOrQueued(state, cleanName)) {
    return {
      allowed: false,
      reason: `@${cleanName} ya está en combate o en la cola de espera.`,
    };
  }

  const locked = getLockedClassReasons(state);
  const lockSource = locked.get(classId);
  if (lockSource) {
    const className = CLASS_BY_ID[classId].name;
    const available = getAvailableClassNames(state);
    const availableSummary =
      available.length > 0
        ? `Clases disponibles (${available.length}): ${available.join(', ')}.`
        : 'No hay clases disponibles en este momento; espera a la próxima derrota.';

    if (lockSource === 'queue') {
      return {
        allowed: false,
        reason: `@${cleanName}, ${className} no está disponible (ya fue elegida en la cola). ${availableSummary}`,
      };
    }
    return {
      allowed: false,
      reason: `@${cleanName}, ${className} no está disponible (ocupada en la pelea). ${availableSummary}`,
    };
  }

  const gender: Gender = rng() < 0.5 ? 'male' : 'female';

  return {
    allowed: true,
    fighter: {
      id: `f_${Date.now()}_${Math.floor(rng() * 100000)}`,
      username: cleanName,
      classId,
      element,
      gender,
      joinedAt: Date.now(),
    },
  };
}
