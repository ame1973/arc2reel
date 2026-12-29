<p align="center"><img src="assets/logo.svg" width="86" height="86" alt="ArcToReel globe and orbit"></p>
<h1 align="center">ArcToReel</h1>
<p align="center">Turn your itinerary into an animated 3D globe video, rendered on your computer.</p>

<p align="center">
  <a href="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml"><img src="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-24%2B-08796b" alt="Node.js 24 or newer"></a>
  <a href="https://ffmpeg.org/"><img src="https://img.shields.io/badge/FFmpeg-H.264-08172d" alt="FFmpeg with H.264"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-08796b" alt="MIT licensed code"></a>
</p>

**English** · [繁體中文](README.zh-TW.md) · [Quick start](#quick-start) · [Studio](docs/studio.md) · [Gallery](docs/gallery.md) · [Releases](https://github.com/ame1973/arc2reel/releases)

## Preview

![Frames from the five-trip example](docs/world-preview.jpg)

<p align="center">
  <img src="docs/world-preview.webp" width="324" alt="Animated 3D globe preview">
</p>

[Watch MP4](docs/world-preview.mp4) · [Itinerary JSON](examples/world.json)

[Earth imagery: NASA Earth Observatory](NOTICE.md). Contains modified Copernicus Sentinel data 2025.

## Quick start

Extract a [release ZIP](https://github.com/ame1973/arc2reel/releases) or clone the repository. The ZIP contains source code, not an installer. Install **Node.js 24+**, npm, **FFmpeg** and **ffprobe**, then run these commands in the folder containing `package.json`:

```sh
npm ci
npm run studio
```

Keep the terminal open and visit [Studio](http://127.0.0.1:4173/) on the same computer. Choose **Load example → Two flights**, then **Preview video** to check the seven-second trip. Select **Render video** to export the full MP4.

The bundled maps need no API key. Editing and rendering run locally. Studio asks before [online lookups](docs/itinerary.md#optional-online-lookup) or [satellite downloads](docs/itinerary.md#sentinel-2-imagery).

## Guides

- [Studio guide](docs/studio.md): edit the map and timeline, preview a leg and recover drafts.
- [Film gallery](docs/gallery.md): compare six globe themes, camera movement and travel recaps.
- [Command line](docs/cli.md) · [Itinerary JSON](docs/itinerary.md) · [Troubleshooting](docs/troubleshooting.md) · [Contributing](CONTRIBUTING.md)

Original code and examples use the [MIT license](LICENSE). Before sharing, check the credits and [third-party notices](NOTICE.md), including the separate Remotion license.
