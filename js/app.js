// The tuner screen: listens, works out what was played, and shows how far off it is.
// Dialogs (tools, settings, report, history) live in panels.js.
import {
  A4, FIRST, LAST, buildCurve, cents, fileName, fitDetailed, fitInharmonicity, isBlack, noteLabel, noteName,
  noteOctave, raisePlan, refPartial, tuningOrder, useNames, usualStrings,
} from './tuning.js';
import { detectNote, findBeat, findPeaks, measureInharmonicity, measureNote, peakNear, phaseAgainst, phasor } from './dsp.js';
import { Audio } from './audio.js';
import { load, monthsSince, save } from './store.js';
import { language, noteStyle, number, t, useLanguage } from './i18n.js';
import { encodeWav } from './wav.js';
import { saveFile } from './report.js';
import { setupPanels } from './panels.js';
import { MODEL_IDS } from './models.js';
import { mountPianoView } from './piano3d.js';
import { googleSearchUrl, searchPianos } from './findpiano.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// ?demo=69:-7,60:3 listens to simulated keys (MIDI number : cents off) instead of the microphone.
// ?demo=69:0/2 sounds two strings at once, 0 and 2 cents off.
const query = new URLSearchParams(location.search);
const demo = query.has('demo')
  ? (query.get('demo') || '69:-7').split(',').map((part) => {
    const [key, offs = '0'] = part.split(':');
    return [Number(key) || A4, offs.split('/').map((x) => Number(x) || 0)];
  })
  : null;

// ---- Saved data ----

useLanguage('auto');
const data = load(t('myPiano'));
const { settings } = data;
let piano = data.pianos.find((p) => p.id === data.current);

function persist() {
  if (!demo) save(data); // simulated keys are not the user's piano
}
let saveTimer = null;
function persistSoon() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    persist();
  }, 1000);
}

// `plain` holds the real targets. `curve` is what we tune to now: the same, or higher during a pitch raise.
let plain;
let curve;
function rebuildCurve() {
  const { a4, stretch, temperament, adjust, inharmonicity } = piano;
  const options = { a4, stretch, temperament, adjust, inharmonicity };
  plain = buildCurve(options);
  curve = piano.raise ? buildCurve({ ...options, raise: raisePlan(piano.raise) }) : plain;
}

// Object keys are text, so `m` may arrive as "69".
const offIn = (map, m, c) => (map[m] ? cents(map[m].f, c.partial(Number(m), map[m].k)) : null);
const offBy = (m) => offIn(piano.readings, m, curve);
const isTuned = (m) => {
  const off = offBy(m);
  return off !== null && Math.abs(off) <= settings.tolerance;
};
// Where a key is likely to be found: at its last reading, or as far off as the rest of the piano.
const expected = (m) => clamp(offBy(m) ?? piano.bias - curve.raise(m), -300, 300);

// ---- Live state ----

const audio = new Audio();
let listening = false;
let note = A4;
let auto = true;
let shown = null; // smoothed reading on screen: { cents, k, f, target }
let recent = [];
let candidate = { m: null, count: 0, offset: 0 };
let measuring = null; // { notes, index, samples, results }
let guided = null; // index into ORDER
let unison = null; // { env, at, f, beat, checked } while matching strings
let recording = null; // { count, last, from, key, saved }: key is null until recognised, saved is the key before
let calibrating = null; // { ref, samples, done(cents), progress(percent) }
let question = null; // { low, high, value }: a key that may have been misnamed
let trusted = false; // the user has confirmed that sharp readings are real

const ORDER = tuningOrder();
const QUICK = [33, 45, 57, 69, 81];
const DETAILED = [28, 33, 37, 41, 45, 49, 53, 57, 63, 69, 75, 81];

// ---- Keyboard ----

const keyButtons = new Map();
{
  let white = 0;
  for (let m = FIRST; m <= LAST; m++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.note = m;
    if (isBlack(m)) {
      b.className = 'black';
      b.style.left = `calc(var(--w) * ${white - 0.31})`;
    } else {
      b.className = 'white';
      b.style.left = `calc(var(--w) * ${white})`;
      if (m % 12 === 0 || m === FIRST) b.append(document.createElement('span'));
      white++;
    }
    keyButtons.set(m, b);
    $('keys').append(b);
  }
}

$('keys').addEventListener('click', (e) => {
  const key = e.target.closest('button');
  if (key) lockTo(Number(key.dataset.note));
});

