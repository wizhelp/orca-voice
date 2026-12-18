# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Releases are tagged
`vX.Y.Z` on `main`; the version in `orca-plugin.json` matches the tag.

## [Unreleased]

## [0.5.1] - 2026-12-18

### Changed

- Rename the plugin to "Voice for Orca" in the plugin browser and match its description to
  the GitHub repository. The plugin ID, panel and status bar stay the same.

## [0.5.0] - 2026-12-18

### Added

- Expand a bot card by click or keyboard to follow the current phrase with an estimated word
  caret. A purple light traces the speaking card and stays still with reduced motion.
- Use Option + Shift + Command + K to skip or Option + Shift + Command + M to mute and unmute.

### Changed

- Settings icons reveal labels on hover or keyboard focus. Opening settings keeps the bot
  list in place. A brief hover delay prevents flashing labels as you move between icons. The
  icons sit close together at rest. Reduced motion disables the animation. Press Escape, click
  outside or click the open icon to dismiss the sheet.
- Use stacked sliders for speed and volume and three buttons for pauses. Volume now adjusts
  active and queued audio on a perceptual curve. Speed changes apply from the next synthesis.
- Document startup with the sidebar closed and check that saved bots start without a panel.

### Fixed

- Read a coordinator’s confirmed chat answer after a worker finishes, even when an item alert
  arrives first. Ordinary agent mail remains opt-in.
- Keep alerts and replies in arrival order, retry delayed history and continue after Skip or
  a playback failure. Show recent skip reasons in the panel and trace decisions without chat text.

## [0.4.1] - 2026-12-18

### Changed

- Stream each reply through one macOS audio player, keep the chosen local voices warm, and speed
  up Kokoro on Apple silicon with its 8-bit model (a 177 MB download).
- Expand the plugin name and description so people searching Orca's
  plugin browser for voice, text to speech, TTS, read aloud, Kokoro, Piper or ElevenLabs find it.
  The panel, status bar item and commands keep the name Voice.
- Add a cover image and three captioned screenshots, with alt text, to the plugin listing, made
  from sample bots. The icon moved to `docs/listing/icon.png`.
- Rewrite the README for new users, and add guides to the engines and voices
  ([docs/engines.md](docs/engines.md)), privacy ([docs/privacy.md](docs/privacy.md)) and releasing
  ([docs/releasing.md](docs/releasing.md)).
- Security reports can also be emailed to business@wizhelp.net, and conduct reports go there
  instead of the vulnerability form.

### Fixed

- Read full replies instead of collapsing them to a short alert when a paragraph contained an
  email address. Voice now leaves out the address, retries chat history that is still missing,
  and explains any short alert in the panel and the plugin logs.

### Added

- A **Pauses** setting under Engine: Short, Natural (default) or Long, scaled to the speech
  speed. Lines that only wrap are joined, and list items, headings and paragraphs keep distinct
  pauses.
- `node dev/harness/shoot.mjs` renders the real panel with sample bots in headless Chrome and
  writes the listing images and the GitHub social preview.

## [0.4.0] - 2026-12-18

### Changed

- Keep bots visible and move Engine, Alerts and While you're away into a collapsible top menu.
- Simplify bot cards with neutral borders, icon-only play buttons and switches that show state
  through position and color. The switches and play buttons have screen reader labels.
- Show local bot pictures when available, with a red or green robot for paired bots and missing pictures.

## [0.3.0] - 2026-12-18

### Added

- Choose local Kokoro-82M on CPU, installed macOS voices, Piper or opt-in ElevenLabs Flash v2.5.
- Browse account voices, store the API key in Orca’s encrypted secrets and fall back to macOS
  speech if ElevenLabs streaming fails.

### Changed

- New setups use Kokoro Heart for English, Piper DaveFX for Spanish and 95% speed.
  Existing Piper users retain their selected voices and rate.
- All engines pause between sentences, list items, paragraphs and headings, and read common
  numbers, units, abbreviations and symbols in English and Spanish.

## [0.2.0] - 2026-12-18

### Changed

- The author's speech pipeline now uses the repository MIT licence under wizhelp. Removed the
  separate attribution notice.
- Retired the optional high-quality Mexican Spanish model. Existing selections migrate to
  the default Spanish voice, DaveFX.

### Fixed

- Track chat activity and completed turns even when previews are missing, stale or unchanged.
  Retry incomplete transcripts after a waiting alert and suppress duplicate replies.
- Skip leftover conjunctions on lines containing only code, paths and links.

### Added

- A themed panel with automatic bot discovery, per-bot tests and recent spoken lines, playback
  controls, language previews, and presence and alert settings.
- Optional playback of final chat responses to agent mail. Off by default.

## [0.1.0] - 2026-12-18

### Added

- Spoken replies for the Orca bots you switch on, covering each bot's Home and open chats. Every
  bot is off by default.
- Short spoken alerts when a bot asks you something, is waiting or blocked, or has a new item that
  needs you.
- Local text-to-speech with Piper voices run by sherpa-onnx in a separate Node process, with
  English and Spanish voices, downloaded on first use from pinned sources and checked
  against SHA-256 or SHA-512 hashes.
- English and Spanish detection per sentence, each with its own voice.
- Reading that skips code blocks, inline code, shell commands, paths, links, hashes and text that
  looks like a credential.
- Presence check on macOS: speech only while the Mac is unlocked, the user is at the console and
  not idle longer than the chosen limit.
- Sidebar panel with mute, skip, bot switches, full replies or alerts only, voice choice, volume,
  speed and idle limit; palette commands to skip and mute; a status bar item to mute.

[Unreleased]: https://github.com/wizhelp/orca-voice/compare/v0.5.1...HEAD
[0.5.1]: https://github.com/wizhelp/orca-voice/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/wizhelp/orca-voice/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/wizhelp/orca-voice/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/wizhelp/orca-voice/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/wizhelp/orca-voice/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/wizhelp/orca-voice/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/wizhelp/orca-voice/releases/tag/v0.1.0
