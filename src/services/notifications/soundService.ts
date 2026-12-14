class SoundService {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(type: 'click' | 'notify' | 'alarm' | 'startup', enabled: boolean, volumePercent: number): void {
    if (!enabled || volumePercent <= 0) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const gainLevel = Math.min(0.25, Math.max(0.01, (volumePercent / 100) * 0.18));
    const now = ctx.currentTime;

    const scheduleNote = (freq: number, start: number, duration: number, oscType: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainLevel, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    if (type === 'click') {
      scheduleNote(520, now, 0.05, 'triangle');
    } else if (type === 'notify') {
      scheduleNote(587.33, now, 0.14, 'sine');
      scheduleNote(880, now + 0.09, 0.22, 'sine');
    } else if (type === 'startup') {
      scheduleNote(392, now, 0.18, 'sine');
      scheduleNote(493.88, now + 0.12, 0.18, 'sine');
      scheduleNote(587.33, now + 0.24, 0.32, 'sine');
    } else if (type === 'alarm') {
      scheduleNote(784, now, 0.16, 'triangle');
      scheduleNote(987.77, now + 0.18, 0.16, 'triangle');
      scheduleNote(784, now + 0.36, 0.24, 'triangle');
    }
  }
}

export const soundService = new SoundService();
