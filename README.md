# Voice for Orca

Hear the Orca bots you choose read their replies aloud, with local voices on your Mac.

Voice is an [Orca](https://github.com/stablyai/orca) plugin. When a bot you switched on finishes
a reply, Voice reads it to you in English or Spanish with [Piper](https://github.com/rhasspy/piper)
neural voices that run on your Mac. When a bot asks you something, or one of its items needs you,
you hear a short alert instead. It only speaks while you are at the Mac, and nothing it reads
leaves your machine.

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
- **Local.** Speech is made on your Mac by an open-source engine. No cloud voices, no accounts.

## Requirements

- macOS on Apple silicon or Intel. On other systems the plugin loads but stays silent.
- Orca desktop 1.4.274 or newer, installed in `/Applications`.
- Node.js 22 or newer at `/opt/homebrew/bin/node` (Homebrew) or `/usr/local/bin/node` (the
  installer from [nodejs.org](https://nodejs.org) or Homebrew on Intel). Voice runs the speech
  engine in its own Node process, because macOS does not let Orca load the engine's native library
  itself. Node from a version manager (nvm, fnm, volta) is not found unless one of those two
  paths points to it.
- About 230 MB of disk space for the engine and the two default voices.

## Install

```sh
orca plugin install wizhelp/orca-voice
```

Or open **Settings → Plugins** in Orca and install `wizhelp/orca-voice` from there. Orca shows
what the plugin may do and asks you to approve it (see [Access](#access-it-asks-for)).

To install a specific release: `orca plugin install wizhelp/orca-voice@v0.2.0`.

## First run

1. Open **Voice** from the speaker icon in Orca's right sidebar.
2. Turn the volume down a little and press **Preview** beside English. The first press downloads the speech
   engine (about 57 MB) and the English voice (about 113 MB). Progress shows under **Mute all**.
   When it is done you hear "Voice is ready."
3. Press **Preview** beside Spanish to download and try the Spanish voice (about 61 MB).

Downloads come from the npm registry (the engine) and from Hugging Face (the voices), at pinned
versions. Each file is checked against a SHA-256 or SHA-512 hash in the source before it is used.
They are kept in `~/Library/Caches/orca-voice/v1` and only downloaded once.

## Switch a bot on

1. Open **Voice**. Bots load automatically, including those on paired Orca servers. Press
   **Test** on a card to hear a sample without enabling the bot.
2. Switch on the bot you want to hear. It covers that bot's Home and every open chat it has.
3. Ask that bot something. When its reply is complete, Voice reads it.

Voice takes a first look when you switch a bot on and stays quiet about anything that was already
there. Only replies and items that arrive after that are spoken. Press the refresh button after
you create a bot or pair a server.

## Controls and settings

Settings persist across restarts. The panel shows the last spoken line for each enabled bot
in memory only. Muting or switching the bot off clears it.

[Light panel](docs/light.png) · [Dark panel](docs/dark.png)

| Control | What it does |
| --- | --- |
| **Mute all** | Stops speech, clears the queue and stops checking bots until you unmute. Also the status bar item and the palette command **Voice: Mute or unmute**. |
| **Skip** | Stops the reply being read now. Also **Voice: Skip the current announcement**. |
| Bot switches | Which bots you hear. All off by default. |
| **Read full replies** | On: read the whole reply. Off: alerts only ("Builder replied."). |
| **Agent mail replies** | Off by default. Include final chat replies to other agents. Orca labels their prompts as user messages too. |
| **English** / **Spanish** | The voice for each language. See [Voices](#voices). |
| **Volume** | 0 to 100 %. 0 works like mute. Default 35 %. |
| **Speed** | 60 to 160 %. Default 105 %. |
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

Speech is made one sentence ahead of playback, so a long reply starts quickly. A queue holds up to
eight alerts; a newer alert from the same chat replaces an older one, and an alert that waits more
than 90 seconds is dropped. Voice checks that you are at the Mac before it queues a reply, before
it plays, and about every second while it speaks. If you are not, the speech is dropped, not saved
for later.

## Privacy

- **Everything stays on your Mac.** Text is turned into speech by a local Node process and played
  with macOS `afplay`. No chat text is sent to any service, logged or saved in settings.
- **Network use** is limited to the one-time downloads above and the Orca CLI calls. For a bot on
  a paired Orca server, those calls go over the connection Orca already has to that server.
- **What is stored:** your settings and the id, name and paired flag of each bot you switched on,
  in Orca's plugin storage. Each spoken sentence becomes a temporary WAV file readable only by you,
  deleted as soon as it has played.
- **Anyone near your Mac can hear it.** Voice skips text that looks like a password, token, key or
  code, but it cannot recognise every secret. Keep bots with sensitive conversations switched off,
  or turn **Read full replies** off.

## Access it asks for

| Access | Why |
| --- | --- |
| Run its own code (trusted worker) | To call the Orca CLI read-only, check whether the Mac is locked or idle (`ioreg`), download and verify the engine and voices, run the speech engine in a Node process and play audio with `afplay`. A worker runs with your user account's access; the source is in this repository. |
| `storage:own` | To remember your settings and the bots you switched on. This is the only plugin capability it asks for. |

It asks for no terminal, agent, workspace, microphone, notification or secret access. The status
bar item, shown once a bot is switched on, mutes and unmutes without opening the panel.

## Voices

The voices come from the official [Piper voices](https://huggingface.co/rhasspy/piper-voices)
collection, pinned to one revision. None are included in this repository; each is downloaded the
first time you use it.

| Language | Voice | Quality | Size | Dataset licence |
| --- | --- | --- | --- | --- |
| English (US), **default** | LJ Speech | high | 113 MB | Public domain |
| English (UK) | Cori | high | 113 MB | Public domain (LibriVox) |
| English (US) | Kristin | medium | 61 MB | Public domain (LibriVox) |
| English (US) | LJ Speech | medium | 61 MB | Public domain |
| Spanish (Spain), **default** | DaveFX | medium | 61 MB | CC0 |
| Spanish (Mexico) | Claude | high | 61 MB | Apache-2.0 |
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
- **Node.js must be at one of two fixed paths** (see [Requirements](#requirements)).
- **Language detection** is per sentence and tuned for English and Spanish. Very short or mixed
  sentences follow the language of the one before.
- **Not every waiting state is visible.** Some permission prompts do not show up as "waiting" in
  Orca's CLI, so Voice cannot announce them.
- The CLI returns at most the last 100 entries of a chat and 100 items per bot per check.
- Skipping code and secrets is based on patterns. Unusual formats can slip through or be skipped.

## Troubleshooting

| You see or hear | Try |
| --- | --- |
| "Speech failed. Check Node, voice download and audio output" | Check that `/opt/homebrew/bin/node --version` or `/usr/local/bin/node --version` prints v22 or newer. Check your network for the first download, and your sound output. |
| "Could not list bots. Check the local Orca CLI." | Check that Orca is in `/Applications` and that `orca bot list` works in a terminal. Update Orca if the command is missing. |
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
