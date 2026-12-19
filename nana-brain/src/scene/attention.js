// Lớp Chú ý (SCENES-DEV §6): sorts what real people do into priorities, without calling the model.
//   P0 crisis (brain.js + safety.js already answer it) -> the plan pauses
//   P1 a question / Nana called by name -> answer ≤ 8 s while the beat is talkable, else at the beat's end (≤ 30 s)
//   P2 a request to change jobs -> short (< 1 min) goes right after this beat; long is promised and queued (max 3,
//      dropped after 1 h with a soft line); while she does someone else's request, everything waits its turn
//   P3 chatter -> batched, the best 1-2 lines answered like a streamer, not each one
//   P4 weather, visitors, khịa -> one line, or the rest of the plan is fixed at the next boundary
// The model is only called to word an answer (P1/P3). Lines of promise are templates (no tokens).
import { normalize, clip } from '../util.js';
import { topicIsFit } from './planner.js';

const Q_WORDS = /(\?|\b(gì|gi|sao|không|ko|hông|chưa|hả|ha|à|bao nhiêu|mấy|ai|đâu|nào|thế nào|như nào|làm sao|có phải|what|why|how|who|where|when|which|do you|are you|can you)\b)/i;
const CALL = /\bnana\b/i;
const POLITE_END = /\s*(đi|đii+|nha|nhé|nhe|nhá|giùm|dùm|với|đc không|được không|dc ko|đi mà|please|pls)[\s!.~]*$/i;
const STRIP_CALL = /^\s*(nana|chị nana|bé nana|chị|bé)\s*(ơi|oi|ơiii+)?\s*[,!:]?\s*/i;
const FILLER = /^(chỉ|dạy|hướng dẫn)\s+(mình|tui|tôi|em|anh|chị|bọn mình|tụi mình|cả nhà|mọi người)\s+/i;

// Short performances: < 1 minute (act, seconds, wish if the game lacks it).
const SHORT = [
  [/múa|nhảy|dance/, 'life_dance', null],
  [/hát|sing/, 'life_dance', 'động tác: hát'],
  [/vẫy tay|wave/, 'life_wave', null],
  [/vỗ tay|clap/, 'life_clap', null],
  [/cổ vũ|reo|cheer/, 'life_cheer', null],
  [/bóng bay|balloon/, 'life_balloon', null],
  [/ôm (mèo|thú|gà|thỏ)|ôm pet|hug/, 'life_hug_pet', null],
];

