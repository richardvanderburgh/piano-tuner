// Tests key recognition on real recordings made with Tools > Record test notes.
// The file name must start with the key that was played: A4-..., Cs4-... (s = sharp).
// Run from the project folder:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/recordings.js -- ~/Downloads/*.wav
import { buildCurve, fromFileName, noteLabel, refPartial } from '../js/tuning.js';
import { detectNote, findPeaks, measureNote } from '../js/dsp.js';
import { decodeWav } from '../js/wav.js';

const files = globalThis.arguments ?? [];
const curve = buildCurve();
let right = 0;
let total = 0;
for (const path of files) {
  const m = fromFileName(path.split('/').pop());
  if (m === null) {
    print(`skip ${path}: the name does not start with a key`);
    continue;
  }
  const { samples, sampleRate } = decodeWav(new Uint8Array(read(path, 'binary')));
  const n = 2 ** Math.round(Math.log2(0.34 * sampleRate));
  const from = Math.floor(0.25 * sampleRate); // recordings start shortly before the strike
  const readings = [];
  let named = null;
  for (let at = from; at + n <= Math.min(samples.length, from + 2 * sampleRate); at += n / 4) {
    const peaks = findPeaks(samples.subarray(at, at + n), sampleRate);
    named ??= detectNote(peaks, curve);
    const r = measureNote(peaks, m, curve, refPartial(m));
    if (r) readings.push(r.cents);
  }
  total++;
  if (named?.m === m) right++;
  const middle = [...readings].sort((a, b) => a - b)[readings.length >> 1];
  const spread = readings.length ? Math.max(...readings) - Math.min(...readings) : 0;
  print(`${named?.m === m ? 'ok  ' : 'FAIL'} ${noteLabel(m)} heard as ${named ? noteLabel(named.m) : 'nothing'}, ${readings.length ? `${middle.toFixed(1)} cents, varies by ${spread.toFixed(1)}` : 'no reading'}`);
}
print(total ? `${right} of ${total} keys recognised` : 'No recordings given');
