const ABBREVIATIONS = new Set([
  // es
  "sr", "sra", "srta", "dr", "dra", "ud", "uds", "vd", "vds", "ej", "pág", "pag", "núm", "num", "aprox", "etc",
  "máx", "max", "mín", "min", "cap", "vol", "av", "avda", "dña", "nº", "tel",
  // en
  "mr", "mrs", "ms", "st", "vs", "approx", "lvl", "lv", "fig", "jr",
  // de / fr / it / pt
  "bzw", "ca", "evtl", "ggf", "usw", "mme", "mlle", "dott", "ecc", "sig",
]);

const SENTENCE_PUNCT = ".!?…";
const CLOSERS = "\"'”’»)]*_";

/** Is the char a lowercase letter (any script)? */
function isLower(ch) {
  return !!ch && ch !== ch.toUpperCase() && ch === ch.toLowerCase();
}
export function findSentenceEnd(text, from = 0, final = false) {
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (!SENTENCE_PUNCT.includes(ch)) continue;
    // run of punctuation ("?!", "...") and closing quotes/brackets/emphasis
    let j = i + 1;
    while (j < text.length && (SENTENCE_PUNCT.includes(text[j]) || CLOSERS.includes(text[j]))) j++;
    if (j >= text.length) return final ? j : -1; // need to see what follows
    if (!/\s/.test(text[j])) { i = j - 1; continue; } // "1.5", "p.ej", "example.com"
    let k = j;
    while (k < text.length && /\s/.test(text[k])) k++;
    if (k >= text.length) return final ? j : -1;
    const next = text[k];
    if (ch === "." && text[i + 1] !== ".") {
      if (/^\s*\d{1,3}$/.test(text.slice(0, i))) { i = j - 1; continue; } // "1. Ve al norte" (list item)
      const before = /([\p{L}\p{N}º]+)$/u.exec(text.slice(Math.max(0, i - 12), i));
      const word = before ? before[1] : "";
      // A unit after a number ends a sentence before a capital (unlike "Ms.").
      const unit = /\d\s*(?:ms|min)$/i.test(text.slice(Math.max(0, i - 10), i));
      if (!unit && word && ABBREVIATIONS.has(word.toLowerCase())) {
        if (isLower(next) || /\d/.test(next) || word.length <= 2) { i = j - 1; continue; }
      }
    }
    // "Espera... ahora" / "p. ej. el": a lowercase continuation is the same sentence.
    if (isLower(next) && (ch === "." || ch === "…")) { i = j - 1; continue; }
    return j;
  }
  return -1;
}
