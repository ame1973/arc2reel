# Itinerary reference

[Home](../README.md) · **English** · [繁體中文](itinerary.zh-TW.md)

Start with [two flights](../examples/round-trip.json) or the full [English](../examples/demo.json) or [Traditional Chinese](../examples/demo.zh-TW.json) demo. Save UTF-8 JSON without comments or trailing commas. Run `npm run check -- private/mytrip.json` after editing. Error paths such as `trips[0].legs[2]` mean the third leg of the first trip.

## Places and regions

A **place** is a route endpoint. Use a stable ID as the key in `places`, for example `"station": {"name":"Central Station","flag":"fr","coordinates":[2.35,48.86]}`. A building, attraction, port or town works equally well. Renaming a place does not change its ID. Use the ID, not the display name, in `trip.from` and `leg.to`.

- Coordinates are **[longitude, latitude]** in degrees, within [−180, 180] and [−90, 90]. An optional `pin` overrides the animated endpoint for all adjacent legs, including flights. Distance still uses `coordinates`.
- Choose a country or region by name and flag in Studio. In JSON, use the corresponding two-letter lowercase code for `flag`, such as `fr` for France.
- A **region** groups trips for the counter. The first arrival counts the trip once under its destination’s flag. For a cross-border trip, `trip.region` may specify another visited flag, excluding that trip’s starting point. The overlay fits up to five distinct regions. With four or five, it shows flags and two-letter codes instead of full names. No separate region list is needed.

## Trips and legs

`trips` is a nonempty array in playback order. Each trip has `title`, `dates` (prefer `MM.DD – MM.DD`), `color` (e.g. `#51eac8`) and at least one entry in `legs`. Set each trip’s `from` to its own departure place ID. There is no automatic transfer between trips. Later legs start at the previous destination. To return, add the departure ID as the last `to`. Consecutive stops must be different.

| Leg field | Meaning |
| --- | --- |
| `to`, `mode` | Destination ID and one of `flight`, `train`, `car`, `ferry`, `bicycle`. |
| `moveSeconds`, `holdSeconds` | Required travel and stay times, at least 0.1 and 0 seconds respectively. |
| `title`, `note` | Optional title override and short annotation. |
| `arc` | Nonnegative flight arc height factor, default `0.15`. Flights follow a local great-circle path. |
| `line` | Required for all other modes. GeoJSON `LineString` geometry, not a Feature. Use at least two distinct points in travel order; endpoints must be less than 20 m from the matching `pin` or `coordinates`. |
| `layer` | Optional key in `maps.layers` for a closer view. |
| `shareCamera` | Set to `true` to keep the previous leg and this leg in the same fixed shot. Omit or set to `false` to start a new shot. The first leg of a trip cannot link backwards. |

**Drive → ferry → drive** uses three independently timed legs. Add both ports, then check **Share camera with previous leg** on the ferry and the final drive only. Studio fits the entire route, including bends, into one view. Uncheck a link to split the group. The following simplified example replaces the three legs between Nagasaki and Kumamoto in either demo; the straight lines are not for navigation.

```json
[
  {
    "to": "ShimabaraPort", "mode": "car", "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[129.8737, 32.7503], [130.375, 32.744]] }
  },
  {
    "to": "KumamotoPort", "mode": "ferry", "shareCamera": true,
    "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[130.375, 32.744], [130.586, 32.761]] }
  },
  {
    "to": "Kumamoto", "mode": "car", "shareCamera": true,
    "moveSeconds": 0.7, "holdSeconds": 0.5,
    "line": { "type": "LineString", "coordinates": [[130.586, 32.761], [130.7079, 32.8031]] }
  }
]
```

## Optional online lookup

