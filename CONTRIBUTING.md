# Contributing

Thanks for helping improve Voice. Bug reports, fixes and new voices are welcome.

## Before you start

- For anything larger than a small fix, open an issue first so we can agree on the approach.
- Report security problems privately, as described in [SECURITY.md](SECURITY.md), not in an issue.
- By contributing you agree that your work is released under the [MIT License](LICENSE) and that
  you follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

You need macOS, Orca 1.4.274 or newer and Node.js 22 or newer.

```sh
git clone https://github.com/wizhelp/orca-voice
cd orca-voice
npm ci --ignore-scripts
npm run types
orca plugin dev load . --json
```

Orca loads the plugin from its sources and reloads it when you save. The development copy is
called `local.voice`; `orca plugin logs local.voice --json` shows its logs.

## Before you open a pull request

Run the same checks as CI. All must pass and must not change any tracked file:

```sh
npm run typecheck
npm test
npm run check
npm run validate
git status --porcelain   # should print nothing
```

- Keep changes focused, and add or update a test in `src/*.test.ts` for behaviour you change. Tests
  use synthetic messages; never paste real chats, bot names, ids, paths or hostnames into them.
- Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
- Never commit downloaded models, audio, `node_modules/`, `.orca/`, logs or screenshots that show
  private data.

## Text that reaches a process

Bot replies are untrusted text. Keep these rules:

- Call programs with `execFile` and an argument array, never through a shell.
- Never put reply text in a command line. It goes to the speech process over Node's IPC channel.
- Validate ids and names before passing them as arguments (see `src/bots.ts`).

## Adding a voice

A voice must come from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) and its
model card must allow public and commercial use: a public-domain, CC0, CC-BY, MIT, Apache-2.0 or
similar dataset, and no fine-tuning from a model with research-only or non-commercial terms. Add
the exact size and SHA-256 of the `.onnx` and `.onnx.json` files at the pinned revision to
`src/piper/assets.mjs`, the option to `src/panel.tsx`, and a row to the voice tables in
`README.md` and `THIRD_PARTY_NOTICES.md`.

## Releasing (maintainers)

1. Update `version` in `orca-plugin.json` and move **Unreleased** in `CHANGELOG.md` to the new
   version with today's date.
2. Merge to `main` and wait for CI to pass.
3. Tag that commit on `main` and push the tag:
   `git tag -a v0.2.0 -m v0.2.0 && git push origin v0.2.0`.
4. For a catalog, `orca plugin release-entry . --json` prints the entry for that commit.
