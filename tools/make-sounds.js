// Builds Lootsmith's own loot alert sounds (sounds/lootsmith_*.mp3) from scratch: layered bells, drums, brass and
// metal with a stereo hall reverb, so they sound like the game's world rather than computer beeps.
// Run: node tools/make-sounds.js [path to ffmpeg.exe]    (the short ones are mono wav and need no ffmpeg; the long ones are 44.1 kHz stereo mp3)
// Everything here is written from scratch: never made from, or measured against, the game's own sounds.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const RATE = 44100, TAU = Math.PI * 2;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // repeatable noise: same sounds every build

const buf = sec => [new Float32Array(Math.ceil(sec * RATE)), new Float32Array(Math.ceil(sec * RATE))];
// a decaying sine partial, panned
function partial(out, t0, freq, amp, decay, { attack = 0.004, pan = 0, bend = 0, bendTime = 0.3, vib = 0, vibRate = 5 } = {}) {
  const [L, R] = out, s0 = Math.floor(t0 * RATE), n = Math.min(L.length - s0, Math.ceil(decay * 7 * RATE));
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  let ph = rnd() * TAU;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, f = freq * (1 + bend * Math.exp(-t / bendTime)) * (1 + vib * Math.sin(TAU * vibRate * t));
    ph += TAU * f / RATE;
    const env = Math.min(1, t / attack) * Math.exp(-t / decay), v = Math.sin(ph) * amp * env;
    L[s0 + i] += v * gl; R[s0 + i] += v * gr;
  }
}
// noise burst through a one-pole low/high pass pair (a band of noise)
function noise(out, t0, amp, decay, lo, hi, { attack = 0.002, pan = 0 } = {}) {
  const [L, R] = out, s0 = Math.floor(t0 * RATE), n = Math.min(L.length - s0, Math.ceil(decay * 7 * RATE));
  const a = 1 - Math.exp(-TAU * hi / RATE), b = 1 - Math.exp(-TAU * lo / RATE);
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, env = Math.min(1, t / attack) * Math.exp(-t / decay);
    l1 += a * ((rnd() * 2 - 1) - l1); l2 += b * (l1 - l2); r1 += a * ((rnd() * 2 - 1) - r1); r2 += b * (r1 - r2);
    L[s0 + i] += (l1 - l2) * amp * env * (1 - pan * 0.5); R[s0 + i] += (r1 - r2) * amp * env * (1 + pan * 0.5);
  }
}
// brass-like tone: band-limited saw (sum of harmonics) with a swelling brightness, slight detune per voice
function brass(out, t0, freq, amp, len, { pan = 0, detune = 0.004 } = {}) {
  for (const [d, p] of [[-detune, pan - 0.3], [0, pan], [detune, pan + 0.3]])
    for (let h = 1; h * freq < 4500; h++)
      partial(out, t0, freq * (1 + d) * h, amp / h ** 1.15 * (h > 6 ? 0.6 : 1), len, { attack: 0.08 + h * 0.012, pan: p, vib: 0.003, vibRate: 4.6 });
}
// Freeverb-style stereo hall
function reverb([L, R], mix, room = 0.86, damp = 0.3) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], alls = [556, 441, 341, 225];
  const run = (x, spread) => {
    const y = new Float32Array(x.length);
    for (const c of combs) {
      const d = new Float32Array(c + spread); let j = 0, f = 0;
      for (let i = 0; i < x.length; i++) { const o = d[j]; f = o * (1 - damp) + f * damp; d[j] = x[i] * 0.015 + f * room; y[i] += o; j = (j + 1) % d.length; }
    }
    for (const a of alls) {
      const d = new Float32Array(a + spread); let j = 0;
      for (let i = 0; i < y.length; i++) { const o = d[j], v = y[i]; d[j] = v + o * 0.5; y[i] = o - v; j = (j + 1) % d.length; }
    }
    return y;
  };
  const wl = run(L, 0), wr = run(R, 23);
  for (let i = 0; i < L.length; i++) { L[i] = L[i] * (1 - mix * 0.5) + wl[i] * mix; R[i] = R[i] * (1 - mix * 0.5) + wr[i] * mix; }
}
// soft saturation, a short fade-out, then level to a 0.89 peak (about -1 dB)
function finish([L, R]) {
  let pk = 0; const fade = Math.floor(0.12 * RATE);
  for (const ch of [L, R]) for (let i = 0; i < ch.length; i++) { ch[i] = Math.tanh(ch[i] * 1.2); if (i > ch.length - fade) ch[i] *= (ch.length - i) / fade; pk = Math.max(pk, Math.abs(ch[i])); }
  for (const ch of [L, R]) for (let i = 0; i < ch.length; i++) ch[i] *= 0.89 / pk;
  return [L, R];
}
function mono([L, R]) {
  const n = L.length, b = Buffer.alloc(44 + n * 2); let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i] + R[i]));
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round((L[i] + R[i]) / pk * 0.89 * 32767), 44 + i * 2);
  return b;
}
function wav([L, R]) {
  const b = Buffer.alloc(44 + L.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
  for (let i = 0; i < L.length; i++) { b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4); }
  return b;
}
const note = n => 440 * 2 ** ((n - 69) / 12); // MIDI note number -> Hz

