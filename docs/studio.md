# Studio guide

[Home](../README.md) · **English** · [繁體中文](studio.zh-TW.md) · [Itinerary reference](itinerary.md) · [Troubleshooting](troubleshooting.md)

[Start Studio](../README.md#quick-start) and keep the terminal open. The editor runs on this computer at [127.0.0.1:4173](http://127.0.0.1:4173/). Do not expose it to the network.

## Make your first film

1. Choose **Load example → Two flights** for a seven-second round trip. To try more options, use **Import JSON** with [Night flight](../examples/cinematic.json) or [Two trips to Korea](../examples/recap.json).
2. Set **Interface** to English or Traditional Chinese. **Film language** independently controls previews and exports: English, Traditional Chinese, Simplified Chinese, Japanese, Spanish or French. Studio does not translate your own text.
3. In **Places**, edit a destination or add one. Choose the country or region and enter longitude, then latitude. You can also place a pin on the map.
4. In **Itinerary**, choose the starting point and add stops. Select a mode for each leg: flight, train, car, ferry or bicycle. Add the starting point as the last stop for a round trip.
5. In **Film settings**, choose the format and titles. Use **Preview video** to check the result, **Render video** to export it and **Save JSON** to keep the editable itinerary.

![Studio with the five-trip example and film player](studio.png)

[Earth imagery: NASA Earth Observatory](../NOTICE.md). Contains modified Copernicus Sentinel data 2025.

## Edit timing and trip order

The top strip shows the whole film. Pick a trip to see its legs below. Select a leg or use the arrows to see its start and end times. Selecting a leg does not start a render. **Preview frame** renders its midpoint; **Details** jumps to the corresponding stop.

![Fukuoka to Kumamoto selected above collapsed trips with their titles](images/timeline.png)

- Drag a leg’s right edge to change travel time. Stripes show the stay. Both values use 0.1 s steps. Travel needs at least 0.1 s; a stay can be zero.
- **Fit to duration** distributes travel time across the whole film using distance and transport mode. It leaves the intro, outro and stays unchanged. For example, fitting the seven-second round trip to ten seconds gives each flight 2.5 s.
- **Collapse** the trip cards to compare titles. Drag **Move** onto another trip or use **Up** and **Down**. Trip numbers follow the new order. **Duplicate** copies a trip for editing.

## Edit the map

Select **Map** from the timeline to focus the same leg. The thicker orange path marks the selected route. Choose **All places** for the full itinerary. The map uses bundled imagery; it is not a live 3D preview.

![The selected route from Fukuoka to Kumamoto highlighted in orange](images/map.jpg)

| Tool | Action |
| --- | --- |
| Browse | Drag to pan without moving pins. Select a route to focus it. Use the wheel to zoom around the pointer, or use **+**, **−** and **Fit**. |
| Move pins | Drag a place or a bend on the selected ground route. Check connected legs after moving a shared endpoint. |
| Add place | Click the map, enter a name and choose a flag. Add the new place to a trip separately. |
| Insert stop | Click a route to split it into two legs at a new stop. Review both durations. |
| Add bend | Select a non-flight leg and click its line. Drag the new bend to refine the route. |

**Framing** shows a white estimate for the shot and gold outlines for assigned imagery. **Camera preview** renders the actual midpoint. With the map focused, use `+` / `−` to zoom, `Home` to fit and `Esc` for all places.

**Optional lookups:** Flights are calculated locally. Use your own coordinates and tracks or **Use straight line** to stay offline. **Find coordinates** and **Details → Calculate route** require confirmation before sending a name and language or route coordinates to an external service. Avoid private addresses. See [what each service receives](itinerary.md#optional-online-lookup). Routes are illustrations, not navigation instructions.

## Set the look and camera

Compare [themes and camera examples](gallery.md), then choose a globe theme and a default camera in **Film settings**. Override the camera in a leg’s **Details**. For a fixed shot across a drive, ferry and second drive:

1. Add both ports so the trip has three separate legs.
2. On the ferry and second drive, check **Share camera with previous leg**. The group stays fixed even if the film uses a moving camera.
3. Set **Completed routes → All completed legs in this camera group** to keep the whole trail visible. **Group imagery** applies one image across transfers.

The **Sentinel-2** tab can reuse local imagery without an account. [Set up Copernicus](itinerary.md#sentinel-2-imagery) only if you want to download new imagery. Changing themes does not remove an applied layer.

![Film settings showing the theme, camera and suggested titles](images/settings.png)

Leave the opening and closing fields empty to use the suggested titles. **Closing statistics** lets you choose trip totals or a detailed recap with transport counts and estimated distances. The first destination’s flag normally identifies the trip region; you can change it on a cross-border trip. [How the totals are calculated](itinerary.md#duration-and-distance).

## Preview and export

| Goal | Choose |
| --- | --- |
| Check a label or camera | **Still frame** → scrub to a time → **Preview frame**. Enable **Auto** for a new still after edits. You can continue editing while it renders. |
| Check movement and timing | Select a leg, a trip or **Full film** under the player, then **Preview video**. Previews use 20 fps and 40% of each output dimension. |
| Export the complete film | **Render video** always exports the full itinerary, regardless of preview range. Choose 30 or 60 fps and 9:16, 4:5, 1:1 or 16:9. |

Only one preview or render runs at a time. The default export is a verified 1080 × 1920, 30 fps H.264 MP4 with silent stereo AAC. Download **MP4** and **Credits** or find both in `out/studio-<job>-<language>/`. Check the route, labels and metadata before sharing. Include the applicable [credits](../NOTICE.md).

## Save and recover work

- **Undo** with `Ctrl+Z`, **Redo** with `Ctrl+Y` or `Ctrl+Shift+Z`. On macOS use `Cmd` instead of `Ctrl`.
- **Recent drafts** keeps up to five projects in this browser, including coordinates. Use it to reopen or clear drafts. Save a separate copy before changing browsers or clearing site data.
- **Save draft** lets you reopen an incomplete project in Studio. Finish the itinerary and choose **Save JSON** before using it on the command line. Studio accepts JSON requests up to 2 MiB. Images are [separate files](itinerary.md#maps), not embedded in the JSON.
