// Saved data: app settings and a list of pianos. Knows nothing about the page.
import { ADJUST_KEYS, FIRST, LAST, TEMPERAMENT_IDS } from './tuning.js';
import { DEFAULT_MODEL, isModel } from './models.js';
import { cleanLook } from './findpiano.js';

const KEY = 'piano-tuner';

const SETTINGS = {
  tolerance: 2,
  theme: 'dark', // dark, light, auto
  text: 'normal', // normal, large
  voice: false,
  language: 'auto',
  names: 'auto', // auto, letters, solfege, german
  clock: 1, // true sample rate divided by the one the device reports
  remind: 12, // months, 0 = never
};

const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

export function newPiano(name) {
  return {
    id: newId(),
    name,
    model: DEFAULT_MODEL,
    look: null, // a searched piano: size, finish and name, or null to use the style
    a4: 440,
    stretch: 1,
    temperament: 'equal',
    adjust: {}, // key -> cents
    inharmonicity: null,
    bias: 0, // how far off the whole piano is, once that is known to exceed half a semitone
    raise: null, // key -> cents off when the pitch raise began
    readings: {}, // key -> { k, f }: the last steady reading
    before: {}, // key -> { k, f }: the first steady reading of this tuning
    history: [], // finished tunings: { date, before: {key: cents}, after: {key: cents} }
  };
}

// ---- Checking data from a file or an older version ----

const isNumber = (x, lo, hi) => typeof x === 'number' && x >= lo && x <= hi;
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

function byKey(source, check) {
  const out = {};
  if (!isObject(source)) return out;
  for (const [key, value] of Object.entries(source)) {
    if (isNumber(Number(key), FIRST, LAST) && Number.isInteger(Number(key)) && check(value)) out[key] = value;
  }
  return out;
}
const readingMap = (x) => byKey(x, (r) => isObject(r) && isNumber(r.k, 1, 12) && isNumber(r.f, 10, 20000));
const centsMap = (x) => byKey(x, (c) => isNumber(c, -400, 400));

function cleanInharmonicity(x) {
  if (!isObject(x)) return null;
  const pair = (p) => isObject(p) && isNumber(p.bass, -3, 3) && isNumber(p.treble, -3, 3);
  if (isObject(x.split)) {
    const { at, low, high } = x.split;
    const ok = isNumber(at, FIRST, LAST) && Array.isArray(low) && low.length === 2
      && low.every((v) => isNumber(v, -50, 50)) && pair(high);
    return ok ? { split: { at, low, high: { bass: high.bass, treble: high.treble } } } : null;
  }
  return pair(x) ? { bass: x.bass, treble: x.treble } : null;
}

export function cleanPiano(x) {
  if (!isObject(x)) return null;
  const p = newPiano(typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : 'Piano');
  if (typeof x.id === 'string' && x.id) p.id = x.id.slice(0, 40);
  if (isModel(x.model)) p.model = x.model;
  p.look = cleanLook(x.look);
  if (isNumber(x.a4, 415, 466)) p.a4 = x.a4;
  if (isNumber(x.stretch, 0, 2)) p.stretch = x.stretch;
  if (TEMPERAMENT_IDS.includes(x.temperament)) p.temperament = x.temperament;
  const adjust = centsMap(x.adjust);
  for (const key of ADJUST_KEYS) if (key in adjust) p.adjust[key] = adjust[key];
  p.inharmonicity = cleanInharmonicity(x.inharmonicity);
  if (isNumber(x.bias, -300, 300)) p.bias = x.bias;
  if (isObject(x.raise)) p.raise = centsMap(x.raise);
  p.readings = readingMap(x.readings);
  p.before = readingMap(x.before);
  if (Array.isArray(x.history)) {
    p.history = x.history
      .filter((h) => isObject(h) && !Number.isNaN(Date.parse(h.date)))
      .map((h) => ({ date: h.date, before: centsMap(h.before), after: centsMap(h.after) }));
  }
  return p;
}

function cleanSettings(x) {
  const s = { ...SETTINGS };
  if (!isObject(x)) return s;
  if ([1, 2, 3].includes(x.tolerance)) s.tolerance = x.tolerance;
  if (['dark', 'light', 'auto'].includes(x.theme)) s.theme = x.theme;
  if (['normal', 'large'].includes(x.text)) s.text = x.text;
  s.voice = x.voice === true;
  if (typeof x.language === 'string') s.language = x.language.slice(0, 5);
  if (['auto', 'letters', 'solfege', 'german'].includes(x.names)) s.names = x.names;
  if (isNumber(x.clock, 0.97, 1.03)) s.clock = x.clock;
  if ([0, 6, 12].includes(x.remind)) s.remind = x.remind;
  return s;
}

// Turns saved text into data the app can rely on.
export function parse(text, firstName = 'My piano') {
  let raw = null;
  try {
    raw = JSON.parse(text);
  } catch {
    // Missing or damaged: start fresh.
  }
  if (!isObject(raw)) raw = {};
  const settings = cleanSettings(raw.settings);
  let pianos;
  if (Array.isArray(raw.pianos)) {
    pianos = raw.pianos.map(cleanPiano).filter(Boolean);
  } else {
    // Version 1 had a single piano, with its details mixed into the settings.
    const old = isObject(raw.settings) ? raw.settings : {};
    pianos = [cleanPiano({ ...old, name: firstName, readings: raw.readings, before: raw.readings })];
  }
  if (!pianos.length) pianos = [newPiano(firstName)];
  const current = pianos.some((p) => p.id === raw.current) ? raw.current : pianos[0].id;
  return { version: 2, settings, pianos, current };
}

export function load(firstName) {
  try {
    return parse(localStorage.getItem(KEY), firstName);
  } catch {
    return parse(null, firstName);
  }
}

export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false; // Private browsing can refuse storage. The app still works for this session.
  }
}

export const exportText = (data) => JSON.stringify({ app: KEY, ...data }, null, 1);

// Adds the pianos in a backup to `data`, replacing any with the same id.
// Returns how many were read, or 0 if the file is not a backup.
export function importText(data, text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return 0;
  }
  if (!isObject(raw) || raw.app !== KEY || !Array.isArray(raw.pianos)) return 0;
  const pianos = raw.pianos.map(cleanPiano).filter(Boolean);
  for (const p of pianos) {
    const at = data.pianos.findIndex((x) => x.id === p.id);
    if (at < 0) data.pianos.push(p);
    else data.pianos[at] = p;
  }
  return pianos.length;
}

export function average(map) {
  const list = Object.values(map);
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
}

export function averageSize(map) {
  const list = Object.values(map);
  return list.length ? list.reduce((a, b) => a + Math.abs(b), 0) / list.length : null;
}

export function monthsSince(date, now = new Date()) {
  const then = new Date(date);
  const months = (now.getFullYear() - then.getFullYear()) * 12 + now.getMonth() - then.getMonth();
  return now.getDate() < then.getDate() ? months - 1 : months;
}
