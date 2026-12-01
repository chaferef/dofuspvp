import { DOFUS_CLASSES } from '../data/classes';
import type { ClassId, Gender } from '../types/game';
import { resolveAssetUrl } from './assetUrl';

interface SpritePair {
  male: HTMLCanvasElement;
  female: HTMLCanvasElement;
  maleUrl: string;
  femaleUrl: string;
}

const spriteCache = new Map<ClassId, SpritePair>();
let loadingStarted = false;

function makeThumbUrl(canvas: HTMLCanvasElement): string {
  const maxH = 96;
  const scale = Math.min(1, maxH / Math.max(1, canvas.height));
  const tw = Math.max(1, Math.round(canvas.width * scale));
  const th = Math.max(1, Math.round(canvas.height * scale));
  const thumb = document.createElement('canvas');
  thumb.width = tw;
  thumb.height = th;
  const tCtx = thumb.getContext('2d');
  if (tCtx) {
    tCtx.drawImage(canvas, 0, 0, tw, th);
  }
  return thumb.toDataURL('image/png');
}

function extractCharacterSide(
  img: HTMLImageElement,
  side: 'male' | 'female',
): { canvas: HTMLCanvasElement; dataUrl: string } {
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const cropX = side === 'male' ? 0 : Math.floor(w * 0.62);
  const cropW = side === 'male' ? Math.floor(w * 0.38) : w - cropX;

  const off = document.createElement('canvas');
  off.width = cropW;
  off.height = h;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas: off, dataUrl: '' };
  }

  ctx.drawImage(img, cropX, 0, cropW, h, 0, 0, cropW, h);
  const imgData = ctx.getImageData(0, 0, cropW, h);
  const data = imgData.data;

  const sampleIdx = side === 'male' ? 0 : (cropW - 1) * 4;
  const bgR = data[sampleIdx] || 68;
  const bgG = data[sampleIdx + 1] || 68;
  const bgB = data[sampleIdx + 2] || 68;

  const totalPixels = cropW * h;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const maxDistSq = 28 * 28;
  const fringeDistSq = 44 * 44;

  const distSq = (p: number): number => {
    const i = p * 4;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return dr * dr + dg * dg + db * db;
  };

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= cropW || y >= h) return;
    const p = y * cropW + x;
    if (visited[p]) return;
    if (distSq(p) <= maxDistSq) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < cropW; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(cropW - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;

    const x = p % cropW;
    const y = (p - x) / cropW;

    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < cropW - 1; x++) {
      const p = y * cropW + x;
      if (visited[p]) continue;
      if (visited[p - 1] || visited[p + 1] || visited[p - cropW] || visited[p + cropW]) {
        if (distSq(p) <= fringeDistSq) {
          data[p * 4 + 3] = 90;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  let minX = cropW;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < cropW; x++) {
      if (data[(y * cropW + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { canvas: off, dataUrl: makeThumbUrl(off) };
  }

  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;
  const trimmed = document.createElement('canvas');
  trimmed.width = trimW;
  trimmed.height = trimH;
  const tCtx = trimmed.getContext('2d');
  if (tCtx) {
    tCtx.drawImage(off, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
  }

  return { canvas: trimmed, dataUrl: makeThumbUrl(trimmed) };
}

export const SUMMON_SPRITE_PATH = '/assets/aistudio/file_00000000fbd081f9af97c98382adb6a2_1296a3c8.png';

interface SummonSpriteSet {
  left: HTMLCanvasElement;
  right: HTMLCanvasElement;
  front: HTMLCanvasElement;
  thumbUrl: string;
}

let summonCache: SummonSpriteSet | null = null;

function extractSummonPose(img: HTMLImageElement, colIndex: number, totalCols = 8): HTMLCanvasElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const topRowH = Math.floor(h * 0.48);
  const sliceW = Math.floor(w / totalCols);
  const cropX = Math.floor(colIndex * (w / totalCols));

  const off = document.createElement('canvas');
  off.width = sliceW;
  off.height = topRowH;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return off;

  ctx.drawImage(img, cropX, 0, sliceW, topRowH, 0, 0, sliceW, topRowH);
  const imgData = ctx.getImageData(0, 0, sliceW, topRowH);
  const data = imgData.data;

  const totalPixels = sliceW * topRowH;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  // Strip neutral white/off-white background and pale neutral floor shadow connected to border,
  // while dark creature outlines protect the white eye sclera inside.
  const isNeutralBackdropOrShadow = (p: number): boolean => {
    const i = p * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC >= 202 && maxC - minC <= 18;
  };

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= sliceW || y >= topRowH) return;
    const p = y * sliceW + x;
    if (visited[p]) return;
    if (isNeutralBackdropOrShadow(p)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < sliceW; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, topRowH - 1);
  }
  for (let y = 0; y < topRowH; y++) {
    pushIfBg(0, y);
    pushIfBg(sliceW - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % sliceW;
    const y = (p - x) / sliceW;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  // Soften 1px anti-aliased edge pixels touching cleared background
  for (let y = 1; y < topRowH - 1; y++) {
    for (let x = 1; x < sliceW - 1; x++) {
      const p = y * sliceW + x;
      if (visited[p]) continue;
      if (visited[p - 1] || visited[p + 1] || visited[p - sliceW] || visited[p + sliceW]) {
        const i = p * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (minC >= 175 && maxC - minC <= 22) {
          data[i + 3] = 95;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  let minX = sliceW;
  let minY = topRowH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < topRowH; y++) {
    for (let x = 0; x < sliceW; x++) {
      if (data[(y * sliceW + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return off;
  const trimW = maxX - minX + 1;
  const trimH = maxY - minY + 1;
  const trimmed = document.createElement('canvas');
  trimmed.width = trimW;
  trimmed.height = trimH;
  const tCtx = trimmed.getContext('2d');
  if (tCtx) {
    tCtx.drawImage(off, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
  }
  return trimmed;
}

export function preloadAllSprites(onReady?: () => void): void {
  if (loadingStarted || typeof window === 'undefined') return;
  loadingStarted = true;

  // Load general summon sprite sheet immediately in parallel
  const summonImg = new Image();
  summonImg.crossOrigin = 'anonymous';
  summonImg.onload = () => {
    try {
      const front = extractSummonPose(summonImg, 0, 8);
      const left = extractSummonPose(summonImg, 1, 8);
      const right = extractSummonPose(summonImg, 7, 8);
      summonCache = {
        front,
        left,
        right,
        thumbUrl: makeThumbUrl(front),
      };
      onReady?.();
    } catch {
      // Ignore summon sprite parse error
    }
  };
  summonImg.src = resolveAssetUrl(SUMMON_SPRITE_PATH);

  // Prioritize active seeded classes first so initial duel renders instantly
  const priorityOrder: ClassId[] = ['yopuka', 'ocra', 'forjalanza', 'xelor'];
  const ordered = [
    ...DOFUS_CLASSES.filter((c) => priorityOrder.includes(c.id)),
    ...DOFUS_CLASSES.filter((c) => !priorityOrder.includes(c.id)),
  ];

  let idx = 0;
  const loadNext = () => {
    if (idx >= ordered.length) {
      onReady?.();
      return;
    }
    const cls = ordered[idx++];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const male = extractCharacterSide(img, 'male');
        const female = extractCharacterSide(img, 'female');
        spriteCache.set(cls.id, {
          male: male.canvas,
          female: female.canvas,
          maleUrl: male.dataUrl,
          femaleUrl: female.dataUrl,
        });
        if (idx <= 4 || idx === ordered.length) {
          onReady?.();
        }
      } catch {
        // Ignore single-image extraction error
      }
      window.setTimeout(loadNext, 12);
    };
    img.onerror = () => {
      window.setTimeout(loadNext, 12);
    };
    img.src = resolveAssetUrl(cls.imagePath);
  };

  loadNext();
}

export function getClassSpriteCanvas(classId: ClassId, gender: Gender): HTMLCanvasElement | null {
  const entry = spriteCache.get(classId);
  if (!entry) return null;
  return gender === 'male' ? entry.male : entry.female;
}

export function getClassSpriteUrl(classId: ClassId, gender: Gender): string | null {
  const entry = spriteCache.get(classId);
  if (!entry) return null;
  return gender === 'male' ? entry.maleUrl : entry.femaleUrl;
}

export function getSummonSpriteCanvas(facing: 1 | -1 | 0 = 0): HTMLCanvasElement | null {
  if (!summonCache) return null;
  if (facing === 1) return summonCache.right;
  if (facing === -1) return summonCache.left;
  return summonCache.front;
}

export function getSummonSpriteUrl(): string | null {
  return summonCache?.thumbUrl ?? null;
}
