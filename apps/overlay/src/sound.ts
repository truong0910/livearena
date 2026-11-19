/** Hiệu ứng âm thanh tự tạo bằng Web Audio API (không dùng file có bản quyền). */
export class SoundFx {
  private ctx: AudioContext | null = null;

  private audio(): AudioContext | null {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType = 'triangle',
    gain = 0.15,
  ): void {
    const ctx = this.audio();
    if (!ctx) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Quà: arpeggio, càng nhiều kim cương càng nhiều nốt. */
  gift(diamonds: number): void {
    const notes = [523, 659, 784, 1047, 1319];
    const n = Math.min(notes.length, 2 + Math.floor(Math.log10(Math.max(1, diamonds))));
    for (let i = 0; i < n; i++) this.tone(notes[i]!, i * 0.07, 0.25);
  }

  boom(): void {
    for (let i = 0; i < 6; i++) this.tone(220 * 2 ** (i / 4), i * 0.06, 0.3, 'sawtooth', 0.08);
  }

  pop(): void {
    this.tone(880, 0, 0.08, 'sine', 0.06);
  }
}
