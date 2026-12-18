// Built-in Spanish letter-to-sound rules -> espeak-ng style IPA for the Spanish Piper voices (pure).
//
// Spanish spelling is close to phonemic, so rules cover it well: stress from accents / word endings, diphthongs and
// hiatus, c/z/qu/gu/gü/ll/rr/ch/ñ/j/x/h, b-d-g stop vs. fricative allophones, nasal assimilation, Spain (θ, ʎ) vs.
// Latin America (seseo, yeísmo) variants, numbers ("42,5" -> "cuarenta y dos coma cinco"), %, acronyms (CPU -> ce
// pe u). Stress marks go right before the stressed vowel, as espeak writes them ("dˈonde", "θjuðˈað").
// Used when the espeak-ng WebAssembly phonemizer is not installed (see phonemize.mjs).

const UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce",
  "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós",
  "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos",
  "ochocientos", "novecientos"];
const ORDINALS = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo"];

function below1000(n) {
  if (n < 30) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${UNITS[n % 10]}` : "");
  if (n === 100) return "cien";
  return HUNDREDS[Math.floor(n / 100)] + (n % 100 ? ` ${below1000(n % 100)}` : "");
}

/** Non-negative integer -> Spanish words (pure). Up to 999 999 999 999; larger numbers are read digit by digit. */
export function numberToSpanish(value) {
  let n = Math.floor(Math.abs(Number(value)));
  if (!Number.isFinite(n)) return "";
  if (n >= 1e12) return String(n).split("").map((d) => UNITS[Number(d)]).join(" ");
  if (n < 1000) return below1000(n);
  const parts = [];
  const millions = Math.floor(n / 1e6);
  n %= 1e6;
  if (millions) parts.push(millions === 1 ? "un millón" : `${numberToSpanish(millions).replace(/uno$/, "un")} millones`);
  const thousands = Math.floor(n / 1000);
  n %= 1000;
  if (thousands) parts.push(thousands === 1 ? "mil" : `${below1000(thousands).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un")} mil`);
  if (n) parts.push(below1000(n));
  return parts.join(" ");
}

/** "42" | "1.000" | "1,5" | "0.05" -> words (pure). */
export function numeralToSpanish(token) {
  const t = String(token);
  // 1.000 / 12.500 / 1.000.000: thousands separators
  if (/^\d{1,3}(?:\.\d{3})+$/.test(t)) return numberToSpanish(Number(t.replace(/\./g, "")));
  const m = /^(\d+)[.,](\d+)$/.exec(t);
  if (m) {
    const frac = m[2];
    const fracWords = frac.length <= 2 && frac[0] !== "0" ? numberToSpanish(Number(frac)) : frac.split("").map((d) => UNITS[Number(d)]).join(" ");
    return `${numberToSpanish(Number(m[1]))} coma ${fracWords}`;
  }
  if (/^0\d+$/.test(t)) return t.split("").map((d) => UNITS[Number(d)]).join(" ");
  return numberToSpanish(Number(t));
}

const LETTER_NAMES = {
  a: "a", b: "be", c: "ce", d: "de", e: "e", f: "efe", g: "ge", h: "hache", i: "i", j: "jota", k: "ka", l: "ele",
  m: "eme", n: "ene", "ñ": "eñe", o: "o", p: "pe", q: "cu", r: "erre", s: "ese", t: "te", u: "u", v: "uve",
  w: "uve doble", x: "equis", y: "i griega", z: "zeta",
};

// Unstressed function words (no stress mark), as espeak reads them in running speech.
const UNSTRESSED = new Set(("el la lo los las un de del al a en con por para sin y e o u ni que se me te le les nos os " +
  "mi mis tu tus su sus si pero como cuando donde mas").split(" "));

// Whole-word spellings for common words whose letters mislead the rules (orthography -> respelled Spanish).
const RESPELL = { wow: "guau", ok: "okéi", okay: "okéi", online: "onláin", email: "imeil", web: "güeb" };

const X_AS_J = new Set(["méxico", "mexico", "mexicano", "mexicana", "mexicanos", "mexicanas", "texas", "oaxaca"]);

const STRONG = new Set(["a", "e", "o"]);
const ACCENTED = { "á": "a", "é": "e", "í": "i", "ó": "o", "ú": "u" };
const FRONT = new Set(["e", "i", "é", "í"]);
const isVowelLetter = (c) => !!c && /[aeiouáéíóúü]/.test(c);

/**
 * One lowercase word -> IPA (pure).
 * @param {string} word
 * @param {{ variant?: "es"|"419", stress?: boolean }} [o]
 */
export function wordToIpa(word, { variant = "es", stress = true } = {}) {
  let w = String(word ?? "").toLowerCase().normalize("NFC");
  if (RESPELL[w]) w = RESPELL[w];
  // foreign letters -> nearest Spanish spelling
  w = w.replace(/[àâä]/g, "a").replace(/[èêë]/g, "e").replace(/[ìîï]/g, "i").replace(/[òôö]/g, "o").replace(/[ùû]/g, "u")
    .replace(/ç/g, "s").replace(/ß/g, "s").replace(/ã/g, "a").replace(/õ/g, "o").replace(/[^a-záéíóúüñ]/g, "");
  if (!w) return "";
  const seseo = variant === "419";
  const units = []; // { c: phoneme } | { v: base vowel, acc: bool }
  const C = (p) => units.push({ c: p });
  const V = (v, acc = false) => units.push({ v, acc });
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    const n = w[i + 1];
    const nn = w[i + 2];
    if (ACCENTED[ch]) { V(ACCENTED[ch], true); continue; }
    switch (ch) {
      case "a": case "e": case "i": case "o": case "u": V(ch); break;
      case "ü": V("u"); break;
      case "c":
        if (n === "h") { C("tʃ"); i++; } else if (FRONT.has(n)) C(seseo ? "s" : "θ"); else C("k");
        break;
      case "q":
        C("k");
        if (n === "u" && FRONT.has(nn)) i++;
        break;
      case "g":
        if (FRONT.has(n)) C("x");
        else if (n === "u" && FRONT.has(nn)) { C("ɡ"); i++; } else C("ɡ");
        break;
      case "l":
        if (n === "l") { C(seseo ? "ʝ" : "ʎ"); i++; } else C("l");
        break;
      case "r":
        if (n === "r") { C("r"); i++; } else if (i === 0 || /[lns]/.test(w[i - 1])) C("r"); else C("ɾ");
        break;
      case "ñ": C("ɲ"); break;
      case "j": C("x"); break;
      case "h": break; // silent ("ch" handled above)
      case "z": C(seseo ? "s" : "θ"); break;
      case "x":
        if (X_AS_J.has(w)) C("x");
        else if (i === 0) C("s");
        else { C("k"); C("s"); }
        break;
      case "v": case "b": C("b"); break;
      case "y":
        if (isVowelLetter(n)) C("ʝ"); else V("i");
        break;
      case "w":
        if (isVowelLetter(n)) C("w"); else V("u");
        break;
      case "k": C("k"); break;
      default: C(ch); // p t f m n s d
    }
  }
  // allophones: b d g -> β ð ɣ except word-initially, after a nasal, and d after l
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.c) continue;
    const prev = units[i - 1];
    const afterNasal = prev && prev.c && /^(m|n|ŋ|ɲ)$/.test(prev.c);
    if (u.c === "b" && i > 0 && !afterNasal) u.c = "β";
    else if (u.c === "d" && i > 0 && !afterNasal && !(prev && prev.c === "l")) u.c = "ð";
    else if (u.c === "ɡ" && i > 0 && !afterNasal) u.c = "ɣ";
    // nasal place assimilation
    const next = units[i + 1];
    if (u.c === "n" && next && next.c) {
      if (/^(k|ɡ|x)$/.test(next.c)) u.c = "ŋ";
      else if (/^(b|p|m)$/.test(next.c)) u.c = "m";
    }
  }
  // nuclei: runs of vowels split at hiatus
  const nuclei = []; // { idx: [unit indexes] }
  let cur = null;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.v) { cur = null; continue; }
    if (cur) {
      const last = units[cur.idx[cur.idx.length - 1]];
      const strongPrev = STRONG.has(last.v) || last.acc;
      const strongCur = STRONG.has(u.v) || u.acc;
      if (!(strongPrev && strongCur)) { cur.idx.push(i); continue; }
    }
    cur = { idx: [i] };
    nuclei.push(cur);
  }
  if (!nuclei.length) return units.map((u) => u.c ?? u.v).join("");
  // stressed nucleus
  let stressed = nuclei.findIndex((nu) => nu.idx.some((i) => units[i].acc));
  if (stressed < 0) {
    const lastLetter = w[w.length - 1];
    const penult = /[aeiouns]/.test(lastLetter);
    stressed = nuclei.length >= 2 && penult ? nuclei.length - 2 : nuclei.length - 1;
  }
  const mark = stress && !(nuclei.length === 1 && UNSTRESSED.has(w));
  // peak of each nucleus: accented vowel, else strong vowel, else the last weak vowel ("ui", "iu")
  const peakOf = (nu) => {
    const acc = nu.idx.find((i) => units[i].acc);
    if (acc !== undefined) return acc;
    const strong = nu.idx.find((i) => STRONG.has(units[i].v));
    return strong !== undefined ? strong : nu.idx[nu.idx.length - 1];
  };
  const out = new Array(units.length).fill("");
  nuclei.forEach((nu, k) => {
    const peak = peakOf(nu);
    for (const i of nu.idx) {
      const v = units[i].v;
      if (i < peak) out[i] = v === "i" ? "j" : v === "u" ? "w" : v;
      else if (i > peak) out[i] = v;
      else out[i] = (mark && k === stressed ? "ˈ" : "") + v;
    }
  });
  for (let i = 0; i < units.length; i++) if (units[i].c) out[i] = units[i].c;
  return out.join("");
}

