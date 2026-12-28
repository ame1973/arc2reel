# Itinerary reference

[Home](../README.md) · **English** · [繁體中文](itinerary.zh-TW.md)

Start with [two flights](../examples/round-trip.json) or the full [English](../examples/demo.json) or [Traditional Chinese](../examples/demo.zh-TW.json) demo. Save UTF-8 JSON without comments or trailing commas. Run `npm run check -- private/mytrip.json` after editing. Error paths such as `trips[0].legs[2]` mean the third leg of the first trip.

## Display language

Set the optional top-level `language` to `"en"` for English labels and city `en` names, or `"zh-TW"` for Traditional Chinese labels and city keys. Localized layouts show transport and leg distance under the route. Supply your own translated titles, notes, region names and credits. Omit `language` to keep the original bilingual layout, as in the two-flight example.

## Required fields

| Key | Value |
| --- | --- |
| `year` | Positive integer shown on the cover. The closing caption uses the next year. |
| `home` | Exact key in `cities`. Each trip starts here implicitly. |
| `overview` | Camera centre for the intro and outro. Choose a point near the middle of all destinations. |
| `seconds`, `intro`, `outro` | Total duration including the intro and outro, and their individual durations, in seconds. See timing below. |
| `cities` | Object keyed by the display name, usually in Traditional Chinese. Each entry needs `en`, `flag` and `coordinates`. Optional `pin` moves the route endpoint to a station or airport. |
| `regions` | One to three flag codes mapped to short display names, for example `{"kr":"韓國"}`. The region counter increments on the first arrival of each trip. |
| `trips` | Nonempty array in playback order. Dates do not sort trips. |
| `maps` | A global `base`, regional `detail` and optional `layers`. |
| `credits` | Nonempty attribution text. Keep credits for any bundled assets you use and add your own sources. |

Coordinates are always **[longitude, latitude]**, in degrees, from −180 to 180 and −90 to 90 respectively. City and region flags are two lowercase letters with an SVG in `node_modules/flag-icons/flags/4x3/`. A home flag does not have to appear in `regions`.

## Trips and legs

Each trip needs a short `title`, `dates` (use `MM.DD – MM.DD` with spaces so the cover can extract the first and last dates), a `region` key, a `color` such as `#51eac8`, and at least two `legs`. Optional `hold` sets the default arrival pause in frames.

A leg starts at the previous stop. Set `to` to a different city key and `mode` to `flight`, `train` or `car`. Only the final leg may return to `home`, and it must do so. Split multiple returns into separate trips.

| Leg field | Meaning |
| --- | --- |
| `title`, `note` | Optional title override and short annotation. |
| `frames` | Movement duration in frames; omit for automatic allocation. |
| `hold` | Pause after arrival, overriding the trip setting. Defaults to 15 frames if neither is set. |
| `cameraFrames` | Adjusts the camera handoff without adding frames. Defaults to the movement duration. |
| `arc` | Nonnegative flight arc height factor, default `0.15`. Flights need no `line`. |
| `line` | Required for train and car. A GeoJSON `LineString` geometry, not a Feature. |
| `ferry` | Car only. Two increasing, zero-based vertex indices for boarding and leaving the ferry. |
| `layer` | Optional key in `maps.layers` for a closer view. |

The second trip in both demos switches from car to ferry between vertices 10 and 11, then back to car. For a smaller **illustrative** example, replace the Daejeon → Seoul leg in the [Chinese demo](../examples/demo.zh-TW.json) with the following geometry. Use `"to": "Seoul"` for the English demo. Supply your own licensed route data for a real crossing.

```json
{
  "to": "首爾",
  "mode": "car",
  "line": {
    "type": "LineString",
    "coordinates": [
      [127.3845, 36.3504],
      [127.35, 36.62],
      [127.11, 37.23],
      [126.978, 37.5665]
    ]
  },
  "ferry": [1, 2]
}
```

Provide at least two vertices in travel order. Each endpoint must be **less than 20 metres** from the corresponding `pin`, or `coordinates` if there is no pin. Changing a pin affects adjacent legs, including flights. The ferry animation uses 30% of movement time for the approach, 50% for the crossing and 20% for the final drive.

## Timing and distance

Seconds round independently to the nearest frame at 30 fps. The maximum is 1,800 frames (60 seconds). Reserve at least 30 intro frames and 38 outro frames. Frame settings must be positive integers.

1. Subtract the intro, outro, every arrival pause and any explicit movement frames from the total.
2. Reserve 10 frames per leg without `frames`. Divide the remaining frames by weights proportional to the square root of each leg's distance, multiplied by 2.2 for ground travel. If all movement times are explicit, the total must match exactly.
3. For [round-trip.json](../examples/round-trip.json), 210 total − 60 intro − 60 outro − 2 × 15 pauses = 60 movement frames. The two equal flights get 30 frames each.

[The planner](../src/plan.mjs) adds great-circle distances between city centres using the Haversine formula and a radius of 6,371.0088 km. It includes the return journey and rounds only for display. Pins and detours change the animation, not the mileage. Places count unique city keys other than home.

## Maps

The bundled `earth.jpg` is 4096 × 2048. `korea.jpg` is a 1920 × 2160 regional crop. They work unchanged for all three example files. For a custom itinerary at `private/mytrip.json`, the presence of **`private/maps/` replaces the entire `assets/` map lookup**. Copy every referenced map there, including any bundled maps you still use. The font and flags stay in their original locations.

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

### Optional: rebuild the global texture

Download the [October global original](../NOTICE.md) as `october.jpg`. This memory-intensive step writes a **new** 16384 × 8192 JPEG in the current directory; it does not change the bundled maps. Move the result into your chosen map directory and reference it as `base`.

```sh
npm run bake -- october.jpg earth.jpg
```

[The baking script](../scripts/bake.cjs) scales brightness and saturation by 0.88, overlays white world-atlas 50m borders at 20% opacity and splits lines at longitude jumps over 180°.
