# Contributing to ArcToReel

[Home](README.md) · **English** · [繁體中文](CONTRIBUTING.zh-TW.md)

## Set up and check a change

Use Node.js 24 or newer. From the repository root:

```sh
npm ci
npm run validate
```

`validate` runs [ESLint](eslint.config.mjs), the Node.js tests and local asset checks for all three example files. It does not download a browser or render a movie. Run `npm run lint` or `npm test` to isolate failures. `npm run check -- path/to/trip.json` checks one itinerary, not code style.

[GitHub Actions](.github/workflows/ci.yml) runs `validate` on Node.js 24 and 26 for pushes and pull requests. To also render and verify both demos on Node.js 24, choose **Actions → CI → Run workflow**. The manual job uses the bundled itinerary and does not publish the MP4.

For changes to the camera, labels or rendering, follow the [rendering setup](README.md), then run:

```sh
npm run preview
npm run render
npm run verify
```

Inspect the cover, one frame per transport mode, an arrival and the last frame. Check for cropped text, mismatched route endpoints and unexpected camera jumps. Include the frame numbers you checked in your pull request.

### Refresh the README images and videos

After rendering the English demo above, render the Chinese version and build both sets of media. `preview:docs` re-encodes the full videos for web playback, verifies the results and extracts frames 30, 85, 145 and 420. It also uses FFmpeg’s `libwebp_anim` encoder to create an animated fallback for Markdown viewers that strip the video player. Review the six `docs/demo-preview*` files before committing. If you change the timing, adjust the frame selection in [demo-previews.mjs](scripts/demo-previews.mjs).

```sh
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
npm run preview:docs
```

## Publishing a release

1. Run `npm version 0.1.0 --no-git-tag-version` with the intended version to update `package.json` and `package-lock.json` together. Run `npm run validate`, review and commit the intended release. Restrict creation of `v*` tags to maintainers in the repository rules.
2. Tag the reviewed commit, for example `git tag -a v0.1.0 -m "ArcToReel v0.1.0"`. Only when ready to publish, run `git push <remote> v0.1.0` with your GitHub remote name in place of `<remote>`.
3. The new tag triggers [CI](.github/workflows/ci.yml). Version checks, Node.js 24/26 validation and rendering and verification of both demos must pass before GitHub publishes the release. It includes generated notes, a source ZIP and `SHA256SUMS`. Download both files and run `sha256sum -c SHA256SUMS` to verify the archive.

Tags like `v0.1.0-alpha.1`, `v0.1.0-beta.1` and `v0.1.0-rc.1` create prereleases without replacing the latest stable version. Branch pushes, pull requests and manual runs never publish. Only the release job has write access. Nothing is published to npm.

## Where changes belong

| Files | Responsibility |
| --- | --- |
| [Studio](studio/), [local server](scripts/studio.mjs), [lookups](scripts/lookup.mjs) | Edit itineraries, run video jobs and handle opt-in lookups. Mock lookups in tests; never submit real travel details. |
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

Run `git status --short` and `git diff --cached` before committing. Do not commit real travel histories, GPS traces, private imagery, `.work/`, `out/` or personal movies. The only MP4 exceptions are the two public demo videos under `docs/`. For new assets, document the source and redistribution terms in both [notices](NOTICE.md) and update the example credits where applicable.
