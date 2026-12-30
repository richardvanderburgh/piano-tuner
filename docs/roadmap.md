# Roadmap

## Still to do

| Item | What it needs |
| --- | --- |
| Test on real pianos and fix what turns up | Someone with a piano. Follow the [checklist](simulation-and-accuracy.md#checks-to-do-on-a-real-piano) |
| Hosted version for phones | Done once GitHub Pages is serving the app. The microphone needs that `https://` address |
| Check the Spanish, French and German text | A native speaker of each, ideally one who knows piano terms |

Do the real piano test first. It may change how the features below should work.

## Built, tested on simulated notes only

| Feature | Where to find it |
| --- | --- |
| Very flat piano warning | Appears by itself when a key reads unusually sharp |
| More than one piano | Tools |
| Export and import | Settings > Backup |
| Pitch raise | Tools |
| Unison helper | **Match strings** on the main screen |
| Better fit for small pianos | Settings > **Measure: 12 keys** |
| Before and after report | Tools |
| Guided tuning order | Tools |
| Record test notes | Tools |
| Historical temperaments | Settings |
| Custom stretch curve | Settings > **Adjust the stretch by hand** |
| Clock calibration | Settings > **Check this device against a reference** |
| Voice prompts | Settings > **Speak readings aloud** (not yet heard on a real device) |
| History and reminders | Tools |
| Light theme and larger text | Settings |
| Other languages and note names | Settings |

## Known limits

- **Pianos about 90 cents flat:** in simulation, 1 or 2 keys in 264 were still misnamed after the app had been told the piano was flat.
- **Pitch raise amounts are a rule of thumb.** They have not been checked against how real pianos settle.
- **Reminders are calendar files.** The app cannot send a notification while it is closed.
