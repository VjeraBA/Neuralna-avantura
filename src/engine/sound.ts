class LabSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(520, 0.07, 'sine', 0.05, 680);
  }

  playConnect() {
    this.playTone(440, 0.12, 'triangle', 0.07, 740);
  }

  playSignalPulse() {
    this.playTone(320, 0.16, 'sine', 0.06, 880);
  }

  playCorrect() {
    this.playTone(523.25, 0.12, 'triangle', 0.08);
    setTimeout(() => this.playTone(659.25, 0.14, 'triangle', 0.08), 80);
    setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.09), 160);
  }

  playWrong() {
    this.playTone(260, 0.16, 'sawtooth', 0.05, 190);
    setTimeout(() => this.playTone(210, 0.22, 'sawtooth', 0.045, 165), 110);
  }

  playEpochTick(accuracy: number) {
    const base = 300 + Math.round(accuracy * 420);
    this.playTone(base, 0.045, 'sine', 0.025);
  }

  playBadgeFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.085), i * 95);
    });
  }
}

export const labSound = new LabSoundEngine();
