# Command line

[Home](../README.md) · **English** · [繁體中文](cli.zh-TW.md) · [Itinerary reference](itinerary.md) · [Troubleshooting](troubleshooting.md)

Follow the [quick start](../README.md#quick-start) to install the tools and packages. Run commands from the project folder containing `package.json`. You do not need to start Studio. If exporting from Studio, use **Save JSON** for a complete itinerary, not **Save draft**.

The first render may download Chrome Headless Shell. On Linux, install the [Chromium system libraries](https://www.remotion.dev/docs/miscellaneous/linux-dependencies). Make sure `ffmpeg` and `ffprobe` are on your `PATH` and [check encoder and filter support](troubleshooting.md#encoding-and-verification).

## Render an example

Pass the same itinerary to both commands. The CLI keeps rendering and verification separate:

```sh
npm run render -- examples/world.json
npm run verify -- examples/world.json
```

Omit the filename to use the default itinerary:

```sh
npm run check
npm run preview
npm run render
npm run verify
```

| Command | Result |
| --- | --- |
| `check` | Checks JSON and assets without rendering. Expect **2 trips, 7 places, 9 legs, 600 frames**. |
| `preview` | Unlike Studio’s video preview, the CLI extracts PNGs in `out/demo/frame-*.png`. |
| `render` | Writes `out/demo/demo.mp4` and `credits.txt`. The MP4 comment includes the credits. |
| `verify` | Checks codecs, dimensions, frame rate, frame count, duration, silent audio and near-black frames. Check layout and route accuracy yourself. |

For Traditional Chinese, pass the localized itinerary:

```sh
npm run preview -- examples/demo.zh-TW.json 30 85 145 420 599
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
```

## Your own itinerary

Copy [two flights](../examples/round-trip.json) or the [multilingual demo](../examples/demo.json) to `private/mytrip.json`. Edit `places`, `overview` and `trips`. Coordinates are **[longitude, latitude]**. Set `from` on each trip; returning is optional. Update `credits` for your sources.

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

Frame numbers start at 0. Omit them for representative stills. To verify a moved movie, use `npm run verify -- private/mytrip.json path/to/movie.mp4`. Choose a unique filename without spaces: output goes to `out/mytrip/` regardless of the input directory. Reusing a name overwrites matching files.

For custom or Sentinel-2 imagery, check the [map locations](itinerary.md#maps). Review the metadata and include the relevant attribution from `credits.txt` when sharing.
