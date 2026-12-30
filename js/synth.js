// A simple struck-string sound, used for the reference tone, the demo and the tests.

// partial(k) gives the frequency of partial k; returns a mono Float32Array.
// `strings` lists the detuning in cents of each string sounding together.
export function renderString({ partial, midi, sampleRate, seconds, sustain = 1, strings = [0], noise = 0, knock = 0, random = Math.random }) {
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  const base = sustain * 9 * Math.pow(2, -(midi - 21) / 21); // rough decay time of partial 1, seconds
  for (let k = 1; k <= 16; k++) {
    const f = partial(k);
    if (f > Math.min(11000, sampleRate * 0.45)) break;
    const body = 1 / (1 + (75 / f) ** 4); // soundboards radiate little below ~75 Hz
    const amp = (0.5 * body) / Math.pow(k, 1 + (midi - 21) / 90);
    const decay = Math.exp(-1 / ((base / (1 + 0.15 * (k - 1))) * sampleRate));
    const w = (2 * Math.PI * f) / sampleRate;
    for (const off of strings) {
      const speed = w * Math.pow(2, off / 1200);
      const phase = random() * 2 * Math.PI;
      let env = amp / strings.length;
      for (let i = 0; i < n; i++) {
        out[i] += env * Math.sin(speed * i + phase);
        env *= decay;
      }
    }
  }
  const attack = Math.floor(0.004 * sampleRate);
  for (let i = 0; i < attack && i < n; i++) out[i] *= i / attack;
  if (knock) {
    for (const f of [95, 170, 262]) {
      for (let i = 0; i < n; i++) {
        out[i] += knock * Math.exp(-i / (0.035 * sampleRate)) * Math.sin((2 * Math.PI * f * i) / sampleRate);
      }
    }
  }
  if (noise) for (let i = 0; i < n; i++) out[i] += noise * (random() * 2 - 1);
  return out;
}
