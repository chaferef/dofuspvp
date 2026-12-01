import type { ArenaThemeId } from '../types/game';

export type ArenaBackdropMotif =
  | 'meadow'
  | 'magma'
  | 'marble'
  | 'ocean'
  | 'space'
  | 'forest'
  | 'beach'
  | 'gold'
  | 'clockwork'
  | 'jungle'
  | 'casino'
  | 'shadow';

export interface ArenaThemeDef {
  id: ArenaThemeId;
  name: string;
  motif: ArenaBackdropMotif;
  backdropImageUrl?: string;
  backdropBase: string;
  backdropAccentA: string;
  backdropAccentB: string;
  vignetteCenter: string;
  vignetteEdge: string;
  outerTile: {
    base: string;
    alt: string;
    stroke: string;
    leftSide: string;
    rightSide: string;
    speckA: string;
    speckB: string;
  };
  innerTile: {
    base: string;
    alt: string;
    stroke: string;
    leftSide: string;
    rightSide: string;
    crack: string;
  };
  hillTile: {
    base: string;
    centerBase: string;
    stroke: string;
    bevel: string;
    leftSide: string;
    rightSide: string;
    rune: string;
  };
  pillar: {
    left: string;
    right: string;
    top: string;
    trim: string;
  };
  brazierCore: string;
  brazierGlow: string;
}

