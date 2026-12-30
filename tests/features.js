// Checks for the tuning features beyond plain pitch reading. Run from the project folder:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/features.js
import {
  FIRST, LAST, buildCurve, cents, fileName, fitDetailed, fromFileName, noteLabel, raisePlan, refPartial,
  temperamentOffset, tuningOrder, typicalB,
} from '../js/tuning.js';
import { detectNote, findBeat, findPeaks, measureInharmonicity, measureNote, phasor } from '../js/dsp.js';
import { renderString } from '../js/synth.js';
import { decodeWav, encodeWav } from '../js/wav.js';
import { averageSize, exportText, importText, monthsSince, parse } from '../js/store.js';
import { matchCatalog } from '../js/catalog.js';
import { lookFromText } from '../js/findpiano.js';

let seed = 5;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sr = 48000;
let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  print(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const typical = buildCurve();
const play = (m, off, options = {}) => renderString({
  partial: (k) => (options.curve ?? typical).partial(m, k) * 2 ** (off / 1200),
  midi: m, sampleRate: sr, seconds: 1, noise: 0.003, knock: 0.15, random, ...options,
});
const spectrum = (x, n = 16384) => findPeaks(x.subarray(960, 960 + n), sr);

// Very flat pianos, once the overall offset is known. First every key is untouched, then the
// lower half has been brought up to pitch and has readings near zero.
for (const bias of [-60, -90, -140]) {
  for (const tuned of [FIRST, 65]) {
    const wrong = [];
    let worst = 0;
    let count = 0;
    for (let m = FIRST; m <= LAST; m++) {
      for (const off of m < tuned ? [-8, 0, 5] : [bias - 15, bias, bias + 15]) {
        const peaks = spectrum(play(m, off));
        const found = detectNote(peaks, typical, (key) => (key < tuned ? 0 : bias));
        if (found?.m !== m) wrong.push(`${noteLabel(m)}${off}>${found ? noteLabel(found.m) : 'none'}`);
        const r = measureNote(peaks, m, typical, refPartial(m), m < tuned ? 0 : bias);
        worst = Math.max(worst, r ? Math.abs(r.cents - off) : 99);
        count++;
      }
    }
    // A key about 100 cents off sounds just like its neighbour in tune, so a few ties remain.
    check(`piano ${bias} cents off, ${tuned === FIRST ? 'untouched' : 'half tuned'}`, wrong.length <= (tuned === FIRST ? 1 : 2) && worst < 1,
      `${wrong.length} of ${count} wrong, worst error ${worst.toFixed(2)} ${wrong.slice(0, 12).join(' ')}`);
  }
}

// Temperaments: fifths must add up to seven octaves, and A must not move.
for (const id of ['werckmeister', 'kirnberger', 'vallotti', 'meantone']) {
  const fifth = (m) => 700 + temperamentOffset(id, m + 7) - temperamentOffset(id, m);
  const sizes = Array.from({ length: 12 }, (_, i) => fifth(60 + i));
  const sum = sizes.reduce((a, b) => a + b, 0);
  const third = 400 + temperamentOffset(id, 64) - temperamentOffset(id, 60);
  check(`temperament ${id}`, near(sum, 8400, 0.01) && temperamentOffset(id, 69) === 0, `C-E ${third.toFixed(1)}, fifths ${Math.min(...sizes).toFixed(1)} to ${Math.max(...sizes).toFixed(1)}`);
}

// Hand adjustment
{
  const c = buildCurve({ adjust: { 21: -6, 108: 10 } });
  const d = (m) => c.deviation(m) - typical.deviation(m);
  check('custom curve', near(d(21), -6, 1e-9) && near(d(27), -3, 1e-9) && near(d(69), 0, 1e-9) && near(d(108), 10, 1e-9));
}

// Small piano with a jump in stiffness
{
  const truth = { split: { at: 46, low: [-4.9, -0.0847], high: { bass: 0.2, treble: 0.4 } } };
  const real = buildCurve({ inharmonicity: truth });
  const keys = [28, 33, 37, 41, 45, 49, 53, 57, 63, 69, 75, 81];
  const measured = keys.map((m) => ({ m, B: measureInharmonicity(spectrum(play(m, -5, { curve: real, noise: 0.001 }), 32768), m, typical) })).filter((x) => x.B);
  const fit = fitDetailed(measured);
  const fitted = buildCurve({ inharmonicity: fit });
  const error = (curve) => {
    let worst = 0;
    for (let m = FIRST; m <= LAST; m++) worst = Math.max(worst, Math.abs(cents(curve.partial(m, refPartial(m)), real.partial(m, refPartial(m)))));
    return worst;
  };
  check('small piano fit', !!fit.split && error(fitted) < 1.5, `${measured.length} of 12 keys measured, worst target error ${error(fitted).toFixed(2)} cents (unmeasured ${error(typical).toFixed(2)})`);
  const plain = keys.map((m) => ({ m, B: typicalB(m, { bass: 0.3, treble: -0.2 }) * (1 + 0.1 * (random() - 0.5)) }));
  check('ordinary piano keeps the smooth fit', !fitDetailed(plain).split);
}

// Pitch raise
{
  const even = raisePlan(Object.fromEntries([21, 33, 45, 57, 69, 81, 93, 105].map((m) => [m, -40])));
  check('pitch raise', near(even(69), 10, 0.01) && even(30) < 5 && even(100) <= 20 && raisePlan({ 60: -3 })(60) === 0 && raisePlan({})(60) === 0,
    `40 cents flat: aim +${even(30).toFixed(1)} bass, +${even(69).toFixed(1)} middle, +${even(100).toFixed(1)} treble`);
}

// Beating between strings of one key
for (const m of [40, 57, 69, 88]) {
  for (const beat of [0, 0.5, 1.5, 4]) {
    const f = typical.partial(m, refPartial(m));
    const apart = 1200 * Math.log2((f + beat) / f);
    const x = play(m, 0, { seconds: 4, strings: beat ? [0, apart] : [0] });
    const env = [];
    const n = m < 45 ? 8192 : 4096;
    const seconds = m > 80 ? 2.5 : 3.5;
    for (let end = 4800 + n; end < seconds * sr; end += 1024) env.push(Math.hypot(...phasor(x.subarray(end - n, end), f, sr, end)));
    const found = findBeat(env, sr / 1024);
    // Fewer than about one and a half beats can be noticed but not timed.
    const timed = beat * (seconds - 0.1) > 1.5;
    const ok = beat ? found.rate !== null && (!timed || near(found.rate, beat, 0.12 + beat * 0.05)) : found.rate === null;
    check(`beats ${noteLabel(m)} at ${beat} per second`, ok, `found ${found.rate === null ? 'none' : found.rate.toFixed(2)}, depth ${found.depth.toFixed(2)}`);
  }
}

// Guided order visits every key once
check('guided order', new Set(tuningOrder()).size === 88 && tuningOrder().length === 88);

// Files
{
  const x = play(61, 0);
  const back = decodeWav(encodeWav(x, sr));
  const r = measureNote(findPeaks(back.samples.subarray(960, 960 + 16384), back.sampleRate), 61, typical, 2);
  check('recording survives saving', back.sampleRate === sr && back.samples.length === x.length && near(r.cents, 0, 0.1));
  check('file names', fileName(61) === 'Cs4' && fromFileName('Cs4-upright.wav') === 61 && fromFileName('A0.wav') === 21 && fromFileName('note.wav') === null);
}

// Saved data
{
  const old = JSON.stringify({ settings: { a4: 442, stretch: 1.3, tolerance: 3, inharmonicity: { bass: 0.2, treble: 0.1 } }, readings: { 69: { k: 1, f: 441 } } });
  const d = parse(old);
  const p = d.pianos[0];
  check('data from the first version is kept', d.pianos.length === 1 && p.a4 === 442 && p.stretch === 1.3 && d.settings.tolerance === 3 && p.inharmonicity.bass === 0.2 && p.readings[69].f === 441 && d.current === p.id);
  const fresh = parse(null);
  check('import adds, then replaces', importText(fresh, exportText(d)) === 1 && fresh.pianos.length === 2 && importText(fresh, exportText(d)) === 1 && fresh.pianos.length === 2);
  check('bad files are refused', importText(fresh, 'hello') === 0 && importText(fresh, '{"pianos":[]}') === 0 && fresh.pianos.length === 2);
  const odd = parse('{"pianos":[{"name":7,"a4":"x","readings":{"5":{"k":1,"f":3},"69":"no"},"adjust":{"21":9999},"history":[{"date":"never"}]},null]}');
  const q = odd.pianos[0];
  check('damaged data is cleaned', odd.pianos.length === 1 && q.a4 === 440 && !Object.keys(q.readings).length && !Object.keys(q.adjust).length && !q.history.length);
  const styled = parse('{"pianos":[{"model":"spinet"},{"model":"harpsichord"}]}');
  check('piano style is kept, unknown style is replaced', styled.pianos[0].model === 'spinet' && styled.pianos[1].model === 'concert');
  const found = matchCatalog('Steinway Model B');
  check('catalog finds a named grand', found.length === 1 && found[0].label === 'Steinway Model B' && found[0].length === 2.11);
  const upright = matchCatalog('Yamaha U1');
  check('catalog finds a named upright', upright.length === 1 && upright[0].height === 1.21);
  const parsed = lookFromText('A grand', 'This grand piano is 186 cm long and finished in walnut.');
  check('a written size becomes a model', parsed.kind === 'grand' && parsed.length === 1.86 && parsed.finish === 'walnut');
  const kept = parse('{"pianos":[{"look":{"label":"Yamaha U1","kind":"upright","height":1.21,"depth":0.61,"finish":"ebony"}}]}');
  check('a searched piano is kept', kept.pianos[0].look.label === 'Yamaha U1' && kept.pianos[0].look.height === 1.21);
  check('months and averages', monthsSince('2025-12-27T12:00:00', new Date('2026-12-26T12:00:00')) === 11 && monthsSince('2025-12-20T12:00:00', new Date('2026-12-26T12:00:00')) === 12 && averageSize({ 1: -4, 2: 2 }) === 3);
}

print(failures ? `FAILED (${failures})` : 'PASSED');
