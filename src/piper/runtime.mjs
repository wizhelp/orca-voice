// Adapted from an earlier MIT-licensed project. See THIRD_PARTY_NOTICES.md.
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { parseTokens, parseVoiceConfig, voiceFiles } from "./files.mjs";
import { EspeakBackend, chooseBackend, phonemizeText, ESPEAK_MODULE } from "./phonemize.mjs";

/** sherpa-onnx OfflineTts config for a Piper voice (pure). */
export function vitsConfig(files, cfg = {}, { numThreads = 2 } = {}) {
  if (!files?.model || !files?.tokens) throw new TypeError("vitsConfig: model and tokens paths are required");
  return {
    model: {
      vits: {
        model: files.model,
        tokens: files.tokens,
        noiseScale: Number.isFinite(cfg.noiseScale) ? cfg.noiseScale : 0.667,
        noiseScaleW: Number.isFinite(cfg.noiseW) ? cfg.noiseW : 0.8,
        lengthScale: Number.isFinite(cfg.lengthScale) ? cfg.lengthScale : 1,
      },
      numThreads: Math.max(1, Math.floor(Number(numThreads) || 1)),
      provider: "cpu",
      debug: 0,
    },
    maxNumSentences: 1,
    silenceScale: 0.2,
  };
}

/** Clamp a speech rate to what sounds natural (pure). */
export function clampSpeed(speed) {
  const s = Number(speed);
  return Number.isFinite(s) && s > 0 ? Math.min(2, Math.max(0.5, s)) : 1;
}

/**
 * Loaded voices + phonemizers; independent of worker plumbing so it can be tested with a fake sherpa.
 */
export class PiperRuntime {
  /**
   * @param {object} o
   * @param {() => object} o.loadSherpa  returns the sherpa-onnx-node module
   * @param {number} [o.numThreads=2] [o.maxVoices=2]
   * @param {"auto"|"espeak"|"rules"} [o.prefer="auto"]
   * @param {() => Promise<object|null>} [o.loadEspeak]  espeak backend loader (null when not installed)
   */
  constructor({ loadSherpa, numThreads = 2, maxVoices = 2, prefer = "auto", loadEspeak = () => EspeakBackend.load() } = {}) {
    this._loadSherpa = loadSherpa;
    this.sherpa = null;
    this.numThreads = numThreads;
    this.maxVoices = Math.max(1, maxVoices);
    this.prefer = prefer;
    this._loadEspeak = loadEspeak;
    this._espeak = undefined; // undefined = not tried yet
    this.voices = new Map(); // id -> { tts, tokens, cfg, backend, used }
  }

  async espeak() {
    if (this._espeak === undefined) {
      try { this._espeak = await this._loadEspeak(); } catch { this._espeak = null; }
    }
    return this._espeak;
  }

  async load({ id, dir }) {
    const have = this.voices.get(id);
    if (have) { have.used = performance.now(); return have.info; }
    const t0 = performance.now();
    const files = voiceFiles(dir, id);
    const cfg = parseVoiceConfig(await readFile(files.config, "utf8"));
    const tokens = parseTokens(await readFile(files.tokens, "utf8"));
    const espeakVoice = cfg.espeakVoice ?? id.slice(0, 2);
    if (cfg.phonemeType && cfg.phonemeType !== "espeak") {
      throw Object.assign(new Error(`voice ${id} uses phoneme type "${cfg.phonemeType}" (only espeak-style Piper voices are supported)`), { code: "UNSUPPORTED_VOICE" });
    }
    const backend = chooseBackend(espeakVoice, { espeak: this.prefer === "rules" ? null : await this.espeak(), prefer: this.prefer });
    if (!backend) {
      throw Object.assign(new Error(`no phonemizer for "${espeakVoice}" (install ${ESPEAK_MODULE} for this language)`), { code: "NO_PHONEMIZER" });
    }
    if (!this.sherpa) this.sherpa = this._loadSherpa();
    let tts;
    try {
      tts = new this.sherpa.OfflineTts(vitsConfig(files, cfg, { numThreads: this.numThreads }));
    } catch (err) {
      throw Object.assign(new Error(`voice ${id} failed to load: ${err?.message ?? err}`), { code: "LOAD_FAILED" });
    }
    const entry = { tts, tokens, cfg, backend, espeakVoice, used: performance.now(), info: null };
    // warm-up: the first generate allocates the ONNX Runtime arenas
    this._generate(entry, [[tokens.has("a") ? "a".codePointAt(0) : [...tokens.keys()].find((k) => /\p{L}/u.test(k)).codePointAt(0)]], 1);
    entry.info = {
      id, sampleRate: tts.sampleRate || cfg.sampleRate, numSpeakers: tts.numSpeakers ?? cfg.numSpeakers,
      espeakVoice, phonemizer: backend.name, loadMs: Math.round(performance.now() - t0),
    };
    this.voices.set(id, entry);
    this._evict();
    return entry.info;
  }

  _evict() {
    while (this.voices.size > this.maxVoices) {
      let oldest = null;
      for (const [k, v] of this.voices) if (!oldest || v.used < oldest[1].used) oldest = [k, v];
      this.voices.delete(oldest[0]); // native memory is released by GC
    }
  }

  unload(id) { this.voices.delete(id); }

  _generate(entry, codepoints, speed, sid = 0) {
    const GenerationConfig = this.sherpa.GenerationConfig;
    const generationConfig = GenerationConfig
      ? new GenerationConfig({ phonemeCodepoints: codepoints, sid, speed })
      : { phonemeCodepoints: codepoints, sid, speed };
    // enableExternalBuffer:false — Electron's V8 memory cage rejects native external ArrayBuffers ("External buffers
    // are not allowed"); sherpa then copies the samples into a regular buffer, which also works under plain node.
    return entry.tts.generate({ text: "", sid, speed, generationConfig, enableExternalBuffer: false });
  }

  /** -> { samples: Float32Array, sampleRate, phonemizeMs, synthMs, sentences } | { empty: true } */
  synth({ id, text, speed = 1, sid = 0 }) {
    const entry = this.voices.get(id);
    if (!entry) throw new Error(`voice ${id} is not loaded`);
    entry.used = performance.now();
    const t0 = performance.now();
    const { sentences, codepoints } = phonemizeText(text, { backend: entry.backend, espeakVoice: entry.espeakVoice, tokens: entry.tokens });
    const t1 = performance.now();
    if (!codepoints.length || codepoints.some((c) => !c.length)) return { empty: true, sentences };
    const sp = clampSpeed(speed);
    const sidOk = Number.isInteger(sid) && sid >= 0 && sid < (entry.info?.numSpeakers ?? 1) ? sid : 0;
    const audio = this._generate(entry, codepoints, sp, sidOk);
    const t2 = performance.now();
    const samples = new Float32Array(audio.samples.length);
    samples.set(audio.samples); // own copy: sherpa's buffer may be external (not transferable)
    return {
      samples, sampleRate: audio.sampleRate || entry.info.sampleRate, sentences,
      phonemizeMs: Math.round((t1 - t0) * 10) / 10, synthMs: Math.round(t2 - t1),
    };
  }
}