function paintKey(m) {
  const off = offBy(m);
  const tuned = isTuned(m);
  const b = keyButtons.get(m);
  b.classList.toggle('current', m === note);
  b.classList.toggle('is-tuned', tuned);
  b.classList.toggle('is-off', off !== null && !tuned);
  if (b.firstChild) setText(b.firstChild, noteLabel(m));
  b.setAttribute('aria-label', off === null ? noteLabel(m) : t(tuned ? 'keyTuned' : 'keyOff', { key: noteLabel(m) }));
  if (m === note) b.setAttribute('aria-current', 'true');
  else b.removeAttribute('aria-current');
}

function paintProgress() {
  let tuned = 0;
  for (let m = FIRST; m <= LAST; m++) if (isTuned(m)) tuned++;
  const parts = data.pianos.length > 1 ? [piano.name] : [];
  if (tuned) parts.push(t('progress', { n: tuned }));
  setText($('progress'), parts.join(' · '));
}

function paintAllKeys() {
  for (const m of keyButtons.keys()) paintKey(m);
  paintProgress();
}

function centreKey(smooth) {
  const b = keyButtons.get(note);
  const nav = $('keyboard');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  nav.scrollTo({
    left: b.offsetLeft + b.offsetWidth / 2 - nav.clientWidth / 2,
    behavior: smooth && !calm ? 'smooth' : 'instant',
  });
}

// ---- Choosing a note ----

function resetReading() {
  shown = null;
  recent = [];
  strobe.last = null;
  if (unison) unison = newTrace();
}

function setNote(m) {
  const before = note;
  note = clamp(m, FIRST, LAST);
  if (note !== before) {
    resetReading();
    paintKey(before);
  }
  paintKey(note);
  view?.press(note);
  const [letter, sharp = ''] = noteName(note).split(/(?=♯)/);
  setText($('note-letter'), letter);
  $('note-letter').classList.toggle('long', letter.length > 1);
  setText($('note-sharp'), sharp);
  setText($('note-octave'), String(noteOctave(note)));
  centreKey(true);
  paintRaise();
  paintReading();
}

function setAuto(on) {
  auto = on;
  $('mode').setAttribute('aria-pressed', String(on));
  setText($('mode'), on ? t('auto') : t('locked', { key: noteLabel(note) }));
}

function lockTo(m) {
  if (measuring) return;
  audio.stopTone();
  ask(null);
  setNote(m);
  setAuto(false);
  if (guided !== null) {
    guided = ORDER.indexOf(note);
    paintGuided();
  }
}

// ---- Analysis ----

const level = { slow: -120, recent: [], onset: 0, seconds: [], since: 0 };

function loudness() {
  const x = audio.latest(2048);
  let sum = 0;
  for (const v of x) sum += v * v;
  return 10 * Math.log10(sum / x.length + 1e-12);
}

// Room noise is the quietest second of the last twenty. It is capped so that a note
// already ringing when listening starts is never mistaken for the room.
function roomNoise(db, dt) {
  level.since += dt;
  if (level.since > 1 || !level.seconds.length) {
    level.since = 0;
    level.seconds.push(db);
    if (level.seconds.length > 20) level.seconds.shift();
  } else {
    const now = level.seconds.length - 1;
    level.seconds[now] = Math.min(level.seconds[now], db);
  }
  return Math.min(-50, ...level.seconds);
}

// Power-of-two window lasting about `seconds`, limited to sound since the key was struck.
function windowSize(seconds, minSeconds) {
  const near = (s) => 2 ** Math.round(Math.log2(s * audio.sampleRate));
  let n = near(seconds);
  const least = near(minSeconds);
  while (n > least && n > audio.total - level.onset) n /= 2;
  return n;
}

const peaksNow = (seconds, least) => findPeaks(audio.latest(windowSize(seconds, least)), audio.sampleRate);

function onStrike() {
  level.onset = audio.total;
  recent = [];
  candidate = { m: null, count: 0, offset: 0 };
  if (unison) unison = newTrace();
  if (!recording) return;
  // A key struck near the end of a recording finishes it a little early and starts the next.
  if (recording.from !== null && audio.total > recording.from + 3 * audio.sampleRate) {
    finishRecording(audio.total - Math.round(0.15 * audio.sampleRate));
  }
  if (recording.from === null) Object.assign(recording, { from: audio.total, key: null });
}

