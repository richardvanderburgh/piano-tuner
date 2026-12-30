# User guide

## Before you start

You need:

- **A piano tuning lever** that fits your tuning pins. Other wrenches damage them.
- **Rubber mutes**, and ideally a felt strip, to silence strings.
- **A quiet room.** Turn off fans, music and anything that hums.

**Strings can snap.** On an old, rusty or very flat piano, call a technician. Always check that the lever is on the right pin: play the key and touch the string you mean to tune.

**Where to put the device**

- Upright: near the open lid, or by the soundboard at the back.
- Grand: lid open, close to the strings but not resting on them.

## The screen

| Part | Meaning |
| --- | --- |
| Large letter and number | The key being tuned. A4 is the A above middle C; middle C is C4 |
| Cents | Distance from the target. A cent is 1/100 of a semitone. Minus is flat, plus is sharp |
| Moving bars | Drift left when flat, right when sharp, and stand still in tune. The lower rows move more slowly, which helps when the string is far off |
| Scale under the bars | The same reading as a needle. The green zone counts as in tune |
| Mark on a key | Green dot: last read in tune. Orange diamond: last read out of tune |
| 3D piano | The style chosen for this piano. Drag it to turn it. The key being tuned dips |
| Find piano | Searches for a maker and model, then builds a 3D model from the published length or height. **Google** opens the same search on Google |

"Heard" and "Target" are often higher than the note's usual frequency. For lower notes the app listens to an overtone, because it is clearer than the fundamental.

## Tune your piano

### 1. Check how far off it is

Play keys across the whole piano and note the readings. Check that the screen names the key you played.

- **Mostly within 20 cents:** go to step 2.
- **Mostly more than 20 cents flat:** do a [pitch raise](#pitch-raise) first.
- **The app asks "Did you play…?":** see [Very flat pianos](#very-flat-pianos).

### 2. Measure the piano

Open **Settings** and choose one of these. Play each key firmly when asked and let it ring, with the extra strings muted if you can.

- **Measure: 5 keys** suits most pianos.
- **Measure: 12 keys** suits small uprights and spinets, whose strings often change abruptly between bass and treble.

This fits the targets to your strings. It matters most at the two ends of the keyboard. If a note will not register, choose **Skip note**; more than half of the notes are needed.

### 3. Follow the guided order

Choose **Tools > Guided tuning**. It starts with A4 and the middle octave, then works outwards, and says how many strings each key usually has. For each key:

1. Mute all but one string.
2. Play the key firmly and turn the pin in tiny movements.
3. Bring the string up to pitch, go just past it, then ease it back so it settles.
4. Play the key hard a few times and check that the reading holds.
5. Match the key's other strings, as described below.

Once a key is in tune, playing the next one moves the guide on. **Next** also works.

### 4. Match the other strings

Unmute one string at a time, so that two are sounding. If they differ, you hear a slow wavering.

Choose **Match strings** to see it. The number is how many times per second the sound wavers. Turn the **new** string until the shape is smooth and the app says "No beating heard". It cannot tell you which way to turn: if the number rises, go the other way.

Turn **Match strings** off before you tune the next key. Your ear has the final say.

### 5. Check octaves by ear

Play octaves up and down the piano, especially at both ends and where the bass strings meet the treble strings. If your ear disagrees with the app there, trust your ear.

### 6. Finish

- **Tools > Before and after** shows a chart of every key you played. You can print it or save it as an image.
- **Tools > Finish this tuning** adds the result to the piano's history and clears the marks. Do this last.

## Pitch raise

Tightening many strings pulls the earlier ones flat again. A pitch raise is a quick rough pass that aims slightly high to allow for this.

1. Play at least six keys, spread from bass to treble.
2. Choose **Tools > Pitch raise** and read the warning about strings snapping.
3. Go through the whole piano quickly. Targets are now a little high, and the app shows by how much.
4. Choose **Finish pitch raise**. The readings are cleared.
5. Tune the whole piano again carefully.

The extra amount is a rule of thumb and has not been tested on real pianos.

## Very flat pianos

A string more than about half a semitone off sounds closer to the next key. The app could then name the wrong key and tell you to turn the pin the wrong way.

Pianos rarely drift sharp, so when a key reads more than 30 cents sharp the app asks which key you played. If you choose the higher key, it expects the rest of the piano to be about as flat and names keys accordingly. **Settings > Expect it near pitch** undoes this.

If the name on screen is still wrong, click the correct key on the on-screen keyboard to lock it.

## Controls

| Control | Keyboard | What it does |
| --- | --- | --- |
| Auto-detect / Locked to… | `A` | Follows the key you play, or stays on one key |
| `‹` and `›` | Left and right arrows | Moves to the next key and locks it |
| Play pitch / Stop | `P` | Plays the target pitch on a recorded piano, for up to five seconds. Listening pauses while it plays |
| Match strings | `M` | Shows the beating between strings, and locks the key |
| On-screen piano key | | Locks that key |

If you play a key two or more semitones away from the locked one, the app says so, for example "That was C5". It does not do this for the keys right next to it, because a badly out of tune string can sound like its neighbour.

## Tools

| Tool | Notes |
| --- | --- |
| Piano, name and style | Each piano has its own settings, measurements, readings, history and 3D style. The style can also be chosen on the opening screen |
| Guided tuning | See step 3 |
| Pitch raise | See above |
| Before and after | "Before" is the first steady reading of each key; "after" is the latest |
| Finish this tuning | Saves to the history and clears the marks |
| History and reminders | Lists past tunings and makes a calendar file for the next one |
| Record test notes | Saves four seconds of each key you play as a sound file. Your browser may ask to allow several downloads |

## Settings

### This piano

| Setting | Notes |
| --- | --- |
| Concert pitch | 415 to 466 Hz. The usual standard is 440 |
| Temperament | Equal is standard. The others are historical tunings that favour some musical keys over others |
| Octave stretch | None, Mild, Standard or Wide. Keep Standard unless you have a reason to change it |
| Adjust the stretch by hand | Moves the targets by up to 20 cents in seven regions. For experienced tuners |
| Measure | Fits the stretch to your strings |
| Clear all key readings | Removes every green and orange mark |

### App

| Setting | Notes |
| --- | --- |
| Counts as in tune within | 1, 2 or 3 cents. The default is 2 |
| Speak readings aloud | Says, for example, "4 flat" or "In tune" once a reading holds steady. Listening pauses while it speaks |
| Theme, text size, language, note names | Note names can be letters, Do Re Mi, or German (H for B) |
| Tuning reminder | Shows a notice in the app once a piano is due |
| Check this device against a reference | Only needed if a trusted tuning fork or tuner disagrees with the app |
| Backup | Saves all pianos to a file, or loads them on another device |

## Troubleshooting

| Problem | Try this |
| --- | --- |
| "Microphone access is blocked" | Allow the microphone for the page in your browser settings. On a Mac, also check System Settings > Privacy & Security > Microphone |
| "Browsers only allow the microphone on secure pages" | Use the launcher on the computer, or an `https://` address on a phone |
| "Another app is using the microphone" | Close calls and recording apps |
| Wrong key name | Mute the other strings, move the device closer, or lock the key yourself |
| Reading wanders | Mute the other strings. If one string wavers on its own, it has a "false beat" that no tuner can remove |
| No reading | Play more firmly, move closer, and stop any reference pitch that is playing |
| Every key reads slightly high | Check that **Pitch raise** is finished, and that concert pitch is right |
| The page will not open | Start the launcher again and keep its Terminal window open |
| Marks disappeared | They are stored in the browser. Private windows and clearing website data remove them, so save a backup file |
