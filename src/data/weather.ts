import type { SpellElement, WeatherId } from '../types/game';

export const WEATHER_CYCLE_MATCHES = 5;

export interface WeatherDef {
  id: WeatherId;
  name: string;
  effectSummary: string;
  critDeltaPct: number;
  healMult: number;
  shieldMult: number;
  elementDamagePct: Partial<Record<SpellElement, number>>;
  tintColor: string;
  accentHex: string;
}

export const WEATHER_DEFS: WeatherDef[] = [
  {
    id: 'lluvia',
    name: 'Lluvia',
    effectSummary: 'Curas -15% · Fuego -8%',
    critDeltaPct: 0,
    healMult: 0.85,
    shieldMult: 1,
    elementDamagePct: { fuego: -8 },
    tintColor: 'rgba(15, 23, 42, 0.14)',
    accentHex: '#38BDF8',
  },
  {
    id: 'niebla',
    name: 'Niebla',
    effectSummary: 'Crítico -8% · Agua +6%',
    critDeltaPct: -8,
    healMult: 1,
    shieldMult: 1,
    elementDamagePct: { agua: 6 },
    tintColor: 'rgba(148, 163, 184, 0.12)',
    accentHex: '#CBD5E1',
  },
  {
    id: 'viento',
    name: 'Viento',
    effectSummary: 'Aire +10% · Escudos -12%',
    critDeltaPct: 0,
    healMult: 1,
    shieldMult: 0.88,
    elementDamagePct: { aire: 10 },
    tintColor: 'rgba(16, 185, 129, 0.06)',
    accentHex: '#34D399',
  },
  {
    id: 'tormenta',
    name: 'Tormenta',
    effectSummary: 'Crítico +6% · Curas -10%',
    critDeltaPct: 6,
    healMult: 0.9,
    shieldMult: 1,
    elementDamagePct: {},
    tintColor: 'rgba(12, 18, 36, 0.2)',
    accentHex: '#A78BFA',
  },
  {
    id: 'despejado',
    name: 'Despejado',
    effectSummary: 'Sin modificadores',
    critDeltaPct: 0,
    healMult: 1,
    shieldMult: 1,
    elementDamagePct: {},
    tintColor: 'rgba(0, 0, 0, 0)',
    accentHex: '#FACC15',
  },
];

export const WEATHER_BY_ID: Record<WeatherId, WeatherDef> = WEATHER_DEFS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WeatherId, WeatherDef>,
);

export function pickNextWeather(currentId: WeatherId, rng: () => number = Math.random): WeatherId {
  const candidates = WEATHER_DEFS.filter((w) => w.id !== currentId);
  if (candidates.length === 0) return currentId;
  const idx = Math.floor(rng() * candidates.length) % candidates.length;
  return candidates[idx].id;
}