function analyse(dt) {
  const db = loudness();
  if (audio.muted) {
    // Our own tone or voice is playing. Ignore it, and do not take it for a key strike.
    level.slow = db;
    document.body.classList.add('quiet-now');
    return;
  }
  const noise = roomNoise(db, dt);
  // Beating strings also swell, but never above how loud they were a moment ago. A new strike does.
  const loudest = Math.max(-120, ...level.recent.slice(0, -2));
  if (db > level.slow + 8 && (!unison || db > loudest + 5)) onStrike();
  level.recent.push(db);
  if (level.recent.length > 25) level.recent.shift(); // about 1.5 seconds
  level.slow += (db - level.slow) * Math.min(1, dt * 6);

  const sounding = db > Math.max(-80, noise + 8);
  document.body.classList.toggle('quiet-now', !sounding);
  if (!sounding) return;
  if (calibrating) {
    calibrate();
    return;
  }

  const since = (audio.total - level.onset) / audio.sampleRate;
  if (since < 0.17) return;

  // Which key is it? Wait for enough sound to tell low notes apart.
  let heard = null;
  if (since > 0.28) {
    const found = detectNote(peaksNow(0.34, 0.34), curve, expected);
    if (found && found.score > 0.4) {
      heard = found.m;
      candidate = { m: heard, count: candidate.m === heard ? candidate.count + 1 : 1, offset: found.offset };
    }
  }

  if (measuring) {
    if (heard !== note) return;
    measureStep(since);
  } else if (auto && candidate.count >= 2 && candidate.m !== note) {
    setNote(candidate.m);
  }
  // After each strike, wait until we know which key it was before showing a reading.
  if (auto && !measuring && candidate.m !== note) return;
  if (!auto && candidate.m === null && since < 0.6) return;
  if (!auto && !measuring && candidate.m !== null && candidate.m !== note) {
    // Playing the next key in the order moves the guide on, if this one is done.
    if (guided !== null && candidate.m === ORDER[guided + 1] && isTuned(note)) {
      if (candidate.count >= 2) goGuided(guided + 1);
      return;
    }
    if (Math.abs(candidate.m - note) > 1) {
      if (candidate.count < 2) return;
      resetReading();
      paintReading();
      setText($('hint'), t('wrongKey', { key: noteLabel(candidate.m) }));
      return;
    }
  }

  const peaks = note < 45 ? peaksNow(0.68, 0.34) : note < 84 ? peaksNow(0.34, 0.17) : peaksNow(0.17, 0.17);
  const centre = candidate.m === note ? candidate.offset : expected(note);
  const r = measureNote(peaks, note, curve, refPartial(note), centre);
  if (!r) return;

  recent.push(r.cents);
  if (recent.length > 6) recent.shift();
  const mid = median(recent.slice(-5));
  const value = shown && recent.length > 1 && Math.abs(mid - shown.cents) < 15
    ? shown.cents + (mid - shown.cents) * 0.4
    : mid;
  shown = { ...r, cents: value };

  const steady = recent.length === 6 && Math.max(...recent) - Math.min(...recent) < 1.5;
  if (steady && !measuring) checkName(value);
  paintReading();
  if (!steady || unison) return; // several strings sounding together have no single pitch to keep

  // Remember the key once its reading holds steady. A locked key that is far off sounds
  // like its neighbour, and the user has told us which one it is.
  const isNeighbour = !auto && heard !== null && Math.abs(heard - note) === 1 && Math.abs(value) > 35;
  if ((heard === note || isNeighbour) && !question) {
    const reading = { k: r.k, f: r.target * 2 ** (value / 1200) };
    piano.readings[note] = reading;
    piano.before[note] ??= reading;
    paintKey(note);
    paintProgress();
    persistSoon();
    speakReading();
  }
}

// ---- Very flat pianos ----

// Pianos drift flat, hardly ever far sharp. A key that reads very sharp is more likely the
// next key up, more than half a semitone flat, so ask before giving advice.
function checkName(value) {
  const was = offIn(piano.before, note, plain);
  const suspicious = auto && !trusted && !unison && piano.bias === 0 && value > 30 && (was === null || was > 30) && note < LAST;
  if (suspicious) ask({ low: note, high: note + 1, value });
  else if (question && question.low !== note) ask(null);
}

function ask(next) {
  if (!next && !question) return;
  if (next && question && next.low === question.low) return;
  question = next;
  $('ask').hidden = !next;
  if (!next) return;
  const low = noteLabel(next.low);
  const high = noteLabel(next.high);
  $('ask-text').textContent = t('ask', { low, high, c: number(next.value, 0), d: number(100 - next.value, 0) });
  $('ask-yes').textContent = t('askYes', { low });
  $('ask-no').textContent = t('askNo', { high });
}

$('ask-yes').addEventListener('click', () => {
  trusted = true;
  ask(null);
  paintReading();
});
$('ask-no').addEventListener('click', () => {
  const { high, value } = question;
  piano.bias = Math.round((value - 100) / 10) * 10;
  // Keys that already read sharp were probably misnamed too.
  for (const map of [piano.readings, piano.before]) {
    for (const m of Object.keys(map)) if (offIn(map, m, plain) > 10) delete map[m];
  }
  ask(null);
  persist();
  paintAllKeys();
  setNote(high);
});