const SOUNDS = {
  // a struck temple bell with a soft fifth above it
  heavenly_bell() { const o = buf(2.6); for (const [f, at] of [[note(76), 0], [note(83), 0.09]]) for (const [r, a, d] of [[0.5, 0.25, 1.2], [1, 1, 0.9], [2, 0.5, 0.6], [2.4, 0.35, 0.45], [3, 0.25, 0.35], [4.2, 0.15, 0.25], [5.4, 0.1, 0.18]]) partial(o, at, f * r, a * (at ? 0.6 : 1) * 0.25, d, { pan: at ? 0.35 : -0.2 }); reverb(o, 0.45); return o; },
  // two deep war drum hits
  war_drum() { const o = buf(2.2); for (const [at, a] of [[0, 1], [0.32, 0.85]]) { partial(o, at, 52, a, 0.35, { bend: 1.1, bendTime: 0.05, attack: 0.002 }); partial(o, at, 104, a * 0.35, 0.18, { bend: 0.8, bendTime: 0.04 }); noise(o, at, a * 0.8, 0.05, 80, 1800); noise(o, at, a * 0.25, 0.012, 1500, 7000, { pan: 0.2 }); } reverb(o, 0.35, 0.8, 0.45); return o; },
  // a shower of gold coins ringing as they land
  gold_cascade() { const o = buf(2.2); for (let k = 0; k < 11; k++) { const at = k * 0.055 + rnd() * 0.02, f = 2600 + k * 160 + rnd() * 300, p = rnd() * 1.4 - 0.7; for (const [r, a, d] of [[1, 1, 0.22], [2.76, 0.45, 0.12], [5.4, 0.25, 0.06]]) partial(o, at, f * r, a * 0.16 * (1 - k * 0.04), d, { pan: p, attack: 0.001 }); noise(o, at, 0.05, 0.01, 4000, 12000, { pan: p }); } reverb(o, 0.35); return o; },
  // a low war horn, root and fifth
  ancient_horn() { const o = buf(2.6); brass(o, 0, note(38), 0.11, 0.55, { pan: -0.15 }); brass(o, 0.06, note(45), 0.08, 0.5, { pan: 0.15 }); reverb(o, 0.4, 0.88, 0.35); return o; },
  // a rising arcane arpeggio with sparkle
  arcane_shimmer() { const o = buf(2.4); [64, 67, 71, 74, 78, 83].forEach((n, k) => { const at = k * 0.075; partial(o, at, note(n), 0.17, 0.5, { pan: -0.6 + k * 0.24, attack: 0.01 }); partial(o, at, note(n) * 2.01, 0.06, 0.3, { pan: 0.6 - k * 0.24 }); noise(o, at, 0.025, 0.08, 6000, 14000, { pan: -0.6 + k * 0.24 }); }); reverb(o, 0.5, 0.9); return o; },
  // a thunder crack rolling into a deep boom
  thunder_strike() { const o = buf(2.8); noise(o, 0, 0.9, 0.04, 600, 9000); noise(o, 0.01, 0.7, 0.45, 40, 700); noise(o, 0.12, 0.35, 0.6, 30, 300, { attack: 0.08 }); partial(o, 0, 46, 0.9, 0.55, { bend: 0.6, bendTime: 0.12, attack: 0.003 }); reverb(o, 0.4, 0.88, 0.5); return o; },
  // glass shattering into ringing crystal
  crystal_shatter() { const o = buf(2.2); noise(o, 0, 0.6, 0.06, 2500, 14000); for (let k = 0; k < 16; k++) { const at = rnd() * 0.18, f = 1800 + rnd() * 5200, p = rnd() * 1.6 - 0.8; partial(o, at, f, 0.1, 0.12 + rnd() * 0.3, { pan: p, attack: 0.001 }); partial(o, at, f * 2.32, 0.04, 0.08, { pan: p }); } reverb(o, 0.4, 0.86, 0.25); return o; },
  // a huge dark gong swelling and fading
  doom_gong() { const o = buf(3.2); for (const [r, a, d] of [[1, 1, 1.1], [1.47, 0.6, 0.9], [2.09, 0.5, 0.7], [2.56, 0.35, 0.6], [3.39, 0.25, 0.45], [4.21, 0.15, 0.35], [5.6, 0.1, 0.25]]) partial(o, 0, 82 * r, a * 0.3, d, { attack: 0.02 + r * 0.01, bend: -0.012, bendTime: 0.8, pan: (r % 1) - 0.5 }); noise(o, 0, 0.2, 0.03, 200, 3000); reverb(o, 0.45, 0.9, 0.4); return o; },
};

