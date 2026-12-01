import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ARENA_THEMES, ARENA_THEME_BY_ID, type ArenaThemeDef } from '../data/arenas';
import { CLASS_BY_ID, ELEMENT_LABELS } from '../data/classes';
import { WEATHER_BY_ID, WEATHER_CYCLE_MATCHES, WEATHER_DEFS } from '../data/weather';
import {
  getTerrainZoneConfig,
  getTileTerrainKind,
  isHillTile,
  isMassiveDamageEvent,
  isObstacle,
  type TileTerrainKind,
} from '../engine/combat';
import type { ArenaState, ArenaThemeId, BoardEntity, Combatant, CombatEvent, GridPos, SpellElement, WeatherId } from '../types/game';
import { createArenaTextureSet, type ArenaTextureSet } from '../utils/arenaTextures';
import { resolveAssetUrl } from '../utils/assetUrl';
import { getClassSpriteCanvas, getSummonSpriteCanvas } from '../utils/sprites';

interface ArenaCanvasProps {
  arenaState: ArenaState;
  pendingEvents: CombatEvent[];
  onEventsConsumed: () => void;
  isPaused: boolean;
  spriteTick?: number;
  streamMode?: boolean;
  onSelectTheme?: (themeId: ArenaThemeId) => void;
  onSelectWeather?: (weatherId: WeatherId) => void;
  onToggleWeatherEnabled?: () => void;
}

interface VisualFighterState {
  renderX: number;
  renderY: number;
  hitFlash: number;
  lunge: number;
  hopOffset: number;
  koFade: number;
}

interface ActiveProjectile {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  duration: number;
  color: string;
  label?: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
  scale: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

interface CssParticle {
  id: string;
  x: number;
  y: number;
  px: number;
  py: number;
  size: number;
  color: string;
}

interface TileTerrainMark {
  gx: number;
  gy: number;
  zone: TileTerrainKind;
  aestheticEffect: 'buff' | 'debuff';
  element?: SpellElement;
  intensity: number;
  seed: number;
  age: number;
  duration: number;
}

const SPELL_COLORS: Record<SpellElement, string> = {
  fuego: '#F97316',
  agua: '#38BDF8',
  tierra: '#84CC16',
  aire: '#34D399',
};

const MAX_PARTICLES = 160;

export function ArenaCanvas({
  arenaState,
  pendingEvents,
  onEventsConsumed,
  isPaused,
  spriteTick = 0,
  streamMode = false,
  onSelectTheme,
  onSelectWeather,
  onToggleWeatherEnabled,
}: ArenaCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cssParticles, setCssParticles] = useState<CssParticle[]>([]);

  const stateRef = useRef(arenaState);
  stateRef.current = arenaState;

  const pausedRef = useRef(isPaused);
  pausedRef.current = isPaused;

  const streamModeRef = useRef(streamMode);
  streamModeRef.current = streamMode;