// ---- Measuring the piano's inharmonicity ----

const ENOUGH = 8;

function startMeasuring(detailed) {
  stopModes();
  measuring = { notes: detailed ? DETAILED : QUICK, index: 0, samples: [], results: [], detailed };
  $('measuring').hidden = false;
  setNote(measuring.notes[0]);
  paintMeasuring();
}

function paintMeasuring() {
  const { notes, index, samples } = measuring;
  setText($('measuring-text'), t('measureStep', { i: index + 1, n: notes.length, key: noteLabel(notes[index]) }));
  $('measuring-bar').style.width = `${(100 * Math.min(ENOUGH, samples.length)) / ENOUGH}%`;
}

function measureStep(since) {
  if (since < 0.35) return;
  const m = measuring.notes[measuring.index];
  const B = measureInharmonicity(peaksNow(0.68, 0.34), m, curve);
  if (!B) return;
  measuring.samples.push(B);
  if (measuring.samples.length >= ENOUGH) {
    measuring.results.push({ m, B: median(measuring.samples) });
    nextMeasureNote();
  } else {
    paintMeasuring();
  }
}

function nextMeasureNote() {
  measuring.index++;
  measuring.samples = [];
  if (measuring.index < measuring.notes.length) {
    setNote(measuring.notes[measuring.index]);
    paintMeasuring();
    return;
  }
  const { results, detailed, notes } = measuring;
  stopMeasuring();
  if (results.length > notes.length / 2) {
    piano.inharmonicity = detailed ? fitDetailed(results) : fitInharmonicity(results);
    refresh();
    setText($('hint'), t('measured'));
  } else {
    setText($('hint'), t('measureFailed'));
  }
}

function stopMeasuring() {
  measuring = null;
  $('measuring').hidden = true;
  resetReading();
  setNote(A4);
  setAuto(true);
}

$('measuring-skip').addEventListener('click', nextMeasureNote);
$('measuring-cancel').addEventListener('click', stopMeasuring);

// ---- Guided order ----

function goGuided(index) {
  guided = clamp(index, 0, ORDER.length - 1);
  ask(null);
  setNote(ORDER[guided]);
  setAuto(false);
  paintGuided();
}

function paintGuided() {
  $('guided').hidden = guided === null;
  if (guided === null) return;
  setText($('guided-title'), t('guided', { i: guided + 1, key: noteLabel(ORDER[guided]) }));
  setText($('guided-text'), t(`strings${usualStrings(ORDER[guided])}`));
  $('guided-back').disabled = guided === 0;
  $('guided-next').disabled = guided === ORDER.length - 1;
}

function startGuided() {
  stopModes();
  const next = ORDER.findIndex((m) => !isTuned(m));
  goGuided(next < 0 ? 0 : next);
}

function stopGuided() {
  guided = null;
  paintGuided();
  setAuto(true);
  paintReading();
}

$('guided-back').addEventListener('click', () => goGuided(guided - 1));
$('guided-next').addEventListener('click', () => goGuided(guided + 1));
$('guided-stop').addEventListener('click', stopGuided);

// ---- Pitch raise ----

// Returns a message if a pitch raise cannot start, or null once it has.
function startRaise() {
  const offs = {};
  for (const m of Object.keys(piano.readings)) offs[m] = offIn(piano.readings, m, plain);
  const keys = Object.keys(offs).map(Number);
  if (keys.length < 6 || Math.min(...keys) > 45 || Math.max(...keys) < 81) return t('raiseNeed');
  const mean = keys.reduce((s, m) => s + offs[m], 0) / keys.length;
  if (mean > -10) return t('raiseNotNeeded', { c: number(mean) });
  if (!confirm(t('raiseWarn', { c: number(-mean, 0) }))) return '';
  piano.raise = offs;
  refresh();
  return null;
}

function finishRaise() {
  if (!confirm(t('raiseConfirm'))) return;
  piano.raise = null;
  piano.readings = {};
  piano.bias = 0;
  refresh();
}

function paintRaise() {
  $('raising').hidden = !piano.raise;
  if (piano.raise) setText($('raising-text'), t('raiseOn', { c: number(curve.raise(note)) }));
}

$('raising-finish').addEventListener('click', finishRaise);

// ---- Recording test notes ----

const RECORD_SECONDS = 4;

