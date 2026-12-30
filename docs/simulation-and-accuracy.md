# Simulation and accuracy

All results here come from simulated notes. **The app has not yet been tested with a real piano or microphone.**

## The simulated piano

`js/synth.js` builds each note from up to 16 partials with:

- sharpened overtones, using the same stiffness formula as the app
- a weak fundamental in the low bass, as on real soundboards
- higher partials and higher notes that die away faster
- a short hammer knock and random background noise

## Demo mode

Demo mode feeds recorded piano notes through the real app in place of the microphone. Each recording is shifted to the tuning target, then by the cents you ask for. Start the launcher, then open:

    http://localhost:8088/?demo=69:-7,60:12,28:0.5

Each entry is `key:cents`. Keys use MIDI numbers: A0 is 21, middle C is 60, A4 is 69, C8 is 108. This example plays A4 7 cents flat, C4 12 cents sharp and E1 0.5 cents sharp. Each note lasts four seconds and the list repeats. Changes made in demo mode are not saved.

To sound two strings at once, for **Match strings**, separate them with `/`. This plays A4 with one string in tune and one 6 cents sharp:

    http://localhost:8088/?demo=69:0/6

To try **Measure: 5 keys**, use the keys it asks for:

    http://localhost:8088/?demo=33:-3,45:4,57:0,69:-9,81:6

## Run the tests

On a Mac, from the project folder:

    JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
    $JSC -m tests/accuracy.js
    $JSC -m tests/features.js
    $JSC -m tests/limits.js

`accuracy.js` and `features.js` end with `PASSED` or `FAILED`. `limits.js` only reports numbers.

### Test with real recordings

1. In the app, choose **Tools > Record test notes** and play some keys one at a time.
2. Run this on the saved files:

        $JSC -m tests/recordings.js -- ~/Downloads/*.wav

It reports how many keys were recognised and how steady each reading was. Each file is named after the key the app heard, so rename any that are wrong: `A4-….wav`, or `Cs4-….wav` for C♯4. Otherwise a mistake counts as correct.

## Results

### Accuracy test

This covers all 88 keys at five detunings (−35, −8, 0, +3 and +30 cents), two sample rates, and typical, stiffer and softer strings: 2,640 notes.

| Check | Result |
| --- | --- |
| Keys recognised correctly | 2,640 of 2,640 |
| Average pitch error | 0.002 cents or less in every group |
| Largest pitch error | 0.032 cents |
| String stiffness measurement | Recovered the simulated values in both test pianos |
| Strobe direction and speed | Correct for flat, in-tune and sharp tones |

"Stiffer" here means up to about 65% above typical, and "softer" about 40% below.

### Background noise

Each row is 264 notes. The main partial of a note starts at a level of up to 0.5.

| Noise level | Wrong keys | Average error | Largest error |
| --- | --- | --- | --- |
| 0.003 | 0 | 0.001 cents | 0.02 cents |
| 0.01 | 0 | 0.005 cents | 0.04 cents |
| 0.03 | 0 | 0.014 cents | 0.09 cents |
| 0.1 | 0 | 0.046 cents | 0.31 cents |
| 0.3 | 0 | 0.128 cents | 1.06 cents |

### Strings that are far off

Each row is 176 notes.

| Detuning | Wrong keys |
| --- | --- |
| ±40 cents | 0 |
| ±45 cents | 0 |
| ±50 cents | 48 |
| ±60 cents | 174 |

At 50 cents a string is exactly halfway between two keys, and beyond that it really is closer to the next one. These figures are for a piano the app knows nothing about. The pitch measurement itself stayed accurate at ±60 cents when the app was told which key it was.

### Very flat pianos

These are for a piano that is flat overall, once the app has been told so. Each row is 264 notes.

| Piano | Wrong keys, untouched | Wrong keys, lower half already tuned |
| --- | --- | --- |
| 60 cents flat | 0 | 0 |
| 90 cents flat | 1 | 2 |
| 140 cents flat | 0 | 0 |

The three errors are keys 105 cents flat, which sound almost exactly like the key below in tune.

### Other features

| Check | Result |
| --- | --- |
| Small piano with a jump in string stiffness | Worst target error 0.57 cents after **Measure: 12 keys**, 15.88 without measuring |
| Beating at 1.5 and 4 per second | Rate found within 0.02 |
| Beating at 0.5 per second | Found each time, but the rate read 0.46 to 0.82 |
| Matched strings | No beating reported |
| Temperaments | Fifths add up to seven octaves, and A4 does not move |
| Saved data | Upgrade, backup, and damaged or wrong files handled |

The tools were also tried in a browser on simulated notes, including recording and offline use. Spoken readings have not been listened to.

The accuracy tests still use the simulated piano, because each test note has to be a known number of cents from the target. The recorded samples are a real piano, but they are not a second accuracy test: each one is shifted onto the target before the app hears it.

### Skipping the piano measurement

This is how far the app's targets would be from ideal for a piano with strings 65% stiffer or 40% softer than typical:

| Key | Stiffer strings | Softer strings |
| --- | --- | --- |
| A0 | 4.6 cents too high | 2.8 cents too low |
| A1 | 1.2 too high | 0.7 too low |
| A3 | 0.5 too high | 0.3 too low |
| A4 | 0 | 0 |
| A5 | 1.6 too low | 1.0 too high |
| A6 | 5.3 too low | 3.2 too high |
| C8 | 20.9 too low | 12.9 too high |

"Ideal" means the app's own Standard stretch worked out from the true strings.

## What this does not prove

- **The simulator and the app share the same string formula.** The tests show that the calculations are right, not that a real piano follows the formula.
- **Beating is tested with two ideal strings.** Real strings pull on each other through the bridge, and some waver on their own.
- **Room echo, voices, hum and cheap microphones are not modelled.** The noise is plain hiss.
- **Only one kind of stiffness jump was tested.** Real small pianos vary.
- **Pitch raise is not simulated.** No test shows how far real strings settle.
- **Device clocks vary.** Every reading shares any error in the device's audio clock. That shifts the whole piano slightly but does not affect how the keys relate to each other.

## Checks to do on a real piano

1. Play all 88 keys and count wrong names.
2. Play one muted string ten times and see how much the reading varies.
3. Compare A4 with a tuning fork or a trusted tuner.
4. Run **Measure: 5 keys** twice and compare the readings of the same keys after each.
5. Open two strings of one key and check that **Match strings** agrees with your ear.
6. Use **Record test notes** on a range of keys and run `tests/recordings.js` on the files.
7. Repeat on a small upright and a grand, and on both a phone and a computer.
