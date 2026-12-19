/** Typed chat text rules (game-data chat.text) and the filter every typed line passes through. */
export interface ChatTextRules {
  blockLinks?: boolean;
  blockPhone?: boolean;
  phoneDigits?: number;
  blockedWords?: string[];
  blockedPlain?: string[];
}
export interface ChatData { text?: ChatTextRules }
export interface FilteredText { text: string; blocked: null | 'contact' }

/* ── Typed text (whispers only) ───────────────────────────────── */

const MASK = '***';
const WORD_CHAR = /[\p{L}\p{N}]/u;
const foldExact = (ch: string): string => ch.toLowerCase();
const foldPlain = (ch: string): string => ch.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
const LINK = /(?:https?:\/\/|www\.|[a-z0-9-]\.(?:com|net|org|vn|io|me|gg|ly|xyz|info|tv|app|link|site|online|top|biz)\b)/i;
const EMAIL = /[a-z0-9._%+-]+\s*@\s*[a-z0-9-]+\s*\.\s*[a-z]{2,}/i;

interface Letters { key: string; from: number[]; to: number[]; starts: boolean[]; ends: boolean[] }

/**
 * The letters and digits of `text` run together, folded by `fold`, so "đ.m" and "đ m" both give
 * "đm". For each one: where it came from in `text` ([from, to)) and whether it starts or ends a
 * word there.
 */
function lettersOf(text: string, fold: (ch: string) => string): Letters {
  const out: Letters = { key: '', from: [], to: [], starts: [], ends: [] };
  let i = 0, inWord = false;
  for (const ch of text) {
    const folded = Array.from(fold(ch)).filter(c => c.length === 1 && WORD_CHAR.test(c));
    if (folded.length) {
      folded.forEach((c, j) => {
        out.key += c;
        out.from.push(i);
        out.to.push(i + ch.length);
        out.starts.push(!inWord && j === 0);
        out.ends.push(false);
      });
      inWord = true;
    } else {
      if (inWord) out.ends[out.ends.length - 1] = true;
      inWord = false;
    }
    i += ch.length;
  }
  if (inWord) out.ends[out.ends.length - 1] = true;
  return out;
}

/** Adds to `spans` each place in `text` where a word of `list` stands as whole words. */
function findWords(text: string, list: string[] | undefined, fold: (ch: string) => string, spans: [number, number][]): void {
  if (!Array.isArray(list) || list.length === 0) return;
  const letters = lettersOf(text, fold);
  for (const word of list) {
    const key = lettersOf(String(word), fold).key;
    if (!key) continue;
    for (let k = letters.key.indexOf(key); k !== -1; k = letters.key.indexOf(key, k + 1)) {
      const e = k + key.length - 1;
      if (letters.starts[k] && letters.ends[e]) spans.push([letters.from[k], letters.to[e]]);
    }
  }
}

/** A run of digits (spaces, dots, dashes, brackets between them allowed) at least `digits` long. */
function phoneLike(text: string, digits: number): boolean {
  for (const run of text.match(/[\d\s.()-]+/g) || []) {
    if ((run.match(/\d/g) || []).length >= digits) return true;
  }
  return false;
}

/**
 * Typed chat text checked against game-data chat.text. A link, an e-mail address or a phone
 * number blocks the whole message (`blocked: 'contact'`); a blocked word is masked as *** and the
 * rest is sent. `blockedWords` match as written, accents included ("lồn" but not "lớn");
 * `blockedPlain` also match when typed without accents. Both ignore letter case and match whole
 * words only, with spaces or dots allowed inside ("đ.m", "d m").
 * @param text already cleaned (cleanChatText)
 * @param chatData game-data → chat
 */
export function filterText(text: string, chatData: ChatData | null | undefined): FilteredText {
  if (typeof text !== 'string' || !text) return { text: '', blocked: null };
  const rules: ChatTextRules = (chatData && chatData.text) || {};
  if (rules.blockLinks && (LINK.test(text) || EMAIL.test(text))) return { text, blocked: 'contact' };
  if (rules.blockPhone && phoneLike(text, rules.phoneDigits || 8)) return { text, blocked: 'contact' };
  const spans: [number, number][] = [];
  findWords(text, rules.blockedWords, foldExact, spans);
  findWords(text, rules.blockedPlain, foldPlain, spans);
  if (spans.length === 0) return { text, blocked: null };
  spans.sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [from, to] of spans) {
    if (from >= at) out += text.slice(at, from) + MASK;
    at = Math.max(at, to);
  }
  return { text: out + text.slice(at), blocked: null };
}