function startRecording() {
  stopModes();
  setAuto(true);
  recording = { count: 0, last: '', from: null, key: null, saved: candidate.m }; // skips a key already ringing
  paintRecording();
}

function paintRecording() {
  $('recording').hidden = !recording;
  if (!recording) return;
  setText($('recording-text'), recording.from !== null
    ? t('recordWait', { key: recording.key === null ? '' : noteLabel(recording.key) })
    : t('recordOn', { n: recording.count, last: recording.last }));
}

function recordStep() {
  const rate = audio.sampleRate;
  if (candidate.count >= 2) {
    // A locked key names the recording only if the sound could be that key, badly out of tune.
    const heard = !auto && Math.abs(candidate.m - note) === 1 ? note : candidate.m;
    // A soft key after a loud one is not noticed as a strike, only as a different key.
    if (recording.from === null && heard !== recording.saved) recording.from = audio.total - Math.round(0.4 * rate);
    // Name the key early: the next one may be struck before this recording ends.
    if (recording.from !== null) recording.key ??= heard;
  }
  const end = Math.round(recording.from + RECORD_SECONDS * rate);
  if (recording.from !== null && audio.total >= end) finishRecording(end);
  paintRecording();
}

function finishRecording(end) {
  const rate = audio.sampleRate;
  if (!auto) recording.key ??= note;
  if (recording.key === null) {
    recording.last = t('recordUnknown');
  } else {
    const samples = audio.window(end, Math.round(end - recording.from + 0.2 * rate));
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const name = `${fileName(recording.key)}-${stamp}.wav`;
    saveFile(name, new Blob([encodeWav(samples, Math.round(rate))], { type: 'audio/wav' }));
    recording.count++;
    recording.last = name;
    recording.saved = recording.key;
  }
  recording.from = null;
  recording.key = null;
}

$('recording-stop').addEventListener('click', () => {
  recording = null;
  paintRecording();
});

// ---- Checking the device's clock ----

function calibrate() {
  const p = peakNear(peaksNow(0.68, 0.34), calibrating.ref, 40);
  if (!p || p.snr < 25) return;
  calibrating.samples.push(p.f);
  if (calibrating.samples.length < 40) {
    calibrating.progress(Math.round((100 * calibrating.samples.length) / 40));
    return;
  }
  const { ref, samples, done } = calibrating;
  calibrating = null;
  const change = ref / median(samples);
  settings.clock = clamp(settings.clock * change, 0.971, 1.029);
  audio.clock = settings.clock;
  persist();
  resetReading();
  done(1200 * Math.log2(change));
}

// ---- Speech ----

const said = { text: '', note: 0, at: 0 };

function speak(text) {
  const words = new SpeechSynthesisUtterance(text);
  words.lang = language();
  words.rate = 1.1;
  audio.mute(6000);
  words.onend = words.onerror = () => audio.mute(250);
  speechSynthesis.speak(words);
}

function speakReading() {
  if (!settings.voice || !shown || !window.speechSynthesis || speechSynthesis.speaking) return;
  const c = shown.cents;
  const text = Math.abs(c) <= settings.tolerance ? t('sayTuned') : t(c < 0 ? 'sayFlat' : 'saySharp', { n: Math.max(1, Math.round(Math.abs(c))) });
  const now = performance.now();
  if ((text === said.text && note === said.note) || now - said.at < 2500) return;
  Object.assign(said, { text, note, at: now });
  speak(text);
}

// ---- Display ----

// Stretches the middle of the meter so the last few cents are easy to see.
const meterPosition = (c) => 50 + 50 * Math.sign(c) * (Math.log1p(Math.min(50, Math.abs(c)) / 2) / Math.log1p(25));

for (const c of [-50, -20, -5, -2, 0, 2, 5, 20, 50]) {
  const tick = document.createElement('b');
  tick.textContent = c > 0 ? `+${c}` : c < 0 ? `−${-c}` : '0';
  tick.style.left = `${meterPosition(c)}%`;
  $('meter').prepend(tick);
}

function paintReading() {
  if (unison) {
    paintUnison();
    return;
  }
  let state = 'idle';
  setText($('unit'), t('cents'));
  if (shown) {
    const c = shown.cents;
    const doubtful = question?.low === note;
    state = doubtful ? 'idle' : Math.abs(c) <= settings.tolerance ? 'tuned' : c < 0 ? 'flat' : 'sharp';
    const digits = number(Math.abs(c));
    setText($('cents'), (Math.abs(c) < 0.05 ? '' : c < 0 ? '−' : '+') + digits);
    setText($('hint'), t(doubtful ? 'checkKey' : state === 'tuned' && piano.raise ? 'raised' : state));
    setText($('detail'), `${t('heard', { f: number(shown.f, 2) })}\n${t('target', { f: number(shown.target, 2) })}`);
    $('needle').style.left = `${meterPosition(c)}%`;
  } else {
    setText($('cents'), '–');
    setText($('hint'), auto && !measuring ? t('playKey') : t('playThis', { key: noteLabel(note) }));
    setText($('detail'), t('target', { f: number(curve.partial(note, refPartial(note)), 2) }));
    $('needle').style.left = '50%';
  }
  document.body.dataset.state = state;
}

