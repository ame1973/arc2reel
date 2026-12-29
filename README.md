<p align="center"><img src="assets/logo.svg" width="86" height="86" alt="ArcToReel globe and orbit"></p>
<h1 align="center">ArcToReel</h1>
<p align="center">Turn your itinerary into an animated 3D globe video, rendered on your computer.</p>

<p align="center">
  <a href="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml"><img src="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-24%2B-08796b" alt="Node.js 24 or newer"></a>
  <a href="https://ffmpeg.org/"><img src="https://img.shields.io/badge/FFmpeg-H.264-08172d" alt="FFmpeg with H.264"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-08796b" alt="MIT licensed code"></a>
</p>

**English** · [繁體中文](README.zh-TW.md) · [Studio](#quick-start) · [Command line](#command-line) · [Itinerary reference](docs/itinerary.md) · [Releases](https://github.com/ame1973/arc2reel/releases)

## Preview

![Screenshots](docs/world-preview.jpg)

<p align="center">
  <img src="docs/world-preview.webp" width="324" alt="Animated 3D globe preview">
</p>

[Watch MP4](docs/world-preview.mp4) · [Itinerary JSON](examples/world.json)

[Earth imagery: NASA Earth Observatory](NOTICE.md). Contains modified Copernicus Sentinel data 2025.

## Quick start

Download and extract a [release ZIP](https://github.com/ame1973/arc2reel/releases) or clone the repository. Install **Node.js 24+**, npm, **FFmpeg** and **ffprobe**. The ZIP includes source, examples, local maps and fonts, not an installer. Run these commands in the folder containing `package.json`:

```sh
npm ci
npm run studio
```

Open [ArcToReel Studio](http://127.0.0.1:4173/) on the same computer. Choose **Load example** or **Import JSON**.

The interface menu switches between English and Traditional Chinese and is remembered in this browser. The separate film language menu sets the language for both preview and export: English, Traditional Chinese, Simplified Chinese, Japanese, Spanish or French. Custom text is not automatically translated.

![Studio itinerary editor and video preview](docs/studio.png)

| Step | What to do |
| --- | --- |
| **1. Places** | Add a station, landmark, building or town. Choose a flag by country name and set coordinates. Removing a place lets you replace or remove affected stops. |
| **2. Itinerary** | Choose a starting point for each trip, then add, insert or remove stops. Choose **flight, train, car, ferry or bicycle** per leg. Travel and stay times use 0.1-second steps. A stay can be zero. |
| **3. Film settings** | Set the intro, outro, map centre and which completed routes stay visible. Choose **30 or 60 fps** and **9:16, 4:5, 1:1 or 16:9**. |

**Keep one camera across stops.** Check **Share camera with previous leg** on each subsequent leg. Select **Completed routes → All completed legs in this camera group** to keep the trail visible. Use **Group imagery** to apply one satellite image to the group.

The total is the intro, travel, stays and outro added together. To travel by **car → ferry → car**, add both ports as places and create three legs. Each has its own route and timing. A *place* is a stop; a *region* groups trips for the counter. The first destination’s flag sets the region unless you choose another one on a cross-border trip.

**Timeline** in Itinerary: select a trip and leg, then preview its midpoint or edit travel and stay times. Drag the right edge to retime, or fit travel to a total duration. Titles and stays keep their lengths. Drag Move onto another trip to reorder.

**Map** shares the selected leg with the timeline. Browse to pan, zoom with the wheel or select a route without moving pins. Choose Move pins to drag pins or bends, or select a tool to add a place, insert a stop or bend a ground route. Framing shows an approximate white guide and gold imagery bounds. Camera preview renders the actual midpoint.

### Preview and export

- **Still frame**: scrub to a time, then preview or enable Auto to refresh after edits. Frames render locally without locking the editor.
- **Preview video** renders the selected leg, trip or full film at **20 fps** and 40% of the output width and height. Play or scrub through the MP4 to check timing and labels. The English and Traditional Chinese demos include a sample video. After editing the itinerary, select **Preview video** to see your changes. If you only change the export frame rate, you can reuse the same preview.
- **Render video** creates and verifies one full-resolution MP4. The default is 1080 × 1920 at 30 fps, H.264 `yuv420p` with silent stereo AAC. Download the movie and credits or find them in `out/studio-<job>-<language>/`.
- **Save JSON** for a portable copy. Studio keeps up to five drafts (including coordinates) in this browser. Restore or clear them from Recent drafts. Undo and redo use Ctrl+Z and Ctrl+Y. Incomplete drafts can be downloaded and reopened in Studio. Keep the terminal open and run only one preview or render at a time.

Remotion may download Chrome Headless Shell on first use. Linux needs the [Chromium system libraries](https://www.remotion.dev/docs/miscellaneous/linux-dependencies). Ensure `ffmpeg` and `ffprobe` are on your `PATH` and FFmpeg supports `libx264`, AAC, `lavfi` and `blackframe`.

### Local editing and optional lookups

The bundled maps need no API key. Open the **Sentinel-2** tab to find, preview and apply local imagery covering your route. For new imagery, [connect Copernicus](docs/itinerary.md#sentinel-2-imagery) and confirm a background download. Small true-colour crops can reach about 10 m per pixel.

Studio listens only on loopback, accepts JSON up to 2 MiB and uses maps in `assets/`. Do not expose it to the network. Enter coordinates manually and use a straight line or your own route to keep trip data local.

**Each online lookup requires confirmation.** **Find coordinates** sends the place name and language to Nominatim; choose an address from the results. **Details → Calculate route** uses BRouter for road, rail or cycling endpoints, or Overpass near the departure port for a direct ferry. Flights are calculated locally. No whole itinerary is sent to these services. Avoid private addresses and review [coverage and attribution](docs/itinerary.md#optional-online-lookup). Routes are illustrative, not for navigation.

## Command line

After `npm ci`, pass an itinerary file to render and verify it:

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

### Your own itinerary

Copy [two flights](examples/round-trip.json) or the [multilingual demo](examples/demo.json) to `private/mytrip.json`. Edit `places`, `overview` and `trips`. Coordinates are **[longitude, latitude]**. Set `from` on each trip; returning is optional. Update `credits` for your sources.

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

Frame numbers start at 0. Omit them for representative stills. To verify a moved movie, use `npm run verify -- private/mytrip.json path/to/movie.mp4`. Choose a unique filename without spaces: output goes to `out/mytrip/` regardless of the input directory. Reusing a name overwrites matching files.

## Guides and licensing

- [Itinerary reference](docs/itinerary.md) — place IDs, translations, route geometry, map layers, timing and distance calculations.
- [Troubleshooting](docs/troubleshooting.md) — input errors, browser setup, rendering and verification.
- [Contributing](CONTRIBUTING.md) — report a bug, suggest a feature or submit a pull request.

Keep personal routes and unpublished images in `private/`. Before sharing, check the film and metadata and include the relevant `credits.txt` attribution. The original code and examples use the [MIT license](LICENSE). Review the [third-party notices](NOTICE.md), especially the separate **Remotion license**.
