// Text -> Piper phoneme input for sherpa-onnx.
//
// sherpa-onnx-node >= 2.0 no longer embeds espeak-ng: a Piper (VITS) voice only speaks pre-phonemized input
// (GenerationConfig.phonemeCodepoints, one codepoint array per sentence; calling it with plain text crashes the
// process). This module produces that input the way piper-phonemize does: the text is split into clauses, each clause
// is phonemized to IPA, and the clause punctuation (, . ? ! : ;) is kept as a phoneme so the voice phrases naturally.
//
// Phonemizer backends, best first:
//   "espeak"   espeak-ng compiled to WebAssembly (optional package `@echogarden/espeak-ng-emscripten`, GPL-3.0),
//              the phonemizer the Piper voices were trained with; all languages.
//   "rules-es" built-in Spanish letter-to-sound rules (g2p-es.mjs), no dependency; Spanish voices only.
// A voice with no usable backend is reported unavailable.
import { spanishToIpa } from "./g2p-es.mjs";

export const ESPEAK_MODULE = "@echogarden/espeak-ng-emscripten";
const CLAUSE_PUNCT = new Set([",", ".", "?", "!", ":", ";"]);
const SENTENCE_END = new Set([".", "?", "!"]);

/**
 * Splits text into clauses at punctuation followed by whitespace/end (pure). "1.5" and "42,65" stay whole;
 * "…" counts as ".", Spanish ¿ ¡ and quotes are dropped.
 * @returns {Array<{ text: string, punct: string, end: boolean }>}  end = the clause ends a sentence
 */
export function splitClauses(text) {
  const s = String(text ?? "").replace(/[¿¡«»“”"]/g, " ").replace(/…/g, ".").replace(/\s+/g, " ").trim();
  const out = [];
  let buf = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1];
    const isBreak = (CLAUSE_PUNCT.has(ch) || ch === "—" || ch === "–") && (next === undefined || next === " " || CLAUSE_PUNCT.has(next));
    if (!isBreak) { buf += ch; continue; }
    // collapse runs like "?!" / "..." : the first sentence mark wins, else the last mark
    let j = i;
    let punct = ch === "—" || ch === "–" ? "," : ch;
    while (j + 1 < s.length && CLAUSE_PUNCT.has(s[j + 1])) {
      j++;
      if (!SENTENCE_END.has(punct) && SENTENCE_END.has(s[j])) punct = s[j];
    }
    i = j;
    const t = buf.trim();
    if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, punct, end: SENTENCE_END.has(punct) });
    else if (out.length && SENTENCE_END.has(punct)) { out[out.length - 1].punct = punct; out[out.length - 1].end = true; }
    buf = "";
  }
  const t = buf.trim();
  if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, punct: "", end: true });
  if (out.length) out[out.length - 1].end = true;
  return out;
}

