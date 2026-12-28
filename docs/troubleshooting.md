# Troubleshooting

[Home](../README.md) · **English** · [繁體中文](troubleshooting.zh-TW.md)

Run commands from the repository root. Start with `npm run check` for the demo, then `npm run check -- private/mytrip.json` for your file. If only the latter fails, compare it with the [itinerary reference](itinerary.md).

## Studio

If port 4173 is in use, choose another port (for example, `PORT=4175 npm run studio` in a POSIX shell) and open the address printed in the terminal. Use `127.0.0.1`, not `localhost`. After updating the project, restart the server and reload the page so the editor and rendering API use the same version.

Older itineraries with `cities` or frame budgets are not supported. Start from a current example and transfer your places and legs. For a car journey with a ferry crossing, add the ports as places and use three separate legs.

## Input and assets

| Symptom | What to check |
| --- | --- |
| JSON parse error | Use double quotes and remove trailing commas and comments. Enter seconds as numbers, not strings. |
| `Invalid mode` or `Unknown destination` | Use `flight`, `train`, `car`, `ferry` or `bicycle`. Use a `places` ID for `to`, not the display name. |
| `Line must match station pins` | Check longitude first, line direction and both endpoints. Use the station `pin` if present. Reverse the vertex order for a return journey. |
| `moveSeconds` or `holdSeconds` | Set both for each leg in 0.1 s steps. Travel must be at least 0.1 s. Stays can be zero. |
| Missing map or flag | Check spelling and case. A sibling `maps/` directory disables fallback to `assets/` for all maps. Use an installed two-letter flag code. |
| `Invalid frame selection` (CLI) | Use integers from 0 to the reported frame count minus one. The last demo frame is 599. |
| No matching route | Check that endpoints are near roads, stations or ports. Ferries require a direct sailing. Retry later, enter coordinates or use a straight line. |

## Preview and render

- **Browser download or startup fails:** Check connectivity on first use and install [Linux system dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies) if needed. Try `npm run preview -- examples/demo.json 75` before rendering a full movie.
- **`WebGL lost context`:** Close memory-intensive applications, try the bundled textures and reduce the size or number of custom overlays.
- **`Renderer busy`:** Wait for the other preview or render. Only after confirming no job is running, remove the stale `.work/arctoreel/` directory left by an interrupted run. It may contain a copy of your itinerary.
- **Clipped text or missing destinations:** Shorten labels, adjust `overview` and inspect selected frames again. Check that the map projection and bounds match the image.

## Encoding and verification

Run `ffmpeg -version` and `ffprobe -version` in the same shell. Check `ffmpeg -encoders` for `libx264` and `aac`, `ffmpeg -filters` for `anullsrc` and `blackframe`, and `ffmpeg -devices` for `lavfi`.

Run `verify` after a successful `render`, with the same JSON file, before editing or uploading the video. If verification fails, check that you selected the right MP4 and did not reuse the same input basename for another trip. A silent audio track is intentional. If a black frame is reported, use `preview` to inspect the affected scene and check the map assets.

For a bug report, include versions, the failing command and a minimal fictional itinerary. Remove private paths, coordinates and identifying details first. See [Contributing](../CONTRIBUTING.md).
