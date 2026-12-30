// Finds where the tuner stops being reliable: unmeasured pianos, noise, and large detuning.
// Reports numbers only; it does not pass or fail. Run from the project folder:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/limits.js
import { FIRST, LAST, buildCurve, noteLabel, refPartial } from '../js/tuning.js';
import { detectNote, findPeaks, measureNote } from '../js/dsp.js';
import { renderString } from '../js/synth.js';
let seed = 11;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sr = 48000;
const typical = buildCurve();

print('Target error in cents at the listening partial if the piano is NOT measured');
for (const [name, inh] of [['stiffer', { bass: 0.5, treble: 0.5 }], ['softer', { bass: -0.5, treble: -0.5 }]]) {
  const real = buildCurve({ inharmonicity: inh });
  print(name + ': ' + [21, 28, 33, 40, 45, 52, 57, 64, 69, 76, 81, 88, 93, 100, 108].map((m) => {
    const k = refPartial(m);
    return noteLabel(m) + ' ' + (1200 * Math.log2(typical.partial(m, k) / real.partial(m, k))).toFixed(1);
  }).join(', '));
}

function run(label, detunes, noise, gain = 1) {
  const wrong = [];
  let n = 0, sum = 0, worst = 0, worstNote = '', missed = 0;
  for (let m = FIRST; m <= LAST; m++) for (const d of detunes) {
    const x = renderString({ partial: (k) => typical.partial(m, k) * 2 ** (d / 1200), midi: m, sampleRate: sr, seconds: 1, noise, knock: 0.15, random });
    const found = detectNote(findPeaks(x.subarray(960, 960 + 16384), sr), typical);
    n++;
    if (!found || found.score <= 0.4 || found.m !== m) wrong.push(noteLabel(m) + (d > 0 ? '+' : '') + d + '>' + (found && found.score > 0.4 ? noteLabel(found.m) : 'none'));
    const size = m < 45 ? 32768 : m < 84 ? 16384 : 8192;
    const r = measureNote(findPeaks(x.subarray(960, 960 + size), sr), m, typical, refPartial(m));
    if (!r) { missed++; continue; }
    const e = Math.abs(r.cents - d);
    sum += e;
    if (e > worst) { worst = e; worstNote = noteLabel(m); }
  }
  print(`${label}: wrong/none ${wrong.length}/${n}, cents mean ${(sum / (n - missed)).toFixed(3)} worst ${worst.toFixed(2)} (${worstNote}), no reading ${missed}`);
  if (wrong.length) print('   ' + wrong.slice(0, 24).join(' '));
}
for (const noise of [0.003, 0.01, 0.03, 0.1, 0.3]) run('noise ' + noise, [-8, 0, 3], noise);
for (const d of [40, 45, 50, 60]) run('detune +-' + d, [-d, d], 0.003);
