# How it works

The app is plain HTML, CSS and JavaScript, with no build step. The 3D piano view uses Three.js, kept in `vendor/`.

## From sound to reading

1. **Capture.** The microphone is opened with echo cancellation, noise suppression and automatic gain turned off, because they distort the note. Samples go into a memory buffer of about 11 seconds.
2. **Strike detection.** A jump in loudness marks a new key strike and clears the old reading.
3. **Spectrum.** About every 60 ms, a Fourier transform with a Gaussian window finds the frequencies present. The window shape makes it possible to locate a peak far more finely than the transform's own spacing.
4. **Key recognition.** All 88 keys are scored on two questions: how much of the sound does this key explain, and how many of its expected overtones are present? Together these separate a note from its octave neighbours. Each key is looked for where it is likely to be: at its last reading, or as far off as the rest of the piano.
5. **Measurement.** One overtone (partial) is compared with its target. The last few results are smoothed for display.
6. **Strobe.** The bars show the phase of that partial against the target, so they respond to differences too small for the number to show.

### Which partial is used

| Keys | Partial |
| --- | --- |
| A0 to E2 | 6 |
| F2 to E3 | 4 |
| F3 to E4 | 2 |
| F4 to C8 | 1 (the fundamental) |

If that partial is too weak, a nearby one is used.

### How much sound is analysed

Lower notes need longer: up to about 0.7 seconds below A2, 0.35 seconds from A2 to B5, and 0.17 seconds from C6 up. Shorter stretches are used just after a strike, so a bass reading can move slightly before it settles.

## Octave stretch

Piano strings are stiff, which makes their overtones sharper than exact multiples of the fundamental:

    f(k) = k × f0 × √(1 + B × k²)

`B` is the string's inharmonicity. If every key were tuned to plain equal temperament, octaves would beat, so pianos are tuned slightly wide.

The app models `B` as the sum of two smooth curves, one for the bass strings and one for the treble. From it, the app works out how wide each octave should be, matching partials 6:3 in the bass, 4:2 in the middle and 2:1 at the top. It then adds those up outwards from A4, which always stays at concert pitch.

**Measure: 5 keys** estimates `B` for five A keys and shifts the two curves to fit.

**Measure: 12 keys** also tries a jump in stiffness where the bass strings end, as small pianos often have. It uses the jump only if that fits clearly better.

Temperament, hand adjustment and pitch raise are added to the stretch as extra cents per key. All of them leave A4 at concert pitch, except a pitch raise.

## Very flat pianos

A string 60 cents flat sounds closer to the key below. Pianos rarely drift sharp, so a key that reads more than 30 cents sharp prompts a question. If the answer is the higher key, the app stores how flat the piano is and looks for every key there until that key has its own reading.

## Pitch raise

The target for each key is raised by a share of how flat the piano was around it: 12% up to E2, 20% up to E3, 25% up to E5 and 30% above. The extra is capped at 8, 15, 20 and 20 cents. These are rules of thumb, not measurements.

## Match strings

## Reference pitch

**Play pitch** and the demo use recordings of a Steinway model B, one for each key, from the University of Iowa Musical Instrument Samples. That piano was not perfectly in tune: A0 was about 80 cents sharp, and the top octave was stretched further than this app's targets. Each recording is shifted so the partial the tuner listens to lands on the current target. After that shift, the tuner reads every key within 0.4 cents of the target. A few keys have two strings a little apart, so the reference can waver slightly, as a real piano does.

Two strings a little apart get louder and softer in turn. The app follows the loudness of one partial for up to five seconds after the strike, removes the natural fading, and finds the strongest repeating rate between about 0.3 and 12 per second.

## Files

| File | Role |
| --- | --- |
| `index.html`, `style.css` | Page and appearance |
| `js/app.js` | Tuner screen, analysis loop, strobe, measuring, guided order, recording |
| `js/panels.js` | Tools, pianos, report, history, settings and backup |
| `js/audio.js` | Microphone, sample buffer, reference pitch, demo input |
| `js/capture-worklet.js` | Passes samples from the audio thread to the page |
| `js/dsp.js` | Spectrum, key recognition, measurement, beating |
| `js/tuning.js` | Note names, inharmonicity, temperaments, target curve, pitch raise |
| `js/store.js` | Saved data, backup files, upgrade from the first version |
| `js/report.js` | Chart, image, calendar file, saving files |
| `js/wav.js` | Reads and writes sound files |
| `js/i18n.js` | All text, in four languages |
| `js/models.js`, `js/piano3d.js`, `vendor/` | Piano styles, the 3D view, and Three.js |
| `js/catalog.js`, `js/findpiano.js` | Named piano sizes, and the Wikipedia lookup used when a search is not in that list |
| `js/samples.js`, `samples/` | Recorded piano notes, and the pitch of each one |
| `js/synth.js` | Simulated piano string, used by the tests |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline copy and home screen install |
| `tests/` | See [Simulation and accuracy](simulation-and-accuracy.md#run-the-tests) |

If you add a file the app needs, also list it in `FILES` in `sw.js`, or it will be missing offline.

To add a language, copy the `en` block in `js/i18n.js`. Any missing text falls back to English.

## Saved data

Everything is kept in the browser's `localStorage` under `piano-tuner`: the app settings and a list of pianos. Each piano also stores which 3D style is shown. Data from the first version is converted when the app opens.

Readings are stored as frequencies, so changing concert pitch, temperament or stretch updates the marks without playing every key again. History is stored in cents, as it was when the tuning was finished.
