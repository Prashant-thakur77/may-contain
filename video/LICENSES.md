# Media used in the film

## Scenario footage (opening)

Pixabay Content License. Used as background scenes in the opening, graded and cropped, shown with the label "Scenario footage". Ledger: `footage/LICENSES.csv` (written by `tools/fetch_footage.py`).

| File | Page | Uploader | Used for |
|---|---|---|---|
| footage/raw/pixabay-66.mp4 | https://pixabay.com/videos/id-66/ | DistillVideos | cookies baking |
| footage/raw/pixabay-205890.mp4 | https://pixabay.com/videos/id-205890/ | AlfLucio | dough sheeter on a conveyor |
| footage/raw/pixabay-99936.mp4 | https://pixabay.com/videos/id-99936/ | myaudiovisual | printer roller |

Downloaded but not used: pixabay-245490, pixabay-250784, pixabay-34594.

## Sound effects

- Interface clicks: the `mechanical` style of the uisfx package (v0.4.0). Its audio files are CC0 1.0 (`LICENSE-AUDIO` in the package).
- Everything else (sort clicks, the jam, risers, hits, chimes) is synthesised by `sfx.py` and `tools/sfx_synth.py`.

## Music

Composed in code by `music.py` (numpy synthesis, no samples).

## Fonts

Instrument Serif, Archivo and Doto, all SIL Open Font License 1.1, loaded locally from `film/public/fonts/`.

## Product footage

App screens are recordings of this repository's own UI (`static/ui`) running in its local harness with demo data, labelled "App screens, demo data". Hartwell Bakehouse and every product, supplier and person in them are fictional.
