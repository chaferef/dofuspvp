import type { ArenaThemeDef } from '../data/arenas';

export interface ArenaTextureSet {
  backdrop: CanvasPattern | null;
  outerTile: CanvasPattern | null;
  innerTile: CanvasPattern | null;
  hillTile: CanvasPattern | null;
}

// Deterministic pseudo-random generator for reproducible textures
function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashThemeId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildBackdropCanvas(theme: ArenaThemeDef): HTMLCanvasElement {
  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = createPrng(hashThemeId(theme.id) ^ 0x4019);
  ctx.fillStyle = theme.backdropBase;
  ctx.fillRect(0, 0, size, size);

  // Soft seamless atmospheric shading (wrapped across edges for zero visible seams)
  for (let i = 0; i < 16; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 26;
    const color = rng() > 0.45 ? theme.backdropAccentA : 'rgba(0, 0, 0, 0.25)';
    ctx.save();
    ctx.globalAlpha = 0.14;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  switch (theme.motif) {
    case 'space': {
      // Twinkling starfield + subtle cosmic dust
      for (let i = 0; i < 95; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = rng() > 0.88 ? 1.8 : 0.7 + rng() * 0.9;
        ctx.fillStyle = theme.backdropAccentB;
        ctx.globalAlpha = 0.25 + rng() * 0.7;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'magma': {
      // Glowing volcanic magma fissures
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 12; i++) {
        let x = rng() * size;
        let y = rng() * size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 3; s++) {
          x += (rng() - 0.5) * 30;
          y += (rng() - 0.5) * 24;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = theme.backdropAccentB;
        ctx.stroke();
      }
      break;
    }
    case 'ocean':
    case 'beach': {
      // Gentle water ripples & seafoam flecks
      ctx.strokeStyle = theme.backdropAccentB;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 20; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 14 + rng() * 18;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w * 0.5, y - 3, x + w, y);
        ctx.stroke();
      }
      break;
    }
    case 'clockwork': {
      // Subtle astronomical / brass gear arcs
      ctx.strokeStyle = theme.backdropAccentA;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 10; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 10 + rng() * 18;
        ctx.beginPath();
        ctx.arc(x, y, r, rng() * Math.PI, rng() * Math.PI + 2.2);
        ctx.stroke();
      }
      break;
    }
    case 'gold': {
      // Subtle glinting treasure dust
      for (let i = 0; i < 42; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = theme.backdropAccentB;
        ctx.beginPath();
        ctx.arc(x, y, 1 + rng() * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'casino': {
      // Subtle diagonal diamond lattice + sparkle dots
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.14)';
      ctx.lineWidth = 1;
      for (let i = -size; i < size * 2; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
      break;
    }
    case 'shadow': {
      // Subtle ghostly wisps
      for (let i = 0; i < 18; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = theme.backdropAccentB;
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + rng() * 8, 2 + rng() * 3, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default: {
      // Meadow, Forest, Jungle, Marble grass/foliage/pebble clusters
      for (let i = 0; i < 90; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const h = 4 + rng() * 5;
        ctx.strokeStyle = theme.backdropAccentB;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 1.5, y - h);
        ctx.moveTo(x + 2, y + 0.5);
        ctx.lineTo(x + 3.2, y - h * 0.78);
        ctx.stroke();
      }
      break;
    }
  }

  return c;
}

function buildOuterTileCanvas(theme: ArenaThemeDef): HTMLCanvasElement {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = createPrng(hashThemeId(theme.id) ^ 0x7721);
  ctx.fillStyle = theme.outerTile.base;
  ctx.fillRect(0, 0, size, size);

  // Soft patch variation
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 12;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = rng() > 0.5 ? theme.outerTile.alt : theme.outerTile.speckA;
    ctx.globalAlpha = 0.28;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (theme.motif === 'meadow' || theme.motif === 'forest' || theme.motif === 'jungle') {
    for (let i = 0; i < 58; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const h = 3 + rng() * 4.5;
      ctx.strokeStyle = rng() > 0.45 ? theme.outerTile.speckA : theme.outerTile.speckB;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.2, y - h);
      ctx.moveTo(x + 1.8, y);
      ctx.lineTo(x + 2.6, y - h * 0.78);
      ctx.stroke();
    }
  } else if (theme.motif === 'space') {
    // Lunar crater dust & tiny stars on cosmic tiles
    for (let i = 0; i < 36; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.5 ? theme.outerTile.speckA : theme.outerTile.speckB;
      ctx.beginPath();
      ctx.arc(x, y, rng() > 0.75 ? 1.5 : 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(rng() * size, rng() * size, 5 + rng() * 5, 3 + rng() * 3, 0.2, 0, Math.PI * 2);
      ctx.strokeStyle = theme.outerTile.stroke;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  } else if (theme.motif === 'beach' || theme.motif === 'ocean') {
    // Sand ripples / coral flecks
    ctx.strokeStyle = theme.outerTile.speckA;
    ctx.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 7, y - 2, x + 14, y);
      ctx.stroke();
    }
  } else if (theme.motif === 'clockwork') {
    // Brass clockwork rivets & lines
    ctx.strokeStyle = theme.outerTile.speckA;
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(rng() * size, rng() * size, 5 + rng() * 7, 0, Math.PI);
      ctx.stroke();
    }
  } else {
    // Mineral / coin / magma / casino flecks
    for (let i = 0; i < 42; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.5 ? theme.outerTile.speckA : theme.outerTile.speckB;
      ctx.fillRect(x, y, 1.8, 1.8);
    }
  }

  return c;
}

function buildInnerTileCanvas(theme: ArenaThemeDef): HTMLCanvasElement {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = createPrng(hashThemeId(theme.id) ^ 0x9913);
  ctx.fillStyle = theme.innerTile.base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 30; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 6 + rng() * 14;
    const h = 4 + rng() * 8;
    ctx.fillStyle = rng() > 0.5 ? theme.innerTile.alt : 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(x, y, w, h);
  }

  // Hairline masonry / marble / magma veins
  ctx.strokeStyle = theme.innerTile.crack;
  ctx.lineWidth = 1.05;
  for (let i = 0; i < 7; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 24, y + (rng() - 0.5) * 18);
    ctx.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 22);
    ctx.stroke();
  }

  return c;
}

function buildHillTileCanvas(theme: ArenaThemeDef): HTMLCanvasElement {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = createPrng(hashThemeId(theme.id) ^ 0x5151);
  ctx.fillStyle = theme.hillTile.base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 12;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = rng() > 0.5 ? theme.hillTile.centerBase : 'rgba(0, 0, 0, 0.16)';
    ctx.globalAlpha = 0.45;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = theme.hillTile.rune;
    ctx.globalAlpha = 0.25 + rng() * 0.25;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  return c;
}

export function createArenaTextureSet(ctx: CanvasRenderingContext2D, theme: ArenaThemeDef): ArenaTextureSet {
  const backdrop = buildBackdropCanvas(theme);
  const outer = buildOuterTileCanvas(theme);
  const inner = buildInnerTileCanvas(theme);
  const hill = buildHillTileCanvas(theme);

  return {
    backdrop: ctx.createPattern(backdrop, 'repeat'),
    outerTile: ctx.createPattern(outer, 'repeat'),
    innerTile: ctx.createPattern(inner, 'repeat'),
    hillTile: ctx.createPattern(hill, 'repeat'),
  };
}
