# Contributing to ArcToReel

[Home](README.md) · **English** · [繁體中文](CONTRIBUTING.zh-TW.md)

## Open an issue

Search [existing issues](https://github.com/ame1973/arc2reel/issues) first. If someone has reported the same problem, add any new details there. Otherwise, [open a new issue](https://github.com/ame1973/arc2reel/issues/new) with a descriptive title.

- **Bug report:** List the steps you took in Studio or the command you ran, what you expected and what happened instead. Include any error message, your operating system and relevant browser, Node.js or FFmpeg versions. If possible, reproduce the problem with a [sample itinerary](examples/demo.json) and note what you changed.
- **Feature request:** Describe what you want to do, what gets in the way and how you would use the proposed feature.
- **Documentation feedback:** Link to the section that was unclear and suggest a correction or example.

Issues and pull requests are public. Use fictional trips and remove personal details, private coordinates and credentials from files, logs and screenshots before sharing.

## Submit a pull request

1. Fork the repository and create a branch from `dev`. For a large change, discuss the approach in an issue first.
2. Keep the change focused. Add a regression test for a bug fix. If you edit documentation, update both the English and Traditional Chinese versions.
3. From the repository root, run these checks with Node.js 24 or newer:

   ```sh
   npm ci
   npm run validate
   ```

4. Push your branch to your fork and [open a pull request](https://github.com/ame1973/arc2reel/compare) with `dev` as the base branch. Link any related issue, explain the change and list the checks you ran. For visual changes, include a screenshot or the timestamp of the affected scene in the sample video.
