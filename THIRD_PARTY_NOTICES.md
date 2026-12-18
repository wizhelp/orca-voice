# Third-party notices

Voice is released under the [MIT License](LICENSE). This file lists the software and voice models
it downloads when it runs, and the file formats it follows.

## Downloaded at run time

None of the following is included in this repository. Voice downloads each at a pinned version
the first time it is needed, checks it against a hash in `src/piper/assets.mjs`, and keeps it
unmodified (apart from the voice metadata noted below) in `~/Library/Caches/orca-voice/v1`,
together with the licence files its publisher ships.

| Component | Version | Licence | Source | Used for |
| --- | --- | --- | --- | --- |
| [Kokoro-82M ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) | v1.0, uint8 (Apple silicon) or quantized (Intel and earlier caches) | Apache-2.0 | Hugging Face | Kokoro model, tokenizer and styles. |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime/tree/v1.21.1) (`onnxruntime-node`, `onnxruntime-common`) | 1.21.1 | MIT | npm registry | Runs Kokoro on the CPU. |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (`sherpa-onnx-node`, `sherpa-onnx-darwin-arm64` or `-x64` from npm) | 2.0.1 | Apache-2.0 | npm registry | Runs the Piper voice models on the CPU. |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) (inside the sherpa-onnx macOS package) | as bundled by sherpa-onnx 2.0.1 | MIT | npm registry | Neural network inference. |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng), WebAssembly build [`@echogarden/espeak-ng-emscripten`](https://github.com/echogarden-project/espeak-ng-emscripten) | 0.3.5 | GPL-3.0 | npm registry | Turns text into phonemes, for Piper and Kokoro. |

eSpeak NG is licensed under the GPL-3.0. Voice does not include or redistribute it: it is
downloaded from npm on your Mac, with its `COPYING` file, and run in Voice's separate speech
process. Its source is at the links above. For Spanish, Voice also has its own letter-to-sound
rules and uses them if eSpeak NG is unavailable.

To be read by sherpa-onnx, each downloaded Piper model gets a few metadata entries appended to its
local copy and a `tokens.txt` written beside it, following the
[sherpa-onnx Piper format](https://github.com/k2-fsa/sherpa-onnx/blob/master/scripts/piper/add_meta_data.py).
The model weights are not changed.

## Voices

### Kokoro

The [ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/1939ad2a8e416c0acfeecc08a694d14ef25f2231/README.md)
and [upstream weights](https://huggingface.co/hexgrad/Kokoro-82M) declare Apache-2.0.
The [upstream voice list](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)
lists no additional licence or attribution conditions for these six styles. Its grades estimate
training data quality and quantity. Spanish has no published grades there.

| Language | Style IDs | Published licence |
| --- | --- | --- |
| US English | `af_heart`, `am_michael` | Apache-2.0 |
| British English | `bf_emma`, `bm_george` | Apache-2.0 |
| Spanish | `ef_dora`, `em_alex` | Apache-2.0 |

Voice does not ship Apple voices or cloud models. Installed system voices and ElevenLabs services
remain subject to their providers’ terms.

### Piper

The Piper voice models come from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices)
(repository licence: MIT) at revision
[`890beba2`](https://huggingface.co/rhasspy/piper-voices/tree/890beba2eedb4aa016bdea94cd4f8b0b47dfd359).
Each model card names the dataset and its licence:

| Voice id | Model card | Dataset | Dataset licence | Training |
| --- | --- | --- | --- | --- |
| `en_US-ljspeech-high` (default English) | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/en/en_US/ljspeech/high/MODEL_CARD) | [LJ Speech](https://keithito.com/LJ-Speech-Dataset/) | Public domain | Trained from scratch |
| `en_GB-cori-high` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/en/en_GB/cori/high/MODEL_CARD) | [LibriVox](https://librivox.org) recordings | Public domain | Trained from scratch |
| `en_US-kristin-medium` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/en/en_US/kristin/medium/MODEL_CARD) | [LibriVox](https://librivox.org) recordings | Public domain | Trained from scratch |
| `en_US-ljspeech-medium` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/en/en_US/ljspeech/medium/MODEL_CARD) | [LJ Speech](https://keithito.com/LJ-Speech-Dataset/) | Public domain | Trained from scratch |
| `es_ES-davefx-medium` (default Spanish) | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/es/es_ES/davefx/medium/MODEL_CARD) | [OHF-Voice voice-datasets](https://github.com/OHF-Voice/voice-datasets) | CC0 | Fine-tuned from the CC0 `rdh` base model |
| `es_MX-ald-medium` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/es/es_MX/ald/medium/MODEL_CARD) | [Ald Mexican Spanish speech](https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset) | Unlicense | Fine-tuned from the CC0 `rdh` base model |

Voices whose cards carry research-only or non-commercial terms, or that were fine-tuned from such
a model (for example `en_US-lessac`, `en_US-ryan` and `es_AR-daniela`), are not offered.

## Development only

[TypeScript](https://github.com/microsoft/TypeScript) (Apache-2.0) and the
[Node.js typings](https://github.com/DefinitelyTyped/DefinitelyTyped) with
[undici-types](https://github.com/nodejs/undici) (MIT) are installed for type checking only and
are not part of the plugin.
