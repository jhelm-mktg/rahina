// All sounds are synthesised on the fly, so there are no audio files.

let ctx: AudioContext | null = null;
let master: GainNode;
let noiseBuf: AudioBuffer;
let muted = localStorage.getItem('rahina-muted') === '1';

/** Browsers only allow sound after a key press or click. */
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export const isMuted = () => muted;
export function toggleMute(): boolean {
  muted = !muted;
  localStorage.setItem('rahina-muted', muted ? '1' : '0');
  if (ctx) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur);
}

function noise(kind: BiquadFilterType, from: number, to: number, dur: number, vol: number, delay = 0, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur);
}

const SOUNDS: Record<string, () => void> = {
  swing: () => noise('bandpass', 700, 1800, 0.09, 0.22, 0, 1.4),
  hit: () => { noise('lowpass', 2600, 300, 0.1, 0.8); tone('square', 190, 80, 0.08, 0.28); },
  heavy: () => { noise('lowpass', 3200, 120, 0.22, 1); tone('sine', 150, 38, 0.26, 0.95); },
  burn: () => { SOUNDS.heavy(); noise('bandpass', 900, 260, 0.55, 0.55, 0.03, 0.8); },
  freeze: () => { [1900, 2500, 3300].forEach((f, i) => tone('triangle', f, f * 1.15, 0.3, 0.16, i * 0.035)); noise('highpass', 4000, 7000, 0.22, 0.3); },
  shatter: () => { SOUNDS.heavy(); for (let i = 0; i < 6; i++) tone('triangle', 1700 + Math.random() * 2600, 1200, 0.16, 0.13, i * 0.028); noise('highpass', 5200, 2500, 0.3, 0.45); },
  thaw: () => noise('highpass', 5000, 3000, 0.18, 0.25),
  block: () => { tone('square', 420, 300, 0.05, 0.22); noise('bandpass', 1500, 900, 0.06, 0.4); },
  parry: () => { [1568, 2349, 3136].forEach((f, i) => tone('triangle', f, f * 0.98, 0.32, 0.26, i * 0.02)); noise('highpass', 3500, 6500, 0.12, 0.5); tone('square', 240, 90, 0.07, 0.3); },
  guardbreak: () => { tone('sawtooth', 520, 90, 0.3, 0.4); noise('lowpass', 4000, 300, 0.25, 0.7); },
  jump: () => noise('bandpass', 380, 900, 0.1, 0.16),
  leap: () => { noise('bandpass', 420, 2100, 0.2, 0.4, 0, 1.2); noise('lowpass', 900, 300, 0.07, 0.35); },
  land: () => noise('lowpass', 700, 200, 0.07, 0.3),
  step: () => noise('lowpass', 1100, 500, 0.04, 0.12),
  thud: () => { noise('lowpass', 700, 90, 0.14, 0.7); tone('sine', 95, 40, 0.13, 0.5); },
  throw: () => noise('bandpass', 400, 1500, 0.16, 0.35),
  clunk: () => { tone('square', 210, 130, 0.05, 0.22); noise('lowpass', 1400, 300, 0.07, 0.4); },
  break: () => { for (let i = 0; i < 4; i++) noise('bandpass', 700 + i * 420, 300, 0.09, 0.5, i * 0.03, 2); },
  sausage: () => { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.12, 0.25, i * 0.07)); },
  coffee: () => { noise('bandpass', 900, 1500, 0.16, 0.25, 0, 5); [659, 880, 1319].forEach((f, i) => tone('triangle', f, f, 0.1, 0.24, 0.08 + i * 0.06)); },
  salmiakki: () => { [196, 294, 392, 587].forEach((f, i) => tone('sawtooth', f, f * 1.02, 0.16, 0.18, i * 0.05)); },
  grab: () => noise('bandpass', 500, 1100, 0.07, 0.3),
  spawn_blast: () => { tone('sine', 130, 24, 0.7, 1); noise('lowpass', 3800, 60, 0.65, 1); noise('bandpass', 1200, 200, 0.35, 0.6, 0.04); },
  spawn_stone: () => noise('bandpass', 500, 1300, 0.2, 0.4),
  sizzle: () => noise('highpass', 3000, 6000, 0.16, 0.13),
  spawn_steam: () => noise('highpass', 1300, 5200, 0.85, 0.75),
  spawn_crack: () => { for (let i = 0; i < 7; i++) noise('bandpass', 1500 + Math.random() * 2000, 700, 0.05, 0.5, i * 0.05, 3); },
  spawn_hole: () => { tone('sawtooth', 70, 160, 0.26, 0.28); noise('bandpass', 1700, 2300, 0.26, 0.3, 0, 4); },
  pop_hole: () => { noise('lowpass', 1500, 260, 0.45, 0.9); tone('sine', 160, 520, 0.14, 0.4); },
  spawn_ball: () => { tone('sine', 230, 70, 0.14, 0.75); noise('bandpass', 1200, 400, 0.08, 0.5); },
  return: () => { tone('sine', 420, 100, 0.16, 0.8); tone('square', 880, 1320, 0.09, 0.16); },
  post: () => tone('triangle', 660, 640, 0.25, 0.3),
  spawn_shock: () => { tone('sine', 110, 30, 0.42, 1); noise('lowpass', 900, 70, 0.36, 0.95); },
  nomp: () => tone('square', 140, 110, 0.12, 0.16),
  go: () => { tone('square', 523, 523, 0.1, 0.22); tone('square', 784, 784, 0.24, 0.24, 0.1); },
  ko: () => { tone('sawtooth', 330, 82, 0.7, 0.4); tone('sine', 130, 34, 0.75, 0.9); },
  match: () => [392, 523, 659, 784].forEach((f, i) => tone('square', f, f, 0.18, 0.2, i * 0.12)),
  ui: () => tone('triangle', 620, 760, 0.06, 0.2),
};

export function play(name: string) {
  if (!ctx || muted) return;
  SOUNDS[name]?.();
}
