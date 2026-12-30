// Signal analysis: spectrum, peak picking, note recognition and precise measurement.
import { FIRST, LAST, cents, fitString } from './tuning.js';

const plans = new Map();

function plan(n) {
  let p = plans.get(n);
  if (p) return p;
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  // Gaussian window: its spectral peak is an exact parabola in log magnitude, so
  // interpolation between bins is unbiased, even while the note is decaying.
  const win = new Float64Array(n);
  for (let i = 0; i < n; i++) win[i] = Math.exp(-0.5 * ((i - (n - 1) / 2) / (n / 8)) ** 2);
  p = { cos, sin, rev, win, re: new Float64Array(n), im: new Float64Array(n), log: new Float64Array(n / 2) };
  plans.set(n, p);
  return p;
}

// Log-magnitude spectrum of `x` (length must be a power of two).
function logSpectrum(x) {
  const n = x.length;
  const { cos, sin, rev, win, re, im, log } = plan(n);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i];
  mean /= n;
  for (let i = 0; i < n; i++) {
    re[rev[i]] = (x[i] - mean) * win[i];
    im[i] = 0;
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let j = 0, t = 0; j < half; j++, t += step) {
        const a = start + j;
        const b = a + half;
        const tr = re[b] * cos[t] + im[b] * sin[t];
        const ti = im[b] * cos[t] - re[b] * sin[t];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  for (let i = 0; i < n / 2; i++) log[i] = 0.5 * Math.log(re[i] * re[i] + im[i] * im[i] + 1e-24);
  return log;
}

const DB = 20 / Math.LN10;

// Returns spectral peaks sorted by frequency: { f, db, snr }.
export function findPeaks(x, sampleRate, { fMin = 24, fMax = 11000 } = {}) {
  const log = logSpectrum(x);
  const hz = sampleRate / x.length;
  const lo = Math.max(2, Math.floor(fMin / hz));
  const hi = Math.min(log.length - 2, Math.ceil(fMax / hz));

  // Local noise floor: lower quartile of each ~750 Hz block.
  const block = Math.max(32, Math.round(750 / hz));
  const floors = [];
  for (let s = lo; s < hi; s += block) {
    const part = Array.from(log.subarray(s, Math.min(hi, s + block))).sort((a, b) => a - b);
    floors.push(part[Math.floor(part.length / 4)]);
  }

  let top = -Infinity;
  for (let i = lo; i <= hi; i++) if (log[i] > top) top = log[i];

  const peaks = [];
  for (let i = lo; i <= hi; i++) {
    const c = log[i];
    const l = log[i - 1];
    const r = log[i + 1];
    if (c <= l || c < r) continue;
    const snr = (c - floors[Math.min(floors.length - 1, Math.floor((i - lo) / block))]) * DB;
    if (snr < 15 || (c - top) * DB < -62) continue;
    const curve = l - 2 * c + r;
    const shift = curve < 0 ? (0.5 * (l - r)) / curve : 0;
    peaks.push({ f: (i + shift) * hz, db: (c - 0.25 * (l - r) * shift) * DB, snr });
  }
  return peaks;
}

// Strongest peak within `range` cents of `f`, favouring closer ones slightly.
export function peakNear(peaks, f, range) {
  const lo = f * Math.pow(2, -range / 1200);
  const hi = f * Math.pow(2, range / 1200);
  let a = 0;
  let b = peaks.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (peaks[mid].f < lo) a = mid + 1;
    else b = mid;
  }
  let best = null;
  let bestScore = -Infinity;
  for (; a < peaks.length && peaks[a].f <= hi; a++) {
    const score = peaks[a].db - (12 * Math.abs(cents(peaks[a].f, f))) / range;
    if (score > bestScore) {
      bestScore = score;
      best = peaks[a];
    }
  }
  return best;
}

// Recognises which piano key is sounding. Each candidate is scored by how much of the
// sound it explains and how many of the partials it should have are really there.
// That pair of tests is what separates a note from its octave neighbours.
// `expect(m)` is how far off key m is likely to be, in cents. A piano more than half a
// semitone flat can only be read correctly if that is known. Being in tune is always
// allowed too, but counts as less likely when the key is expected to be somewhere else.
export function detectNote(peaks, curve, expect = () => 0) {
  if (!peaks.length) return null;
  let top = -Infinity;
  for (const p of peaks) top = Math.max(top, p.db);
  const strength = new Map(peaks.map((p) => [p, Math.pow(10, (p.db - top) / 50)]));
  let total = 0;
  for (const s of strength.values()) total += s;

  let best = null;
  for (let m = FIRST; m <= LAST; m++) {
    const centre = Math.round(expect(m) / 10) * 10;
    const targets = [];
    let expected = 0;
    for (let k = 1; k <= 12; k++) {
      const f = curve.partial(m, k);
      if (f * Math.pow(2, centre / 1200) > 10500) break;
      const w = Math.pow(k, -0.6) * (f < 80 ? 0.15 : f < 130 ? 0.5 : 1);
      // Upper partials move with string stiffness, which is only roughly known.
      const stiffness = Math.min(35, 430 * (k * k - 1) * curve.B(m));
      targets.push({ f, w, tol: 11 + 1.3 * k + stiffness });
      expected += w;
    }
    for (let off = Math.min(centre, 0) - 50; off <= Math.max(centre, 0) + 50; off += 10) {
      const fromCentre = Math.abs(off - centre);
      if (fromCentre > 50 && Math.abs(off) > 50) continue;
      const stray = Math.min(fromCentre, Math.abs(off) + 40);
      const ratio = Math.pow(2, off / 1200);
      let explained = 0;
      let present = 0;
      for (const { f, w, tol } of targets) {
        const p = peakNear(peaks, f * ratio, tol);
        if (!p) continue;
        // Offsets are tried 10 cents apart, so the first 5 cents of mismatch mean nothing.
        const miss = Math.max(0, Math.abs(cents(p.f, f * ratio)) - 5);
        const s = strength.get(p) * (1 - (0.4 * miss) / tol);
        explained += s;
        present += w * Math.min(1, 0.35 + s);
      }
      // All else equal, the key that is closer to where it should be is the likelier one.
      const plausible = 1 - (0.08 * stray) / 50;
      const score = Math.sqrt(Math.min(1, explained / total)) * (present / expected) * plausible;
      if (!best || score > best.score) best = { m, score, offset: off };
    }
  }
  return best;
}