// -> { kind, title, topic, act, short, wish } or null (not a request).
export function parseRequest(text) {
  let t = normalize(text).replace(STRIP_CALL, '').trim();
  const polite = POLITE_END.test(t);
  t = t.replace(POLITE_END, '').replace(FILLER, '').trim();
  if (!t) return null;
  for (const [re, act, wish] of SHORT) {
    if (re.test(t) && (polite || /^(múa|nhảy|hát|vẫy|vỗ|cổ vũ|reo|ôm)/.test(t))) return { kind: 'perform', title: 'Múa cho người xem', act, short: true, wish, topic: t };
  }
  let m = t.match(/^(làm|nấu|nướng|chiên|hấp|pha|nấu món|làm món)\s+(món\s+)?(.{2,40})$/);
  if (m && (polite || /^(làm|nấu|nướng)/.test(m[1]))) {
    const topic = m[3].trim();
    if (/^(việc|gì|sao|bài|thơ)/.test(topic)) return null;
    return { kind: 'cook', title: `Làm ${topic}`, topic, short: false };
  }
  if (!polite) return null; // the rest needs "…đi / …nha" to read as a request
  if ((m = t.match(/^(tưới|trồng|nhổ cỏ|chăm)\s+(.{2,30})$/))) return { kind: 'garden', title: `${cap(m[1])} ${m[2]}`, topic: m[2], short: false };
  if (/^cho gà ăn/.test(t)) return { kind: 'hens', title: 'Cho gà ăn', short: false };
  if (/^(đọc sách|đọc truyện)/.test(t)) return { kind: 'read', title: 'Đọc sách cho người xem', topic: t.replace(/^đọc (sách|truyện)\s*/, '') || null, short: false };
  if (/^(đi dạo|dạo)/.test(t)) return { kind: 'walk', title: 'Đi dạo quanh nhà', short: false };
  if (/^ngắm sao/.test(t)) return { kind: 'stargaze', title: 'Ngắm sao', short: false };
  if (/^câu cá/.test(t)) return { kind: 'fish', title: 'Câu cá', short: false };
  if (/^(quét|dọn)/.test(t)) return { kind: 'sweep', title: 'Dọn dẹp', short: false };
  if (/^(uống trà|pha trà)/.test(t)) return { kind: 'tea', title: 'Uống trà', short: false };
  if (/^(viết nhật ký|viết)/.test(t)) return { kind: 'write', title: 'Viết nhật ký', short: false };
  if (/^(đi ngủ|ngủ)/.test(t)) return { kind: 'sleep', title: 'Đi ngủ', short: false };
  if ((m = t.match(/^(kể chuyện|kể|vẽ|đan|hái|nhặt|tập|thử)\s*(.{0,40})$/))) return { kind: 'free', title: clip(`${cap(m[1])} ${m[2]}`.trim(), 50), topic: clip(`${m[1]} ${m[2]}`.trim(), 50), short: false };
  return null;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// -> 'request' | 'question' | 'chatter'
export function classify(text) {
  if (parseRequest(text)) return 'request';
  if (Q_WORDS.test(normalize(text)) || CALL.test(text)) return 'question';
  return 'chatter';
}

export class RequestQueue {
  constructor({ max = 3, maxAgeMin = 60, perHour = 3 } = {}) {
    this.max = max;
    this.maxAgeMs = maxAgeMin * 60e3;
    this.perHour = perHour;
    this.items = [];
    this.asked = new Map(); // who -> [ms]
  }

  // -> 'ok' | 'full' | 'quota' | 'dup'
  offer(req, now) {
    const times = (this.asked.get(req.who) || []).filter((t) => now - t < 3600e3);
    if (times.length >= this.perHour) return 'quota';
    if (this.items.some((x) => x.who === req.who && x.title === req.title)) return 'dup';
    if (this.items.length >= this.max) return 'full';
    times.push(now);
    this.asked.set(req.who, times);
    this.items.push({ ...req, at: now });
    return 'ok';
  }

  countAsk(who, now) { const t = (this.asked.get(who) || []).filter((x) => now - x < 3600e3); t.push(now); this.asked.set(who, t); }

  quotaLeft(who, now) { return this.perHour - (this.asked.get(who) || []).filter((t) => now - t < 3600e3).length; }

  // -> { next, expired:[...] }
  take(now) {
    const expired = this.items.filter((x) => now - x.at > this.maxAgeMs);
    this.items = this.items.filter((x) => now - x.at <= this.maxAgeMs);
    return { next: this.items.shift() || null, expired };
  }

  get length() { return this.items.length; }
}

export const LINES = {
  promiseSwitch: ['Ôi {topic}! Đợi Nana {doing} xong rồi mình làm nha.', 'Được nè {who}! Nana {doing} nốt chút rồi làm {topic} liền.', '{topic} hả, hay quá! Cho Nana xong {doing} cái đã nha.'],
  promiseQueue: ['Xong {current} rồi Nana {topic} cho {who} nha.', '{who} đợi Nana chút, xong {current} là tới {topic} liền.', 'Nana ghi lại rồi nè {who}, xong {current} nha.'],
  handsBusy: ['Tay Nana dính bột rồi, xong {current} Nana {topic} cho {who} nha.', 'Đang dở tay xíu, xong {current} Nana {topic} cho {who} liền.'],
  shortNow: ['Ok {who}, đợi Nana xíu nha!', 'Có liền nè {who}!', 'Được luôn {who}~'],
  full: ['Nana đang có mấy việc mọi người nhờ rồi, {who} nhờ lại sau xíu nha.'],
  quota: ['{who} nhờ nhiều rồi nè, nhường bạn khác chút nha hihi.'],
  dup: ['Nana nhớ rồi nè {who}, tới lượt là làm liền.'],
  unfit: ['Món đó không hợp với nhà mình đâu {who}, Nana làm {alt} nha.'],
  expired: ['Lúc nãy {who} nhờ {topic} mà lâu quá rồi, lần sau Nana làm nha.'],
  rainIn: ['Mưa rồi kìa, may mà Nana đang ở trong nhà.', 'Ngoài trời mưa rồi, may ghê đang ở trong bếp.', 'Mưa lộp độp rồi nè, trong nhà ấm ghê.'],
  rainOut: ['Mưa rồi! Vào hiên trú mưa đã nha.', 'Ui mưa, chạy vô hiên thôi!'],
  sun: ['Tạnh mưa rồi nè.', 'Trời hửng nắng lại rồi~'],
  greet: ['Chào {who} nè! Đợi Nana xíu nha.', 'A, {who} tới chơi! Chào bạn nha.', '{who} ghé nhà Nana hả, vui ghê!'],
  greetBack: ['A {who} quay lại rồi nè!', '{who} lại ghé nữa nè, hihi.'],
};
export const fillLine = (s, v) => Object.entries(v).reduce((a, [k, x]) => a.replaceAll(`{${k}}`, x ?? ''), s);
export { topicIsFit };
