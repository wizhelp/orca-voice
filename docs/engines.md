# Engines and voices

Voice can speak with four engines. Choose one in the panel under **Engine**; each language
(English and Spanish) has its own voice. Speed, pauses and volume apply to every engine.

| Engine | Runs | Download | Needs | Best for |
| --- | --- | --- | --- | --- |
| [Kokoro-82M](#kokoro-82m) | On your Mac's CPU, offline | Engine and a 177 MB model (92 MB on Intel), once | Node.js 22+ | The most natural local voices (default for English) |
| [Piper](#piper) | On your Mac's CPU, offline | Engine and 60–115 MB per voice, once | Node.js 22+ | Small, fast voices (default for Spanish) |
| [macOS](#macos-voices) | On your Mac, offline | None | Nothing extra | No downloads; uses voices you already have |
| [ElevenLabs](#elevenlabs) | In the cloud | None | Account and API key | Cloud voices from your ElevenLabs account |

Kokoro and Piper are started with the Node.js that Homebrew or the nodejs.org installer puts in
`/opt/homebrew/bin` or `/usr/local/bin`; a Node.js that only a version manager provides is not
found. Downloads go to `~/Library/Caches/orca-voice/v1`. Allow about 550 MB for the default
English and Spanish voices.

Every download comes from a fixed address at a pinned version (the npm registry for the engines,
Hugging Face for the voices) and is checked against a SHA-256 or SHA-512 hash in
[`src/piper/assets.mjs`](../src/piper/assets.mjs) before it is used.

## Kokoro-82M

[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) is a small open text-to-speech model with
natural-sounding voices. Voice runs its
[ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) with ONNX Runtime on
the CPU: the 8-bit model (177 MB), which is much faster on Apple silicon, or the quantized model
(92 MB) on Intel. A Mac that already has the quantized model from an earlier version downloads the
8-bit one on its next Kokoro play, and keeps using the old one if that download fails.

| Language | Voices | Licence |
| --- | --- | --- |
| US English | Heart (default), Michael | Apache-2.0 |
| British English | Emma, George | Apache-2.0 |
| Spanish | Dora, Alex | Apache-2.0 |

Kokoro's publisher grades the English voices by the quality of their training data but publishes
no grades for Spanish, so Spanish defaults to Piper DaveFX. Try Dora or Alex to use one engine for
both languages.

## Piper

[Piper](https://github.com/rhasspy/piper) voices are compact neural voices. Voice runs them with
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). They come from
[rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices), pinned to revision
[`890beba2`](https://huggingface.co/rhasspy/piper-voices/tree/890beba2eedb4aa016bdea94cd4f8b0b47dfd359).

| Language | Voice | Quality | Size | Dataset licence |
| --- | --- | --- | --- | --- |
| English (US), default | LJ Speech | high | 113 MB | Public domain |
| English (UK) | Cori | high | 113 MB | Public domain (LibriVox) |
| English (US) | Kristin | medium | 61 MB | Public domain (LibriVox) |
| English (US) | LJ Speech | medium | 61 MB | Public domain |
| Spanish (Spain), default | DaveFX | medium | 61 MB | CC0 |
| Spanish (Mexico) | ALD | medium | 61 MB | Unlicense |

Only voices whose model cards allow public and commercial use are offered. Voices with
research-only or non-commercial terms, or fine-tuned from such a voice (for example Lessac, Ryan
and Daniela), are left out. The model card of each voice is linked in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md#piper).

## macOS voices

The macOS engine speaks with the English and Spanish voices installed on your Mac, the ones
listed by `say -v '?'`. **Automatic** uses Samantha for English and Mónica for Spanish when they
are installed, otherwise the first installed voice for that language.

For better quality, download an Enhanced or Premium voice: **System Settings → Accessibility →
Spoken Content → System voice → Manage Voices**. Then close and reopen the Voice panel. Siri
voices are not available to apps. These voices are part of macOS and used under Apple's terms.

## ElevenLabs

[ElevenLabs](https://elevenlabs.io) streams speech from its Flash v2.5 multilingual model, using
voices from your own account. It needs an API key with voice read and text-to-speech permission,
and usage may cost credits. Speed is limited to 70–120 %.

When enabled, the text Voice speaks is sent to `api.elevenlabs.io`; see
[privacy](privacy.md#elevenlabs). If a request fails, Voice finishes that announcement with your
Mac's voices.

## How text is prepared

Before any engine speaks, Voice:

- removes code blocks, inline code, shell commands, file paths, links, hashes and text that looks
  like a password, token or key;
- joins lines that only wrap, and reads headings, list items and table rows as sentences, with
  longer pauses after list items and longer still after paragraphs and headings (**Pauses**:
  Short, Natural or Long, scaled to the speed);
- expands common numbers, units, abbreviations and symbols in English and Spanish;
- detects the language of each sentence; very short or mixed sentences follow the one before.

The filter is pattern-based. Unusual formats can slip through or be skipped.

## Following playback

The audio player reports its sample position, adjusted for output latency. Voice estimates
the current word from the fraction of the segment played. For ElevenLabs, the first streamed
chunk can play before the total duration is known. Voice estimates that chunk’s share and
continues from there as the remaining audio plays.

Speed is set at synthesis time to preserve the voice’s pitch. Volume uses a quadratic gain
curve at the player. At 50% the amplitude is one quarter of full scale, about −12 dB.
Changing the volume also affects audio already scheduled for playback.
