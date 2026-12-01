import type { SpellElement } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainMult = 1,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }
    const peak = Math.max(0.001, this.volume * 0.35 * gainMult);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  public playStep(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(170 * jitter, 90 * jitter, 0.06, 'triangle', 0.45);
  }

  public playTurnStart(): void {
    this.playTone(520, 620, 0.09, 'sine', 0.3);
  }

  public playJoin(): void {
    this.playTone(587.33, 587.33, 0.08, 'triangle', 0.45, 0);
    this.playTone(880, 880, 0.14, 'triangle', 0.45, 0.07);
  }

  public playSpell(element: SpellElement, isCrit = false): void {
    const jitter = 0.93 + Math.random() * 0.14;
    if (element === 'fuego') {
      this.playTone(320 * jitter, 110, 0.2, 'sawtooth', 0.65);
      this.playTone(480 * jitter, 220, 0.14, 'triangle', 0.4, 0.02);
    } else if (element === 'agua') {
      this.playTone(440 * jitter, 760 * jitter, 0.16, 'sine', 0.6);
      this.playTone(620 * jitter, 380, 0.18, 'triangle', 0.35, 0.04);
    } else if (element === 'tierra') {
      this.playTone(150 * jitter, 52, 0.24, 'square', 0.55);
      this.playTone(210 * jitter, 70, 0.2, 'triangle', 0.65, 0.01);
    } else {
      this.playTone(680 * jitter, 340 * jitter, 0.15, 'sine', 0.5);
      this.playTone(980 * jitter, 520, 0.12, 'triangle', 0.35, 0.02);
    }

    if (isCrit) {
      this.playTone(1046.5, 523.25, 0.16, 'sawtooth', 0.7, 0.03);
      this.playTone(1318.5, 1568, 0.14, 'triangle', 0.55, 0.06);
    }
  }

  public playHeal(): void {
    this.playTone(523.25, 523.25, 0.12, 'sine', 0.45, 0);
    this.playTone(659.25, 659.25, 0.12, 'sine', 0.45, 0.06);
    this.playTone(783.99, 1046.5, 0.22, 'sine', 0.5, 0.12);
  }

  public playShield(): void {
    this.playTone(392, 587.33, 0.18, 'triangle', 0.55, 0);
    this.playTone(784, 784, 0.2, 'sine', 0.35, 0.04);
  }

  public playSpawn(): void {
    this.playTone(280, 560, 0.18, 'triangle', 0.5, 0);
  }

  public playKo(): void {
    this.playTone(180, 48, 0.45, 'sawtooth', 0.75, 0);
    this.playTone(120, 40, 0.5, 'triangle', 0.85, 0.03);
    this.playTone(440, 220, 0.3, 'sine', 0.4, 0.15);
  }

  public playStreakTenFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.26, 'triangle', 0.65, idx * 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
