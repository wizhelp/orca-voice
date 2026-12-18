# Voice for Orca

**Hear your Orca bots read their replies aloud.** Natural text to speech (TTS) that runs offline
on your Mac, with a short spoken alert when a bot needs you.

![Voice for Orca: a bot reading its reply aloud, the Kokoro engine settings and the bot list, with sample bots](docs/listing/cover.png)

Voice is a plugin for [Orca](https://github.com/stablyai/orca). Switch on the bots you want to
hear, keep working, and Voice speaks each finished reply, or just tells you who replied. It uses
local voices by default (Kokoro, Piper or the voices built into macOS), so nothing leaves your Mac
unless you choose ElevenLabs.

## What it does

- **Reads replies aloud.** When a bot you switched on finishes a reply in its Home or an open
  chat, Voice reads it. Headings, lists and tables are read in order; code blocks, commands, file
  paths, links, hashes and anything that looks like a password or key are skipped.
- **Speaks short alerts.** "Builder asks, can I continue?" when a bot is waiting for you, or
  "Builder has an item that needs you."
- **Only the bots you pick.** Every bot starts switched off, including bots on paired Orca servers.
- **Natural voices, offline.** Kokoro-82M and Piper run on your Mac's CPU. The macOS engine uses
  the voices you already have. ElevenLabs is optional, with your own key.
- **English and Spanish.** Each sentence is detected and read with the voice you chose for its
  language.
- **Quiet when you are away.** Voice only speaks while your Mac is unlocked and you are at it.
  Replies that arrive while you are away are not read out later.
- **Easy to stop.** Skip the current reply, or mute everything from the panel, the status bar or
  the command palette.
- **Follow along.** A purple light follows the speaking card. Click the card or focus it and press
  Enter or Space to show the current phrase. Repeat to hide it. With reduced motion the glow stays still.

| | | |
| --- | --- | --- |
| ![Sample bots Builder and Release switched on, Builder reading its reply aloud; the same transcript in the dark theme; the Alerts settings](docs/listing/screenshot-1.png) | ![Engine settings for Kokoro-82M, Piper in the dark theme and macOS system voices](docs/listing/screenshot-2.png) | ![ElevenLabs enabled with a notice that text is sent to it; Voice paused while you are away; everything muted](docs/listing/screenshot-3.png) |
| Choose which bots read their replies aloud | Offline voices: Kokoro, Piper or your Mac | Optional ElevenLabs, quiet when you are away |

## Quick start

You need a Mac with **Orca 1.4.274 or newer**. For the Kokoro and Piper voices you also need
**Node.js 22 or newer** from [Homebrew](https://brew.sh) (`brew install node`) or the
[nodejs.org installer](https://nodejs.org). The macOS voices need neither.

1. **Install.** In a terminal:

   ```sh
   orca plugin install wizhelp/orca-voice
   ```

   The command stops before installing anything and lists what Voice may do (see
   [Access it asks for](#access-it-asks-for)), followed by the same command with
   `--approve <fingerprint>`. Run that command to install. Or find **Voice** in Orca under
   **Settings → Plugins** once it is listed there, and approve it in the same way.

2. **Open the panel.** Click the speaker icon in Orca's right sidebar.

3. **Download a voice.** Open **Engine**, keep **Kokoro-82M** and press the play button beside
   **English**. The first play downloads the speech engine, the Kokoro model (177 MB on Apple
   silicon, 92 MB on Intel) and the voice; progress shows under **Mute all**. Press play beside
   **Spanish** to fetch the Spanish voice too. Allow about 550 MB of disk space for both. Each
   download happens once.

4. **Switch on a bot.** Turn on the switch beside a bot, then ask it something. When the reply is
   finished, Voice reads it.

Prefer no downloads? Choose **macOS** as the engine and Voice uses your Mac's own voices straight
away.

Once you switch on a bot, you can close the Voice panel or the whole sidebar. Voice resumes
monitoring automatically when Orca starts. You do not need to open the panel each time.
It starts with new replies and alerts, skipping earlier history.

## Switching bots on

The panel lists every bot Orca knows, including bots on paired Orca servers. Each has a play
button, which reads a short sample without switching the bot on, and a switch.

- **On** means Voice follows that bot's Home and every chat it has open.
- When you switch a bot on, Voice notes what is already there and stays quiet about it. Only
  replies and alerts that arrive afterwards are spoken.
- Created a bot or paired a server? Press the refresh button beside **Bots**.
- Bots with sensitive conversations are best left off, or use alerts only (below).

## Engines compared

All engines speak English and Spanish. The local engines run on the CPU and need no account.

| Engine | Sound | Works offline | Needs | Licence | Platforms |
| --- | --- | --- | --- | --- | --- |
| **Kokoro-82M** (recommended) | Most natural of the local voices | Yes, after a one-time download of the engine and a 177 MB model (92 MB on Intel) | Node.js 22+ | Apache-2.0 model and voices | macOS |
| **Piper** | Clear and light; a little more synthetic | Yes, after a one-time download of the engine and 60–115 MB per voice | Node.js 22+ | Public domain, CC0 or Unlicense voices | macOS |
| **macOS voices** | Depends on the voice; Enhanced and Premium voices sound best | Yes | Nothing extra | Apple's terms | macOS |
| **ElevenLabs** (optional) | High-quality cloud voices from your account | No: text goes to ElevenLabs | An ElevenLabs account and API key; may use paid credits | ElevenLabs' terms | macOS |

The defaults are Kokoro Heart for English and Piper DaveFX for Spanish. Every voice, its source
and its licence are listed in [docs/engines.md](docs/engines.md).

**Better macOS voices:** open **System Settings → Accessibility → Spoken Content → System voice →
Manage Voices**, download an Enhanced or Premium voice, then reopen the Voice panel. Siri voices
cannot be used by apps.

## ElevenLabs (optional)

ElevenLabs gives you cloud voices streamed as they are made. It is off until you turn it on.

1. In the panel, open **Engine** and choose **ElevenLabs · Cloud**.
2. Paste an ElevenLabs API key with **voice read** and **text to speech** permission, and press
   **Save key**. The key is stored in Orca's encrypted plugin secrets, backed by your Mac's
   keychain. It never appears in settings or logs.
3. Pick an English and a Spanish voice from your account, then press **Enable ElevenLabs**.
   Until you press it, speech stays local.

**What it sends.** While ElevenLabs is enabled, Voice sends the text it is about to speak to
`api.elevenlabs.io`: the cleaned reply sentences, bot names, alerts and previews. Code, paths,
links and things that look like secrets are removed first, but that filter cannot catch
everything, so keep sensitive bots switched off. Voice also asks ElevenLabs for your voice list.
Nothing else is sent: no files, no chat history, no recordings. ElevenLabs processes the text under its own terms, and usage may cost
credits.

If ElevenLabs fails, Voice finishes that announcement with your Mac's voices and tries ElevenLabs
again next time. To go back to local speech, choose another engine. To delete the key, press
**Remove key**.

## Alerts and away behaviour

Open **Alerts** in the panel:

- **Read full replies** (on by default). Off: Voice only says who replied or who needs you, for
  example "Builder replied." or "Builder needs your input."
- Enable **Agent mail replies** (off by default) to include replies to other agents. When a worker
  finishes, a coordinator may post its final answer for you. Voice reads that answer if the
  bot’s chat preview matches the finished reply. It never reads the worker notification itself.

Voice announces:

| When | You hear |
| --- | --- |
| A bot finishes a reply | "Builder replied." followed by the reply; with full replies off, just "Builder replied." |
| A bot waits for you with a short question | "Builder asks, can I continue?" |
| A bot waits for you otherwise | "Builder needs your input." |
| A bot is blocked | "Builder is blocked and needs your help." |
| A bot has a new item that needs you | "Builder has an item that needs you." |

**While you're away** sets how long you can be idle before Voice goes quiet: 30 seconds, 1, 5
(default) or 15 minutes. Voice is always silent while the Mac is locked or another user is at the
screen. It checks at detection, before playback and about every second while speaking. Anything
that arrives while you are away is dropped, not saved for later, so you never come back to a
backlog.

Voice plays announcements in the order it detects them. An alert and the reply that follows
get separate places in line, even in the same chat. **Skip** stops just the active announcement.
An announcement expires if it is more than 90 seconds old before playback begins. Once it
starts, its length is unrestricted.

The panel shows the latest skip reason. Expand it to see the last ten. The plugin log records
detection, queueing, playback, retries and skips with a reason. The queue uses temporary
sequence numbers so you can follow an event without exposing bot names, chat IDs or text.

## Controls

Hover over the microphone, bell or moon to see **Engine**, **Alerts** or **While you're away**.
Click one to open its settings over the list. Click the same icon, press Escape or click outside
to return to the same place in the list.

The purple caret marks the estimated current word. Voice uses the elapsed share of each audio
segment, measured at the player. These engines supply audio without word timestamps, so the
caret can lead or lag the voice. The expanded card shows the last spoken excerpt after playback.
Collapsing it removes the transcript from the panel.

Drag either slider, scroll over it or focus it and use the arrow keys. The shortcuts below work
inside Orca, including with the sidebar closed.

| Control | What it does |
| --- | --- |
| **Mute all** (⌥⇧⌘M) | Stops speech, clears the queue and pauses checking until you unmute. Also the **Voice** item in the status bar (shown once a bot is switched on) and the command **Voice: Mute or unmute**. |
| **Skip** (⌥⇧⌘K) | Stops the reply being read now. Also the command **Voice: Skip the current announcement**. |
| Bot switches | Which bots you hear. All off to start. |
| **English** / **Spanish** | The voice for each language, with a play button to preview it. |
| **Speed** | 60 to 160 %, default 95 %. ElevenLabs allows 70 to 120 %. Changes apply to the next segment synthesized. Buffered audio keeps its original speed. |
| **Pauses** | **Short**, **Natural** (default) or **Long**, under **Engine**. At 100 % speed, Natural leaves about 150 ms between sentences, 250 ms between list items or lines and 400 ms at paragraphs and headings; Short and Long scale these down or up, and faster speech shortens them. Lines that only wrap add no pause. |
| **Volume** | 0 to 100 %, default 35 %. Changes reach the player immediately, including buffered speech. The curve gives finer control at low levels. 0 works like mute. |

Your choices are kept when Orca restarts. All settings live in the panel; Voice adds nothing to
Orca's Settings page.

## Privacy

Short version: with a local engine, nothing Voice reads leaves your Mac. Details are in
[docs/privacy.md](docs/privacy.md).

- **What it reads:** the chats and needs-you items of the bots you switched on, read-only, through
  the Orca command-line tool that comes with Orca. It never writes to chats and never reads
  terminals, files in your projects or your screen.
- **What it stores:** your settings and the id and name of each bot you switched on, in Orca's
  plugin storage. The optional ElevenLabs key is in Orca's encrypted secrets. Audio goes to the
  player in memory; only the macOS voices write temporary audio files, in a private folder that
  is removed after use.
- **What goes online:** the one-time downloads of the speech engine (npm) and voices (Hugging
  Face), each checked against a hash in the source; and, only if you enable it, ElevenLabs.
- **Who can hear it:** anyone near your Mac. Keep sensitive bots off or use alerts only.

There is no analytics, tracking or telemetry in Voice.

## Access it asks for

When you install Voice, Orca shows this list and asks you to approve it.

| Access | Why |
| --- | --- |
| **Runs its own code** (trusted worker) | To ask the Orca command-line tool about your bots, check whether the Mac is locked or idle, download and verify voices, run the speech engine, play audio through macOS (AVFoundation, from a fixed `osascript` program) and, if you enable it, call ElevenLabs. Like any trusted worker it runs with your user account's access; all of its code is in this repository. |
| **Its own storage** (`storage:own`) | To remember your settings and the bots you switched on. |
| **Its own secrets** (`secrets:own`) | To keep your optional ElevenLabs key encrypted. |

It adds one sidebar panel, one status bar item and two commands (**Voice: Skip the current
announcement** and **Voice: Mute or unmute**) with shortcuts. Upgrading to 0.5.0 may prompt for approval of these shortcuts. It does not ask for terminal, workspace, agent,
notification or microphone access. Orca has no per-website network permission yet, so the only
cloud address, `api.elevenlabs.io`, is fixed in the code.

## Platform support

| Platform | Status |
| --- | --- |
| **macOS** (Apple silicon and Intel) | Supported: all four engines, presence detection and playback. |
| **Windows** | Not yet. Voice installs but stays silent: playback, presence detection and bot discovery use macOS tools. |
| **Linux** | Not yet, for the same reason. The automated tests run on Linux. |

The macOS-specific parts are in [`src/mac.ts`](src/mac.ts) and [`src/system.ts`](src/system.ts).
Help with Windows or Linux support is welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Troubleshooting

| You see or hear | Try this |
| --- | --- |
| "Speech failed. Check Node, voice download and audio output" | Run `node --version` in a terminal; Kokoro and Piper need v22 or newer, installed with Homebrew or the nodejs.org installer (a version manager alone is not found). Check your connection for the first download, and your sound output. Or switch to the macOS engine. |
| "Could not list bots. Check the local Orca CLI." | Make sure Orca is in your Applications folder and that `orca bot list` works in a terminal. Update Orca if the command is missing. |
| "Bot unavailable. Refresh the bot list" | The bot was renamed or removed, or its paired server is offline. Press refresh and switch it on again. |
| "Away" or "Silent · locked, idle or unavailable" | Voice only speaks while you are at your Mac. Choose a longer time under **While you're away**. |
| Nothing is spoken | Is the bot switched on, **Mute all** off and the volume above 0? Anything that was already there when you switched the bot on is skipped on purpose. |
| A download stops or fails its check | Quit Orca, delete `~/Library/Caches/orca-voice` and try again. |
| "Short alert only." followed by a reason | Voice said who replied but could not read the reply: nothing speakable was left after filtering, or Orca could not return the complete reply in time. The reason is also in the logs. |
| Something else | `orca plugin logs wizhelp.voice --json` shows what Voice reported. [Open an issue](https://github.com/wizhelp/orca-voice/issues) with the message, without chat contents. |

## FAQ

**Does it work offline?** Yes. After the one-time download, Kokoro and Piper run fully offline.
The macOS voices need no download at all.

**Is it free?** Yes, and open source under the MIT licence. Only ElevenLabs, if you choose it,
may cost credits on your own ElevenLabs account.

**Can it read my coding agents' terminals or any text I select?** No. Voice reads replies from
Orca bots only. It never reads terminals or the screen.

**Why does speech start a few seconds after a reply ends?** Orca does not yet tell plugins when a
bot replies, so Voice checks every five seconds, and starts speaking the first sentence while it
prepares the next.

**Which languages?** English and Spanish, detected sentence by sentence. Very short or mixed
sentences follow the sentence before.

**Will it read passwords or keys aloud?** It tries not to: code, commands, paths, links, hashes
and anything that looks like a credential are skipped. That filter is pattern-based, so keep bots
with sensitive conversations switched off.

**Does it read replies I missed while away?** No. Speech for a time you were away is dropped.

**How do I remove it?** `orca plugin uninstall wizhelp.voice`, then delete the downloaded voices
with `rm -rf ~/Library/Caches/orca-voice`.

## How it works

The [status bar item and worker entry](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-manifest.md#fields)
let Orca start Voice when the plugin is enabled and keep it running while idle. The worker
handles monitoring and playback independently of the sidebar.

Voice asks the Orca command-line tool, read-only, about every five seconds for each bot you
switched on: `orca bot item list --status needs-you` for items that need you, `orca bot chats` for
chats that changed, `orca agent read` for a finished reply and `orca agent show` to see whether a
working bot is waiting for you. Every answer must carry the id and name of the bot you switched
on, or Voice says nothing. Automation prompts, tool output and `NO_REPLY` are skipped.

The reply is cleaned (code, paths, links and likely secrets removed; numbers, units and
abbreviations expanded) and split into sentences. Lines that only wrap are joined, while list
items, headings and paragraphs keep their own pauses. One macOS audio player plays the whole
reply, with up to three segments and the silence between them scheduled ahead, so speech flows
without gaps; heavy CPU load or a slow first download can still lengthen one. While a bot is on
and Voice is audible, the chosen local voices are kept loaded from the cache, so the first reply
starts quickly. Kokoro and Piper run in a separate Node.js process; text reaches it over a
private channel, never on a command line.

**Known limits.** A chat that changes twice between checks, or closes quickly, can be missed.
Some permission prompts do not show as "waiting" in Orca's CLI, so Voice cannot announce them.
The CLI returns at most the last 100 entries of a chat and 100 items per bot. Replies delivered
only to a mailbox are not in the chat, so Voice does not read them.

## Development

Orca loads the plugin straight from its sources; there is no build step. TypeScript and the Node
typings are only for type checking.

```sh
git clone https://github.com/wizhelp/orca-voice
cd orca-voice
npm ci --ignore-scripts
npm run types        # writes Orca's typings to .orca/types
npm run typecheck
npm test             # orca plugin test: synthetic messages, no audio
npm run check        # orca plugin check
npm run validate     # orca plugin validate
orca plugin dev load . --json
```

A development folder loads as `local.voice`. The listing images in `docs/listing` are made from
sample bots with `node dev/harness/shoot.mjs` (needs Google Chrome); see
[docs/listing/README.md](docs/listing/README.md). See [CONTRIBUTING.md](CONTRIBUTING.md) to send
changes.

## Release process

Releases follow [semantic versioning](https://semver.org) and are listed in
[CHANGELOG.md](CHANGELOG.md). In short: set `version` in `orca-plugin.json`, move **Unreleased**
in the changelog to that version, merge to `main` once CI passes, then tag that commit `vX.Y.Z`
and push the tag. Orca installs the newest version tag, and the Orca plugin directory lists it
within about an hour. The full checklist is in [docs/releasing.md](docs/releasing.md).

## Licence and credits

Voice is released under the [MIT licence](LICENSE) by wizhelp.

It builds on the work of others, downloaded at run time under their own licences and listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md):
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and its
[ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache-2.0),
[Piper voices](https://huggingface.co/rhasspy/piper-voices) (public domain, CC0 and Unlicense
datasets), [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0),
[ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT) and
[eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL-3.0, downloaded separately and run in
its own process). ElevenLabs and the macOS voices are subject to their providers' terms.

If Voice is useful to you, a star on GitHub helps other Orca users find it.