function paintWindow() {
  const left = meterPosition(-settings.tolerance);
  $('window').style.left = `${left}%`;
  $('window').style.width = `${100 - 2 * left}%`;
}

function canvasFor() {
  const canvas = $('strobe');
  const scale = Math.min(2, devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * scale);
  const height = Math.round(canvas.clientHeight * scale);
  if (!width) return null;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, width, height);
  g.globalAlpha = 1;
  g.fillStyle = getComputedStyle(document.body).getPropertyValue('--now');
  return { g, width, height, scale };
}

// The strobe shows the phase of the string against its target, so it reacts to errors far
// smaller than the numbers show. Lower rows run slower, for strings that are a long way off.
const strobe = { last: null, turns: 0, at: 0, rows: [1, 0.5, 0.25] };

function drawStrobe() {
  const c = canvasFor();
  if (!c) return;
  const { g, width, height, scale } = c;
  const live = shown && !document.body.classList.contains('quiet-now');
  if (live && audio.total !== strobe.at) {
    const n = 2 ** Math.round(Math.log2((note < 45 ? 0.17 : 0.085) * audio.sampleRate));
    const phase = phaseAgainst(audio.latest(n), shown.target, audio.sampleRate, audio.total) / (2 * Math.PI);
    if (strobe.last !== null) {
      let step = phase - strobe.last;
      step -= Math.round(step);
      strobe.turns += step;
    }
    strobe.last = phase;
    strobe.at = audio.total;
  }

  const hz = shown ? Math.abs(shown.f - shown.target) : 0;
  const calm = shown ? Math.min(1, 900 / shown.target) : 1; // slow the top octaves to a readable speed
  const rowHeight = height / strobe.rows.length;
  const period = Math.max(56 * scale, width / 12);
  strobe.rows.forEach((speed, row) => {
    const shift = (((strobe.turns * speed * calm) % 1) + 1) % 1;
    // Bars moving too fast to follow blur out instead of appearing to run backwards.
    g.globalAlpha = live ? clamp(1.1 - (hz * speed * calm) / 14, 0.12, 0.95) : 0.22;
    for (let x = (shift - 1) * period; x < width; x += period) {
      g.fillRect(x, row * rowHeight + 2 * scale, period / 2, rowHeight - 4 * scale);
    }
  });
}

// ---- Matching the strings of one key ----

const HOP = 1024;
const TRACE_SECONDS = 5;

const newTrace = () => ({ env: [], at: null, f: null, beat: null, checked: 0 });

function setUnison(on) {
  unison = on ? newTrace() : null;
  $('unison').setAttribute('aria-pressed', String(on));
  $('strobe').setAttribute('aria-label', t(on ? 'unisonLabel' : 'strobeLabel'));
  $('meter').hidden = on;
  if (on) {
    ask(null);
    if (auto) setAuto(false);
  }
  resetReading();
  paintReading();
}

// Follows the loudness of one partial since the key was struck.
function traceUnison(now) {
  const u = unison;
  if (!shown || document.body.classList.contains('quiet-now')) return;
  const n = 2 ** Math.round(Math.log2((note < 45 ? 0.17 : 0.085) * audio.sampleRate));
  if (u.f === null) {
    u.f = shown.f;
    u.at = level.onset + Math.round(0.1 * audio.sampleRate) + n;
  }
  while (u.at <= audio.total && u.env.length < (TRACE_SECONDS * audio.sampleRate) / HOP) {
    u.env.push(Math.hypot(...phasor(audio.window(u.at, n), u.f, audio.sampleRate, u.at)));
    u.at += HOP;
  }
  if (now - u.checked > 200) {
    u.checked = now;
    u.beat = findBeat(u.env, audio.sampleRate / HOP);
    paintUnison();
  }
}

