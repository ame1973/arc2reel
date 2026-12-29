# Troubleshooting

[Home](../README.md) · **English** · [繁體中文](troubleshooting.zh-TW.md)

Run commands from the repository root. Start with `npm run check` for the demo, then `npm run check -- private/mytrip.json` for your file. If only the latter fails, compare it with the [itinerary reference](itinerary.md).

## Studio

If port 4173 is in use, choose another port (for example, `PORT=4175 npm run studio` in a POSIX shell) and open the address printed in the terminal. Use `127.0.0.1`, not `localhost`. After updating the project, restart the server and reload the page so the editor and rendering API use the same version.

### Editing and drafts

| Question | What to do |
| --- | --- |
| Why are the title fields empty? | The hint shows what the film will use. Change the film language or year to see the default change. Type a replacement or clear the field to restore the default. |
| Why won’t the film fit the target duration? | Reserve the intro, outro, all stays and at least 0.1 s per leg. Only travel time is redistributed. Shorten a stay or increase the target in 0.1 s steps. |
| Where did my drafts go? | Reopen the same browser profile and Studio address, including the port. Check **Recent drafts**. Other devices and browsers need an exported copy. Clearing site data removes local drafts. |
| Why does the CLI reject a draft? | Use **Import JSON** in Studio, finish the missing fields, then **Save JSON**. **Save draft** preserves unfinished work in a Studio-only format. |

### Preview and imagery

| Question | What to check |
| --- | --- |
| Why is the player showing an older film? | Editing does not regenerate a video. Choose the desired range and press **Preview video**. For stills, choose **Still frame → Auto**. Each update still starts a local render, so the image is not instantaneous. |
| Why didn’t the camera change? | A shared camera group stays fixed. For a single leg, check **Details → Camera** and choose **Film default** to use the film-wide setting. |
| Why doesn’t the white rectangle match the movie? | It estimates framing on a flat map. Use **Camera preview** for the actual globe and camera angle at the midpoint. |
| Did changing themes disable Sentinel-2? | No. Applied imagery retains its true colours over the styled base map. Check the leg’s layer and the gold coverage outline in **Map → Framing**. Preview that leg rather than the opening globe. |
| Why is the example video sharper than my render? | The recorded preview uses additional satellite imagery. The public JSON runs with bundled maps and does not include those crops. [Apply a local image or request a new one](itinerary.md#sentinel-2-imagery). |

See the [Studio guide](studio.md) for controls and keyboard shortcuts.

## Input and assets

| Symptom | What to check |
| --- | --- |
| JSON parse error | Use double quotes and remove trailing commas and comments. Enter seconds as numbers, not strings. |
| `Invalid mode` or `Unknown destination` | Use `flight`, `train`, `car`, `ferry` or `bicycle`. Use a `places` ID for `to`, not the display name. |
| `Line must match station pins` | Check longitude first, line direction and both endpoints. Use the station `pin` if present. Reverse the vertex order for a return journey. |
| `moveSeconds` or `holdSeconds` | Set both for each leg in 0.1 s steps. Travel must be at least 0.1 s. Stays can be zero. |
| Missing map after importing JSON | JSON contains filenames, not images. Check the spelling and case of each filename and the [map folder for Studio or the CLI](itinerary.md#maps). |
| Missing Sentinel-2 image | Copy the matching PNG to `private/sentinel-2/`, download the image again in Studio or remove the layer. |
| Missing flag | Choose a country or region in Studio or check the two-letter lowercase `flag` code in your JSON. |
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
