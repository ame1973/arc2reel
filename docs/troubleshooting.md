# Troubleshooting

[Home](../README.md) · **English** · [繁體中文](troubleshooting.zh-TW.md)

Run commands from the repository root. Start with `npm run check` for the demo, then `npm run check -- private/mytrip.json` for your file. If only the latter fails, compare it with the [itinerary reference](itinerary.md).

## Input and assets

| Symptom | What to check |
| --- | --- |
| JSON parse error | Use double quotes and remove trailing commas and comments. Enter seconds as numbers, not strings. |
| `Invalid mode` or `Unknown destination` | Use `flight`, `train` or `car`. Match `to` to a `cities` key, not its `en` value. |
| `Line must match station pins` | Check longitude first, line direction and both endpoints. Use the station `pin` if present. Reverse the vertex order for a return journey and update any ferry indices. |
| `Timeline budget mismatch` | Compare available and reserved frames. Lengthen the video or shorten holds if over budget. If under budget with fixed durations, remove one `frames` setting to absorb the difference. |
| Missing map or flag | Check spelling and case. A sibling `maps/` directory disables fallback to `assets/` for all maps. Use an installed two-letter flag code. |
| `Invalid frame selection` | Use integers from 0 to the reported frame count minus one. The last demo frame is 599. |

## Preview and render

- **Browser download or startup fails:** Check connectivity on first use and install [Linux system dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies) if needed. Try `npm run preview -- examples/demo.json 75` before rendering a full movie.
- **`WebGL lost context`:** Close memory-intensive applications, try the bundled textures and reduce the size or number of custom overlays.
- **`Renderer busy`:** Wait for the other preview or render. Only after confirming no job is running, remove the stale `.work/arctoreel/` directory left by an interrupted run. It may contain a copy of your itinerary.
- **Clipped text or missing destinations:** Shorten labels, adjust `overview` and inspect selected frames again. Check that the map projection and bounds match the image.

## Encoding and verification

Run `ffmpeg -version` and `ffprobe -version` in the same shell. Check `ffmpeg -encoders` for `libx264` and `aac`, `ffmpeg -filters` for `anullsrc` and `blackframe`, and `ffmpeg -devices` for `lavfi`.

Run `verify` after a successful `render`, with the same JSON file, before editing or uploading the video. If verification fails, check that you selected the right MP4 and did not reuse the same input basename for another trip. A silent audio track is intentional. If a black frame is reported, use `preview` to inspect the affected scene and check the map assets.

For a bug report, include versions, the failing command and a minimal fictional itinerary. Remove private paths, coordinates and identifying details first. See [Contributing](../CONTRIBUTING.md).
