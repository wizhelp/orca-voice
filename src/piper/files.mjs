// Adapted from an earlier MIT-licensed project. See THIRD_PARTY_NOTICES.md.
import { join } from "node:path";

/** Paths of a voice's files inside its folder (pure). */
export function voiceFiles(dir, id) {
  return { model: join(dir, `${id}.onnx`), config: join(dir, `${id}.onnx.json`), tokens: join(dir, "tokens.txt") };
}
/**
 * tokens.txt of a Piper model: "<symbol> <id>" per line; the space symbol's line is "  3" (pure).
 * The ids are 0..n-1 but not necessarily in line order: several official sherpa-onnx archives (en_US-ljspeech,
 * it_IT-paola, es_MX-claude-high) list them in phoneme_id_map order, starting with the space line "  3".
 * sherpa-onnx exits the process on a malformed token file, so it is checked before loading: every line must be
 * "<one symbol> <id>", and the ids must be exactly 0..n-1 (no gaps, no duplicates).
 * @returns {Map<string, number>} symbol -> id
 */
export function parseTokens(text) {
  const map = new Map();
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  if (!lines.length) throw new Error("tokens.txt is empty");
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const m = /^(.*?)\s(\d+)$/u.exec(lines[i]);
    if (!m) throw new Error(`tokens.txt line ${i + 1} is malformed`);
    const id = Number(m[2]);
    if (id >= lines.length) throw new Error(`tokens.txt line ${i + 1}: id ${id} out of range (${lines.length} tokens)`);
    if (seen.has(id)) throw new Error(`tokens.txt line ${i + 1}: duplicate id ${id}`);
    seen.add(id);
    const sym = m[1] === "" ? " " : m[1];
    if ([...sym].length !== 1) throw new Error(`tokens.txt line ${i + 1}: expected one symbol, got "${sym}"`);
    if (!map.has(sym)) map.set(sym, id);
  }
  return map;
}


/** Voice config facts from <id>.onnx.json (pure parse). */
export function parseVoiceConfig(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error("voice .onnx.json is not valid JSON"); }
  const inf = j.inference ?? {};
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    sampleRate: num(j.audio?.sample_rate, 22050),
    espeakVoice: typeof j.espeak?.voice === "string" ? j.espeak.voice : null,
    phonemeType: j.phoneme_type ?? "espeak",
    numSpeakers: num(j.num_speakers, 1),
    noiseScale: num(inf.noise_scale, 0.667),
    lengthScale: num(inf.length_scale, 1),
    noiseW: num(inf.noise_w, 0.8),
  };
}
