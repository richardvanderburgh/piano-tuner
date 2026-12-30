// Accuracy check on synthetic piano notes with known detuning. Run from the project folder:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/accuracy.js
import { FIRST, LAST, buildCurve, fitInharmonicity, noteLabel, refPartial, typicalB } from '../js/tuning.js';
import { detectNote, findPeaks, measureInharmonicity, measureNote, phaseAgainst } from '../js/dsp.js';
import { renderString } from '../js/synth.js';

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const curve = buildCurve();
print('Stretch (cents): ' + [21, 33, 45, 57, 69, 81, 93, 108].map((m) => noteLabel(m) + ' ' + curve.deviation(m).toFixed(1)).join(', '));

function play(m, detune, sampleRate, inharmonicity, noise = 0.003) {
  // The simulated piano may have different strings from the model the app assumes.
  const piano = buildCurve({ inharmonicity });
  const ratio = Math.pow(2, detune / 1200);
  const k0 = refPartial(m);
  const align = curve.partial(m, k0) / piano.partial(m, k0);
  return renderString({ partial: (k) => piano.partial(m, k) * ratio * align, midi: m, sampleRate, seconds: 1.2, noise, knock: 0.15, random });
}

let failures = 0;
for (const sampleRate of [44100, 48000]) {
  for (const inharmonicity of [{}, { bass: 0.5, treble: 0.4 }, { bass: -0.5, treble: -0.4 }]) {
    let wrong = [];
    let worst = 0;
    let sum = 0;
    let count = 0;
    for (let m = FIRST; m <= LAST; m++) {
      for (const detune of [-35, -8, 0, 3, 30]) {
        const x = play(m, detune, sampleRate, inharmonicity);
        const from = Math.floor(0.02 * sampleRate);
        const found = detectNote(findPeaks(x.subarray(from, from + 16384), sampleRate), curve);
        if (!found || found.m !== m) wrong.push(noteLabel(m) + (detune > 0 ? '+' : '') + detune + '→' + (found ? noteLabel(found.m) : 'none'));
        const size = m < 45 ? 32768 : m < 84 ? 16384 : 8192;
        const r = measureNote(findPeaks(x.subarray(from, from + size), sampleRate), m, curve, refPartial(m));
        const err = r && r.k === refPartial(m) ? Math.abs(r.cents - detune) : 99;
        worst = Math.max(worst, err);
        sum += err;
        count++;
      }
    }
    print(`${sampleRate} Hz, strings ${JSON.stringify(inharmonicity)}: wrong note ${wrong.length}/${count}, cents error mean ${(sum / count).toFixed(3)} worst ${worst.toFixed(3)}`);
    if (wrong.length) print('  ' + wrong.join(' '));
    if (wrong.length || worst > 0.5) failures++;
  }
}

for (const truth of [{ bass: 0.5, treble: 0.4 }, { bass: -0.6, treble: -0.5 }]) {
  const measured = [];
  for (const m of [33, 45, 57, 69, 81]) {
    const x = play(m, -6, 48000, truth, 0.001);
    const B = measureInharmonicity(findPeaks(x.subarray(960, 960 + 32768), 48000), m, curve);
    if (B) measured.push({ m, B });
    print(`  B ${noteLabel(m)}: true ${typicalB(m, truth).toExponential(2)} measured ${B ? B.toExponential(2) : 'none'}`);
  }
  const fit = fitInharmonicity(measured);
  print(`Inharmonicity true ${JSON.stringify(truth)} fitted {bass ${fit.bass.toFixed(2)}, treble ${fit.treble.toFixed(2)}}`);
  if (Math.abs(fit.bass - truth.bass) > 0.25 || Math.abs(fit.treble - truth.treble) > 0.25) failures++;
}

// The strobe must drift left (negative) for a flat string and right for a sharp one.
for (const off of [-1, 0, 1]) {
  const tone = new Float32Array(24000).map((_, i) => Math.sin((2 * Math.PI * (440 + off) * i) / 48000));
  const phase = (end) => phaseAgainst(tone.subarray(end - 4096, end), 440, 48000, end) / (2 * Math.PI);
  let turns = phase(16800) - phase(12000); // 0.1 s apart
  turns -= Math.round(turns);
  print(`Strobe at ${off} Hz: ${(turns * 10).toFixed(3)} bars per second`);
  if (Math.abs(turns * 10 - off) > 0.02) failures++;
}

const silence = new Float32Array(16384).map(() => 0.001 * (random() * 2 - 1));
const t0 = Date.now();
for (let i = 0; i < 20; i++) detectNote(findPeaks(play(40, 0, 48000).subarray(0, 16384), 48000), curve);
print(`Noise only: ${findPeaks(silence, 48000).length} peaks. Synth+analysis ${(Date.now() - t0) / 20} ms each`);
print(failures ? `FAILED (${failures})` : 'PASSED');