// Short drop alerts: over in about a second, so they can play often.
const strike = (o, at, f, a, d, parts) => { for (const [r, pa, pd] of parts) if (f * r < 16000) partial(o, at, f * r, a * pa, d * pd, { attack: 0.002 }); };
const BELL = [[0.5, 0.3, 1.1], [1, 1, 1], [2, 0.5, 0.65], [2.42, 0.3, 0.5], [3.01, 0.22, 0.4], [4.2, 0.12, 0.25]], GLASS = [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.2, 0.25]], PLUCK = [[1, 1, 1], [2, 0.5, 0.6], [3, 0.28, 0.4], [4, 0.14, 0.28], [5, 0.08, 0.2]];
const tune = (len, notes, gap, d, parts, mix = 0.18) => () => { const o = buf(len); notes.forEach((n, k) => strike(o, k * gap, note(n), 0.3, d, parts)); reverb(o, mix, 0.78); return o; };
const SHORT = {
  bright_chime: tune(1.1, [86], 0, 0.26, BELL), soft_ping: tune(0.8, [79], 0, 0.16, [[1, 1, 1], [2, 0.12, 0.5]]), double_ping: tune(0.9, [81, 88], 0.11, 0.14, GLASS), small_bell: tune(1.1, [91], 0, 0.3, BELL),
  glass_tap: tune(0.7, [96], 0, 0.1, GLASS, 0.14), grand_chime: tune(1.6, [62, 69, 74, 81], 0.05, 0.42, BELL, 0.28), rising_chime: tune(1.1, [74, 79, 83], 0.085, 0.2, BELL), falling_chime: tune(1.1, [86, 81, 74], 0.085, 0.2, BELL),
  triple_bell: tune(1.2, [83, 83, 83], 0.13, 0.17, BELL), harp_pluck: tune(1.1, [67, 71, 74, 79], 0.045, 0.24, PLUCK), deep_bong: tune(1.5, [45], 0, 0.42, BELL, 0.25),
  wood_knock() { const o = buf(0.6); for (const at of [0, 0.12]) { partial(o, at, 420, 0.7, 0.035, { bend: 0.25, bendTime: 0.01, attack: 0.001 }); partial(o, at, 980, 0.3, 0.018, { attack: 0.001 }); noise(o, at, 0.3, 0.006, 500, 5000); } reverb(o, 0.12, 0.7); return o; },
  metal_clink() { const o = buf(0.8); for (const [r, a, d] of [[1, 1, 0.12], [1.58, 0.7, 0.1], [2.24, 0.55, 0.08], [3.17, 0.35, 0.05]]) partial(o, 0, 2150 * r, a * 0.25, d, { attack: 0.001 }); noise(o, 0, 0.3, 0.008, 3000, 12000); reverb(o, 0.16, 0.76); return o; },
  water_drop() { const o = buf(0.7); partial(o, 0, 1250, 0.6, 0.07, { bend: -0.55, bendTime: 0.035, attack: 0.003 }); partial(o, 0.13, 1700, 0.35, 0.05, { bend: -0.5, bendTime: 0.03, attack: 0.003 }); reverb(o, 0.25, 0.8); return o; },
  low_pulse() { const o = buf(0.9); for (const at of [0, 0.17]) { partial(o, at, 98, 0.8, 0.12, { bend: 0.5, bendTime: 0.03 }); partial(o, at, 196, 0.4, 0.09); partial(o, at, 392, 0.15, 0.06); } reverb(o, 0.2, 0.76); return o; },
  magic_sparkle() { const o = buf(1.2); [93, 98, 96, 101, 105].forEach((n, k) => { strike(o, k * 0.05, note(n), 0.2, 0.13, GLASS); noise(o, k * 0.05, 0.03, 0.05, 6000, 14000); }); reverb(o, 0.3, 0.84); return o; },
};

const outDir = path.join(__dirname, '..', 'sounds');
fs.mkdirSync(outDir, { recursive: true });
for (const [id, make] of Object.entries(SHORT)) { const f = path.join(outDir, `lootsmith_${id}.wav`); fs.writeFileSync(f, mono(finish(make()))); console.log(path.basename(f), fs.statSync(f).size, 'bytes'); }
seed = 7;
const ffmpeg = process.argv[2];
if (!ffmpeg || !fs.existsSync(ffmpeg)) { console.log('The mp3 ones were left as they are: give the path to ffmpeg.exe to make those too.'); process.exit(0); }
for (const [id, make] of Object.entries(SOUNDS)) {
  const tmp = path.join(os.tmpdir(), `lootsmith_${id}.wav`), mp3 = path.join(outDir, `lootsmith_${id}.mp3`);
  fs.writeFileSync(tmp, wav(finish(make())));
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2', '-map_metadata', '-1', mp3]);
  fs.rmSync(tmp); console.log(path.basename(mp3), fs.statSync(mp3).size, 'bytes');
}
