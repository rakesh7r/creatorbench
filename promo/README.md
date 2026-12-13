# CreatorBench promo

## Side A

[Watch the 28-second film](CreatorBench-Side-A.mp4) or [open its cover](CreatorBench-Side-A.png).

One track. One tab. A fictional artist launches a mixtape with five CreatorBench tools. The cassette and record are animated 3D models. The palette, background mask, waveform and phone rendering use code from the application. The film stages the controls and thumbnail composition for clarity. Its phone shader preserves the music player’s original colors and clips the display to the frame.

The new artwork and [ImageGen prompts](side-a/ARTWORK.md) are in the side-a folder. Edit reel.js for the sequence, objects.js for the 3D props and groove.py for the score and spectral data.

### Suggested X post

One track. One tab. Watch a mixtape turn into a thumbnail, a color palette and a video that moves to the beat.

CreatorBench has 47 free tools. Your files stay on your device.

https://creatorbench.cc

## Original travel cut

The 37-second landscape film and matching cover are ready to post. The opening uses an animated transcript and waveform. The caption styles, comparison slider, interactive tour, 3D phone and mesh gradients use CreatorBench’s rendering code. The surrounding controls are simplified for the film. Roam is a fictional trail guide made for this demo.

The phone shot uses a film-only shader adjustment to clip the corners of its screen. The score and click sounds are synthesized locally. No footage or audio from the reference is included.

## Render

Run these commands from this directory with Node 24, Google Chrome, Python 3.12 and FFmpeg with libx264 installed.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install numpy==2.5.5 scipy==1.18.1
PYTHON=.venv/bin/python npm run side-a
```

The renderer writes CreatorBench-Side-A.mp4 and CreatorBench-Side-A.png here. Use `PYTHON=.venv/bin/python npm run render` to reproduce the original travel cut. It runs Chrome offline and reads the logo, sample photographs and tool implementations from the parent project. The tool count follows the active catalog. The landing address is creatorbench.cc.

To check individual frames, pass timestamps in seconds to the renderer. The frames go in the ignored .work directory.

```sh
PYTHON=.venv/bin/python npm run side-a -- 3.5 9 13 20 24.97 27
```

## Edit the travel cut

- Change artwork, timing and copy in film.js.
- Adjust the score, tempo and click cues in score.py.
- Adjust frame rate and encoding in render.mjs. Keep the audio and video durations in sync.

## Suggested X post for the travel cut

Cut the “um” from a video by deleting it from the transcript. Add animated captions. Turn screenshots into a clickable tour or a 3D product video.

CreatorBench gives you 47 free tools that run in your browser. Your files stay on your device.

https://creatorbench.cc