// Measures how far note m is from its target, in cents, by its reference partial.
// If that partial is too weak, the nearest usable partial stands in for it.
// `centre` is roughly how far off the string is expected to be.
export function measureNote(peaks, m, curve, prefer, centre = 0) {
  const order = [prefer, prefer - 1, prefer + 1, prefer - 2, prefer + 2, prefer - 3].filter((k) => k >= 1);
  for (const k of order) {
    const target = curve.partial(m, k);
    const p = peakNear(peaks, target * Math.pow(2, centre / 1200), 100);
    if (p && p.snr >= 18) return { k, f: p.f, target, cents: cents(p.f, target), snr: p.snr };
  }
  return null;
}

// Estimates the inharmonicity B of the sounding string by following its partials
// upwards, refining the prediction with each one found.
export function measureInharmonicity(peaks, m, curve) {
  const found = [];
  let B = curve.B(m);
  let f0 = null;
  for (let k = 1; k <= 12; k++) {
    const guess = f0
      ? k * f0 * Math.sqrt(1 + B * k * k)
      : curve.partial(m, k);
    if (guess > 10500) break;
    const p = peakNear(peaks, guess, f0 ? 14 + 1.5 * k : 70);
    if (!p || p.snr < 20) continue;
    found.push({ k, f: p.f });
    if (!f0) f0 = p.f / (k * Math.sqrt(1 + B * k * k));
    if (found.length >= 4) {
      const fit = fitString(found);
      if (fit && fit.B > 1e-5 && fit.B < 0.05) ({ f0, B } = fit);
    }
  }
  if (found.length < 4) return null;
  const fit = fitString(found);
  if (!fit || fit.B < 1e-5 || fit.B > 0.05) return null;
  let worst = 0;
  for (const { k, f } of found) {
    worst = Math.max(worst, Math.abs(cents(f, k * fit.f0 * Math.sqrt(1 + fit.B * k * k))));
  }
  return worst < 6 ? fit.B : null;
}

// Strength and phase of the signal at frequency f, as a complex number. `end` is the absolute
// index of the sample after the last one in x, so the phase stays continuous over time.
export function phasor(x, f, sampleRate, end) {
  const n = x.length;
  const w = (2 * Math.PI * f) / sampleRate;
  const start = ((f * (end - n)) / sampleRate) % 1;
  let c = Math.cos(2 * Math.PI * start);
  let s = Math.sin(2 * Math.PI * start);
  const dc = Math.cos(w);
  const ds = Math.sin(w);
  let re = 0;
  let im = 0;
  for (let i = 0; i < n; i++) {
    const v = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    re += v * c;
    im -= v * s;
    const t = c * dc - s * ds;
    s = s * dc + c * ds;
    c = t;
  }
  return [re / n, im / n];
}

// Phase of the signal against a reference frequency, for the strobe.
export function phaseAgainst(x, f, sampleRate, end) {
  const [re, im] = phasor(x, f, sampleRate, end);
  return Math.atan2(im, re);
}

// Looks for beating in the loudness of one partial over time. `env` is its strength, sampled
// `perSecond` times a second. Two strings slightly apart make it swell and fade at a rate
// equal to their difference in Hz. Returns the rate (null if steady), how deep the swelling
// is, and the loudness with the natural decay removed, for drawing.
export function findBeat(env, perSecond) {
  const n = env.length;
  if (n < perSecond * 0.7) return { rate: null, depth: 0, level: [] };
  const top = Math.max(...env, 1e-12);
  const y = env.map((v) => Math.log(Math.max(v, top * 1e-3)));

  // Remove the decay: least-squares parabola through the log loudness, t from -1 to 1.
  const t = y.map((_, i) => (2 * i) / (n - 1) - 1);
  let s2 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const q = t[i] * t[i];
    s2 += q; s4 += q * q; y0 += y[i]; y1 += y[i] * t[i]; y2 += y[i] * q;
  }
  const curve = (n * y2 - s2 * y0) / (n * s4 - s2 * s2);
  const base = (y0 - curve * s2) / n;
  const slope = y1 / s2;
  const rest = y.map((v, i) => Math.max(-2, v - base - slope * t[i] - curve * t[i] * t[i]));

  const seconds = n / perSecond;
  let rate = null;
  let depth = 0;
  for (let f = Math.max(0.3, 1.2 / seconds); f <= 12; f += 0.05) {
    let re = 0, im = 0, w = 0;
    for (let i = 0; i < n; i++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n);
      const a = (2 * Math.PI * f * i) / perSecond;
      re += h * rest[i] * Math.cos(a);
      im += h * rest[i] * Math.sin(a);
      w += h;
    }
    const size = (2 * Math.hypot(re, im)) / w;
    if (size > depth) {
      depth = size;
      rate = f;
    }
  }
  return { rate: depth > 0.12 ? rate : null, depth, level: rest };
}