Studio prompts before each lookup. **Find coordinates** sends a place name and language to [Nominatim](https://operations.osmfoundation.org/policies/nominatim/). Choose a matching address before applying its coordinates and flag. For a custom service set `NOMINATIM_URL` to the search endpoint before starting Studio. Do not submit private addresses.

In a leg’s **Details → Calculate route**, [BRouter](https://brouter.de/) receives the two endpoints for driving, cycling or rail. For ferries, [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) searches near departure and Studio checks the arrival locally. Only single mapped ferry ways with both terminals within 3 km of the chosen endpoints are supported. This is not a timetable or navigation service.

A successful calculation replaces the current line. Failure keeps it. Check the result, edit the coordinate array manually or choose **Use straight line** for an offline illustration. Applying lookup results adds OpenStreetMap attribution to `credits`. See [notices](../NOTICE.md).

## Film settings and timing

| Field | Meaning |
| --- | --- |
| `language` | One of `en` (default), `zh-TW`, `zh-CN`, `ja`, `es`, `fr`. Localizes captions, counters and the MP4 title. |
| `year`, `overview` | Positive year and intro/outro centre coordinates. The default closing caption uses the following year. |
| `intro`, `outro` | At least 1.0 and 1.3 seconds respectively. |
| `fps`, `aspectRatio` | 30 (default) or 60; `9:16` (1080×1920, default), `4:5` (1080×1350), `1:1` (1080×1080), `16:9` (1920×1080). |
| `openingTitle`, `closingTitle` | Optional custom titles, either plain text or a translation object. |
| `detailedRecap` | Set to `true` for distance and leg count per mode, Earth laps, longest trip, repeated destination and destination flags. Home arrivals count toward mileage but not visits. Distances use the same endpoint estimates as the main counter. |
| `theme` | Globe and overlay preset: `natural` (default), `midnight`, `minimal`, `vintage`, `atlas` or `pastel`. Night lights are illustrative. Applied satellite overlays retain their original imagery. |
| `camera` | Film default or leg override: `{"mode":"auto"}`. Also accepts `follow`, `fixed`, `cinematic`, `panorama` (retain visible previous routes) and `custom` with `center` [longitude, latitude], `zoom` 1–100000 and `tilt` 0–65°. Shared shots always use fixed framing. |
| `showPreviousRoute` | `false` (default) hides completed legs, `true` shows just the previous leg in the trip, and `"group"` keeps all completed paths within the current camera group. Both overview shots always show all routes. |
| `maps`, `credits` | Local map definitions and nonempty source attribution. |

### Titles and camera examples

Open either file with **Import JSON** in Studio or pass it to the CLI. Both use only the bundled maps and include English and Traditional Chinese labels.

- [Night flight](../examples/cinematic.json) sets `"theme": "midnight"` and `"camera": {"mode": "cinematic"}` for the film. The return leg overrides this with `"camera": {"mode": "fixed"}`. A shared shot always fits the whole group, regardless of leg and film settings.
- [Two trips to Korea](../examples/recap.json) sets both titles in two languages and enables `detailedRecap`. Busan appears twice but counts as one place. The flights home to Taipei count toward the flight and distance totals, not destination visits. The rail line is illustrative.

Omit `openingTitle` or `closingTitle` to generate that title automatically. For example, [five trips](../examples/world.json) opens with “My 2026 travels” and ends with “See you in 2027” in English. Clear the field in Studio to restore the default. In JSON, remove the key rather than setting an empty string.

Opening and closing titles, place `name`, trip and leg `title`, and leg `note` accept a shared string or translations such as `{"en":"Spring","zh-TW":"春日","ja":"春"}`. Include `en` as fallback. Studio edits the selected translation when present as an object. Custom text is not machine-translated. Install local fallback fonts such as Noto Sans CJK SC or JP if glyphs are missing.

### Duration and distance

Use numeric seconds in 0.1 s increments. **Total = intro + all movements + all stays + outro.** In [round-trip.json](../examples/round-trip.json), 2 + 2 × (1 + 0.5) + 2 = 7 s, or 210 frames at 30 fps. There is no fixed total. Studio previews use 20 fps and 40% of each pixel dimension, keeping all movement and stay times unchanged.

**Distance and place counts:** The film adds the great-circle distances between consecutive stops, not the length of the roads or tracks. Detours only affect the total if you add intermediate stops. Each destination ID counts once. Returning to a trip’s starting point does not count, but the same place can count as a destination on another trip.

## Sentinel-2 imagery

The renderer styles the base map first, then adds the true-colour imagery assigned to each leg. Changing themes does not remove a `layer`. Downloading an image without applying it leaves the base map in place.

Studio uses the [Copernicus Data Space Sentinel Hub Process API](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process/Examples/S2L2A.html). This is an optional true-colour PNG crop made from L2A bands B04, B03 and B02, not a raw multispectral product.

In **Sentinel-2**, select an itinerary area and choose **Check coverage**. Preview and apply local images without credentials or quota. The edges need not match: an image must cover the full route including detours, or the selected 20 km endpoint square. Studio prioritizes your year and cloud limit but also lets you choose other imagery. Applying keeps the original geographic bounds and year credit.

For new imagery:

1. [Create a Copernicus OAuth client](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html). Put the following in `.env.sentinel` at the project root, replacing the placeholders, or set these environment variables. Restart Studio. Never put credentials in an itinerary or share this file.

```dotenv
CDSE_CLIENT_ID=your-client-id
CDSE_CLIENT_SECRET=your-client-secret
```

2. Open **Itinerary → Details → Get Sentinel-2 imagery**. Select the whole leg or a 20 km square around either endpoint, a year and a maximum cloud percentage. Review the geographic bounds, dimensions and estimated scale. Each uncached download requires confirmation and uses your account quota. Copernicus receives a bounding box and image settings, not your place names or route vertices.
3. After confirming, you can close the dialog, keep editing or reload the page. Keep the Studio server running. **Sentinel-2** shows queued requests, progress and errors. If the service does not report a total size, Studio shows the current phase and bytes received.
4. Review the result and choose **Save PNG** or **Apply to leg**. Applying sets `maps.layers`, the leg’s `layer` and source credits. Use **Satellite layer → Remove layer** to revert to the base map. Check coverage after changing a route.

For a fixed shot, select **Group imagery → Camera group**. Studio includes all legs in one crop and asks for confirmation before downloading. **Apply to group** assigns the same layer to every leg, avoiding a change of imagery during transfers. **Remove group imagery** clears it from those legs without deleting the PNG. Changing the scope to **Whole leg** edits only the selected leg.

At 10 m per pixel, a 20 km square is about 2000 × 2000 pixels. Larger crops are downsampled to fit 2500 × 2500. For very long or date-line crossings choose an endpoint or split the leg. The least-cloudy mosaic uses scene-level estimates; clouds and missing data can remain. Try a different year or higher cloud limit if no data is returned.

**Managing the library:** **Download again** spends quota and replaces the shared PNG for all itineraries only after verification. Removing a layer leaves the local image intact. Remove references in the current itinerary before choosing **Delete**. Other saved itineraries referencing that image will need the file restored.

Studio and the CLI resolve `sentinel-2/<hash>.png` in `private/sentinel-2/`, even when a sibling `maps/` exists. When moving machines, copy the PNG and its matching `.json` metadata file. The itinerary JSON does not embed images. For older PNGs without metadata, import the original itinerary and open **Sentinel-2** so Studio can try to recover the download settings locally. You can still preview and delete unidentified images. Keep the [source credits](../NOTICE.md).

## Maps

All examples work with the bundled maps. If you add your own images, use the folder for your workflow:

- **Studio:** Put custom maps in `assets/`. Importing JSON does not import images from the same folder as the JSON file.
- **Command line:** By default, maps come from `assets/`. If a `maps/` folder exists beside your JSON file, the command reads maps from that folder instead. For `private/mytrip.json`, copy all referenced maps into `private/maps/`, including `earth.jpg` and `korea.jpg` if you still use them.
- **Sentinel-2:** Both workflows read images downloaded by Studio from `private/sentinel-2/`.

Use north-up equirectangular imagery. Reproject Web Mercator or UTM sources first. Use relative paths with ASCII letters, digits, `_` and `-` in each component and lowercase `.jpg`, `.png` or `.webp` extensions.

- `base`: worldwide 2:1 image, at most 16384 × 8192.
- `detail`: one object with `file` and `bounds` in **[west, south, east, north]** order. West must be less than east, south less than north. Do not cross the antimeridian.
- `layers`: optional named arrays of one to three `detail`-style objects, ordered coarse to fine. Transparent edges are supported. Regional and close-up images may be at most 8192 pixels on their longest side.

Example `maps` value for a leg with `"layer": "seoul"` (you must supply `seoul.png` at the stated bounds):

```json
{
  "base": "earth.jpg",
  "detail": { "file": "korea.jpg", "bounds": [124, 32, 132, 41] },
  "layers": {
    "seoul": [{ "file": "seoul.png", "bounds": [126.7, 37.4, 127.3, 37.8] }]
  }
}
```
