import type { Settings } from '../save/settings';

export type Sfx = 'click' | 'build' | 'built' | 'select' | 'order' | 'shot' | 'cannon' | 'explode' | 'good' | 'bad' | 'victory' | 'defeat';

/** All sound is synthesised at runtime with Web Audio, so no audio files are shipped. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private musicBus!: GainNode; private sfxBus!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private nextBar = 0; private bar = 0;
  private last = new Map<Sfx, number>();
  constructor(private settings: Settings) {}

  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext());
        this.master = ctx.createGain(); this.master.connect(ctx.destination);
        this.musicBus = ctx.createGain(); this.sfxBus = ctx.createGain();
        this.musicBus.connect(this.master); this.sfxBus.connect(this.master);
        this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.apply();
        setInterval(() => this.music(), 500);
      }
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
    } catch { /* audio unavailable: the game stays silent */ }
  }
  suspend(): void { void this.ctx?.suspend(); }
  apply(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.settings.master;
    this.musicBus.gain.value = this.settings.music * 0.5;
    this.sfxBus.gain.value = this.settings.sfx;
  }
  private tone(bus: GainNode, freq: number, at: number, length: number, volume: number, type: OscillatorType = 'sine', slide = 1, attack = 0.01): void {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(bus); o.start(at); o.stop(at + length + 0.05);
    o.onended = () => g.disconnect();
  }
  private noise(at: number, length: number, volume: number, cutoff: number): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuffer; f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, at); f.frequency.exponentialRampToValueAtTime(80, at + length);
    g.gain.setValueAtTime(volume, at); g.gain.exponentialRampToValueAtTime(0.001, at + length);
    s.connect(f).connect(g).connect(this.sfxBus); s.start(at); s.stop(at + length);
    s.onended = () => g.disconnect();
  }
  /** A slow original four chord progression with a sparse melody. */
  private music(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.settings.music <= 0 || ctx.currentTime < this.nextBar - 0.8) return;
    const at = Math.max(ctx.currentTime + 0.05, this.nextBar);
    const chords = [[146.8, 220, 293.7, 349.2], [116.5, 174.6, 233.1, 293.7], [130.8, 196, 261.6, 329.6], [110, 164.8, 220, 261.6]];
    const chord = chords[this.bar % 4]!;
    for (const f of chord) this.tone(this.musicBus, f, at, 5.2, 0.07, 'triangle', 1, 1.6);
    const pattern = [0, 2, 3, 1, 2, 3];
    pattern.forEach((n, i) => { if ((this.bar + i) % 3 !== 2) this.tone(this.musicBus, chord[n]! * 2, at + i * 0.8, 1.1, 0.06, 'sine'); });
    this.nextBar = at + 4.8; this.bar++;
  }
  play(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.settings.sfx <= 0) return;
    const t = ctx.currentTime;
    // combat can produce many events per second: limit repeats
    if (t - (this.last.get(name) ?? -1) < (name === 'shot' || name === 'cannon' || name === 'explode' ? 0.12 : 0.04)) return;
    this.last.set(name, t);
    const b = this.sfxBus;
    const seq = (notes: number[], gap: number, vol: number, type: OscillatorType = 'triangle') => notes.forEach((f, i) => this.tone(b, f, t + i * gap, gap * 2.4, vol, type));
    if (name === 'click') this.tone(b, 700, t, 0.07, 0.18, 'triangle', 0.7);
    else if (name === 'select') seq([520, 780], 0.05, 0.16);
    else if (name === 'order') seq([440, 330], 0.06, 0.18, 'square');
    else if (name === 'build') { for (let i = 0; i < 3; i++) { this.noise(t + i * 0.13, 0.08, 0.35, 2500); this.tone(b, 180, t + i * 0.13, 0.1, 0.2, 'square', 0.6); } }
    else if (name === 'built') seq([392, 494, 587], 0.09, 0.2);
    else if (name === 'shot') this.noise(t, 0.09, 0.18, 3500);
    else if (name === 'cannon') { this.noise(t, 0.28, 0.3, 1200); this.tone(b, 110, t, 0.2, 0.25, 'sine', 0.4); }
    else if (name === 'explode') { this.noise(t, 0.8, 0.55, 900); this.tone(b, 80, t, 0.6, 0.35, 'sine', 0.35); }
    else if (name === 'good') seq([660, 880], 0.1, 0.14, 'sine');
    else if (name === 'bad') seq([300, 220], 0.14, 0.2, 'sawtooth');
    else if (name === 'victory') seq([392, 494, 587, 784, 988], 0.18, 0.25);
    else seq([392, 330, 262, 196], 0.25, 0.25);
  }
}
