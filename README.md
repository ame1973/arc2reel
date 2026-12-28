# ArcToReel

**English** · [繁體中文](README.zh-TW.md)

Turn a JSON itinerary into a vertical 3D travel recap on your computer. ArcToReel draws flights, follows train and car routes, and counts visits and kilometres. It uses local maps, flags and fonts. No map API key is needed.

The output is a **1080 × 1920 MP4 at 30 fps** (H.264, `yuv420p`) with a silent stereo AAC track. The video template uses Traditional Chinese and English labels. The [nine-second demo](examples/demo.json) goes from Taipei to Busan, Daejeon and Seoul, then back to Taipei. Its ground routes are illustrative, not navigation data.

## Try the demo

Use **Node.js 24 or newer** and npm. From the directory containing `package.json`, run:

```sh
npm ci
npm run check
```

Expect **1 trip, 3 places, 4 legs and 270 frames**. This checks the itinerary and local assets without opening a browser or encoding video.

For previews and rendering, Remotion may download Chrome Headless Shell on first use. Linux also needs the [Chromium system libraries](https://www.remotion.dev/docs/miscellaneous/linux-dependencies). To render and verify, put `ffmpeg` and `ffprobe` on your `PATH`. Use an FFmpeg build with `libx264`, AAC, `lavfi` and `blackframe` support.

```sh
npm run preview
npm run render
npm run verify
```

| Command | What to look for |
| --- | --- |
| `preview` | Inspect `out/demo/frame-*.png` for clipped labels, camera framing and vehicle direction before rendering. |
| `render` | Open `out/demo/demo.mp4`. The `credits` text goes into the MP4 comment and `out/demo/credits.txt`. |
| `verify` | Checks codecs, dimensions, frame rate, frame count, duration, silent audio and near-black frames. It does not check layout or route accuracy. |

## Make your own recap

1. Create a `private/` directory. Copy [round-trip.json](examples/round-trip.json) to `private/mytrip.json` for two flights, or start from [demo.json](examples/demo.json) for mixed transport.
2. Edit `cities`, `home`, `overview` and `trips`. Use **[longitude, latitude]** in degrees. Each trip starts at home and must end there. Update `credits` for your sources.
3. Run the commands below. Keep the `--` so npm passes the arguments to the script.

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

Frame numbers start at 0. Omit them to sample the intro, the first leg of each transport type, the first arrival and the last frame. To verify a moved file, use `npm run verify -- private/mytrip.json path/to/movie.mp4`.

**Use a unique filename** such as `mytrip.json` without spaces. Output goes to `out/mytrip/` regardless of the input directory. Reusing a name overwrites matching files; old previews may remain. Run only one preview or render at a time.

## Guides

- [Itinerary reference](docs/itinerary.md) — fields, map layers, route geometry, timing and distance calculations.
- [Troubleshooting](docs/troubleshooting.md) — input errors, browser setup, rendering and verification.
- [Contributing](CONTRIBUTING.md) — source layout, coding conventions and `npm run validate`.

The layout works best with short titles and regional trips. Preview long labels, intercontinental flights and routes near the poles carefully. The project does not geocode names, plan routes or download satellite imagery.

## Before sharing

Keep personal routes, coordinates and unpublished images in `private/`. Check the video and its metadata before sharing, and include the relevant credits from `credits.txt` in your post.

The original code and examples are [MIT licensed](LICENSE). Maps, fonts, flags and dependencies have their own terms. Read the [notices](NOTICE.md), particularly the separate **Remotion license**, before use or distribution.
