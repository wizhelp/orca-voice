# Voice for Orca

Hear the [Orca](https://github.com/stablyai/orca) bots you choose read replies in English and
Spanish. Voice runs locally on your Mac by default. You can also opt into ElevenLabs with your own
API key.

- **Only the bots you pick.** Every bot starts switched off. Switch on one bot and you hear that
  bot's Home and open chats, nothing else.
- **Full replies, read sensibly.** Headings, lists and tables are read in order. Code blocks,
  inline code, shell commands, file paths, links, hashes and anything that looks like a credential
  are skipped.
- **Short alerts when you are needed.** "Builder asks, can I continue?" or "Builder has an item
  that needs you."
- **English and Spanish,** detected sentence by sentence, each with its own voice.
- **Only while you are there.** Silent when the Mac is locked, another user is at the console,
  or you have been idle longer than the limit you set.
- **Pacing.** Voice reads each list item as a sentence, leaves a longer pause after paragraphs
  and headings, and expands common units, numbers, abbreviations and symbols before speaking.

## Requirements

| Platform | Support today |
| --- | --- |
| macOS, Apple silicon or Intel | Bot monitoring, console lock and idle detection, playback, all four engines. |
| Windows | No speech. Bot discovery, Node lookup, console and idle checks, and playback still rely on macOS tools. The presence check fails closed, including for cloud previews. |
| Linux | No speech. The command-line checks and mocked tests run on Linux. |

Use Orca desktop 1.4.274 or newer in the Applications folder. Kokoro and Piper require Node.js
22 or newer in the standard Homebrew or Node installer location. A version manager alone may
leave Node outside the worker’s search paths. Allow about 550 MB for the default bilingual
setup plus temporary space for downloads. The macOS engine needs neither Node nor model downloads
from Voice.

## Install

```sh
orca plugin install wizhelp/orca-voice
```

Or open **Settings → Plugins** in Orca and install `wizhelp/orca-voice` from there. Orca shows
what the plugin may do and asks you to approve it (see [Access](#access-it-asks-for)).

For a specific release, append its tag to the repository name when installing.

## First run

1. Open **Voice** from the speaker icon in Orca's right sidebar.
2. Open **Engine**, choose **Kokoro-82M** and press the play icon beside English.
   The first play downloads the CPU runtime, phonemizer, quantized model (177 MB on Apple silicon or 92 MB on Intel) and voice (about 0.5 MB). Watch progress under **Mute all**.
3. Preview Spanish. It uses Piper by default and downloads its runtime and voice on first play.
   Choose a Kokoro Spanish voice to use the same runtime for both languages.

Downloads come from the npm registry (the engine) and from Hugging Face (the voices), at pinned
versions. Each file is checked against a SHA-256 or SHA-512 hash in the source before it is used.
They are kept in `~/Library/Caches/orca-voice/v1` and only downloaded once.
On Apple silicon, the first play after upgrading downloads a faster unsigned 8-bit model.
Voice can still use the older cached model if that download fails.

## Choose an engine

| Engine | When to use it |
| --- | --- |
| **Kokoro-82M** | Recommended local option. Runs on the CPU with ONNX Runtime. Start with Heart in English. Spanish uses your Piper selection (DaveFX initially) because the publisher gives no quality grades for the Spanish styles. Dora and Alex are available to compare. |
| **macOS** | Uses the English and Spanish voices listed by `say -v '?'`. Download Enhanced or Premium voices in System Settings under Accessibility, then reopen Voice. Siri voices are unavailable. |
| **Piper** | Smaller local runtime. Choose from four English and two Spanish models. Existing Piper setups keep their selections and speed on upgrade. |
| **ElevenLabs** | Optional multilingual Flash v2.5 streaming. Requires an account, internet access and your own API key. Usage may cost credits. |

### Enable or remove ElevenLabs

1. Choose **ElevenLabs** and paste a key with voice read and text-to-speech permissions.
   **Save key** stores it in Orca’s encrypted plugin secrets, backed by the OS key store.
   If secure storage is unavailable, saving fails. The key stays out of settings and logs.
2. Select voices from your account and press **Enable ElevenLabs**. Saving the key fetches
   your voice list. Speech stays local until you explicitly enable cloud speech.
3. **Text is sent to ElevenLabs.** This includes cleaned reply sentences, spoken bot labels,
   questions, alerts and previews. Filtering is best-effort. Keep sensitive bots off.
   On failure, Voice switches to installed macOS voices for the failed sentence and the rest of
   that announcement. A partially streamed sentence may start again. The next announcement
   retries ElevenLabs.
4. Choose a local engine to stop using cloud speech. To delete the saved key, open the
   ElevenLabs settings and press **Remove key**. This also disables cloud speech.

## Switch a bot on

1. Open **Voice**. Bots load automatically, including those on paired Orca servers. Press
   the play icon on a card to hear a sample without enabling the bot.
2. Switch on the bot you want to hear. It covers that bot's Home and every open chat it has.
3. Ask that bot something. When its reply is complete, Voice reads it.

Voice takes a first look when you switch a bot on and stays quiet about anything that was already
there. Only replies and items that arrive after that are spoken. Press the refresh button after
you create a bot or pair a server.

## Controls and settings

Bots stay visible below the settings menu. Choose **Engine**, **Alerts** or **While you're away**
to expand one section. Select it again or press Escape to close it. On narrow panels, hover over
an icon to see its label.

Settings persist across restarts. The panel shows the last spoken line for each enabled bot
in memory only. Muting or switching the bot off clears it.

[Bots, light](docs/light.png) · [Engine settings, dark](docs/dark.png)

| Control | What it does |
| --- | --- |
| **Mute all** | Stops speech, clears the queue and stops checking bots until you unmute. Also the status bar item and the palette command **Voice: Mute or unmute**. |
| **Skip** | Stops the reply being read now. Also **Voice: Skip the current announcement**. |
| Bot switches | Which bots you hear. All off by default. |
| **Read full replies** | On: read the whole reply. Off: alerts only ("Builder replied."). |
| **Agent mail replies** | Off by default. Include final chat replies to other agents. Orca labels their prompts as user messages too. |
| **English** / **Spanish** | The voice for each language. See [Voices](#voices). |
| **Volume** | 0 to 100 %. 0 works like mute. Default 35 %. |
| **Speed** | 60 to 160 %. Default 95 %. ElevenLabs clamps speed to 70–120 %. |
| **Pauses** | Choose Short, Natural (default) or Long in **Engine**. At 100% speed, Natural targets 150 ms between sentences, 250 ms between list items or hard line breaks and 400 ms at paragraphs and headings. Faster speech shortens the pauses. Soft wraps add no pause. |
| **Stay silent after** | How long you can be idle before Voice stops talking: 30 seconds, 1, 5 (default) or 15 minutes. |

## How it works

Orca's plugin events do not yet say when a bot replies, so Voice asks the Orca command-line tool
that ships with Orca, read-only, about every five seconds for each bot you switched on:

- `orca bot item list --bot <name> --status needs-you` for items that need you,
- `orca bot chats --bot <name>` to see which chats changed,
- `orca agent read` for a changed chat, to get the finished reply, and `orca agent show` to see
  whether a bot that is still working is waiting for you.

Each answer must carry the id and name of the bot you switched on, or Voice says nothing. Voice checks
activity as well as the chat previews, then uses the completed assistant turn. Previews can
lag behind or be empty. Recognizable agent mail is excluded by default. Automation prompts,
tool output and `NO_REPLY` are skipped. A reply delivered only to a mailbox is unavailable
in the chat transcript. Voice does not read mailboxes. Voice never reads terminals or
screens and never writes to chats.

While a bot is enabled and audible, Voice keeps the selected local speech models warm.
Warm-up uses only cached files. For longer replies, Voice can prepare the first phrase before
playing the introduction. One macOS audio player schedules up to three segments at a time,
including silence between them. Heavy CPU load or a slow download can still lengthen a gap.
A queue holds up to eight alerts. A newer alert from the same chat replaces an older one, and an alert that waits more
than 90 seconds is dropped. Voice checks that you are at the Mac before it queues a reply, before
it plays, and about every second while it speaks. If you are not, the speech is dropped, not saved
for later.

## Privacy

- **Bot pictures** come from local bot metadata. Voice checks the bot name and ID in
  `~/.orca/bots/<name>/bot.json` and uses an emoji, a mascot from the installed Orca app or
  the bot’s uploaded `avatar.png`. Voice displays these in memory and never sends them to a speech provider.
  Paired bots and missing or unsupported pictures use a red or green robot.

- **Local engines** synthesize on your Mac. Voice uses the existing Orca connection for bots
  on paired servers and downloads local models and runtimes as described above.
- **Cloud speech** adds only `https://api.elevenlabs.io`. Voice requests your paginated voice list
  and streams 24 kHz PCM from the text-to-speech endpoint. It refuses redirects. The provider
  receives the spoken text and processes it under its own terms.
- **What is stored:** your settings and the id, name and paired flag of each bot you switched on,
  in Orca's plugin storage. Audio streams to the player in memory. The macOS voice engine also
  uses temporary WAV files in a private folder, removed after synthesis.
- **Anyone near your Mac can hear it.** Voice skips text that looks like a password, token, key or
  code, but it cannot recognise every secret. Keep bots with sensitive conversations switched off,
  or turn **Read full replies** off.

## Access it asks for

| Access | Why |
| --- | --- |
| Run its own code (trusted worker) | To call the Orca CLI read-only, check whether the Mac is locked or idle (`ioreg`), download and verify the engine and voices, run the speech engine in a Node process and call `say`, play audio with AVFoundation via a fixed `osascript` program and make optional ElevenLabs requests. A worker runs with your user account's access; the source is in this repository. |
| `storage:own` | To remember your settings and the bots you switched on. |
| `secrets:own` | To save, read and remove your optional ElevenLabs key in encrypted plugin storage. |

Orca’s [manifest](https://github.com/stablyai/orca/blob/v1.4.313/docs/reference/plugin-manifest.md)
has no per-domain network capability. The worker fixes the cloud destination in code.
It asks for no terminal, agent, workspace, microphone or notification capability. The status
bar item, shown once a bot is switched on, mutes and unmutes without opening the panel.

## Voices

Kokoro uses the [Apache-2.0 ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)
with Heart, Michael, Emma and George for English and Dora and Alex for Spanish.

The Piper voices come from the official [Piper voices](https://huggingface.co/rhasspy/piper-voices)
collection, pinned to one revision. None are included in this repository; each is downloaded the
first time you use it.

| Language | Voice | Quality | Size | Dataset licence |
| --- | --- | --- | --- | --- |
| English (US), **default** | LJ Speech | high | 113 MB | Public domain |
| English (UK) | Cori | high | 113 MB | Public domain (LibriVox) |
| English (US) | Kristin | medium | 61 MB | Public domain (LibriVox) |
| English (US) | LJ Speech | medium | 61 MB | Public domain |
| Spanish (Spain), **default** | DaveFX | medium | 61 MB | CC0 |
| Spanish (Mexico) | ALD | medium | 61 MB | Unlicense |

Voices whose model cards carry research-only or non-commercial terms (such as Lessac and Ryan)
are not offered. Licences and links for each voice are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md#voices).

## Known limitations

- **Polling.** Voice checks every five seconds, so speech starts a few seconds after a reply ends.
  A chat that changes twice between checks, or closes quickly, can be missed. Identical consecutive prompt and reply pairs
  can be read once. The CLI has no reliable sender flag for distinguishing agent mail from a
  person. The filter uses prompt prefixes and can misclassify unusual formats.
- **macOS only** for now. The Mac-specific parts (presence and playback) are in `src/mac.ts`.
- **Kokoro and Piper need a standard Node installation** (see [Requirements](#requirements)).
- **Language detection** is per sentence and tuned for English and Spanish. Very short or mixed
  sentences follow the language of the one before.
- **Not every waiting state is visible.** Some permission prompts do not show up as "waiting" in
  Orca's CLI, so Voice cannot announce them.
- The CLI returns at most the last 100 entries of a chat and 100 items per bot per check.
- Skipping code and secrets is based on patterns. Unusual formats can slip through or be skipped.

## Troubleshooting

| You see or hear | Try |
| --- | --- |
| "Speech failed. Check Node, voice download and audio output" | Check the Node installation and run `node --version` to confirm v22 or newer. Check your network for the first download, and your sound output. |
| "Could not list bots. Check the local Orca CLI." | Check that Orca is in Applications and that `orca bot list` works in a terminal. Update Orca if the command is missing. |
| "Bot unavailable. Refresh the bot list" | The bot was renamed, removed, or its paired server is offline. Press refresh and switch it on again. |
| "Silent · locked, idle or unavailable" | Voice only speaks while you are at the Mac. Raise **Stay silent after** if it gives up too soon. |
| Nothing is spoken | Is the bot switched on, **Mute all** off and volume above 0? Voice ignores anything that was already there when you switched the bot on. |
| A download stops or fails its check | Quit Orca, delete `~/Library/Caches/orca-voice` and try again. |
| Plugin errors | `orca plugin logs wizhelp.voice --json` shows what the worker and panel reported. |

## Uninstall

```sh
orca plugin uninstall wizhelp.voice
rm -rf ~/Library/Caches/orca-voice
```

## Development

Orca loads the plugin from its sources; there is no build step. TypeScript and the Node typings
are only for type checking.

```sh
git clone https://github.com/wizhelp/orca-voice
cd orca-voice
npm ci --ignore-scripts
npm run types        # writes Orca's typings to .orca/types
npm run typecheck
npm test             # orca plugin test: synthetic messages, no audio
npm run check        # orca plugin check: renders the panel with a stand-in host
npm run validate     # orca plugin validate
orca plugin dev load . --json
```

A development folder loads as `local.voice`. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to
send changes and [CHANGELOG.md](CHANGELOG.md) for releases.

## License

[MIT](LICENSE). The speech engine and voices are downloaded at run time under their own licences;
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