function paintUnison() {
  const { beat, env } = unison;
  const seconds = audio.ctx ? (env.length * HOP) / audio.sampleRate : 0;
  let state = 'idle';
  setText($('unit'), t('perSecond'));
  setText($('detail'), t('unisonDetail'));
  if (!beat || seconds < 1.2) {
    setText($('cents'), '–');
    setText($('hint'), seconds ? t('unisonWait') : t('unisonPlay', { key: noteLabel(note) }));
  } else if (beat.rate !== null) {
    state = 'sharp';
    setText($('cents'), number(beat.rate));
    setText($('hint'), t('unisonBeats'));
  } else {
    state = 'tuned';
    setText($('cents'), number(0, 0));
    setText($('hint'), t('unisonSteady'));
  }
  document.body.dataset.state = state;
}

function drawUnison() {
  const c = canvasFor();
  if (!c) return;
  const { g, width, height, scale } = c;
  const shape = unison.beat?.level ?? [];
  const total = audio.ctx ? (TRACE_SECONDS * audio.sampleRate) / HOP : 1;
  g.globalAlpha = 0.35;
  g.fillRect(0, height / 2 - scale / 2, width, scale);
  if (shape.length < 2) return;
  g.globalAlpha = 0.95;
  g.beginPath();
  const half = (i) => Math.min(0.46, 0.26 * Math.exp(shape[i])) * height;
  for (let i = 0; i < shape.length; i++) g.lineTo((i / total) * width, height / 2 - half(i));
  for (let i = shape.length - 1; i >= 0; i--) g.lineTo((i / total) * width, height / 2 + half(i));
  g.fill();
}

let lastAnalysis = 0;
function frame(now) {
  if (audio.total > 0 && now - lastAnalysis > 60) {
    analyse(Math.min(0.5, (now - lastAnalysis) / 1000));
    if (recording) recordStep();
    lastAnalysis = now;
  }
  if (unison) {
    traceUnison(now);
    drawUnison();
  } else {
    drawStrobe();
  }
  requestAnimationFrame(frame);
}

// Leaves whatever special mode is running, before another starts.
function stopModes() {
  audio.stopTone();
  ask(null);
  if (measuring) stopMeasuring();
  if (guided !== null) stopGuided();
  if (unison) setUnison(false);
  recording = null;
  paintRecording();
}

// ---- Starting ----

const PROBLEMS = { NotAllowedError: 'errBlocked', NotFoundError: 'errNone', NotReadableError: 'errBusy', InsecureError: 'errSecure' };

// Several controls can start listening. Presses made while it is starting share the same start.
let starting = null;
function start() {
  starting ??= begin().finally(() => { starting = null; });
  return starting;
}

async function begin() {
  $('start').disabled = true;
  $('problem').hidden = true;
  try {
    audio.clock = settings.clock;
    await audio.start(demo, plain);
  } catch (e) {
    $('problem').textContent = t(PROBLEMS[e.name] ?? 'errOther', { e: e.message });
    $('problem').hidden = false;
    return false;
  } finally {
    $('start').disabled = false;
  }
  if (!listening) {
    listening = true;
    document.body.classList.add('listening');
    $('welcome').hidden = true;
    for (const id of ['reading', 'gauge', 'controls']) $(id).hidden = false;
    setNote(note);
    requestAnimationFrame(frame);
  }
  keepAwake();
  return true;
}

async function keepAwake() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {
    // e.g. low battery; the screen just dims as usual
  }
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') {
    persist();
    return;
  }
  if (!listening) return;
  audio.context();
  if (audio.lost) await start();
  else keepAwake();
});

$('start').addEventListener('click', start);

// ---- Controls ----

function step(by) {
  if (guided !== null) goGuided(guided + by);
  else lockTo(note + by);
}

$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('mode').addEventListener('click', () => {
  if (measuring) return;
  if (guided !== null) stopGuided();
  else if (!auto && unison) setUnison(false), setAuto(true);
  else setAuto(!auto);
  paintReading();
});
$('unison').addEventListener('click', () => {
  if (!measuring) setUnison(!unison);
});

function paintTone(playing) {
  setText($('tone'), t(playing ? 'stop' : 'playPitch'));
  $('tone').classList.toggle('playing', playing);
}
$('tone').addEventListener('click', async () => {
  if (audio.tone) {
    audio.stopTone();
    return;
  }
  paintTone(true);
  try {
    await audio.playTone(note, curve, () => paintTone(false));
  } catch {
    paintTone(false);
    setText($('hint'), t('sampleFailed'));
  }
});

