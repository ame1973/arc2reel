# Contributing to ArcToReel

[Home](README.md) · **English** · [繁體中文](CONTRIBUTING.zh-TW.md)

## Set up and check a change

Use Node.js 24 or newer. From the repository root:

```sh
npm ci
npm run validate
```

`validate` runs the Node.js tests and checks both example itineraries against the local assets. It does not download a browser or render a movie. Use `npm test` to run the tests alone. `npm run check -- path/to/trip.json` checks one itinerary, not code style.

For changes to the camera, labels or rendering, follow the [rendering setup](README.md), then run:

```sh
npm run preview
npm run render
npm run verify
```

Inspect the cover, one frame per transport mode, an arrival and the last frame. Check for cropped text, mismatched route endpoints and unexpected camera jumps. Include the frame numbers you checked in your pull request.

## Where changes belong

| Files | Responsibility |
| --- | --- |
| [plan.mjs](src/plan.mjs), [tests](tests/) | Validate input and calculate frame boundaries, kilometres and counts. Keep planning independent of browser and filesystem APIs. |
| [run.mjs](scripts/run.mjs), [verify.mjs](scripts/verify.mjs) | Check assets, stage an input, render frames, encode and verify the movie. |
| [trips.mjs](src/trips.mjs), [Main.jsx](src/Main.jsx) | Read the staged JSON and register the Remotion composition. Use `preview` or `render` to create the temporary input. |
| [scene.jsx](src/scene.jsx), [ground-path.jsx](src/ground-path.jsx) | Interpolate paths, follow the vehicle and transition around shared stations. |
| [Globe.jsx](src/Globe.jsx), [Graphics.jsx](src/Graphics.jsx) | Draw the WebGL globe and React/SVG overlays. |
| [bake.cjs](scripts/bake.cjs) | Rebuild the optional global texture. |

## Code and documentation conventions

- Use UTF-8, LF, two spaces and a final newline. Use single quotes in JavaScript and omit optional semicolons. [EditorConfig](.editorconfig) and [Prettier settings](.prettierrc.json) are provided for editors. Prettier is optional, not an installed dependency.
- Use `camelCase` for functions and variables and `PascalCase` for React components. Prefer `const` and descriptive names. Use `.mjs` for ES modules, `.jsx` for the browser scene and `.cjs` for CommonJS scripts.
- Make rendering deterministic: derive animation from the frame and itinerary, not the clock. Keep coordinates in `[longitude, latitude]` order. Name timing variables by unit and reuse `fps` from the planner.
- Add a regression test for a bug or a boundary condition. Use short, fictional routes. Keep the English `.md` file and its `.zh-TW.md` translation in sync, including links, commands and examples. Preserve upstream license texts.

## Before submitting

Keep changes focused. Explain the problem, expected behaviour and checks you ran. For bug reports, include the OS, Node.js and FFmpeg versions, command, error and a minimal example. Remove personal information from logs and screenshots.

Run `git status --short` and `git diff --cached` before committing. Do not commit real travel histories, GPS traces, private imagery, `.work/`, `out/` or generated movies. For new assets, document the source and redistribution terms in both [notices](NOTICE.md) and update the example credits where applicable.
