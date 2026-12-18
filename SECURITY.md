# Security policy

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/wizhelp/orca-voice/security/advisories/new)
("Report a vulnerability" on the Security tab), not in a public issue. If that form is not
available, email business@wizhelp.net. Include the version, what you did and what happened. We
aim to reply within a week.

## What Voice does with your data

- Voice runs as an Orca trusted worker with your user account's access. It uses `storage:own` for
  options and selected bots and `secrets:own` for an optional ElevenLabs key. The key goes
  directly to Orca’s encrypted secret storage, never into options or logs.
- It reads bot chats and items through the Orca CLI, read-only, and only for bots you switch on.
  It never writes to chats, never reads terminals or screens and synthesizes locally by default.
- To show local avatars, Voice reads the matching bot’s metadata and, for uploaded pictures,
  its PNG. It checks the bot identity and uses fixed file locations. Paired bots use a generic
  icon. No additional network access is needed for pictures.
- Enabling ElevenLabs sends spoken text to `https://api.elevenlabs.io`. Voice uses a fixed
  origin, refuses redirects and displays only sanitized errors. Removing the key switches
  active cloud speech back to local playback.
- Local text reaches the speech process over Node's private IPC channel or standard input, never as a command-line
  argument. All programs (`orca`, `ioreg`, `afplay`, `say`, `tar`, `node`) are started without a shell.
- Downloads (the speech engine from the npm registry and voices from Hugging Face) use fixed HTTPS
  URLs at pinned versions and are checked against hashes in the source before they are unpacked or
  loaded.
- Each spoken sentence is written to a temporary WAV file readable only by you and deleted after
  playback. A crash can leave one behind in the system temporary folder.

## Out of scope

- Anyone near the Mac can hear what Voice reads. Its filter for code and credentials is
  pattern-based and cannot catch every secret; keep sensitive bots switched off.
- Issues in Orca, sherpa-onnx, eSpeak NG or the Piper voices themselves: please report those
  upstream.
