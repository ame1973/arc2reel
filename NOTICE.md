# Software and asset notices

[Home](README.md) · **English** · [繁體中文](NOTICE.zh-TW.md)

The root [MIT license](LICENSE) covers the project's original code, documentation and example itineraries. It does not relicense third-party software, data, fonts or images. The original license texts in [licenses/](licenses/) are preserved as supplied. When publishing a video, include the applicable credits for the assets used.

## Earth imagery and borders

Earth imagery: NASA Earth Observatory (Blue Marble: Next Generation)

The textures are derived from the [October global image](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/october/world.topo.bathy.200410.3x21600x10800.jpg) and [October D1 tile](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/october/world.topo.bathy.200410.3x21600x21600.D1.jpg). Processing includes cropping, colour adjustments, resizing and border overlays. Do not imply endorsement by NASA.

[world-atlas](https://github.com/topojson/world-atlas) 2.0.2 is distributed under the [ISC license](licenses/world-atlas.txt). Boundaries come from [Natural Earth](https://www.naturalearthdata.com/).

## Fonts and flags

[Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) is provided under the [SIL Open Font License 1.1](licenses/NotoSansTC.txt). [flag-icons](https://github.com/lipis/flag-icons) is installed through npm under its [MIT license](licenses/flag-icons.txt).

## Rendering and encoding

[Remotion](https://www.remotion.dev/) has separate terms. Review the [license for the pinned version](licenses/Remotion-4.0.551.md) and the [official license information](https://www.remotion.dev/license), particularly for companies, teams and automated video services. The project's MIT license does not determine eligibility for free Remotion use.

React, Three.js, TopoJSON, Sharp and other npm dependencies retain their respective licenses. FFmpeg, ffprobe and Chromium are provided locally or obtained separately at runtime. Their executables are not distributed in this repository.

## Optional Sentinel-2 imagery

Studio can request colour-adjusted, reprojected imagery from the [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/terms-and-conditions). When publishing, retain “Contains modified Copernicus Sentinel data [year]” with the relevant acquisition year. The rendered five-trip previews and screenshots use 2025 Sentinel-2 imagery over northern Kyushu, the California coast and the Iberian Peninsula. Contains modified Copernicus Sentinel data 2025. The source PNGs are not part of the distribution.

## Your own sources

GPS traces, rail and road data, and satellite imagery may have separate attribution or redistribution requirements. Check your rights and update the itinerary's `credits` field. For OpenStreetMap, see the [copyright and attribution guidelines](https://www.openstreetmap.org/copyright). Review `credits.txt` next to the rendered movie before using it in your post.

Optional Studio lookups use [Nominatim](https://operations.osmfoundation.org/policies/nominatim/), [BRouter](https://brouter.de/) and [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API). When using results, keep “© OpenStreetMap contributors” and the [license link](https://www.openstreetmap.org/copyright) and provide visible attribution appropriate for your medium. The bundled routes are illustrative.
