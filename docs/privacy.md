# Privacy

Voice is built to keep what your bots say on your Mac. With a local engine (Kokoro, Piper or
macOS), no text you hear leaves your computer. This page lists exactly what Voice reads, stores
and sends.

## What Voice reads

- **Bots you switched on, and nothing else.** About every five seconds Voice asks the Orca
  command-line tool that comes with Orca, read-only, for the needs-you items, changed chats,
  finished replies and waiting state of those bots. Each answer must carry the id and name of the
  bot you switched on, or it is ignored. Bots on paired Orca servers are read through Orca's own
  connection to them.
- **Bot pictures.** For local bots, Voice reads the bot's `bot.json` and, if there is one, its
  uploaded `avatar.png` from Orca's bot folder, after checking that the id and name match. They are
  shown in the panel only. Paired bots get a generic robot.
- **Whether you are at your Mac.** Voice asks macOS (`ioreg`) whether the screen is locked, who is
  at the console and how long you have been idle.

Voice never writes to chats, never reads terminals, project files or the screen, and never uses
the microphone.

## What Voice stores

| What | Where |
| --- | --- |
| Your settings, and the id, name and paired flag of each bot you switched on | Orca's plugin storage for Voice |
| Your ElevenLabs API key, if you saved one | Orca's encrypted plugin secrets, backed by the system keychain; never in settings or logs |
| The speech engines and voices you downloaded | `~/Library/Caches/orca-voice/v1` |
| Audio while it is spoken | In memory, streamed to the macOS player. Only the macOS voices write temporary audio files, in a private folder removed after use |
| The current spoken segment and up to 120 characters of the last completed segment per enabled bot | In memory only, displayed only on expanded cards and cleared when you mute or switch the bot off |

The panel keeps the last ten skip reasons in memory. Queue logs contain temporary event
numbers, event kinds, stages and reason codes. They omit bot names, chat IDs, prompts,
reply text and audio.

Replies are not saved. A crash while using the macOS voices can leave a temporary audio file in
the system temporary folder.

## What goes over the network

| When | Where | What |
| --- | --- | --- |
| First use of Kokoro or Piper | `registry.npmjs.org` | The speech engine packages, at pinned versions |
| First use of a Kokoro or Piper voice | `huggingface.co` | The voice model, at a pinned revision |
| Only with ElevenLabs enabled | `api.elevenlabs.io` | The text to speak and your API key; a request for your voice list |

Downloads carry no information about you beyond a normal web request. Each file is checked against
a hash in the source before it is used.

There is no analytics, tracking or telemetry.

## ElevenLabs

ElevenLabs is off until you save a key and press **Enable ElevenLabs**. Saving the key only fetches
your voice list. While it is enabled, Voice sends ElevenLabs the cleaned text of each sentence it
speaks: reply sentences, bot names, alerts and voice previews. Code, paths, links and text that
looks like a secret are removed first, but the filter is pattern-based and cannot recognise every
secret.

Voice uses a fixed address, refuses redirects and shows only short error messages. ElevenLabs
processes the text under its own terms and privacy policy. To stop, choose a local engine; to
delete the key, press **Remove key**.

## Who can hear it

Anyone near your Mac. Voice is silent while the Mac is locked, while another user is at the
console and after the idle time you choose, but it cannot know who else is in the room. Keep
bots with sensitive conversations switched off, or turn **Read full replies** off so Voice only
says who replied.

## Questions

Open an [issue](https://github.com/wizhelp/orca-voice/issues), or for anything security-related
use [private vulnerability reporting](https://github.com/wizhelp/orca-voice/security/advisories/new).
