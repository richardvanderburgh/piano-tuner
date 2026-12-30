# Piano Tuner

A piano tuning app that runs in a web browser on a computer or phone. It listens through the microphone, recognises which of the 88 keys you played, and shows how far the string is from its target pitch.

**Status:** the pitch reading has been tested on simulated notes only. It has not yet been checked with a real piano or microphone. The reference pitch and the demo use recordings of a real piano.

## What it does

- Reads any key, with an octave stretch fitted to your piano
- Leads you through all 88 keys in order and says what to mute
- Shows the beating between the strings of one key
- Raises a flat piano in a rough first pass
- Keeps several pianos, each with a before-and-after report and a history
- Offers four historical temperaments, spoken readings, a light theme and larger text
- Plays the target pitch from recordings of a Steinway grand, shifted to that target
- Shows a 3D concert grand, salon grand, baby grand, studio upright, console or spinet. Drag to turn it. The key being tuned dips
- Finds a named piano and builds a 3D model from its published size. Google opens the same search
- Works in English, Spanish, French and German. The translations have not been checked by native speakers

## Start it on a Mac

1. Double-click `Start Piano Tuner.command`.
2. Your browser opens `http://localhost:8088/`.
3. Click **Start listening** and allow the microphone.

Keep the Terminal window open while you use the app. The launcher needs `python3`.

## Use it on a phone

Phone browsers only allow the microphone on `https://` pages. Open https://richardvanderburgh.github.io/piano-tuner/ on the phone, allow the microphone, and add it to the home screen. After the first visit it also works offline. The code is public at https://github.com/richardvanderburgh/piano-tuner

## Documentation

| Document | What it covers |
| --- | --- |
| [User guide](docs/user-guide.md) | Tuning a piano with the app, tools, settings, troubleshooting |
| [How it works](docs/how-it-works.md) | Pitch detection, octave stretch, code layout |
| [Simulation and accuracy](docs/simulation-and-accuracy.md) | Demo mode, tests, results, and what they do not prove |
| [Roadmap](docs/roadmap.md) | What is built and what is left |

## Privacy

Sound is analysed on the device and kept only in memory for a few seconds. The app never sends it anywhere. Sound is saved only if you turn on **Record test notes**, which puts short files in your downloads folder.

Settings, readings and history are stored in the browser on that device. Use **Save backup file** in Settings to keep a copy.
