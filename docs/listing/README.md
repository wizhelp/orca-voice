# Listing images

The images Orca's plugin pages and this README show. All of them use made-up sample bots
(Builder, Release, Reviewer, Designer) and sample voices; none come from a real Orca install.

| File | Size | Used for |
| --- | --- | --- |
| `icon.png` | 256×256 | Plugin icon (`icon` in `orca-plugin.json`) |
| `cover.png` | 1600×1000 | Top of the plugin page (`cover`) |
| `screenshot-1.png` | 1280×800 | Expanded speaking card in light and dark, Alerts |
| `screenshot-2.png` | 1280×800 | The Kokoro, Piper and macOS engines |
| `screenshot-3.png` | 1280×800 | ElevenLabs, away, muted |
| `social-preview.png` | 1280×640 | GitHub's social preview (uploaded by hand in the repository settings) |

## Making them

```sh
npm ci --ignore-scripts
node dev/harness/shoot.mjs   # needs Google Chrome or Chromium; pass its path if not found
```

[`dev/harness/shoot.mjs`](../../dev/harness/shoot.mjs) transpiles the real panel
(`src/panel.html` and its TypeScript) into `.orca/harness`, replaces the `orca` object Orca gives
the panel with [`stub.mjs`](../../dev/harness/stub.mjs), which answers from the sample scenes in
[`scenes.mjs`](../../dev/harness/scenes.mjs), and screenshots
[`listing.html`](../../dev/harness/listing.html) with headless Chrome. Nothing reaches a worker,
the Orca CLI, storage, secrets or the network, and no audio plays.

Orca's own `orca plugin shot --scenario` replays check scenarios of components panels only; Voice's
panel is HTML, so the harness does the same job for it. Colours follow Orca's default light and
dark themes.

Limits from the plugin manifest: screenshots at least 1280×800 and at most 1.5 MB each, the cover
at least 800×500 and at most 1 MB, all images together at most 8 MB, and alt text at most 160
characters.