export const ARENA_THEMES: ArenaThemeDef[] = [
  {
    id: 'pradera',
    name: 'Pradera del Koliseo',
    motif: 'meadow',
    backdropBase: '#142318',
    backdropAccentA: 'rgba(34, 62, 38, 0.44)',
    backdropAccentB: 'rgba(74, 124, 68, 0.36)',
    vignetteCenter: 'rgba(18, 32, 22, 0.12)',
    vignetteEdge: 'rgba(7, 10, 12, 0.78)',
    outerTile: {
      base: '#2A4B2E',
      alt: '#223F26',
      stroke: 'rgba(134, 239, 172, 0.16)',
      leftSide: '#172B19',
      rightSide: '#112013',
      speckA: 'rgba(110, 168, 86, 0.42)',
      speckB: 'rgba(250, 204, 21, 0.3)',
    },
    innerTile: {
      base: '#354152',
      alt: '#2C3646',
      stroke: 'rgba(148, 163, 184, 0.24)',
      leftSide: '#1C2430',
      rightSide: '#131922',
      crack: 'rgba(10, 14, 20, 0.42)',
    },
    hillTile: {
      base: '#57421C',
      centerBase: '#6E5322',
      stroke: 'rgba(250, 204, 21, 0.62)',
      bevel: 'rgba(253, 224, 71, 0.3)',
      leftSide: '#332610',
      rightSide: '#241A0A',
      rune: 'rgba(253, 224, 71, 0.72)',
    },
    pillar: { left: '#384556', right: '#202937', top: '#4B5A6F', trim: 'rgba(250, 204, 21, 0.48)' },
    brazierCore: '#FDBA74',
    brazierGlow: '249, 115, 22',
  },
  {
    id: 'brakmar',
    name: 'Brakmar Volcánica',
    motif: 'magma',
    backdropImageUrl: '/src/assets/images/arena_bg_brakmar_1795822687257.jpg',
    backdropBase: '#1C0D0B',
    backdropAccentA: 'rgba(153, 27, 27, 0.38)',
    backdropAccentB: 'rgba(249, 115, 22, 0.42)',
    vignetteCenter: 'rgba(42, 14, 10, 0.12)',
    vignetteEdge: 'rgba(10, 4, 4, 0.82)',
    outerTile: {
      base: '#361B17',
      alt: '#2A1411',
      stroke: 'rgba(248, 113, 113, 0.2)',
      leftSide: '#1D0D0B',
      rightSide: '#120807',
      speckA: 'rgba(249, 115, 22, 0.46)',
      speckB: 'rgba(239, 68, 68, 0.35)',
    },
    innerTile: {
      base: '#2D2729',
      alt: '#231E20',
      stroke: 'rgba(249, 115, 22, 0.24)',
      leftSide: '#181416',
      rightSide: '#100D0E',
      crack: 'rgba(239, 68, 68, 0.45)',
    },
    hillTile: {
      base: '#5A2218',
      centerBase: '#782B1C',
      stroke: 'rgba(251, 146, 60, 0.72)',
      bevel: 'rgba(253, 186, 116, 0.34)',
      leftSide: '#36130D',
      rightSide: '#240C08',
      rune: 'rgba(251, 146, 60, 0.8)',
    },
    pillar: { left: '#3D2B2C', right: '#211617', top: '#523A3B', trim: 'rgba(249, 115, 22, 0.58)' },
    brazierCore: '#FB7185',
    brazierGlow: '239, 68, 68',
  },
  {
    id: 'bonta',
    name: 'Bonta Radiante',
    motif: 'marble',
    backdropImageUrl: '/src/assets/images/arena_bg_bonta_1795822687982.jpg',
    backdropBase: '#182433',
    backdropAccentA: 'rgba(186, 230, 253, 0.16)',
    backdropAccentB: 'rgba(224, 242, 254, 0.24)',
    vignetteCenter: 'rgba(30, 48, 70, 0.1)',
    vignetteEdge: 'rgba(10, 15, 24, 0.74)',
    outerTile: {
      base: '#445C73',
      alt: '#384E63',
      stroke: 'rgba(186, 230, 253, 0.26)',
      leftSide: '#253545',
      rightSide: '#1A2633',
      speckA: 'rgba(224, 242, 254, 0.38)',
      speckB: 'rgba(253, 224, 71, 0.35)',
    },
    innerTile: {
      base: '#64748B',
      alt: '#526277',
      stroke: 'rgba(226, 232, 240, 0.34)',
      leftSide: '#334155',
      rightSide: '#1E293B',
      crack: 'rgba(148, 163, 184, 0.4)',
    },
    hillTile: {
      base: '#7A632C',
      centerBase: '#947834',
      stroke: 'rgba(254, 240, 138, 0.78)',
      bevel: 'rgba(254, 249, 195, 0.42)',
      leftSide: '#4A3B19',
      rightSide: '#332810',
      rune: 'rgba(254, 240, 138, 0.85)',
    },
    pillar: { left: '#7B8CA1', right: '#475569', top: '#94A3B8', trim: 'rgba(250, 204, 21, 0.6)' },
    brazierCore: '#BAE6FD',
    brazierGlow: '56, 189, 248',
  },
  {
    id: 'sufokia',
    name: 'Sufokia Abisal',
    motif: 'ocean',
    backdropBase: '#0B232B',
    backdropAccentA: 'rgba(20, 184, 166, 0.28)',
    backdropAccentB: 'rgba(56, 189, 248, 0.24)',
    vignetteCenter: 'rgba(14, 52, 62, 0.14)',
    vignetteEdge: 'rgba(5, 14, 18, 0.8)',
    outerTile: {
      base: '#194E59',
      alt: '#14404A',
      stroke: 'rgba(94, 234, 212, 0.24)',
      leftSide: '#0E2D35',
      rightSide: '#091E24',
      speckA: 'rgba(94, 234, 212, 0.36)',
      speckB: 'rgba(56, 189, 248, 0.34)',
    },
    innerTile: {
      base: '#284B59',
      alt: '#203E4A',
      stroke: 'rgba(125, 211, 252, 0.25)',
      leftSide: '#152A33',
      rightSide: '#0E1D24',
      crack: 'rgba(12, 74, 110, 0.45)',
    },
    hillTile: {
      base: '#5E5126',
      centerBase: '#75652E',
      stroke: 'rgba(45, 212, 191, 0.7)',
      bevel: 'rgba(253, 224, 71, 0.34)',
      leftSide: '#383016',
      rightSide: '#241E0D',
      rune: 'rgba(94, 234, 212, 0.82)',
    },
    pillar: { left: '#2E5A68', right: '#193540', top: '#3B7282', trim: 'rgba(45, 212, 191, 0.55)' },
    brazierCore: '#67E8F9',
    brazierGlow: '6, 182, 212',
  },
  {
    id: 'espacio',
    name: 'Galaxia Astral',
    motif: 'space',
    backdropImageUrl: '/src/assets/images/arena_bg_espacio_1795822688660.jpg',
    backdropBase: '#09091A',
    backdropAccentA: 'rgba(99, 102, 241, 0.26)',
    backdropAccentB: 'rgba(224, 231, 255, 0.72)',
    vignetteCenter: 'rgba(30, 27, 75, 0.14)',
    vignetteEdge: 'rgba(4, 4, 12, 0.82)',
    outerTile: {
      base: '#242347',
      alt: '#1C1B38',
      stroke: 'rgba(165, 180, 252, 0.25)',
      leftSide: '#121126',
      rightSide: '#0B0B1A',
      speckA: 'rgba(224, 231, 255, 0.62)',
      speckB: 'rgba(129, 140, 248, 0.48)',
    },
    innerTile: {
      base: '#313354',
      alt: '#272945',
      stroke: 'rgba(199, 210, 254, 0.28)',
      leftSide: '#191B2E',
      rightSide: '#101220',
      crack: 'rgba(129, 140, 248, 0.42)',
    },
    hillTile: {
      base: '#4C3B69',
      centerBase: '#644D8A',
      stroke: 'rgba(253, 224, 71, 0.72)',
      bevel: 'rgba(196, 181, 253, 0.42)',
      leftSide: '#2C223E',
      rightSide: '#1C1528',
      rune: 'rgba(253, 224, 71, 0.82)',
    },
    pillar: { left: '#3F4166', right: '#23243B', top: '#545785', trim: 'rgba(196, 181, 253, 0.6)' },
    brazierCore: '#C4B5FD',
    brazierGlow: '139, 92, 246',
  },
  {
    id: 'bosque',
    name: 'Bosque de Amakna',
    motif: 'forest',
    backdropImageUrl: '/src/assets/images/arena_bg_bosque_1795822689436.jpg',
    backdropBase: '#0F1F12',
    backdropAccentA: 'rgba(22, 101, 52, 0.42)',
    backdropAccentB: 'rgba(101, 163, 13, 0.34)',
    vignetteCenter: 'rgba(20, 42, 22, 0.12)',
    vignetteEdge: 'rgba(6, 12, 7, 0.8)',
    outerTile: {
      base: '#214724',
      alt: '#19381C',
      stroke: 'rgba(132, 204, 22, 0.22)',
      leftSide: '#112613',
      rightSide: '#0B1A0D',
      speckA: 'rgba(163, 230, 53, 0.36)',
      speckB: 'rgba(217, 119, 6, 0.34)',
    },
    innerTile: {
      base: '#364430',
      alt: '#2B3726',
      stroke: 'rgba(163, 230, 53, 0.22)',
      leftSide: '#1C2419',
      rightSide: '#121810',
      crack: 'rgba(20, 28, 16, 0.48)',
    },
    hillTile: {
      base: '#4C4A22',
      centerBase: '#635F2A',
      stroke: 'rgba(190, 242, 100, 0.66)',
      bevel: 'rgba(250, 204, 21, 0.32)',
      leftSide: '#2C2B13',
      rightSide: '#1D1C0C',
      rune: 'rgba(217, 249, 157, 0.78)',
    },
    pillar: { left: '#47533B', right: '#293022', top: '#5D6C4E', trim: 'rgba(163, 230, 53, 0.5)' },
    brazierCore: '#BEF264',
    brazierGlow: '132, 204, 22',
  },
  {
    id: 'playa',
    name: 'Playa de Moon',
    motif: 'beach',
    backdropBase: '#0E3442',
    backdropAccentA: 'rgba(34, 211, 238, 0.24)',
    backdropAccentB: 'rgba(253, 224, 71, 0.18)',
    vignetteCenter: 'rgba(20, 72, 86, 0.1)',
    vignetteEdge: 'rgba(7, 22, 30, 0.76)',
    outerTile: {
      base: '#8C7444',
      alt: '#7A6439',
      stroke: 'rgba(254, 240, 138, 0.28)',
      leftSide: '#574626',
      rightSide: '#3D311A',
      speckA: 'rgba(254, 249, 195, 0.38)',
      speckB: 'rgba(56, 189, 248, 0.28)',
    },
    innerTile: {
      base: '#A38B56',
      alt: '#8F7848',
      stroke: 'rgba(254, 243, 199, 0.32)',
      leftSide: '#61512F',
      rightSide: '#453920',
      crack: 'rgba(87, 68, 34, 0.42)',
    },
    hillTile: {
      base: '#336D70',
      centerBase: '#3F868A',
      stroke: 'rgba(103, 232, 249, 0.72)',
      bevel: 'rgba(254, 240, 138, 0.38)',
      leftSide: '#1E4244',
      rightSide: '#132B2D',
      rune: 'rgba(165, 243, 252, 0.82)',
    },
    pillar: { left: '#8E7D5A', right: '#594D36', top: '#A8966E', trim: 'rgba(56, 189, 248, 0.56)' },
    brazierCore: '#FDE047',
    brazierGlow: '245, 158, 11',
  },
  {
    id: 'anutropia',
    name: 'Anutropía Dorada',
    motif: 'gold',
    backdropImageUrl: '/src/assets/images/arena_bg_anutropia_1795822688945.jpg',
    backdropBase: '#1F1708',
    backdropAccentA: 'rgba(202, 138, 4, 0.28)',
    backdropAccentB: 'rgba(253, 224, 71, 0.35)',
    vignetteCenter: 'rgba(58, 42, 10, 0.12)',
    vignetteEdge: 'rgba(10, 8, 3, 0.8)',
    outerTile: {
      base: '#544018',
      alt: '#453412',
      stroke: 'rgba(250, 204, 21, 0.28)',
      leftSide: '#2E220B',
      rightSide: '#1E1607',
      speckA: 'rgba(253, 224, 71, 0.48)',
      speckB: 'rgba(52, 211, 153, 0.32)',
    },
    innerTile: {
      base: '#6E5421',
      alt: '#5C451A',
      stroke: 'rgba(253, 224, 71, 0.34)',
      leftSide: '#3B2C0F',
      rightSide: '#291E09',
      crack: 'rgba(41, 28, 6, 0.44)',
    },
    hillTile: {
      base: '#8C6B1F',
      centerBase: '#AD8526',
      stroke: 'rgba(254, 249, 195, 0.85)',
      bevel: 'rgba(52, 211, 153, 0.45)',
      leftSide: '#543F10',
      rightSide: '#382A0A',
      rune: 'rgba(254, 249, 195, 0.9)',
    },
    pillar: { left: '#7D632A', right: '#4A3916', top: '#9C7C36', trim: 'rgba(253, 224, 71, 0.72)' },
    brazierCore: '#FDE047',
    brazierGlow: '234, 179, 8',
  },
  {
    id: 'xelorium',
    name: 'Xelorium Cronológico',
    motif: 'clockwork',
    backdropBase: '#111624',
    backdropAccentA: 'rgba(217, 119, 6, 0.22)',
    backdropAccentB: 'rgba(56, 189, 248, 0.28)',
    vignetteCenter: 'rgba(28, 36, 58, 0.12)',
    vignetteEdge: 'rgba(6, 8, 15, 0.82)',
    outerTile: {
      base: '#2C334A',
      alt: '#23293D',
      stroke: 'rgba(56, 189, 248, 0.24)',
      leftSide: '#161A28',
      rightSide: '#0E111B',
      speckA: 'rgba(245, 158, 11, 0.35)',
      speckB: 'rgba(56, 189, 248, 0.38)',
    },
    innerTile: {
      base: '#404459',
      alt: '#33374A',
      stroke: 'rgba(251, 191, 36, 0.26)',
      leftSide: '#212433',
      rightSide: '#151722',
      crack: 'rgba(56, 189, 248, 0.38)',
    },
    hillTile: {
      base: '#2D4F6B',
      centerBase: '#3A668A',
      stroke: 'rgba(125, 211, 252, 0.78)',
      bevel: 'rgba(251, 191, 36, 0.42)',
      leftSide: '#1A3042',
      rightSide: '#11202E',
      rune: 'rgba(186, 230, 253, 0.88)',
    },
    pillar: { left: '#4D5169', right: '#2B2E3D', top: '#646985', trim: 'rgba(56, 189, 248, 0.62)' },
    brazierCore: '#7DD3FC',
    brazierGlow: '56, 189, 248',
  },
  {
    id: 'osavora',
    name: 'Osavora Salvaje',
    motif: 'jungle',
    backdropBase: '#1E160E',
    backdropAccentA: 'rgba(180, 83, 9, 0.3)',
    backdropAccentB: 'rgba(101, 163, 13, 0.3)',
    vignetteCenter: 'rgba(46, 32, 18, 0.12)',
    vignetteEdge: 'rgba(10, 7, 4, 0.8)',
    outerTile: {
      base: '#4F3922',
      alt: '#402E1B',
      stroke: 'rgba(217, 119, 6, 0.26)',
      leftSide: '#2B1E11',
      rightSide: '#1C130B',
      speckA: 'rgba(132, 204, 22, 0.38)',
      speckB: 'rgba(245, 158, 11, 0.34)',
    },
    innerTile: {
      base: '#5C4A38',
      alt: '#4A3B2C',
      stroke: 'rgba(251, 191, 36, 0.24)',
      leftSide: '#33281D',
      rightSide: '#211A12',
      crack: 'rgba(28, 18, 10, 0.45)',
    },
    hillTile: {
      base: '#735022',
      centerBase: '#8F642B',
      stroke: 'rgba(251, 146, 60, 0.72)',
      bevel: 'rgba(253, 224, 71, 0.35)',
      leftSide: '#422D12',
      rightSide: '#2B1D0B',
      rune: 'rgba(253, 186, 116, 0.82)',
    },
    pillar: { left: '#69533D', right: '#3D2F22', top: '#82684E', trim: 'rgba(245, 158, 11, 0.56)' },
    brazierCore: '#FBBF24',
    brazierGlow: '217, 119, 6',
  },
  {
    id: 'zurcalia',
    name: 'Zurcalia del Azar',
    motif: 'casino',
    backdropBase: '#0E1F19',
    backdropAccentA: 'rgba(16, 185, 129, 0.24)',
    backdropAccentB: 'rgba(225, 29, 72, 0.24)',
    vignetteCenter: 'rgba(16, 46, 36, 0.12)',
    vignetteEdge: 'rgba(5, 12, 10, 0.8)',
    outerTile: {
      base: '#194A39',
      alt: '#133A2C',
      stroke: 'rgba(110, 231, 183, 0.24)',
      leftSide: '#0D291F',
      rightSide: '#081A14',
      speckA: 'rgba(253, 224, 71, 0.36)',
      speckB: 'rgba(244, 63, 94, 0.34)',
    },
    innerTile: {
      base: '#591D2B',
      alt: '#471622',
      stroke: 'rgba(251, 191, 36, 0.28)',
      leftSide: '#2E0E16',
      rightSide: '#1C080D',
      crack: 'rgba(253, 224, 71, 0.24)',
    },
    hillTile: {
      base: '#6E541B',
      centerBase: '#8A6922',
      stroke: 'rgba(253, 224, 71, 0.82)',
      bevel: 'rgba(254, 240, 138, 0.42)',
      leftSide: '#3E2F0E',
      rightSide: '#291F09',
      rune: 'rgba(254, 240, 138, 0.88)',
    },
    pillar: { left: '#3D2730', right: '#24151B', top: '#543542', trim: 'rgba(250, 204, 21, 0.65)' },
    brazierCore: '#FDA4AF',
    brazierGlow: '244, 63, 94',
  },
  {
    id: 'sramvil',
    name: 'Sramvil Sombrío',
    motif: 'shadow',
    backdropBase: '#0E0D17',
    backdropAccentA: 'rgba(88, 28, 135, 0.28)',
    backdropAccentB: 'rgba(45, 212, 191, 0.22)',
    vignetteCenter: 'rgba(24, 20, 42, 0.12)',
    vignetteEdge: 'rgba(5, 4, 10, 0.84)',
    outerTile: {
      base: '#242233',
      alt: '#1C1B29',
      stroke: 'rgba(168, 85, 247, 0.24)',
      leftSide: '#12111C',
      rightSide: '#0B0A12',
      speckA: 'rgba(192, 132, 252, 0.34)',
      speckB: 'rgba(45, 212, 191, 0.28)',
    },
    innerTile: {
      base: '#2D2F3D',
      alt: '#242633',
      stroke: 'rgba(148, 163, 184, 0.24)',
      leftSide: '#181922',
      rightSide: '#0F1017',
      crack: 'rgba(9, 10, 16, 0.56)',
    },
    hillTile: {
      base: '#3D2D59',
      centerBase: '#503B75',
      stroke: 'rgba(192, 132, 252, 0.72)',
      bevel: 'rgba(45, 212, 191, 0.34)',
      leftSide: '#231A33',
      rightSide: '#161021',
      rune: 'rgba(216, 180, 254, 0.85)',
    },
    pillar: { left: '#343647', right: '#1E1F2B', top: '#474A61', trim: 'rgba(168, 85, 247, 0.56)' },
    brazierCore: '#5EEAD4',
    brazierGlow: '168, 85, 247',
  },
];

export const ARENA_THEME_BY_ID: Record<ArenaThemeId, ArenaThemeDef> = ARENA_THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ArenaThemeId, ArenaThemeDef>,
);

export function pickNextArenaTheme(currentId: ArenaThemeId, rng: () => number = Math.random): ArenaThemeId {
  const candidates = ARENA_THEMES.filter((t) => t.id !== currentId);
  if (candidates.length === 0) return currentId;
  const idx = Math.floor(rng() * candidates.length) % candidates.length;
  return candidates[idx].id;
}
