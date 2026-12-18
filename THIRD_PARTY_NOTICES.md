# Third-party notices

Voice is released under the [MIT License](LICENSE). This file lists the code it adapts and the
software and voice models it downloads when it runs.

## Code adapted in this repository

Parts of the speech pipeline were adapted from an earlier, unpublished project by the same author,
released under the MIT License: the Spanish letter-to-sound rules (`src/piper/g2p-es.mjs`), the
phonemizer (`src/piper/phonemize.mjs`), the Piper runtime and voice file checks
(`src/piper/runtime.mjs`, `src/piper/files.mjs`), sentence boundaries (`src/sentence.mjs`) and the
English and Spanish word lists in `src/text.ts`. Its notice:

```text
MIT License

Copyright (c) 2026 Navi contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Downloaded at run time

None of the following is included in this repository. Voice downloads each at a pinned version
the first time it is needed, checks it against a hash in `src/piper/assets.mjs`, and keeps it
unmodified (apart from the voice metadata noted below) in `~/Library/Caches/orca-voice/v1`,
together with the licence files its publisher ships.

| Component | Version | Licence | Source | Used for |
| --- | --- | --- | --- | --- |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (`sherpa-onnx-node`, `sherpa-onnx-darwin-arm64` or `-x64` from npm) | 2.0.1 | Apache-2.0 | npm registry | Runs the Piper voice models on the CPU. |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) (inside the sherpa-onnx macOS package) | as bundled by sherpa-onnx 2.0.1 | MIT | npm registry | Neural network inference. |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng), WebAssembly build [`@echogarden/espeak-ng-emscripten`](https://github.com/echogarden-project/espeak-ng-emscripten) | 0.3.5 | GPL-3.0 | npm registry | Turns text into phonemes, the way the Piper voices were trained. |

eSpeak NG is licensed under the GPL-3.0. Voice does not include or redistribute it: it is
downloaded from npm on your Mac, with its `COPYING` file, and run in Voice's separate speech
process. Its source is at the links above. For Spanish, Voice also has its own letter-to-sound
rules and uses them if eSpeak NG is unavailable.

To be read by sherpa-onnx, each downloaded Piper model gets a few metadata entries appended to its
local copy and a `tokens.txt` written beside it, following the
[sherpa-onnx Piper format](https://github.com/k2-fsa/sherpa-onnx/blob/master/scripts/piper/add_meta_data.py).
The model weights are not changed.

## Voices

The voice models come from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices)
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
| `es_MX-claude-high` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/es/es_MX/claude/high/MODEL_CARD) | [HirCoir Piper-TTS-Spanish](https://huggingface.co/spaces/HirCoir/Piper-TTS-Spanish) | Apache-2.0 | Not stated on the card |
| `es_MX-ald-medium` | [card](https://huggingface.co/rhasspy/piper-voices/blob/890beba2eedb4aa016bdea94cd4f8b0b47dfd359/es/es_MX/ald/medium/MODEL_CARD) | [Ald Mexican Spanish speech](https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset) | Unlicense | Fine-tuned from the CC0 `rdh` base model |

Voices whose cards carry research-only or non-commercial terms, or that were fine-tuned from such
a model (for example `en_US-lessac`, `en_US-ryan` and `es_AR-daniela`), are not offered.

## Development only

[TypeScript](https://github.com/microsoft/TypeScript) (Apache-2.0) and the
[Node.js typings](https://github.com/DefinitelyTyped/DefinitelyTyped) with
[undici-types](https://github.com/nodejs/undici) (MIT) are installed for type checking only and
are not part of the plugin.
