// Recordings of a Steinway model B, one for each key, from the University of Iowa
// Musical Instrument Samples. The frequency is that recording's reference partial, in Hz.
// Playback shifts the sample so this partial lands on the tuning target.
import { refPartial } from './tuning.js';

export const SAMPLE_HZ = {
  21: 173.301,
  22: 173.098,
  23: 184.861,
  24: 195.315,
  25: 207.116,
  26: 219.788,
  27: 233.111,
  28: 245.842,
  29: 261.051,
  30: 277.818,
  31: 294.565,
  32: 311.022,
  33: 329.971,
  34: 349.332,
  35: 370.999,
  36: 392.478,
  37: 416.501,
  38: 440.345,
  39: 467.834,
  40: 496.146,
  41: 348.809,
  42: 370.309,
  43: 391.905,
  44: 415.596,
  45: 440.546,
  46: 466.213,
  47: 494.345,
  48: 524.271,
  49: 556.470,
  50: 588.830,
  51: 624.958,
  52: 661.967,
  53: 350.098,
  54: 370.765,
  55: 392.796,
  56: 417.321,
  57: 440.692,
  58: 466.282,
  59: 495.349,
  60: 524.901,
  61: 556.400,
  62: 588.603,
  63: 624.214,
  64: 661.661,
  65: 350.008,
  66: 370.548,
  67: 392.948,
  68: 416.717,
  69: 440.982,
  70: 467.404,
  71: 494.734,
  72: 524.657,
  73: 555.189,
  74: 589.393,
  75: 623.129,
  76: 661.813,
  77: 701.794,
  78: 740.232,
  79: 784.506,
  80: 834.459,
  81: 884.082,
  82: 934.269,
  83: 996.308,
  84: 1051.262,
  85: 1112.281,
  86: 1181.248,
  87: 1251.777,
  88: 1326.161,
  89: 1400.884,
  90: 1489.033,
  91: 1578.843,
  92: 1677.313,
  93: 1773.623,
  94: 1880.485,
  95: 2005.088,
  96: 2110.522,
  97: 2243.690,
  98: 2367.410,
  99: 2513.369,
  100: 2676.675,
  101: 2821.467,
  102: 2999.320,
  103: 3192.866,
  104: 3404.701,
  105: 3612.259,
  106: 3853.344,
  107: 4037.971,
  108: 4293.194,
};

const loaded = new Map();

// Decoded once per audio context sample rate. A failed load is not cached, so a later try can work.
export function loadSample(ctx, midi) {
  const key = `${ctx.sampleRate}:${midi}`;
  if (!loaded.has(key)) {
    const pending = fetch(`samples/${midi}.m4a`).then((r) => {
      if (!r.ok) throw new Error('Piano sample missing');
      return r.arrayBuffer();
    }).then((bytes) => ctx.decodeAudioData(bytes)).catch((e) => {
      loaded.delete(key);
      throw e;
    });
    loaded.set(key, pending);
  }
  return loaded.get(key);
}

// How much to speed the recording up or slow it down so the reference partial matches `hz`.
export const sampleRateFor = (midi, hz) => hz / SAMPLE_HZ[midi];

export const samplePartial = (midi) => refPartial(midi);