/** Cleans espeak IPA output: language-switch marks "(en)", line breaks, pause/boundary symbols (pure). */
export function cleanIpa(ipa) {
  return String(ipa ?? "")
    .replace(/\([a-z]{2,3}(?:-[a-z0-9]+)?\)/gi, "")
    .replace(/[_^$#]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Joins phonemized clauses into Piper sentences (pure): "ˈola" + "," + " " + "dˈonde estˈa" + "?".
 * @param {Array<{ ipa: string, punct: string, end: boolean }>} clauses
 * @returns {string[]}
 */
export function assembleSentences(clauses) {
  const out = [];
  let cur = "";
  for (const c of clauses) {
    const ipa = cleanIpa(c.ipa);
    if (ipa) cur += (cur && !cur.endsWith(" ") ? " " : "") + ipa;
    if (cur && c.punct && CLAUSE_PUNCT.has(c.punct)) cur += c.punct;
    if (c.end) {
      if (/[^\s.,;:?!]/u.test(cur)) out.push(cur.trim());
      cur = "";
    } else if (cur) {
      cur += " ";
    }
  }
  if (/[^\s.,;:?!]/u.test(cur)) out.push(cur.trim());
  return out;
}

/**
 * Piper sentences -> sherpa phonemeCodepoints (pure): NFD-decomposed codepoints that exist in the voice's
 * tokens (others are dropped), sentences without any phoneme dropped.
 * @param {string[]} sentences
 * @param {Map<string, number>|Set<string>} tokens  symbol -> id (tokens.txt)
 * @returns {number[][]}
 */
export function toCodepoints(sentences, tokens) {
  const has = (ch) => (tokens instanceof Map ? tokens.has(ch) : tokens.has(ch));
  const out = [];
  for (const s of sentences) {
    const cps = [];
    for (const ch of String(s).normalize("NFD")) {
      if (ch === "_" || ch === "^" || ch === "$") continue; // pad / BOS / EOS are added by sherpa
      if (has(ch)) cps.push(ch.codePointAt(0));
    }
    // at least one real phoneme (not only spaces/punctuation)
    if (cps.some((c) => !" .,;:?!".includes(String.fromCodePoint(c)))) out.push(cps);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------------
// espeak-ng (WebAssembly) backend

/**
 * Wraps an espeak-ng emscripten instance (`new module.eSpeakNGWorker()`): set_voice(name) + synthesize_ipa(text)
 * -> { code, ipa }, or convert_to_phonemes(text, true) -> string | pointer.
 */
export class EspeakBackend {
  constructor(instance, module = null) {
    this.instance = instance;
    this.module = module;
    this.voice = null;
    this.name = "espeak";
  }

  /** Loads the optional WASM package; resolves null when it is not installed. */
  static async load({ moduleName = ESPEAK_MODULE, importer = (n) => import(n), log = null } = {}) {
    let mod;
    try {
      mod = await importer(moduleName);
    } catch (err) {
      if (log) log.debug?.("espeak-ng WASM not available", { module: moduleName, error: String(err?.message ?? err) });
      return null;
    }
    const factory = mod?.default ?? mod;
    if (typeof factory !== "function") return null;
    const m = await factory();
    if (!m || typeof m.eSpeakNGWorker !== "function") throw new Error(`${moduleName}: no eSpeakNGWorker in the module`);
    return new EspeakBackend(new m.eSpeakNGWorker(), m);
  }

  supports() { return true; }

  setVoice(voice) {
    if (this.voice === voice) return;
    const r = this.instance.set_voice(voice);
    if (typeof r === "number" && r !== 0) throw new Error(`espeak-ng has no voice "${voice}" (code ${r})`);
    this.voice = voice;
  }

  /** One clause of plain text -> IPA. */
  ipa(text, voice) {
    this.setVoice(voice);
    const inst = this.instance;
    if (typeof inst.synthesize_ipa === "function") {
      const r = inst.synthesize_ipa(text);
      if (r && typeof r === "object") {
        if (r.code && r.code !== 0) throw new Error(`espeak-ng failed (code ${r.code})`);
        return String(r.ipa ?? "");
      }
      return String(r ?? "");
    }
    if (typeof inst.convert_to_phonemes === "function") {
      const r = inst.convert_to_phonemes(text, true);
      if (typeof r === "string") return r;
      if (r && typeof r.ptr === "number" && this.module?.UTF8ToString) return this.module.UTF8ToString(r.ptr);
    }
    throw new Error("espeak-ng instance has no phonemizer method");
  }
}

// ------------------------------------------------------------------------------------------------------------------
// built-in Spanish rules backend

export class SpanishRulesBackend {
  constructor() { this.name = "rules-es"; }
  /** espeak voice names of Spanish voices: "es", "es-419", "es-mx"... */
  supports(espeakVoice) { return /^es(\b|-|_|$)/i.test(String(espeakVoice ?? "")); }
  ipa(text, espeakVoice) {
    const latam = !/^es$/i.test(String(espeakVoice ?? "es")) && !/^es[-_]es$/i.test(String(espeakVoice));
    return spanishToIpa(text, { variant: latam ? "419" : "es" });
  }
}

// ------------------------------------------------------------------------------------------------------------------

/**
 * Text -> phonemeCodepoints for one voice.
 * @param {string} text
 * @param {{ backend: { ipa(text, voice): string }, espeakVoice: string, tokens: Map<string, number> }} o
 * @returns {{ sentences: string[], codepoints: number[][] }}
 */
export function phonemizeText(text, { backend, espeakVoice, tokens }) {
  const clauses = splitClauses(text).map((c) => ({ ...c, ipa: backend.ipa(c.text, espeakVoice) }));
  const sentences = assembleSentences(clauses);
  return { sentences, codepoints: toCodepoints(sentences, tokens) };
}

/**
 * Picks the best available backend for a voice: espeak when installed, else built-in rules when they cover the
 * language, else null.
 * @param {string} espeakVoice
 * @param {{ espeak?: EspeakBackend|null, prefer?: "auto"|"espeak"|"rules" }} [o]
 */
export function chooseBackend(espeakVoice, { espeak = null, prefer = "auto" } = {}) {
  const rules = new SpanishRulesBackend();
  if (prefer === "rules" && rules.supports(espeakVoice)) return rules;
  if (espeak) return espeak;
  if (rules.supports(espeakVoice)) return rules;
  return null;
}