document.addEventListener('keydown', (e) => {
  if (!listening || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const action = {
    ArrowLeft: () => step(-1), ArrowRight: () => step(1), a: () => $('mode').click(), p: () => $('tone').click(), m: () => $('unison').click(),
  }[e.key];
  if (!action) return;
  action();
  e.preventDefault();
});

// ---- Language, theme and redrawing ----

function applyLook() {
  const code = useLanguage(settings.language);
  useNames(settings.names === 'auto' ? noteStyle() : settings.names);
  document.documentElement.lang = code;
  document.title = t('app');
  for (const el of document.querySelectorAll('[data-t]')) setText(el, t(el.dataset.t));
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  for (const el of document.querySelectorAll('[data-t-placeholder]')) el.setAttribute('placeholder', t(el.dataset.tPlaceholder));
  $('strobe').setAttribute('aria-label', t(unison ? 'unisonLabel' : 'strobeLabel'));
  const theme = settings.theme === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : settings.theme;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.text = settings.text;
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f3eee4' : '#101614';
  view?.setTheme(theme === 'light');
  paintModels();

  paintTone(!!audio.tone);
  setAuto(auto);
  if (measuring) paintMeasuring();
  paintGuided();
  paintRecording();
  paintDue();
  refresh(false);
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyLook);

function paintDue() {
  const last = piano.history.at(-1);
  const months = last ? monthsSince(last.date) : 0;
  const due = settings.remind > 0 && last && months >= settings.remind;
  $('due').hidden = !due;
  if (due) $('due').textContent = t('due', { name: piano.name, n: months });
}

// Call after anything that changes the targets or the piano.
function refresh(store = true) {
  rebuildCurve();
  if (store) persist();
  resetReading();
  paintWindow();
  paintAllKeys();
  paintDue();
  setNote(note);
}

function choosePiano(id) {
  stopModes();
  piano = data.pianos.find((p) => p.id === id) ?? data.pianos[0];
  data.current = piano.id;
  trusted = false;
  refresh();
  paintModels();
}

function sizeText(look) {
  if (!look) return '';
  if (look.kind === 'grand') return t('sizeGrand', { n: number(look.length * 100, 0) });
  return t('sizeUpright', { n: number(look.height * 100, 0) });
}

function paintModels() {
  setText($('model-name'), piano.look ? piano.look.label : t('m_' + piano.model));
  setText($('model-size'), piano.look ? sizeText(piano.look) : '');
  for (const b of $('models').children) {
    b.setAttribute('aria-pressed', String(!piano.look && b.dataset.model === piano.model));
    setText(b, t('m_' + b.dataset.model));
  }
  const choice = piano.look ?? piano.model;
  const key = JSON.stringify(choice);
  if (view && view.model !== key) {
    view.show(choice);
    view.model = key;
  }
  view?.press(note);
}

function chooseModel(id) {
  if (!MODEL_IDS.includes(id)) return;
  piano.model = id;
  piano.look = null;
  persist();
  paintModels();
}

function chooseLook(look) {
  piano.look = look;
  persist();
  $('found').hidden = true;
  paintModels();
}

function showFound(items) {
  const box = $('found');
  box.replaceChildren();
  box.hidden = !items.length;
  for (const item of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.label + ' · ' + sizeText(item);
    b.addEventListener('click', () => chooseLook(item));
    box.append(b);
  }
}

$('find').addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = $('find-query').value.trim();
  if (query.length < 2) return;
  $('find-status').textContent = t('findWait');
  showFound([]);
  try {
    const items = await searchPianos(query);
    $('find-status').textContent = items.length ? t('findPick') : t('findNone');
    showFound(items);
  } catch {
    $('find-status').textContent = t('findFailed');
  }
});
$('find-google').addEventListener('click', () => {
  const query = $('find-query').value.trim();
  if (query) window.open(googleSearchUrl(query), '_blank', 'noopener');
});

let view = null;
try {
  view = mountPianoView($('piano-view'));
} catch {
  $('piano-view').hidden = true;
  $('view-failed').hidden = false;
}
for (const id of MODEL_IDS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.model = id;
  b.dataset.t = 'm_' + id;
  $('models').append(b);
}
$('models').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) chooseModel(b.dataset.model);
});

// ---- Go ----

setupPanels({
  data,
  settings,
  get piano() { return piano; },
  get plain() { return plain; },
  get listening() { return listening; },
  get guided() { return guided !== null; },
  start,
  persist,
  refresh,
  applyLook,
  choosePiano,
  chooseModel,
  chooseLook,
  startMeasuring,
  startGuided,
  stopGuided,
  startRaise,
  finishRaise,
  startRecording,
  stopModes,
  calibrate(request) { calibrating = request ? { ...request, samples: [] } : null; },
  setClock(value) {
    settings.clock = audio.clock = value;
    persist();
  },
  speak,
});
applyLook();
centreKey(false);
addEventListener('resize', () => centreKey(false));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