  const fighterVisRef = useRef<Record<string, VisualFighterState>>({});
  const projectilesRef = useRef<ActiveProjectile[]>([]);
  const floatTextsRef = useRef<FloatingText[]>([]);
  const tileMarksRef = useRef<TileTerrainMark[]>([]);
  const traumaRef = useRef(0);
  const hitstopRef = useRef(0);
  const particlesRef = useRef<Particle[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      color: '#FACC15',
      age: 0,
      life: 0.4,
    })),
  );
  const particleCursorRef = useRef(0);
  const lastSizeRef = useRef({ width: 900, height: 640 });
  const forceRedrawRef = useRef(true);
  const weatherTimeRef = useRef(1.8);

  useEffect(() => {
    if (
      arenaState.turnNumber === 1 &&
      arenaState.spellHistory.length === 0 &&
      arenaState.entities.length === 0 &&
      !arenaState.lastWinnerUsername
    ) {
      tileMarksRef.current = [];
    }
    forceRedrawRef.current = true;
  }, [arenaState, spriteTick, streamMode]);

  // Helper to convert grid pos -> current screen pixel center of tile
  const gridToScreen = (gx: number, gy: number, width: number, height: number, gridSize: number) => {
    const tileW = Math.min(width / (gridSize + 0.6), (height * 1.62) / (gridSize + 1.0));
    const tileH = tileW * 0.52;
    const originX = width * 0.5;
    const originY = height * 0.52 - (gridSize * tileH) * 0.44;
    const sx = originX + (gx - gy) * (tileW * 0.5);
    const sy = originY + (gx + gy) * (tileH * 0.5);
    return { sx, sy, tileW, tileH };
  };

  // Ingest new combat events into visual cues
  useEffect(() => {
    if (pendingEvents.length === 0) return;

    const { width, height } = lastSizeRef.current;
    const gSize = stateRef.current.gridSize;

    const spawnBurst = (gx: number, gy: number, color: string, count: number, speed = 110) => {
      const { sx, sy } = gridToScreen(gx, gy, width, height, gSize);
      const pool = particlesRef.current;
      for (let i = 0; i < count; i++) {
        const idx = particleCursorRef.current;
        particleCursorRef.current = (idx + 1) % MAX_PARTICLES;
        const p = pool[idx];
        const ang = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.85);
        p.active = true;
        p.x = sx;
        p.y = sy - 16;
        p.vx = Math.cos(ang) * mag;
        p.vy = Math.sin(ang) * mag - 45;
        p.size = 2.5 + Math.random() * 3.5;
        p.color = color;
        p.age = 0;
        p.life = 0.35 + Math.random() * 0.3;
      }
    };

    const tileFloatCounts = new Map<string, number>();
    const addFloat = (gx: number, gy: number, text: string, color: string, scale = 1) => {
      const { sx, sy } = gridToScreen(gx, gy, width, height, gSize);
      const key = `${gx},${gy}`;
      const stackIdx = tileFloatCounts.get(key) ?? 0;
      tileFloatCounts.set(key, stackIdx + 1);
      floatTextsRef.current.push({
        x: sx + (stackIdx % 2 === 0 ? -8 : 8),
        y: sy - 66 - stackIdx * 20,
        text,
        color,
        age: -stackIdx * 0.06,
        duration: 0.95,
        scale,
      });
      if (floatTextsRef.current.length > 5) {
        floatTextsRef.current = floatTextsRef.current.slice(-5);
      }
    };

    const newCssBurst: CssParticle[] = [];
    const spawnCssBurst = (gx: number, gy: number, color: string, count: number) => {
      const { sx, sy } = gridToScreen(gx, gy, width, height, gSize);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = 22 + Math.random() * 28;
        newCssBurst.push({
          id: `cp_${Date.now()}_${i}_${Math.random()}`,
          x: sx + (Math.random() - 0.5) * 14,
          y: sy - 34 + (Math.random() - 0.5) * 18,
          px: Math.round(Math.cos(angle) * dist),
          py: Math.round(Math.sin(angle) * dist - 14),
          size: 5 + Math.round(Math.random() * 5),
          color,
        });
      }
    };

    const spawnFloorDebris = (gx: number, gy: number, zoneColor: string, accentColor: string, count: number) => {
      const { sx, sy } = gridToScreen(gx, gy, width, height, gSize);
      const pool = particlesRef.current;
      for (let i = 0; i < count; i++) {
        const idx = particleCursorRef.current;
        particleCursorRef.current = (idx + 1) % MAX_PARTICLES;
        const p = pool[idx];
        const ang = Math.random() * Math.PI * 2;
        const mag = 35 + Math.random() * 55;
        p.active = true;
        p.x = sx + (Math.random() - 0.5) * 18;
        p.y = sy - 2 + (Math.random() - 0.5) * 8;
        p.vx = Math.cos(ang) * mag;
        p.vy = Math.sin(ang) * mag * 0.45 - 28;
        p.size = 2 + Math.random() * 2.5;
        p.color = i % 3 === 0 ? accentColor : zoneColor;
        p.age = 0;
        p.life = 0.42 + Math.random() * 0.28;
      }
    };

    const stampTerrainZoneEffect = (
      pos: GridPos,
      element: SpellElement | undefined,
      intensity: number,
      duration: number,
      forceKind?: 'buff' | 'debuff',
    ) => {
      const zone = getTileTerrainKind(pos, stateRef.current.hillTiles, gSize);
      const cfg = getTerrainZoneConfig(zone, stateRef.current.arenaThemeId);
      const aestheticEffect = forceKind ?? cfg.aestheticEffect;
      const existingIdx = tileMarksRef.current.findIndex((m) => m.gx === pos.x && m.gy === pos.y);
      const mark: TileTerrainMark = {
        gx: pos.x,
        gy: pos.y,
        zone,
        aestheticEffect,
        element,
        intensity,
        seed: ((pos.x * 73 + pos.y * 137 + Math.round(Math.random() * 97)) % 997) + 1,
        age: 0,
        duration,
      };
      if (existingIdx >= 0) {
        tileMarksRef.current[existingIdx] = mark;
      } else {
        tileMarksRef.current = [...tileMarksRef.current.slice(-19), mark];
      }
      const elemColor = element ? SPELL_COLORS[element] : cfg.particleColor;
      spawnFloorDebris(pos.x, pos.y, cfg.particleColor, elemColor, intensity > 1.1 ? 14 : 9);
    };

    for (const ev of pendingEvents) {
      if (ev.type === 'ko') {
        floatTextsRef.current = [];
      }
      if (ev.type === 'move' && ev.actorId) {
        const vis = fighterVisRef.current[ev.actorId];
        if (vis) vis.hopOffset = 1;
      } else if (ev.type === 'spell' && ev.from && ev.to) {
        const color = ev.element ? SPELL_COLORS[ev.element] : '#FACC15';
        const pFrom = gridToScreen(ev.from.x, ev.from.y, width, height, gSize);
        const pTo = gridToScreen(ev.to.x, ev.to.y, width, height, gSize);
        projectilesRef.current.push({
          fromX: pFrom.sx,
          fromY: pFrom.sy - 26,
          toX: pTo.sx,
          toY: pTo.sy - 24,
          progress: 0,
          duration: 0.24,
          color,
          label: ev.label,
        });
        if (ev.actorId && fighterVisRef.current[ev.actorId]) {
          fighterVisRef.current[ev.actorId].lunge = 1;
        }
        if (ev.label) {
          addFloat(ev.from.x, ev.from.y, ev.label, color, 0.92);
        }
      } else if (ev.type === 'damage' && ev.to) {
        const color = ev.isCrit ? '#FDE047' : ev.element ? SPELL_COLORS[ev.element] : '#F87171';
        if (ev.targetId && fighterVisRef.current[ev.targetId]) {
          fighterVisRef.current[ev.targetId].hitFlash = 1;
        }
        spawnBurst(ev.to.x, ev.to.y, color, ev.isCrit ? 18 : 10, ev.isCrit ? 155 : 105);
        spawnCssBurst(ev.to.x, ev.to.y, color, ev.isCrit ? 12 : 8);
        if (isMassiveDamageEvent(ev.value, ev.isCrit)) {
          stampTerrainZoneEffect(ev.to, ev.element, ev.isCrit ? 1.3 : 1.0, 9.5);
        }
        addFloat(
          ev.to.x,
          ev.to.y,
          ev.isCrit ? `CRÍTICO -${ev.value}` : `-${ev.value}`,
          color,
          ev.isCrit ? 1.25 : 1,
        );
        if (ev.isCrit) {
          traumaRef.current = Math.min(1, traumaRef.current + 0.45);
          hitstopRef.current = 0.045;
        } else {
          traumaRef.current = Math.min(1, traumaRef.current + 0.16);
        }
      } else if (ev.type === 'heal' && ev.to) {
        spawnBurst(ev.to.x, ev.to.y, '#4ADE80', 10, 75);
        spawnCssBurst(ev.to.x, ev.to.y, '#4ADE80', 9);
        addFloat(ev.to.x, ev.to.y, `+${ev.value} PV`, '#4ADE80', 1);
      } else if (ev.type === 'shield' && ev.to) {
        spawnBurst(ev.to.x, ev.to.y, '#60A5FA', 10, 80);
        addFloat(ev.to.x, ev.to.y, `+${ev.value} Escudo`, '#93C5FD', 1);
      } else if (ev.type === 'status' && ev.to && ev.label) {
        const statusColor = ev.label.includes('Invisible')
          ? '#C4B5FD'
          : ev.label.includes('Invuln')
            ? '#FDE047'
            : ev.label.includes('Esquiva')
              ? '#A7F3D0'
              : '#FDA4AF';
        spawnBurst(ev.to.x, ev.to.y, statusColor, 8, 70);
        addFloat(ev.to.x, ev.to.y, ev.label, statusColor, 0.96);
      } else if (ev.type === 'king_aura' && ev.to) {
        spawnBurst(ev.to.x, ev.to.y, '#FACC15', 7, 65);
        stampTerrainZoneEffect(ev.to, 'fuego', 0.85, 2.8, 'buff');
        addFloat(ev.to.x, ev.to.y, `Colina +${ev.value}`, '#FACC15', 0.9);
      } else if (ev.type === 'entity_spawn' && ev.to) {
        const color = ev.element ? SPELL_COLORS[ev.element] : '#FACC15';
        spawnBurst(ev.to.x, ev.to.y, color, 12, 95);
      } else if (ev.type === 'entity_trigger' && ev.to) {
        const color = ev.element ? SPELL_COLORS[ev.element] : '#FB923C';
        spawnBurst(ev.to.x, ev.to.y, color, 14, 125);
        if (ev.value) {
          if (isMassiveDamageEvent(ev.value, ev.isCrit)) {
            stampTerrainZoneEffect(ev.to, ev.element, 1.05, 8.5);
          }
          addFloat(ev.to.x, ev.to.y, `-${ev.value}`, color, 1.05);
        }
      } else if (ev.type === 'ko' && ev.to) {
        spawnBurst(ev.to.x, ev.to.y, '#F87171', 26, 180);
        stampTerrainZoneEffect(ev.to, ev.element, 1.4, 10);
        traumaRef.current = 0.8;
        hitstopRef.current = 0.065;
      } else if (ev.type === 'streak_reward') {
        const k = stateRef.current.king;
        if (k) {
          spawnBurst(k.pos.x, k.pos.y, '#FACC15', 30, 190);
          addFloat(k.pos.x, k.pos.y, '¡RACHA 10!', '#FACC15', 1.35);
        }
      } else if (ev.type === 'weather_change' && ev.label) {
        const center = { x: Math.floor(gSize / 2), y: Math.floor(gSize / 2) };
        spawnBurst(center.x, center.y, '#7DD3FC', 20, 140);
        addFloat(center.x, center.y, `Clima: ${ev.label}`, '#7DD3FC', 1.2);
      }
    }

    if (newCssBurst.length > 0) {
      const ids = new Set(newCssBurst.map((p) => p.id));
      setCssParticles((prev) => [...prev.slice(-36), ...newCssBurst]);
      window.setTimeout(() => {
        setCssParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 650);
    }

    onEventsConsumed();
  }, [pendingEvents, onEventsConsumed]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let resizeRafId = 0;
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        forceRedrawRef.current = true;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lastSizeRef.current = { width: w, height: h };
    };

    resize();
    const ro = new ResizeObserver(() => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        resize();
      });
    });
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let drawnWhilePaused = false;
    const textureCache = new Map<ArenaThemeId, ArenaTextureSet>();
    const getTextures = (theme: ArenaThemeDef): ArenaTextureSet => {
      let cached = textureCache.get(theme.id);
      if (!cached) {
        cached = createArenaTextureSet(ctx, theme);
        textureCache.set(theme.id, cached);
      }
      return cached;
    };

    const backdropImageCache = new Map<string, HTMLImageElement>();
    const failedBackdropUrls = new Set<string>();
    const getBackdropImage = (url?: string): HTMLImageElement | null => {
      if (!url || failedBackdropUrls.has(url)) return null;
      const existing = backdropImageCache.get(url);
      if (existing) {
        return existing.complete && existing.naturalWidth > 0 ? existing : null;
      }
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        forceRedrawRef.current = true;
      };
      img.onerror = () => {
        failedBackdropUrls.add(url);
      };
      img.src = resolveAssetUrl(url);
      backdropImageCache.set(url, img);
      return img.complete && img.naturalWidth > 0 ? img : null;
    };

    // Preload all thematic generated backdrops for instant theme switching
    for (const t of ARENA_THEMES) {
      if (t.backdropImageUrl) {
        getBackdropImage(t.backdropImageUrl);
      }
    }

    const drawBackdropCoverImage = (img: HTMLImageElement, width: number, height: number, alpha: number) => {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      if (iw <= 0 || ih <= 0) return;
      const scale = Math.max(width / iw, height / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      const dx = (width - drawW) * 0.5;
      const dy = (height - drawH) * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    };

    const drawWeatherOverlay = (
      weatherId: WeatherId,
      width: number,
      height: number,
      wxTime: number,
      isStreamOverlay: boolean,
    ) => {
      const weather = WEATHER_BY_ID[weatherId] ?? WEATHER_BY_ID.despejado;
      ctx.save();

      if (!isStreamOverlay && weather.tintColor !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = weather.tintColor;
        ctx.fillRect(-12, -12, width + 24, height + 24);
      }

      if (weatherId === 'lluvia' || weatherId === 'tormenta') {
        const isStorm = weatherId === 'tormenta';
        const dropCount = isStorm ? 110 : 80;
        const speedY = isStorm ? 640 : 470;
        const speedX = isStorm ? -210 : -125;
        const dxLen = isStorm ? -13 : -8;
        const dyLen = isStorm ? 26 : 20;

        if (isStorm && !isStreamOverlay) {
          const flash = Math.pow(Math.max(0, Math.sin(wxTime * 1.45)), 32) * 0.18;
          if (flash > 0.01) {
            ctx.fillStyle = `rgba(224, 231, 255, ${flash.toFixed(3)})`;
            ctx.fillRect(-12, -12, width + 24, height + 24);
          }
        }

        ctx.strokeStyle = isStorm ? 'rgba(186, 230, 253, 0.36)' : 'rgba(147, 197, 253, 0.32)';
        ctx.lineWidth = isStorm ? 1.4 : 1.15;
        ctx.beginPath();
        for (let i = 0; i < dropCount; i++) {
          const seedX = ((i * 197) % 1009) / 1009;
          const seedY = ((i * 353) % 1009) / 1009;
          const spdVar = 0.85 + ((i * 41) % 30) * 0.01;
          const rawX = seedX * (width + 120) + wxTime * speedX * spdVar;
          const rawY = seedY * (height + 120) + wxTime * speedY * spdVar;
          const x = ((rawX % (width + 120)) + (width + 120)) % (width + 120) - 60;
          const y = ((rawY % (height + 120)) + (height + 120)) % (height + 120) - 60;
          ctx.moveTo(x, y);
          ctx.lineTo(x + dxLen, y + dyLen);
        }
        ctx.stroke();

        // Subtle raindrop splash rings on floor
        ctx.strokeStyle = isStorm ? 'rgba(186, 230, 253, 0.28)' : 'rgba(147, 197, 253, 0.24)';
        ctx.lineWidth = 1;
        for (let r = 0; r < 10; r++) {
          const phase = (wxTime * 1.6 + r * 0.37) % 1;
          const rx = width * (0.24 + ((r * 73) % 52) * 0.01);
          const ry = height * (0.36 + ((r * 47) % 44) * 0.01);
          ctx.globalAlpha = (1 - phase) * 0.45;
          ctx.beginPath();
          ctx.ellipse(rx, ry, 3 + phase * 10, 1.5 + phase * 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (weatherId === 'niebla') {
        // Layered drifting atmospheric fog bands across entire canvas
        for (let i = 0; i < 9; i++) {
          const speed = 22 + (i % 3) * 10;
          const baseX = (((i * 211) % 1000) / 1000) * (width + 320);
          const cx = ((baseX + wxTime * speed) % (width + 320)) - 160;
          const cy = height * (0.14 + (i / 8) * 0.72) + Math.sin(wxTime * 0.4 + i) * 14;
          const rad = Math.max(width, height) * (0.22 + (i % 3) * 0.06);
          const fogGrad = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
          fogGrad.addColorStop(0, 'rgba(203, 213, 225, 0.14)');
          fogGrad.addColorStop(0.6, 'rgba(148, 163, 184, 0.07)');
          fogGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
          ctx.fillStyle = fogGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (weatherId === 'viento') {
        // Sweeping wind gust ribbons + drifting leaf/dust motes across full ArenaCanvas
        ctx.lineCap = 'round';
        for (let i = 0; i < 20; i++) {
          const spd = 220 + (i % 4) * 55;
          const startSeed = (((i * 179) % 1000) / 1000) * (width + 260);
          const gx = ((startSeed + wxTime * spd) % (width + 260)) - 180;
          const gy = height * (0.08 + ((i * 59) % 84) * 0.01) + Math.sin(wxTime * 2.2 + i) * 8;
          const len = 64 + (i % 5) * 22;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(167, 243, 208, 0.22)' : 'rgba(203, 213, 225, 0.18)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.quadraticCurveTo(gx + len * 0.5, gy - 7, gx + len, gy + 2);
          ctx.stroke();
        }
        for (let m = 0; m < 24; m++) {
          const spd = 165 + (m % 3) * 45;
          const mx = ((((m * 131) % 997) / 997) * (width + 100) + wxTime * spd) % (width + 100) - 50;
          const my = height * (0.1 + ((m * 43) % 80) * 0.01) + Math.sin(wxTime * 3 + m) * 10;
          ctx.fillStyle = m % 3 === 0 ? 'rgba(134, 239, 172, 0.38)' : 'rgba(226, 232, 240, 0.28)';
          ctx.beginPath();
          ctx.ellipse(mx, my, 3, 1.3, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Clear sky subtle sun motes
        for (let m = 0; m < 14; m++) {
          const mx = width * (0.08 + ((m * 67) % 84) * 0.01) + Math.sin(wxTime * 0.6 + m) * 12;
          const my = height * (0.12 + ((m * 53) % 76) * 0.01) + Math.cos(wxTime * 0.5 + m) * 10;
          ctx.fillStyle = 'rgba(253, 224, 71, 0.15)';
          ctx.beginPath();
          ctx.arc(mx, my, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const drawBackdropMotif = (theme: ArenaThemeDef, width: number, height: number, nowSec: number) => {
      if (theme.motif === 'space') {
        // Distant ringed planet top-left
        const px = width * 0.14;
        const py = height * 0.22;
        const pGlow = ctx.createRadialGradient(px, py, 8, px, py, 68);
        pGlow.addColorStop(0, 'rgba(139, 92, 246, 0.32)');
        pGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(px, py, 68, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, 24, 0, Math.PI * 2);
        ctx.fillStyle = '#4C1D95';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px, py, 44, 11, -0.35, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Crescent moon top-right
        const mx = width * 0.86;
        const my = height * 0.2;
        ctx.beginPath();
        ctx.arc(mx, my, 20, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(224, 231, 255, 0.84)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(mx + 7, my - 5, 18, 0, Math.PI * 2);
        ctx.fillStyle = theme.backdropBase;
        ctx.fill();
      } else if (theme.motif === 'beach' || theme.motif === 'ocean') {
        // Concentric surf / tide halos around the arena island
        const pulse = Math.sin(nowSec * 1.4) * 5;
        ctx.strokeStyle = theme.motif === 'beach' ? 'rgba(165, 243, 252, 0.22)' : 'rgba(45, 212, 191, 0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.56, width * 0.42 + pulse, height * 0.34 + pulse * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (theme.motif === 'clockwork') {
        // Translucent Xelorium brass gear arcs in corners
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.lineWidth = 2;
        for (const [cx, cy, r] of [
          [width * 0.12, height * 0.22, 42],
          [width * 0.88, height * 0.78, 54],
        ] as const) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (theme.motif === 'magma') {
        // Warm volcanic caldera glow along bottom
        const lavaGlow = ctx.createRadialGradient(width * 0.5, height * 0.92, 20, width * 0.5, height * 0.92, width * 0.48);
        lavaGlow.addColorStop(0, 'rgba(239, 68, 68, 0.26)');
        lavaGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = lavaGlow;
        ctx.fillRect(0, height * 0.35, width, height * 0.65);
      } else if (theme.motif === 'marble' || theme.motif === 'gold') {
        // Radiant heavenly / golden aura from top center
        const sunGlow = ctx.createRadialGradient(width * 0.5, height * 0.1, 10, width * 0.5, height * 0.1, width * 0.48);
        sunGlow.addColorStop(0, theme.motif === 'gold' ? 'rgba(253, 224, 71, 0.16)' : 'rgba(186, 230, 253, 0.15)');
        sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sunGlow;
        ctx.fillRect(0, 0, width, height * 0.7);
      }
    };

    const drawIsoDiamond = (cx: number, cy: number, tw: number, th: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - th * 0.5);
      ctx.lineTo(cx + tw * 0.5, cy);
      ctx.lineTo(cx, cy + th * 0.5);
      ctx.lineTo(cx - tw * 0.5, cy);
      ctx.closePath();
    };

    const drawIsoTile = (
      cx: number,
      cy: number,
      tw: number,
      th: number,
      depth: number,
      topFill: string,
      pattern: CanvasPattern | null,
      patOffX: number,
      patOffY: number,
      tintOverlay: string,
      strokeColor: string,
      leftSide: string,
      rightSide: string,
    ) => {
      // Left extruded face
      ctx.beginPath();
      ctx.moveTo(cx - tw * 0.5, cy);
      ctx.lineTo(cx, cy + th * 0.5);
      ctx.lineTo(cx, cy + th * 0.5 + depth);
      ctx.lineTo(cx - tw * 0.5, cy + depth);
      ctx.closePath();
      ctx.fillStyle = leftSide;
      ctx.fill();

      // Right extruded face
      ctx.beginPath();
      ctx.moveTo(cx + tw * 0.5, cy);
      ctx.lineTo(cx, cy + th * 0.5);
      ctx.lineTo(cx, cy + th * 0.5 + depth);
      ctx.lineTo(cx + tw * 0.5, cy + depth);
      ctx.closePath();
      ctx.fillStyle = rightSide;
      ctx.fill();

      // Top face with clipped procedural texture pattern + checkerboard tint
      ctx.save();
      drawIsoDiamond(cx, cy, tw, th);
      ctx.clip();
      ctx.fillStyle = topFill;
      ctx.fill();
      if (pattern) {
        ctx.save();
        ctx.translate(patOffX, patOffY);
        ctx.fillStyle = pattern;
        ctx.fillRect(cx - tw * 0.6 - patOffX, cy - th * 0.6 - patOffY, tw * 1.2, th * 1.2);
        ctx.restore();
      }
      if (tintOverlay) {
        ctx.fillStyle = tintOverlay;
        ctx.fillRect(cx - tw * 0.55, cy - th * 0.55, tw * 1.1, th * 1.1);
      }
      ctx.restore();

      drawIsoDiamond(cx, cy, tw, th);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    const drawPillar = (cx: number, cy: number, tw: number, th: number, theme: ArenaThemeDef, textures: ArenaTextureSet) => {
      const h = tw * 0.58;
      const topY = cy - h;

      // Ground contact shadow around column base
      ctx.beginPath();
      ctx.ellipse(cx, cy + th * 0.12, tw * 0.42, th * 0.36, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 12, 16, 0.44)';
      ctx.fill();

      // Left face
      ctx.beginPath();
      ctx.moveTo(cx - tw * 0.38, topY);
      ctx.lineTo(cx, topY + th * 0.38);
      ctx.lineTo(cx, cy + th * 0.38);
      ctx.lineTo(cx - tw * 0.38, cy);
      ctx.closePath();
      ctx.fillStyle = theme.pillar.left;
      ctx.fill();
      if (textures.innerTile) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = 0.48;
        ctx.fillStyle = textures.innerTile;
        ctx.fillRect(cx - tw * 0.42, topY, tw * 0.45, h + th * 0.45);
        ctx.restore();
      }

      // Right face (shadowed side)
      ctx.beginPath();
      ctx.moveTo(cx + tw * 0.38, topY);
      ctx.lineTo(cx, topY + th * 0.38);
      ctx.lineTo(cx, cy + th * 0.38);
      ctx.lineTo(cx + tw * 0.38, cy);
      ctx.closePath();
      ctx.fillStyle = theme.pillar.right;
      ctx.fill();

      // Theme rune band near column crown
      ctx.beginPath();
      ctx.moveTo(cx - tw * 0.38, topY + 6);
      ctx.lineTo(cx, topY + th * 0.38 + 6);
      ctx.lineTo(cx + tw * 0.38, topY + 6);
      ctx.strokeStyle = theme.pillar.trim;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Top cap
      drawIsoDiamond(cx, topY, tw * 0.76, th * 0.76);
      ctx.fillStyle = theme.pillar.top;
      ctx.fill();
      drawIsoDiamond(cx, topY, tw * 0.46, th * 0.46);
      ctx.strokeStyle = theme.pillar.trim;
      ctx.lineWidth = 1;
      ctx.stroke();
      drawIsoDiamond(cx, topY, tw * 0.76, th * 0.76);
      ctx.strokeStyle = theme.pillar.trim;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    const drawSummonEntity = (
      ent: BoardEntity,
      isHill: boolean,
      hasSameTileFighter: boolean,
      enemyPos: GridPos | null,
      width: number,
      height: number,
      gSize: number,
      nowSec: number,
    ) => {
      const { sx, sy, tileW, tileH } = gridToScreen(ent.pos.x, ent.pos.y, width, height, gSize);
      const liftY = isHill ? -6 : 0;
      const offsetX = hasSameTileFighter ? (ent.ownerTeam === 'king' ? -tileW * 0.24 : tileW * 0.24) : 0;
      const offsetY = hasSameTileFighter ? tileH * 0.16 : 0;
      const drawX = sx + offsetX;
      const drawY = sy + liftY + offsetY;
      const bob = Math.sin(nowSec * 4.4 + ent.pos.x * 1.3 + ent.pos.y) * 2.1;

      // Team tactical ground ring
      const teamColor = ent.ownerTeam === 'king' ? '#FACC15' : '#38BDF8';
      drawIsoDiamond(drawX, drawY, tileW * 0.56, tileH * 0.56);
      ctx.fillStyle = ent.ownerTeam === 'king' ? 'rgba(250, 204, 21, 0.16)' : 'rgba(56, 189, 248, 0.16)';
      ctx.fill();
      ctx.strokeStyle = teamColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Contact shadow
      ctx.beginPath();
      ctx.ellipse(drawX, drawY + 2, tileW * 0.2, tileH * 0.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fill();

      const facing: 1 | -1 = enemyPos && enemyPos.x < ent.pos.x ? -1 : 1;
      const summonSprite = getSummonSpriteCanvas(facing) ?? getSummonSpriteCanvas(0);
      const targetH = Math.max(36, tileW * 0.78);

      if (summonSprite && summonSprite.width > 0 && summonSprite.height > 0) {
        const targetW = (summonSprite.width / summonSprite.height) * targetH;
        ctx.drawImage(summonSprite, drawX - targetW * 0.5, drawY - targetH + 4 + bob, targetW, targetH);
      } else {
        // Fallback token while sprite decodes
        ctx.beginPath();
        ctx.arc(drawX, drawY - 14 + bob, tileW * 0.17, 0, Math.PI * 2);
        ctx.fillStyle = SPELL_COLORS[ent.element];
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Compact summon nameplate
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(8, 12, 16, 0.9)';
      ctx.strokeText(ent.name, drawX, drawY - targetH - 2 + bob);
      ctx.fillStyle = ent.ownerTeam === 'king' ? '#FDE68A' : '#BAE6FD';
      ctx.fillText(ent.name, drawX, drawY - targetH - 2 + bob);
    };

    const drawTileZoneEffect = (
      mark: TileTerrainMark,
      sx: number,
      sy: number,
      tileW: number,
      tileH: number,
      nowSec: number,
      themeId: ArenaThemeId,
    ) => {
      const fade = Math.max(0, Math.min(1, 1 - mark.age / mark.duration));
      if (fade <= 0.02) return;
      const cfg = getTerrainZoneConfig(mark.zone, themeId);
      const elemTint = mark.element ? SPELL_COLORS[mark.element] : cfg.particleColor;

      ctx.save();
      ctx.globalAlpha = fade;

      if (mark.aestheticEffect === 'buff' || mark.zone === 'hill') {
        // Aesthetic Hill Buff: luminous rune veins & shimmering aura diamond
        const pulse = 0.65 + Math.sin(nowSec * 6 + mark.seed) * 0.35;
        drawIsoDiamond(sx, sy, tileW * 0.82, tileH * 0.82);
        ctx.fillStyle = cfg.glowColor;
        ctx.fill();
        ctx.strokeStyle = cfg.crackColor;
        ctx.lineWidth = 1.4 + 0.4 * pulse;
        ctx.stroke();

        // Radiant rune fractures from center
        ctx.strokeStyle = cfg.crackColor;
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 4; i++) {
          const ang = (Math.PI * 0.5 * i) + 0.35;
          const r1 = tileW * 0.08;
          const r2 = tileW * 0.28;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(ang) * r1, sy + Math.sin(ang) * r1 * 0.52);
          ctx.lineTo(sx + Math.cos(ang + 0.14) * (r2 * 0.58), sy + Math.sin(ang + 0.14) * (r2 * 0.58) * 0.52);
          ctx.lineTo(sx + Math.cos(ang) * r2, sy + Math.sin(ang) * r2 * 0.52);
          ctx.stroke();
        }
      } else if (mark.zone === 'stone') {
        // Aesthetic Stone Debuff: radial jagged masonry cracks + stone rubble chips
        drawIsoDiamond(sx, sy, tileW * 0.72, tileH * 0.72);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fill();

        const branches = mark.intensity > 1.1 ? 6 : 4;
        for (let i = 0; i < branches; i++) {
          const baseAng = ((Math.PI * 2 * i) / branches) + ((mark.seed % 11) * 0.15);
          const len = tileW * (0.24 + ((mark.seed + i * 7) % 5) * 0.032);
          const midAng = baseAng + (i % 2 === 0 ? 0.22 : -0.22);
          const mx = sx + Math.cos(midAng) * (len * 0.52);
          const my = sy + Math.sin(midAng) * (len * 0.52) * 0.52;
          const ex = sx + Math.cos(baseAng) * len;
          const ey = sy + Math.sin(baseAng) * len * 0.52;

          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
          ctx.strokeStyle = cfg.crackColor;
          ctx.lineWidth = mark.intensity > 1.1 ? 2.1 : 1.5;
          ctx.stroke();

          // Subtle chiseled highlight beside crack
          ctx.beginPath();
          ctx.moveTo(sx + 1, sy + 0.5);
          ctx.lineTo(mx + 1, my + 0.5);
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        // Scattered stone debris chips
        ctx.fillStyle = elemTint;
        for (let c = 0; c < 4; c++) {
          const ca = ((mark.seed + c * 29) % 100) * 0.0628;
          const cr = tileW * (0.14 + (c % 2) * 0.09);
          ctx.fillRect(sx + Math.cos(ca) * cr, sy + Math.sin(ca) * cr * 0.52, 2.2, 1.6);
        }
      } else {
        // Aesthetic Grass Debuff: scorched earth crater + uprooted turf tear lines
        ctx.beginPath();
        ctx.ellipse(sx, sy, tileW * 0.26, tileH * 0.26, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(28, 18, 10, 0.58)';
        ctx.fill();
        ctx.strokeStyle = cfg.crackColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Radiating soil/turf gouges
        for (let i = 0; i < 5; i++) {
          const ang = ((Math.PI * 2 * i) / 5) + ((mark.seed % 7) * 0.2);
          const rStart = tileW * 0.12;
          const rEnd = tileW * 0.31;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(ang) * rStart, sy + Math.sin(ang) * rStart * 0.52);
          ctx.lineTo(sx + Math.cos(ang + 0.1) * rEnd, sy + Math.sin(ang + 0.1) * rEnd * 0.52);
          ctx.strokeStyle = 'rgba(54, 83, 20, 0.72)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      ctx.restore();
    };

    const syncFighterVis = (c: Combatant, dt: number): VisualFighterState => {
      let vis = fighterVisRef.current[c.id];
      if (!vis) {
        vis = {
          renderX: c.pos.x,
          renderY: c.pos.y,
          hitFlash: 0,
          lunge: 0,
          hopOffset: 0,
          koFade: 1,
        };
        fighterVisRef.current[c.id] = vis;
      }
      const speed = 10 * dt;
      vis.renderX += (c.pos.x - vis.renderX) * Math.min(1, speed);
      vis.renderY += (c.pos.y - vis.renderY) * Math.min(1, speed);
      vis.hitFlash = Math.max(0, vis.hitFlash - dt * 4.5);
      vis.lunge = Math.max(0, vis.lunge - dt * 5);
      vis.hopOffset = Math.max(0, vis.hopOffset - dt * 4.5);
      return vis;
    };

    const drawCombatant = (
      c: Combatant,
      vis: VisualFighterState,
      isActiveTurn: boolean,
      isHill: boolean,
      width: number,
      height: number,
      gSize: number,
      nowSec: number,
    ) => {
      const { sx, sy, tileW, tileH } = gridToScreen(vis.renderX, vis.renderY, width, height, gSize);
      const liftY = isHill ? -6 : 0;
      const hopArc = Math.sin(vis.hopOffset * Math.PI) * 14;
      const lunging = Math.sin(vis.lunge * Math.PI) * 6 * c.facing;
      const baseX = sx + lunging;
      const baseY = sy + liftY - hopArc;

      // Active turn indicator ring
      if (isActiveTurn) {
        const pulse = 1 + Math.sin(nowSec * 5) * 0.06;
        drawIsoDiamond(sx, sy + liftY, tileW * 0.9 * pulse, tileH * 0.9 * pulse);
        ctx.strokeStyle = c.team === 'king' ? '#FACC15' : '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Ground contact shadow
      ctx.beginPath();
      ctx.ellipse(sx, sy + liftY + 2, tileW * 0.28, tileH * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();

      // Draw extracted Male/Female sprite
      const sprite = getClassSpriteCanvas(c.classId, c.gender);
      const cls = CLASS_BY_ID[c.classId];
      const spriteH = Math.max(66, tileW * 1.48);
      const bob = Math.sin(nowSec * 3.2 + (c.team === 'king' ? 0 : 2)) * 1.6;

      if (sprite && sprite.width > 0 && sprite.height > 0) {
        const spriteW = (sprite.width / sprite.height) * spriteH;
        ctx.save();
        if (c.invisibleTurns > 0) {
          ctx.globalAlpha = 0.34;
        }
        ctx.translate(baseX, baseY + 4 + bob);
        // King faces toward right (+1) by default in screenshots (left side faces right)
        // Female sprite on right side faces left (-1) by default
        const naturalDir = c.gender === 'male' ? 1 : -1;
        const scaleX = c.facing === naturalDir ? 1 : -1;
        ctx.scale(scaleX, 1);

        ctx.drawImage(sprite, -spriteW * 0.5, -spriteH, spriteW, spriteH);

        if (vis.hitFlash > 0.05) {
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = `rgba(255, 255, 255, ${vis.hitFlash * 0.72})`;
          ctx.fillRect(-spriteW * 0.5, -spriteH, spriteW, spriteH);
        }
        ctx.restore();
      } else {
        // Clean geometric token fallback while sprites load
        ctx.save();
        if (c.invisibleTurns > 0) {
          ctx.globalAlpha = 0.38;
        }
        ctx.beginPath();
        ctx.arc(baseX, baseY - spriteH * 0.45, tileW * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = cls.accentColor;
        ctx.fill();
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Feca CaC / Ranged invulnerability tactical barrier aura
      if (c.invulnMeleeTurns > 0 || c.invulnRangedTurns > 0) {
        ctx.save();
        const domeColor = c.invulnMeleeTurns > 0 ? 'rgba(250, 204, 21, 0.72)' : 'rgba(56, 189, 248, 0.75)';
        ctx.strokeStyle = domeColor;
        ctx.lineWidth = 2;
        ctx.setLineDash(c.invulnRangedTurns > 0 ? [5, 3] : []);
        ctx.beginPath();
        ctx.ellipse(baseX, baseY - spriteH * 0.45 + bob, tileW * 0.44, spriteH * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // King's Crown icon above King
      if (c.team === 'king') {
        const crownY = baseY - spriteH - 12 + bob;
        ctx.save();
        ctx.translate(baseX, crownY);
        ctx.fillStyle = c.titleUnlocked ? '#FDE047' : '#FACC15';
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-10, 5);
        ctx.lineTo(-12, -5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(0, -8);
        ctx.lineTo(5, 0);
        ctx.lineTo(12, -5);
        ctx.lineTo(10, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Overhead compact nameplate & HP/Shield bar
      const barW = 68;
      const barH = 6;
      const barX = baseX - barW * 0.5;
      const barY = baseY - spriteH - (c.team === 'king' ? 28 : 16) + bob;

      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.9)';
      const tag = `${c.username} · ${cls.name}`;
      ctx.strokeText(tag, baseX, barY - 4);
      ctx.fillStyle = c.team === 'king' ? '#FDE68A' : '#E2E8F0';
      ctx.fillText(tag, baseX, barY - 4);

      // HP Bar Track
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
      const hpRatio = Math.max(0, Math.min(1, c.hp / c.maxHp));
      ctx.fillStyle = c.team === 'king' ? '#F59E0B' : '#EF4444';
      ctx.fillRect(barX, barY, barW * hpRatio, barH);

      // Shield overlay bar
      if (c.shield > 0) {
        const shieldMax = c.classId === 'feca' || c.classId === 'zobal' ? 1600 : 1000;
        const shRatio = Math.min(1, c.shield / shieldMax);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(barX, barY + barH + 1, barW * shRatio, 2.5);
      }

      // Compact active state callout under HP bar
      const activeTags: string[] = [];
      if (c.invisibleTurns > 0) activeTags.push('Invisible');
      if (c.invulnMeleeTurns > 0) activeTags.push('Inv.CaC');
      if (c.invulnRangedTurns > 0) activeTags.push('Inv.Dist');
      if (c.nextApPenalty > 0) activeTags.push(`-${c.nextApPenalty}PA`);
      if (c.nextMpPenalty > 0) activeTags.push(`-${c.nextMpPenalty}PM`);
      if (c.rangePenalty > 0) activeTags.push(`-${c.rangePenalty}Alc`);
      if (activeTags.length > 0) {
        const statusLine = activeTags.slice(0, 2).join(' · ');
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(10, 14, 20, 0.95)';
        const statusY = barY + barH + (c.shield > 0 ? 12 : 10);
        ctx.strokeText(statusLine, baseX, statusY);
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(statusLine, baseX, statusY);
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const nowSec = now / 1000;

      const hasTransientFx =
        projectilesRef.current.length > 0 ||
        floatTextsRef.current.length > 0 ||
        traumaRef.current > 0.01 ||
        particlesRef.current.some((p) => p.active);

      if (pausedRef.current && !hasTransientFx && drawnWhilePaused && !forceRedrawRef.current) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      forceRedrawRef.current = false;
      drawnWhilePaused = pausedRef.current && !hasTransientFx;

      const { width, height } = lastSizeRef.current;
      const state = stateRef.current;
      const gSize = state.gridSize;
      const theme = ARENA_THEME_BY_ID[state.arenaThemeId] ?? ARENA_THEME_BY_ID.pradera;
      const textures = getTextures(theme);

      // Update hitstop & trauma
      if (hitstopRef.current > 0) {
        hitstopRef.current = Math.max(0, hitstopRef.current - dt);
      }
      const simDt = hitstopRef.current > 0 || pausedRef.current ? 0 : dt;
      if (!pausedRef.current) {
        weatherTimeRef.current += dt;
      }
      traumaRef.current = Math.max(0, traumaRef.current - dt * 1.9);

      // Update impact/buff terrain marks age when not paused
      if (!pausedRef.current && tileMarksRef.current.length > 0) {
        const nextMarks: TileTerrainMark[] = [];
        for (const m of tileMarksRef.current) {
          m.age += dt;
          if (m.age < m.duration) {
            nextMarks.push(m);
          }
        }
        tileMarksRef.current = nextMarks;
      }

      const shakeMag = traumaRef.current * traumaRef.current * 9;
      const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      const shakeY = (Math.random() - 0.5) * 2 * shakeMag;

      // Textured theme backdrop + dynamic generated background image + atmospheric spotlight vignette
      // In Stream / OBS mode, keep canvas background completely transparent around the isometric map
      ctx.clearRect(0, 0, width, height);
      if (!streamModeRef.current) {
        ctx.fillStyle = textures.backdrop ?? theme.backdropBase;
        ctx.fillRect(0, 0, width, height);

        const bgImg = getBackdropImage(theme.backdropImageUrl);
        if (bgImg) {
          drawBackdropCoverImage(bgImg, width, height, theme.id === 'bonta' ? 0.72 : 0.88);
        }

        const vignette = ctx.createRadialGradient(
          width * 0.5,
          height * 0.48,
          Math.min(width, height) * 0.16,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.72,
        );
        vignette.addColorStop(
          0,
          bgImg ? (theme.id === 'bonta' ? 'rgba(12, 20, 32, 0.34)' : 'rgba(8, 12, 18, 0.22)') : theme.vignetteCenter,
        );
        vignette.addColorStop(0.65, bgImg ? 'rgba(8, 12, 18, 0.46)' : 'rgba(10, 14, 18, 0.42)');
        vignette.addColorStop(1, theme.vignetteEdge);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);

        if (!bgImg) {
          drawBackdropMotif(theme, width, height, nowSec);
        }
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // Subtle grounded shadow apron beneath the entire 11x11 tactical arena plateau
      const topC = gridToScreen(0, 0, width, height, gSize);
      const rightC = gridToScreen(gSize - 1, 0, width, height, gSize);
      const bottomC = gridToScreen(gSize - 1, gSize - 1, width, height, gSize);
      const leftC = gridToScreen(0, gSize - 1, width, height, gSize);
      ctx.beginPath();
      ctx.moveTo(topC.sx, topC.sy - topC.tileH * 0.65);
      ctx.lineTo(rightC.sx + rightC.tileW * 0.58, rightC.sy + 6);
      ctx.lineTo(bottomC.sx, bottomC.sy + bottomC.tileH * 0.65 + 16);
      ctx.lineTo(leftC.sx - leftC.tileW * 0.58, leftC.sy + 6);
      ctx.closePath();
      ctx.fillStyle = 'rgba(6, 10, 12, 0.56)';
      ctx.fill();

      // 1. Render textured isometric tiles back-to-front (grass, stone, central hill)
      for (let sum = 0; sum <= (gSize - 1) * 2; sum++) {
        for (let gx = 0; gx < gSize; gx++) {
          const gy = sum - gx;
          if (gy < 0 || gy >= gSize) continue;
          const pos: GridPos = { x: gx, y: gy };
          const { sx, sy, tileW, tileH } = gridToScreen(gx, gy, width, height, gSize);
          const terrain = getTileTerrainKind(pos, state.hillTiles, gSize);
          const isCenter = gx === 5 && gy === 5;
          const checker = (gx + gy) % 2 === 0;
          const patOffX = (gx * 29 + gy * 13) % 96;
          const patOffY = (gx * 17 + gy * 31) % 96;

          if (terrain === 'hill') {
            drawIsoTile(
              sx,
              sy - 6,
              tileW,
              tileH,
              15,
              isCenter ? theme.hillTile.centerBase : theme.hillTile.base,
              textures.hillTile,
              patOffX,
              patOffY,
              isCenter ? 'rgba(255, 255, 255, 0.12)' : checker ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.16)',
              theme.hillTile.stroke,
              theme.hillTile.leftSide,
              theme.hillTile.rightSide,
            );
            // Carved Hill inner bevel
            drawIsoDiamond(sx, sy - 6, tileW * 0.74, tileH * 0.74);
            ctx.strokeStyle = theme.hillTile.bevel;
            ctx.lineWidth = 1;
            ctx.stroke();

            if (isCenter) {
              drawIsoDiamond(sx, sy - 6, tileW * 0.48, tileH * 0.48);
              ctx.strokeStyle = theme.hillTile.stroke;
              ctx.lineWidth = 1.6;
              ctx.stroke();

              // Krosmoz summit rune cross
              ctx.beginPath();
              ctx.moveTo(sx - tileW * 0.16, sy - 6);
              ctx.lineTo(sx + tileW * 0.16, sy - 6);
              ctx.moveTo(sx, sy - 6 - tileH * 0.16);
              ctx.lineTo(sx, sy - 6 + tileH * 0.16);
              ctx.strokeStyle = theme.hillTile.rune;
              ctx.lineWidth = 1.3;
              ctx.stroke();
            }
          } else if (terrain === 'stone') {
            drawIsoTile(
              sx,
              sy,
              tileW,
              tileH,
              9,
              checker ? theme.innerTile.base : theme.innerTile.alt,
              textures.innerTile,
              patOffX,
              patOffY,
              checker ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.15)',
              theme.innerTile.stroke,
              theme.innerTile.leftSide,
              theme.innerTile.rightSide,
            );
            // Carved inner slab detail
            const hash = (gx * 31 + gy * 17) % 7;
            if (hash === 0 || hash === 3) {
              ctx.beginPath();
              ctx.moveTo(sx - tileW * 0.18, sy - tileH * 0.06);
              ctx.lineTo(sx + tileW * 0.04, sy + tileH * 0.08);
              ctx.lineTo(sx + tileW * 0.16, sy + tileH * 0.02);
              ctx.strokeStyle = theme.innerTile.crack;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          } else {
            drawIsoTile(
              sx,
              sy + 1,
              tileW,
              tileH,
              8,
              checker ? theme.outerTile.base : theme.outerTile.alt,
              textures.outerTile,
              patOffX,
              patOffY,
              checker ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.14)',
              theme.outerTile.stroke,
              theme.outerTile.leftSide,
              theme.outerTile.rightSide,
            );
            // Deterministic perimeter motif details (grass tufts, craters, coins, embers)
            const hash = (gx * 29 + gy * 19) % 5;
            if (hash === 1 && (theme.motif === 'meadow' || theme.motif === 'forest' || theme.motif === 'jungle')) {
              ctx.strokeStyle = theme.outerTile.speckA;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(sx - tileW * 0.12, sy + 2);
              ctx.lineTo(sx - tileW * 0.15, sy - 4);
              ctx.moveTo(sx - tileW * 0.09, sy + 2);
              ctx.lineTo(sx - tileW * 0.06, sy - 3);
              ctx.stroke();
            } else if (hash === 4) {
              ctx.fillStyle = theme.outerTile.speckB;
              ctx.beginPath();
              ctx.ellipse(sx + tileW * 0.14, sy + 1, 2.4, 1.3, 0.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Perimeter brazier pedestals & flames at the 4 corners of the map
          if (
            (gx === 0 && gy === 0) ||
            (gx === gSize - 1 && gy === 0) ||
            (gx === 0 && gy === gSize - 1) ||
            (gx === gSize - 1 && gy === gSize - 1)
          ) {
            const flicker = 0.8 + Math.sin(nowSec * 9 + gx + gy) * 0.2;
            ctx.fillStyle = theme.pillar.right;
            ctx.beginPath();
            ctx.ellipse(sx, sy - 2, 7, 4, 0, 0, Math.PI * 2);
            ctx.fill();

            const glow = ctx.createRadialGradient(sx, sy - 10, 2, sx, sy - 10, tileW * 0.58);
            glow.addColorStop(0, `rgba(${theme.brazierGlow}, ${(0.42 * flicker).toFixed(3)})`);
            glow.addColorStop(1, `rgba(${theme.brazierGlow}, 0)`);
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(sx, sy - 10, tileW * 0.58, 0, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(sx, sy - 9, 4.2 * flicker, 0, Math.PI * 2);
            ctx.fillStyle = theme.brazierCore;
            ctx.fill();
          }

          // Render active terrain zone aesthetic buff/debuff scars
          const mark = tileMarksRef.current.find((m) => m.gx === gx && m.gy === gy);
          if (mark) {
            const yOff = terrain === 'hill' ? -6 : terrain === 'grass' ? 1 : 0;
            drawTileZoneEffect(mark, sx, sy + yOff, tileW, tileH, nowSec, state.arenaThemeId);
          }

          // Render flat ground tactical entities (glyph, trap, portal) on the tile surface
          for (const ent of state.entities) {
            if (ent.pos.x === gx && ent.pos.y === gy) {
              const eColor = SPELL_COLORS[ent.element];
              const yOff = terrain === 'hill' ? -6 : terrain === 'grass' ? 1 : 0;
              const pulse = 0.85 + Math.sin(nowSec * 5) * 0.15;
              if (ent.kind === 'glyph' || ent.kind === 'trap') {
                drawIsoDiamond(sx, sy + yOff, tileW * 0.78 * pulse, tileH * 0.78 * pulse);
                ctx.fillStyle = `${eColor}33`;
                ctx.fill();
                ctx.strokeStyle = eColor;
                ctx.lineWidth = 1.8;
                ctx.stroke();
              } else if (ent.kind === 'portal') {
                ctx.beginPath();
                ctx.ellipse(sx, sy + yOff - 4, tileW * 0.25, tileH * 0.38, 0, 0, Math.PI * 2);
                ctx.strokeStyle = '#22D3EE';
                ctx.lineWidth = 2.5;
                ctx.stroke();
              }
            }
          }
        }
      }

      // 4 Hill corner rune markers framing the 3x3 King's Hill plateau
      const hillCornerOffsets: GridPos[] = [
        { x: 3.55, y: 3.55 },
        { x: 6.45, y: 3.55 },
        { x: 3.55, y: 6.45 },
        { x: 6.45, y: 6.45 },
      ];
      for (const hc of hillCornerOffsets) {
        const { sx, sy } = gridToScreen(hc.x, hc.y, width, height, gSize);
        ctx.fillStyle = theme.hillTile.base;
        ctx.strokeStyle = theme.hillTile.rune;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(sx, sy - 6, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 2. Depth-sort pillars, standing summons/bombs/turrets & fighters by (x + y)
      const renderItems: { depth: number; draw: () => void }[] = [];

      for (const obs of state.obstacles) {
        const { sx, sy, tileW, tileH } = gridToScreen(obs.x, obs.y, width, height, gSize);
        renderItems.push({
          depth: obs.x + obs.y + 0.1,
          draw: () => drawPillar(sx, sy, tileW, tileH, theme, textures),
        });
      }

      for (const ent of state.entities) {
        if (ent.kind === 'summon' || ent.kind === 'bomb' || ent.kind === 'turret') {
          const onHill = isHillTile(ent.pos, state.hillTiles);
          const sameTileFighter =
            (state.king && state.king.hp > 0 && state.king.pos.x === ent.pos.x && state.king.pos.y === ent.pos.y) ||
            (state.challenger &&
              state.challenger.hp > 0 &&
              state.challenger.pos.x === ent.pos.x &&
              state.challenger.pos.y === ent.pos.y);
          const enemy = ent.ownerTeam === 'king' ? state.challenger : state.king;
          renderItems.push({
            depth: ent.pos.x + ent.pos.y + 0.28,
            draw: () =>
              drawSummonEntity(
                ent,
                onHill,
                Boolean(sameTileFighter),
                enemy?.pos ?? null,
                width,
                height,
                gSize,
                nowSec,
              ),
          });
        }
      }

      if (state.king && state.king.hp > 0) {
        const vis = syncFighterVis(state.king, simDt || dt * 0.5);
        const onHill = isHillTile(state.king.pos, state.hillTiles);
        renderItems.push({
          depth: vis.renderX + vis.renderY + 0.2,
          draw: () =>
            drawCombatant(
              state.king!,
              vis,
              state.phase === 'fighting' && state.activeTurn === 'king',
              onHill,
              width,
              height,
              gSize,
              nowSec,
            ),
        });
      }

      if (state.challenger && state.challenger.hp > 0) {
        const vis = syncFighterVis(state.challenger, simDt || dt * 0.5);
        const onHill = isHillTile(state.challenger.pos, state.hillTiles);
        renderItems.push({
          depth: vis.renderX + vis.renderY + 0.2,
          draw: () =>
            drawCombatant(
              state.challenger!,
              vis,
              state.phase === 'fighting' && state.activeTurn === 'challenger',
              onHill,
              width,
              height,
              gSize,
              nowSec,
            ),
        });
      }

      renderItems.sort((a, b) => a.depth - b.depth);
      for (const item of renderItems) {
        item.draw();
      }

      // 3. Projectiles
      const nextProj: ActiveProjectile[] = [];
      for (const pr of projectilesRef.current) {
        pr.progress += dt / pr.duration;
        if (pr.progress >= 1) continue;
        nextProj.push(pr);
        const t = pr.progress;
        const arc = Math.sin(t * Math.PI) * 28;
        const px = pr.fromX + (pr.toX - pr.fromX) * t;
        const py = pr.fromY + (pr.toY - pr.fromY) * t - arc;

        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = pr.color;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      projectilesRef.current = nextProj;

      // 4. Pooled Particles
      const pool = particlesRef.current;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 190 * dt;
        const alpha = 1 - p.age / p.life;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 4.5 Atmospheric Weather Veil across ArenaCanvas (only when weatherEnabled)
      if (state.weatherEnabled) {
        drawWeatherOverlay(state.weatherId, width, height, weatherTimeRef.current, streamModeRef.current);
      }

      // 5. Floating Damage / Heal Numbers
      const nextFloats: FloatingText[] = [];
      for (const ft of floatTextsRef.current) {
        ft.age += dt;
        if (ft.age >= ft.duration) continue;
        nextFloats.push(ft);
        if (ft.age < 0) continue;
        const prog = ft.age / ft.duration;
        const alpha = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
        const y = ft.y - prog * 34;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${Math.round(14 * ft.scale)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(8, 11, 16, 0.95)';
        ctx.strokeText(ft.text, ft.x, y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, y);
        ctx.restore();
      }
      floatTextsRef.current = nextFloats;

      // Subtle Hill, Weather & active arena watermark in corner of canvas (excluded in Stream/OBS mode)
      if (!streamModeRef.current) {
        const weatherInfo = WEATHER_BY_ID[state.weatherId] ?? WEATHER_BY_ID.despejado;
        const weatherText = state.weatherEnabled
          ? `Clima: ${weatherInfo.name} (${weatherInfo.effectSummary})`
          : 'Clima: Desactivado';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = theme.hillTile.rune;
        ctx.fillText(
          `${theme.name} · ${weatherText} · Colina: +65 Escudo/turno · +12% Daño`,
          16,
          height - 14,
        );

        if (state.phase === 'awaiting') {
          ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(8, 12, 16, 0.9)';
          const waitText = !state.king
            ? 'Esperando participantes (!pvp <clase> <elemento>)...'
            : 'Esperando retador (!pvp <clase> <elemento>)...';
          ctx.strokeText(waitText, width * 0.5, height - 38);
          ctx.fillStyle = 'rgba(241, 236, 225, 0.92)';
          ctx.fillText(waitText, width * 0.5, height - 38);
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
    };
  }, []);

  // Avoid unused import warning for ELEMENT_LABELS / isObstacle
  void ELEMENT_LABELS;
  void isObstacle;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden ${
        streamMode ? 'bg-transparent' : 'rounded-xl border border-slate-700/60 bg-[#0C1016]'
      }`}
    >
      <canvas ref={canvasRef} data-testid="arena-canvas" className="block h-full w-full" />

      {!streamMode && (onSelectTheme || onSelectWeather || onToggleWeatherEnabled) && (
        <div className="absolute top-2.5 left-2.5 z-20 flex max-w-[calc(100%-1.25rem)] flex-col gap-1 rounded-md border border-slate-600/80 bg-[#121821]/92 px-2.5 py-1.5 shadow-md backdrop-blur-sm sm:top-3 sm:left-3 sm:max-w-[calc(100%-1.5rem)]">
          <div className="flex flex-wrap items-center gap-2">
            {onSelectTheme && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold tracking-wide text-slate-300 whitespace-nowrap">
                  Arena
                </span>
                <select
                  aria-label="Arena temática"
                  value={arenaState.arenaThemeId}
                  onChange={(e) => onSelectTheme(e.target.value as ArenaThemeId)}
                  className="cursor-pointer rounded border border-slate-600/70 bg-[#1A222D] px-2 py-0.5 text-xs font-semibold text-amber-200 outline-none focus:border-amber-400"
                >
                  {ARENA_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {onSelectTheme && (onSelectWeather || onToggleWeatherEnabled) && (
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
            )}

            {(onSelectWeather || onToggleWeatherEnabled) && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold tracking-wide text-slate-300 whitespace-nowrap">
                  Clima
                </span>
                {onSelectWeather && (
                  <select
                    aria-label="Clima de la arena"
                    disabled={!arenaState.weatherEnabled}
                    value={arenaState.weatherId}
                    onChange={(e) => onSelectWeather(e.target.value as WeatherId)}
                    className={`rounded border border-slate-600/70 bg-[#1A222D] px-2 py-0.5 text-xs font-semibold outline-none ${
                      arenaState.weatherEnabled
                        ? 'cursor-pointer text-sky-200 focus:border-sky-400'
                        : 'cursor-not-allowed text-slate-500 opacity-60'
                    }`}
                  >
                    {WEATHER_DEFS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                )}
                {onToggleWeatherEnabled && (
                  <button
                    type="button"
                    aria-pressed={arenaState.weatherEnabled}
                    aria-label={
                      arenaState.weatherEnabled ? 'Desactivar clima permanentemente' : 'Activar sistema de clima'
                    }
                    onClick={onToggleWeatherEnabled}
                    className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      arenaState.weatherEnabled
                        ? 'border-slate-600/80 bg-[#1A222D] text-slate-300 hover:border-rose-400/70 hover:text-rose-200'
                        : 'border-rose-500/60 bg-rose-500/20 text-rose-200 hover:border-emerald-400/70 hover:bg-emerald-500/20 hover:text-emerald-200'
                    }`}
                  >
                    {arenaState.weatherEnabled ? 'Desactivar' : 'Activar'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="font-mono-num flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-300">
            {arenaState.weatherEnabled ? (
              <>
                <span style={{ color: (WEATHER_BY_ID[arenaState.weatherId] ?? WEATHER_BY_ID.despejado).accentHex }}>
                  {(WEATHER_BY_ID[arenaState.weatherId] ?? WEATHER_BY_ID.despejado).effectSummary}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">
                  Cambio en {WEATHER_CYCLE_MATCHES - (arenaState.matchesCompleted % WEATHER_CYCLE_MATCHES)}/{WEATHER_CYCLE_MATCHES} combates
                </span>
              </>
            ) : (
              <span className="text-rose-300/90">Clima desactivado permanentemente · Sin modificadores</span>
            )}
          </div>
        </div>
      )}

      <div
        data-testid="css-particles-layer"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {cssParticles.map((p) => (
          <span
            key={p.id}
            className="css-particle"
            style={
              {
                left: `${p.x}px`,
                top: `${p.y}px`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                boxShadow: `0 0 8px ${p.color}`,
                '--px': `${p.px}px`,
                '--py': `${p.py}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
