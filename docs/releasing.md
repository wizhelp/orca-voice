# Releasing

Voice is released from `main`. A release is a `vX.Y.Z` tag on a commit whose `orca-plugin.json`
has the same `version`. Orca installs the newest version tag, and the Orca plugin directory lists
it automatically.

## Checklist

1. **Version.** Set `version` in `orca-plugin.json`, `package.json` and `package-lock.json`. Use
   [semantic versioning](https://semver.org): a patch for fixes and documentation, a minor version
   for new features, a major version for changes that break existing setups.
2. **Changelog.** Move **Unreleased** in [CHANGELOG.md](../CHANGELOG.md) to the new version with
   today's date, and add its compare link at the bottom.
3. **Listing images.** If the panel looks different, run `node dev/harness/shoot.mjs` and check
   the images in `docs/listing` (see [listing/README.md](listing/README.md)).
4. **Checks.** Run them as CI does; all must pass and change no tracked file:

   ```sh
   npm run typecheck && npm test && npm run check && npm run validate
   git status --porcelain   # prints nothing
   ```

5. **Merge** the pull request to `main` once CI is green.
6. **Tag** the merge commit on `main` and push the tag:

   ```sh
   git switch main && git pull
   git tag -a v0.5.1 -m v0.5.1
   git push origin v0.5.1
   ```

7. **Check the listing.** Within about an hour the plugin directory picks up the tag. Its status,
   and anything to fix, is at
   [orca.dev/plugins/wizhelp/orca-voice](https://orca.dev/plugins/wizhelp/orca-voice).

A version, once listed, can never change: the directory records each version's commit and content
hash, and refuses a tag that moves. Fix a mistake with a new patch version.

## How Voice gets into the Orca plugin directory

There is no form or pull request. The community catalog
([stablyai/orca-community-plugins](https://github.com/stablyai/orca-community-plugins)) is built
automatically from public GitHub repositories that have:

- the `orca-plugin` topic,
- a valid `orca-plugin.json` (manifest format 2) and a licence,
- a `vX.Y.Z` tag, and no binaries, archives or symlinks in the plugin.

It copies the icon, cover and screenshots from the tagged release, and lists the plugin as
**Community · unreviewed**. `orca plugin release-entry . --json` prints the entry a hand-made
catalog would use for the current commit.

## Repository settings

- **About:** description, website and topics as below.
- **Topics:** `orca-plugin` (this is what lists the plugin), `orca`, `text-to-speech`, `tts`,
  `read-aloud`, `speech-synthesis`, `voice`, `kokoro`, `kokoro-tts`, `piper-tts`, `elevenlabs`,
  `macos`, `offline`, `ai-agents`.
- **Social preview:** upload [listing/social-preview.png](listing/social-preview.png) under
  Settings → General → Social preview. GitHub has no API for it.
- **Private vulnerability reporting:** turn it on under Settings → Security once the repository
  is public (`gh api -X PUT repos/wizhelp/orca-voice/private-vulnerability-reporting`);
  [SECURITY.md](../SECURITY.md) links to it.

## Background playback check

1. Enable a sample bot and a local voice, leave Voice unmuted, then close the sidebar.
2. Quit and reopen Orca. Keep the sidebar closed, stay at the unlocked Mac, and let Voice
   take its first snapshot. Check that the plugin is running with `orca plugin list`.
3. Ask the sample bot for a new reply. Confirm it plays once, then try a new alert.
   No earlier history should play. Repeat after leaving the panel closed for several minutes.
4. To check a cold activation without quitting, disable and re-enable the plugin. The CLI's
   `plugin restart` stops a worker until its next trigger and does not simulate app startup.
