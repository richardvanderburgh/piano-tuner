// Piano tuning maths: note names, string inharmonicity, and the stretched target curve.
// Notes are MIDI numbers: A0 = 21, A4 = 69, C8 = 108.

export const FIRST = 21;
export const LAST = 108;
export const A4 = 69;

// ---- Note names ----

const NAMES = {
  letters: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'],
  solfege: ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'],
  german: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B', 'H'],
};
let names = NAMES.letters;

export function useNames(kind) {
  names = NAMES[kind] ?? NAMES.letters;
}

export const noteName = (m) => names[m % 12];
export const noteOctave = (m) => Math.floor(m / 12) - 1;
export const noteLabel = (m) => noteName(m) + noteOctave(m);
export const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
export const cents = (f, ref) => 1200 * Math.log2(f / ref);

// Plain ASCII name for files, whatever the display language: A4, Cs4.
export const fileName = (m) => NAMES.letters[m % 12].replace('♯', 's') + noteOctave(m);
export function fromFileName(text) {
  const match = /^([A-G]s?)(\d)/.exec(text);
  if (!match) return null;
  const pitch = NAMES.letters.indexOf(match[1].replace('s', '♯'));
  return pitch < 0 ? null : pitch + 12 * (Number(match[2]) + 1);
}

// ---- Inharmonicity ----

// Stiff strings have sharp partials: f_k = k * f0 * sqrt(1 + B k^2).
// B across a typical piano is the sum of a bass-bridge and a treble-bridge exponential.
// `bass` and `treble` are log offsets that fit the typical curve to a measured piano.
// `split` describes a piano whose stiffness jumps where the bass strings end: a straight
// line in log B below key `at`, and a fitted typical curve above it.
export function typicalB(m, { bass = 0, treble = 0, split = null } = {}) {
  if (split) {
    if (m >= split.at) return typicalB(m, split.high);
    return Math.min(0.05, Math.max(1e-5, Math.exp(split.low[0] + split.low[1] * m)));
  }
  return Math.exp(-0.0847 * m - 5.82 + bass) + Math.exp(0.0926 * m - 13.64 + treble);
}

// Which partial to listen to. Low strings have weak fundamentals (and small
// microphones barely hear them), so the bass is tuned by its upper partials.
export function refPartial(m) {
  if (m <= 40) return 6;
  if (m <= 52) return 4;
  if (m <= 64) return 2;
  return 1;
}

// ---- Temperaments ----

// Cents above C for each pitch class.
const TEMPERAMENTS = {
  werckmeister: [0, 90.225, 192.18, 294.135, 390.225, 498.045, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18],
  kirnberger: [0, 90.225, 193.157, 294.135, 386.314, 498.045, 590.224, 696.578, 792.18, 889.735, 996.09, 1088.269],
  vallotti: [0, 94.135, 196.09, 298.045, 392.18, 501.955, 592.18, 698.045, 796.09, 894.135, 1000, 1090.225],
  meantone: [0, 76.049, 193.157, 310.265, 386.314, 503.422, 579.471, 696.578, 772.627, 889.735, 1006.843, 1082.892],
};
export const TEMPERAMENT_IDS = ['equal', ...Object.keys(TEMPERAMENTS)];

// Difference from equal temperament, with A kept at concert pitch.
export function temperamentOffset(id, m) {
  const scale = TEMPERAMENTS[id];
  if (!scale) return 0;
  return scale[m % 12] - 100 * (m % 12) - (scale[9] - 900);
}

// ---- Target curve ----

// Keys where the stretch can be adjusted by hand. A4 is fixed at concert pitch.
export const ADJUST_KEYS = [21, 33, 45, 57, 81, 93, 108];

function adjustment(adjust, m) {
  const points = [...ADJUST_KEYS, A4].sort((a, b) => a - b).map((k) => [k, k === A4 ? 0 : adjust[k] ?? 0]);
  for (let i = 1; i < points.length; i++) {
    const [a, x] = points[i - 1];
    const [b, y] = points[i];
    if (m <= b) return x + ((y - x) * (m - a)) / (b - a);
  }
  return 0;
}

// Octave type used to derive the stretch: 6:3 in the bass, 4:2 in the middle, 2:1 on top.
function octaveRho(lower) {
  if (lower <= 33) return 3;
  if (lower <= 45) return 3 - (lower - 33) / 12;
  if (lower <= 60) return 2;
  if (lower <= 76) return 2 - (lower - 60) / 16;
  return 1;
}