/** Is an original-case token an acronym to spell ("CPU", "PR", "PoC")? (pure) */
export function isAcronym(token) {
  const t = String(token ?? "");
  if (!/^\p{L}{2,5}$/u.test(t)) return false;
  if (t === t.toLowerCase()) return false;
  const upper = t === t.toUpperCase();
  if (upper && !/[AEIOUÁÉÍÓÚ]/.test(t)) return true;  // CPU, PR, SSD
  if (upper && t.length <= 3 && !["YO", "TU", "SU", "MI", "EL", "LA", "ES", "UN", "SI", "NO", "YA", "VE", "DA"].includes(t)) return true;
  return !upper && /^\p{Lu}\p{Ll}\p{Lu}$/u.test(t); // PoC, MiB
}

/**
 * Plain Spanish text (one clause, no clause punctuation needed) -> IPA words separated by spaces (pure).
 * @param {string} text
 * @param {{ variant?: "es"|"419" }} [o]  "419": seseo (c/z -> s) and yeísmo (ll -> ʝ)
 */
export function spanishToIpa(text, { variant = "es" } = {}) {
  const toks = String(text ?? "").normalize("NFC")
    .match(/\d+(?:[.,]\d+)*|\p{L}+(?:['’]\p{L}+)*|[%&+=°@#ºª/×-]/gu) ?? [];
  const words = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const prev = toks[i - 1];
    const next = toks[i + 1];
    if (/^\d/.test(t)) {
      if ((next === "º" || next === "ª") && Number(t) >= 1 && Number(t) <= 10) {
        words.push(...ORDINALS[Number(t)].replace(/o$/, next === "ª" ? "a" : "o").split(" "));
        i++;
        continue;
      }
      words.push(...numeralToSpanish(t).split(" "));
      continue;
    }
    switch (t) {
      case "%": words.push("por", "ciento"); continue;
      case "&": words.push("y"); continue;
      case "+": words.push("más"); continue;
      case "=": words.push("igual", "a"); continue;
      case "°": case "º": words.push("grados"); continue;
      case "@": words.push("arroba"); continue;
      case "#": words.push("número"); continue;
      case "×": words.push("por"); continue;
      case "/": case "ª": continue;
      case "-": if (/^\d/.test(prev ?? "") && /^\d/.test(next ?? "")) words.push("a"); continue;
      default: break;
    }
    if ((t === "x" || t === "X") && (/^\d/.test(next ?? "") || /^\d/.test(prev ?? ""))) { words.push("por"); continue; }
    const clean = t.replace(/['’]/g, "");
    if (isAcronym(clean)) {
      for (const ch of clean.toLowerCase()) words.push(...(LETTER_NAMES[ch] ?? ch).split(" "));
      continue;
    }
    words.push(clean);
  }
  return words.map((wd) => wordToIpa(wd, { variant })).filter(Boolean).join(" ");
}
