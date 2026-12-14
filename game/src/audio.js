// audio.js — synthesized sound effects (WebAudio, no audio files).
// Short oscillator blips per event; created lazily on first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensureContext()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.08),
  move:   () => tone(300, 0.12, 'sine', 0.07, 420),
  swing:  () => tone(900, 0.14, 'sawtooth', 0.05, 240),
  hit:    () => { tone(160, 0.16, 'square', 0.12, 70); tone(90, 0.2, 'sine', 0.14, 50); },
  miss:   () => tone(1200, 0.16, 'sine', 0.05, 500),
  crit:   () => { tone(1400, 0.1, 'square', 0.09); tone(1900, 0.18, 'square', 0.09, null, 0.08); },
  heal:   () => { tone(620, 0.16, 'sine', 0.09); tone(930, 0.22, 'sine', 0.09, null, 0.12); },
  nova:   () => tone(220, 0.4, 'sawtooth', 0.13, 40),
  death:  () => tone(420, 0.45, 'triangle', 0.12, 90),
  turn:   () => tone(520, 0.1, 'triangle', 0.08),
  victory:() => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, null, i * 0.17)),
};