// Builds the target for every note.
// stretch: 0 = plain equal temperament, 1 = standard, >1 = wider.
// raise(m): extra cents to aim high by during a pitch raise.
export function buildCurve({
  a4 = 440, stretch = 1, inharmonicity, temperament = 'equal', adjust = {}, raise = () => 0,
} = {}) {
  const B = (m) => typicalB(m, inharmonicity ?? {});

  // Extra cents per semitone, centred on the middle of each octave.
  const slope = (mid) => {
    const lo = mid - 6;
    const rho = octaveRho(lo);
    const wide = 600 * Math.log2((1 + 4 * rho * rho * B(lo)) / (1 + rho * rho * B(lo + 12)));
    return Math.max(0, wide) / 12;
  };

  // Integrate outwards from A4 to get the deviation of f0, then express it for partial 1.
  const f0dev = new Map([[A4, 0]]);
  for (let m = A4 + 1; m <= LAST; m++) f0dev.set(m, f0dev.get(m - 1) + slope(m - 0.5));
  for (let m = A4 - 1; m >= FIRST; m--) f0dev.set(m, f0dev.get(m + 1) - slope(m + 0.5));
  const lift = (m) => 600 * Math.log2(1 + B(m));

  const dev = new Map();
  const first = new Map();
  for (let m = FIRST; m <= LAST; m++) {
    const d = stretch * (f0dev.get(m) + lift(m) - lift(A4)) + temperamentOffset(temperament, m) + adjustment(adjust, m);
    dev.set(m, d);
    first.set(m, a4 * Math.pow(2, (m - A4) / 12 + (d + raise(m)) / 1200));
  }

  return {
    a4,
    stretch,
    B,
    raise,
    deviation: (m) => dev.get(m),
    // Target frequency of partial k of note m.
    partial(m, k) {
      const b = B(m);
      return first.get(m) * k * Math.sqrt((1 + b * k * k) / (1 + b));
    },
  };
}

// ---- Fitting a piano ----

// Fits f0 and B to measured partials [{k, f, w}]: (f_k/k)^2 is linear in k^2.
export function fitString(partials) {
  if (partials.length < 3) return null;
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const { k, f, w = 1 } of partials) {
    const x = k * k;
    const y = (f / k) ** 2;
    sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y;
  }
  const det = sw * sxx - sx * sx;
  if (!(det > 0)) return null;
  const slope = (sw * sxy - sx * sy) / det;
  const intercept = (sy - slope * sx) / sw;
  if (!(intercept > 0)) return null;
  return { f0: Math.sqrt(intercept), B: slope / intercept };
}

const misfit = (measured, model) =>
  measured.reduce((sum, { m, B }) => sum + Math.log(B / typicalB(m, model)) ** 2, 0);

// Finds the bass/treble offsets that best explain measured B values [{m, B}].
// A weak pull towards the typical piano keeps sparse data from running away.
export function fitInharmonicity(measured) {
  let best = { bass: 0, treble: 0 };
  let bestErr = Infinity;
  for (let bass = -2; bass <= 2.0001; bass += 0.05) {
    for (let treble = -2; treble <= 2.0001; treble += 0.05) {
      const err = 0.02 * (bass * bass + treble * treble) + misfit(measured, { bass, treble });
      if (err < bestErr) {
        bestErr = err;
        best = { bass, treble };
      }
    }
  }
  return best;
}

// Like fitInharmonicity, but with enough keys it can also find a jump between the bass
// and treble strings, as small pianos often have. Keeps the smooth fit unless a jump is
// clearly better.
export function fitDetailed(measured) {
  const points = [...measured].sort((a, b) => a.m - b.m);
  const smooth = fitInharmonicity(points);
  let best = null;
  for (let i = 2; i <= points.length - 3; i++) {
    const at = Math.ceil((points[i - 1].m + points[i].m) / 2);
    if (at < 34 || at > 58) continue;
    const low = points.slice(0, i);
    const mean = low.reduce((s, p) => s + p.m, 0) / i;
    const height = low.reduce((s, p) => s + Math.log(p.B), 0) / i;
    let sxx = 11; // steadies the slope towards the typical one
    let sxy = 11 * -0.0847;
    for (const p of low) {
      sxx += (p.m - mean) ** 2;
      sxy += (p.m - mean) * (Math.log(p.B) - height);
    }
    const slope = sxy / sxx;
    const model = { split: { at, low: [height - slope * mean, slope], high: fitInharmonicity(points.slice(i)) } };
    const err = misfit(points, model);
    if (!best || err < best.err) best = { err, model };
  }
  return best && best.err + 0.1 < misfit(points, smooth) ? best.model : smooth;
}

// ---- Pitch raise ----

// Raising many strings pulls the earlier ones flat again, so a pitch raise aims high.
// `offsets` maps keys to how far off they were at the start. The share of the flatness to
// add is a rule of thumb: less in the bass, more in the treble. Capped to protect strings.
export function raisePlan(offsets) {
  const known = Object.entries(offsets).map(([m, c]) => [Number(m), c]);
  return (m) => {
    let sum = 0;
    let weight = 0;
    for (const [key, c] of known) {
      const w = Math.exp(-0.5 * ((key - m) / 6) ** 2) + 1e-6;
      sum += w * c;
      weight += w;
    }
    const flat = weight ? -sum / weight : 0;
    if (flat <= 5) return 0;
    const [share, cap] = m <= 40 ? [0.12, 8] : m <= 52 ? [0.2, 15] : m <= 76 ? [0.25, 20] : [0.3, 20];
    return Math.min(cap, share * flat);
  };
}

// ---- Guided order ----

// A4, its octave, the rest of the middle octave, then up to the top and down to the bottom.
export function tuningOrder() {
  const order = [A4, 57];
  const add = (from, to) => {
    for (let m = from; from < to ? m <= to : m >= to; m += from < to ? 1 : -1) {
      if (!order.includes(m)) order.push(m);
    }
  };
  add(53, 65);
  add(66, LAST);
  add(52, FIRST);
  return order;
}

// Usual number of strings per key. The change-over keys differ between pianos.
export const usualStrings = (m) => (m <= 31 ? 1 : m <= 47 ? 2 : 3);
