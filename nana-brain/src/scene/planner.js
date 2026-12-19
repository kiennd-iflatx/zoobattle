// Lớp Kế hoạch (SCENES-DEV §3, §5): turns a chosen job into a list of beats in Nana's real vocabulary.
// - Real mind: one Sonnet call per job (structured JSON), plus a web search call when the job needs real knowledge
//   (a recipe, how to grow a plant) that is not in the knowledge store yet.
// - Mock / over budget / a failed call: the built-in planner below (templates + the knowledge store), no tokens.
// Every plan, from either side, goes through validatePlan: unknown acts/spots/props map to real ones + wishes.
import { clip, dayStamp, normalize } from '../util.js';
import { isIndoor, normCam, normMood, SCENE_MOODS } from './vocab.js';
import { slugify } from './knowledge.js';

export const MAX_BEATS = 30;
const BEAT_SEC_MIN = 3;
const BEAT_SEC_MAX = 180;
const PLAN_MAX_MIN = 30;

// Not for an all-ages stream: swapped for another dish / job (SCENES-DEV §2.2).
const UNFIT_TOPIC = /rượu|ruou|bia\b|cocktail|vang\b|whisk(e)?y|vodka|\bbeer\b|\bwine\b|sake|soju|thuốc lá|thuoc la|cigar|vape|cần sa|can sa|ma túy|ma tuy|weed|súng|sung\b|\bgun\b|dao găm|bom\b|thuốc nổ|knife fight|nấm (độc|thần)/i;
export function topicIsFit(text) { return !UNFIT_TOPIC.test(normalize(text || '')); }

// Fingerprint of a scene as the viewer sees it: the title and every line. "No scene repeated" = no equal fingerprint.
export function sceneSignature(plan) {
  return normalize([plan.title, ...plan.beats.map((b) => b.say || '')].join('|')).replace(/\s+/g, ' ');
}

// ctx: { vocab, safety, cfg }. raw = a plan from the mind or the templates. Returns { plan, wishes, fixes }.
export function validatePlan(raw, ctx, meta = {}) {
  const { vocab, safety, cfg } = ctx;
  const wishes = [];
  const fixes = [];
  const sayMax = cfg.limits.sayMaxChars;
  const beats = [];
  const list = Array.isArray(raw?.beats) ? raw.beats.slice(0, MAX_BEATS) : [];
  for (const b of list) {
    if (!b || typeof b !== 'object') continue;
    const o = {};
    if (b.goto) {
      const r = vocab.resolveSpot(b.goto);
      if (r.wish) wishes.push(r.wish);
      if (r.spot) { o.goto = r.spot; if (r.spot !== b.goto) fixes.push(`spot ${b.goto} -> ${r.spot}`); } else fixes.push(`spot ${b.goto} dropped`);
    }
    if (b.act) {
      const r = vocab.resolveAct(b.act);
      if (r.wish) { wishes.push(r.wish); fixes.push(`act ${b.act} -> ${r.act}`); }
      o.act = r.act;
    }
    const sec = Number(b.sec);
    if (Number.isFinite(sec) && sec > 0) o.sec = Math.max(BEAT_SEC_MIN, Math.min(BEAT_SEC_MAX, Math.round(sec)));
    if (o.act && !o.sec) o.sec = cfg.limits.actSecDefault;
    if (typeof b.say === 'string' && b.say.trim()) {
      const s = clip(b.say, sayMax);
      if (safety.sayIsSafe(s)) o.say = s; else fixes.push('unsafe say dropped');
    }
    if (typeof b.activity === 'string' && b.activity.trim()) {
      const a = clip(b.activity, cfg.limits.activityMaxChars);
      if (safety.sayIsSafe(a)) o.activity = a;
    }
    const face = vocab.face(b.face);
    if (face) o.face = face;
    const cam = normCam(b.cam);
    if (cam) o.cam = cam;
    if (b.hold) {
      const p = vocab.prop(b.hold, o.act);
      if (p.wish) wishes.push(p.wish);
      o.hold = String(b.hold).slice(0, 30);
    }
    if (b.wait) {
      o.wait = String(b.wait).slice(0, 30);
      // the thing she waits on (an oven) is a prop the game may lack
      const p = vocab.prop(b.wait, null);
      if (p.wish && !/^(time|thời gian)$/i.test(o.wait)) wishes.push(p.wish);
    }
    if (typeof b.note === 'string') o.note = clip(b.note, 80);
    o.talkable = b.talkable === false ? false : vocab.talkable(o.act);
    if (o.act && !vocab.talkable(o.act)) o.talkable = false;
    if (!o.goto && !o.act && !o.say) continue; // nothing to do
    beats.push(o);
  }
  // time compression: the whole job fits in PLAN_MAX_MIN minutes of stream time
  const total = beats.reduce((s, b) => s + (b.sec || 0), 0);
  if (total > PLAN_MAX_MIN * 60) {
    const k = (PLAN_MAX_MIN * 60) / total;
    for (const b of beats) if (b.sec) b.sec = Math.max(BEAT_SEC_MIN, Math.round(b.sec * k));
    fixes.push(`compressed x${k.toFixed(2)}`);
  }
  const title = clip(raw?.title || meta.title || 'Việc nhỏ trong nhà', 60);
  const mood = normMood(raw?.mood || meta.mood);
  const plan = {
    id: meta.id || `act-${dayStamp(meta.now ?? Date.now())}-${slugify(title)}`,
    title,
    kind: raw?.kind || meta.kind || 'free',
    why: clip(raw?.why || meta.why || '', 100),
    mood,
    music: SCENE_MOODS[normMood(raw?.music || mood)]?.music || 'calm',
    requestedBy: meta.requestedBy || raw?.requestedBy || null,
    estMin: Math.max(1, Math.round(beats.reduce((s, b) => s + (b.sec || 4) + (b.goto ? 8 : 0), 0) / 60)),
    outdoor: beats.some((b) => b.goto && !isIndoor(b.goto)),
    topic: meta.topic || null,
    beats,
  };
  return { plan, wishes: [...new Set(wishes)], fixes };
}

// ---------- the built-in planner (mock): templates that use the knowledge store ----------

const POOL = {
  open: {
    cook: ['Vào bếp thôi! Hôm nay mình làm {t} nha.', 'Đeo tạp dề vào nè, làm {t} thôi~', 'Bếp ơi Nana tới đây! Món hôm nay: {t}.', 'Nào nào, {t} bắt đầu nè, mọi người xem Nana làm nha.', 'Rửa tay sạch sẽ rồi, mình làm {t} nhé.', 'Hôm nay Nana thử {t}, hồi hộp ghê á.'],
    garden: ['Ra vườn với Nana nha, {t} nè.', 'Đất còn ẩm, đúng lúc {t}.', 'Xách nước ra vườn thôi~ {t}.', 'Mấy luống rau chờ Nana nãy giờ, {t} nha.', 'Nắng đẹp ghê, {t} thôi!'],
    hens: ['Mấy bạn gà ơi, Nana tới nè!', 'Tới giờ cho gà ăn rồi, đi với Nana nha.', 'Chuồng gà nghe ồn quá, chắc tụi nó đói.', 'Đi thăm đàn gà xíu nha, coi có trứng không.'],
    read: ['Nana đọc sách xíu nha, cuốn {t} nè.', 'Ngồi đọc {t} một chút, ai muốn nghe thì Nana kể.', 'Lâu rồi chưa đọc tiếp {t}, mở ra coi tới đâu rồi.'],
    write: ['Viết nhật ký chút nha, hôm nay nhiều chuyện ghê.', 'Lấy sổ ra ghi lại mấy chuyện hôm nay nè.', 'Nana ghi lại vài dòng cho khỏi quên nha.'],
    tea: ['Pha ấm trà nóng ngồi nghỉ xíu nha.', 'Nghỉ tay uống trà thôi, ai rảnh ngồi nói chuyện với Nana không?', 'Trà gừng nè, thơm ghê á.'],
    rainwatch: ['Mưa rồi, ra hiên ngồi nghe mưa với Nana nha.', 'Mưa lộp độp trên mái nè, ngồi đây ngắm xíu.', 'Trời mưa là phải có trà với hiên nhà.'],
    walk: ['Đi dạo một vòng nha, chân hơi mỏi vì ngồi lâu.', 'Ra ngoài hít thở chút đi mọi người.', 'Nana đi một vòng quanh nhà coi có gì mới không.'],
    sweep: ['Sân nhiều lá quá, quét xíu nha.', 'Dọn dẹp chút cho nhà gọn gàng nè.', 'Lấy chổi ra quét sân thôi~'],
    stargaze: ['Trời tối rồi, lên ngắm sao với Nana không?', 'Đêm nay trời trong, mượn kính ngắm sao chút nha.', 'Đi tìm chòm sao quen nè.'],
    sleep: ['Nana buồn ngủ rồi… chúc mọi người ngủ ngon nha.', 'Khuya rồi, Nana đi ngủ đây. Mai gặp lại nha.', 'Tắt đèn thôi, ngủ ngon cả nhà.'],
    project: ['Làm tiếp dự án nè: {t}.', 'Hôm nay làm thêm một đoạn {t} nha.', 'Nhớ ra rồi, còn {t} chưa xong.'],
    fish: ['Ra cầu tàu ngồi câu cá nha.', 'Thử vận may câu cá chút nè.'],
    free: ['Ok để Nana thử {t} nha!', '{t} hả? Nana làm liền nè.', 'Để Nana thử {t} coi sao nha.'],
  },
  mid: ['Ai đang xem thì cứ nói chuyện với Nana nha.', 'Hôm nay trời {w} ghê.', 'Nana thích mấy lúc yên yên vầy lắm.', 'Mọi người hôm nay sao rồi á?', 'Từ từ thôi, không vội.', 'Làm chậm mà chắc nha.', 'Ủa có ai thấy con mèo đâu không ta?', 'Nghe tiếng gà kêu kìa, hihi.', 'Lát nữa Nana nghỉ uống nước xíu.', 'Gió mát quá trời.'],
  close: ['Xong rồi nè! Gọn gàng ghê.', 'Vậy là xong, Nana hơi mệt mà vui.', 'Hoàn thành! Tự thưởng một tách trà thôi.', 'Xong việc rồi, nghỉ chút nha.', 'Ổn rồi đó, mai làm tiếp.', 'Xong! Nana giỏi ghê không, hihi.'],
  cookDone: ['{t} xong rồi nè, thơm quá trời!', 'Ra lò rồi! {t} nhìn được ghê á.', 'Nếm thử nè… ngon lắm luôn!', '{t} hơi xẹp xíu nhưng mà thơm nha.'],
  wait: ['Cho vào lò rồi, trong lúc chờ mình uống trà nói chuyện nha.', 'Giờ chờ thôi, ai muốn hỏi gì Nana không?', 'Chờ bánh chín nè, ngồi nghỉ xíu.', 'Đợi chút cho chín, kể chuyện nghe nè.'],
  gift: ['{who} ơi, {t} của bạn nè!', '{who} ơi, Nana làm xong {t} cho bạn rồi nha!', 'Cái này dành cho {who} nè!'],
  sleepTalk: ['Zzz… bánh… thêm đường…', 'Zzz…', 'Ưm… gà ơi đừng chạy…'],
};
const BOOKS = ['Hoàng tử bé', 'Dế Mèn phiêu lưu ký', 'sách cây cảnh', 'truyện cổ tích', 'sách nấu ăn', 'thơ về mùa đông'];
const WALK_SPOTS = ['pond', 'hillTop', 'orchard', 'sunflowers', 'windmill', 'bridge', 'swing', 'meadow', 'jetty', 'stones'];

const fill = (s, v) => Object.entries(v).reduce((a, [k, x]) => a.replaceAll(`{${k}}`, x ?? ''), s);

export class MockPlanner {
  constructor(rand) { this.rand = rand; }

  pick(arr) { return arr[Math.floor(this.rand() * arr.length)]; }

  sec(lo, hi) { return Math.round(lo + this.rand() * (hi - lo)); }

  // intent = { kind, title, topic, requestedBy, why, mood, act }, k = knowledge entry or null
  build(intent, k, ctx = {}) {
    const tt = intent.topic || intent.title || '';
    const v = { t: tt.charAt(0).toLowerCase() + tt.slice(1), w: ctx.rain ? 'mưa' : 'đẹp', who: intent.requestedBy || '' };
    const open = fill(this.pick(POOL.open[intent.kind] || POOL.open.free), v);
    const b = [];
    const mid = () => fill(this.pick(POOL.mid), v);
    const g = this[`k_${intent.kind}`] || this.k_free;
    const res = g.call(this, intent, k, { b, v, open, mid, ctx });
    // a job lasts 5-30 min (SCENES-DEV §1.2): short templates go on with their main act and a few lines
    if (!['perform', 'sleep'].includes(intent.kind)) {
      const main = [...b].reverse().find((x) => x.act && !/stretch|cheer|wave|yawn|home_tea/.test(x.act)) || b.find((x) => x.act);
      const target = ctx.minSec ?? (intent.kind === 'cook' ? this.sec(300, 420) : this.sec(330, 840));
      let total = b.reduce((s, x) => s + (x.sec || 0) + (x.goto ? 8 : 0), 0);
      let i = 0;
      while (main && total < target && i < 12) {
        const sec = this.sec(40, 60);
        b.splice(b.length - 1, 0, { act: main.act, sec, cam: ['MED', 'INSERT', 'WIDE', 'CLOSE'][i % 4], say: i % 2 === 0 ? mid() : undefined, talkable: true });
        total += sec; i += 1;
      }
    }
    if (intent.requestedBy && intent.kind !== 'perform') b.push({ act: 'life_cheer', sec: 4, face: 'happy', cam: 'MED', say: fill(this.pick(POOL.gift), v) });
    return { title: intent.title, kind: intent.kind, mood: res?.mood || intent.mood, why: intent.why, beats: b };
  }

  k_cook(intent, k, { b, v, open }) {
    const steps = k?.steps?.length ? k.steps : [
      { text: 'Chuẩn bị nguyên liệu cho đủ' }, { text: 'Trộn đều mọi thứ' }, { text: 'Nấu lửa vừa', wait: true, min: 15 }, { text: 'Bày ra đĩa cho đẹp' }];
    b.push({ goto: 'kitchen', say: open, cam: 'FOLLOW', activity: `làm ${v.t}`, face: 'happy' });
    if (!k) b.push({ act: 'home_look', sec: 5, say: 'Nana chưa tra công thức món này, làm theo kiểu của Nana nha.', cam: 'CLOSE' });
    let n = 0;
    steps.forEach((s, i) => {
      if (s.wait) {
        b.push({ wait: 'oven', goto: 'teaNorth', act: 'home_tea', sec: Math.min(180, Math.max(90, (s.min || 20) * 5)), talkable: true, say: this.pick(POOL.wait), cam: 'WIDE', note: 'chờ = giờ nói chuyện', activity: 'chờ bánh chín' });
        b.push({ goto: 'kitchen', cam: 'FOLLOW' });
        return;
      }
      n += 1;
      const act = /trộn|đánh|khuấy|rây|đảo|mix|whisk/i.test(s.text) ? 'life_stir' : (/nướng|nấu|chiên|thắng|hâm|hấp|luộc/i.test(s.text) ? 'life_cook' : (/lấy|cắt|bày|úp|múc/i.test(s.text) ? 'home_pick' : (i % 2 ? 'life_cook' : 'life_stir')));
      b.push({ act, sec: Math.min(60, Math.max(25, (s.min || 4) * 6)), face: i === 0 ? 'neutral' : undefined, say: clip(`Bước ${n}: ${s.text} nè`, 140), cam: n % 2 ? 'INSERT' : 'MED', talkable: true, hold: i === 0 ? 'bowl' : undefined, activity: clip(s.text, 60) });
    });
    b.push({ act: 'home_tea', sec: 8, face: 'happy', cam: 'CLOSE', say: fill(this.pick(POOL.cookDone), v), note: 'nếm' });
    return { mood: 'warm' };
  }

  k_garden(intent, k, { b, v, open, mid }) {
    const bed = intent.spot || this.pick(['bedPumpkin', 'bedCarrot', 'bedCabbage', 'bedBeet']);
    b.push({ goto: 'wellFront', say: open, cam: 'FOLLOW', activity: v.t });
    b.push({ act: 'home_crank', sec: 6, cam: 'MED', say: 'Kéo nước giếng lên trước nè.' });
    b.push({ goto: bed, cam: 'FOLLOW' });
    const steps = k?.steps?.length ? k.steps : [{ text: 'Nhổ cỏ quanh gốc' }, { text: 'Tưới đẫm gốc' }, { text: 'Bắt sâu trên lá' }];
    steps.forEach((s, i) => {
      const act = /tưới/i.test(s.text) ? 'home_water' : (/nhổ|bắt|hái|kê/i.test(s.text) ? 'home_pick' : 'life_water');
      b.push({ act, sec: this.sec(25, 50), say: i === 1 ? mid() : clip(s.text, 140), cam: i % 2 ? 'INSERT' : 'MED', activity: clip(s.text, 60) });
    });
    b.push({ act: 'home_stretch', sec: 5, say: this.pick(POOL.close), cam: 'WIDE' });
    return { mood: 'bright' };
  }

  k_hens(intent, k, { b, open, mid }) {
    b.push({ goto: 'coopDoor', say: open, cam: 'FOLLOW', activity: 'chăm đàn gà' });
    b.push({ act: 'home_pick', sec: 4, cam: 'MED', note: 'mở cửa chuồng' });
    b.push({ goto: 'coop', act: 'life_feed_hens', sec: this.sec(35, 60), say: this.pick(['Ăn đi các bạn, từ từ thôi!', 'Thóc mới nè, giành ít thôi nha.', 'Con gà mái vàng mập lên rồi á.']), cam: 'INSERT' });
    b.push({ goto: 'coopNest', act: 'home_pick', sec: 8, say: this.pick(['Có trứng nè! Ấm ấm luôn.', 'Hôm nay được mấy quả trứng nè.', 'Ổ này trống, chắc mai mới có.']), cam: 'INSERT' });
    b.push({ act: 'life_hug_pet', sec: this.sec(15, 30), say: mid(), face: 'love', cam: 'CLOSE' });
    return { mood: 'bright' };
  }

  k_read(intent, k, { b, open, mid }) {
    b.push({ goto: this.pick(['rocker', 'orchardBench', 'bench']), say: open, cam: 'FOLLOW', activity: `đọc ${intent.topic || 'sách'}` });
    const n = 2 + Math.floor(this.rand() * 3);
    for (let i = 0; i < n; i += 1) b.push({ act: 'life_read', sec: this.sec(45, 60), say: i === 1 ? mid() : (i === n - 1 ? this.pick(['Đoạn này hay ghê.', 'Nana gấp sách lại đã, mai đọc tiếp.', 'Mọi người có ai đọc cuốn này chưa?']) : undefined), cam: i % 2 ? 'CLOSE' : 'MED' });
    return { mood: 'calm' };
  }

  k_write(intent, k, { b, open, mid }) {
    b.push({ goto: 'teaNorth', say: open, cam: 'FOLLOW', activity: 'viết nhật ký' });
    const n = 2 + Math.floor(this.rand() * 2);
    for (let i = 0; i < n; i += 1) b.push({ act: 'life_write', sec: this.sec(40, 60), say: i === 0 ? this.pick(['"Hôm nay trời…" để Nana nghĩ xem.', 'Ghi lại chuyện mấy bạn ghé chơi nè.', 'Vẽ thêm hình con gà vô góc trang.']) : (i === n - 1 ? mid() : undefined), cam: i % 2 ? 'INSERT' : 'MED' });
    return { mood: 'focus' };
  }

  k_tea(intent, k, { b, open, mid }) {
    b.push({ goto: this.pick(['teaNorth', 'teaSouth']), say: open, cam: 'FOLLOW', activity: 'uống trà' });
    b.push({ act: 'home_tea', sec: this.sec(40, 60), say: mid(), cam: 'MED', talkable: true });
    b.push({ act: 'home_tea', sec: this.sec(30, 60), say: this.pick(['Trà ngon ghê, ấm cả người.', 'Uống trà xong là có sức làm tiếp nè.', 'Ngồi vầy thấy bình yên quá.']), cam: 'CLOSE' });
    return { mood: 'calm' };
  }

  k_rainwatch(intent, k, { b, open, mid }) {
    b.push({ goto: 'porch', say: open, cam: 'FOLLOW', activity: 'ngồi hiên nghe mưa' });
    b.push({ act: 'life_sit_porch', sec: this.sec(45, 60), cam: 'WIDE', say: mid() });
    b.push({ act: 'home_tea', sec: this.sec(30, 50), cam: 'CLOSE', say: this.pick(['Mưa vầy ngủ ngon lắm nè.', 'Ước gì có cái bánh nướng ăn kèm.', 'Mưa làm vườn rau tươi hẳn.']) });
    b.push({ act: 'life_sit_porch', sec: this.sec(40, 60), cam: 'WIDE' });
    return { mood: 'rain' };
  }

  k_walk(intent, k, { b, open, mid }) {
    const spots = [...WALK_SPOTS].sort(() => this.rand() - 0.5).slice(0, 3);
    b.push({ goto: spots[0], say: open, cam: 'FOLLOW', activity: 'đi dạo' });
    b.push({ act: 'home_look', sec: this.sec(10, 20), cam: 'WIDE', say: mid() });
    b.push({ goto: spots[1], cam: 'FOLLOW' });
    b.push({ act: 'home_stretch', sec: 8, cam: 'MED', say: this.pick(['Vươn vai cái nè, đã ghê.', 'Chỗ này ngắm cảnh đẹp lắm.', 'Gió thổi mát rượi luôn.']) });
    b.push({ goto: spots[2], cam: 'FOLLOW' });
    b.push({ act: 'home_look', sec: this.sec(10, 20), cam: 'EST' });
    return { mood: 'bright' };
  }

  k_sweep(intent, k, { b, open, mid }) {
    b.push({ goto: this.pick(['spawn', 'porch', 'doorInside']), say: open, cam: 'FOLLOW', activity: 'quét dọn' });
    const n = 2 + Math.floor(this.rand() * 2);
    for (let i = 0; i < n; i += 1) b.push({ act: 'life_sweep', sec: this.sec(40, 60), cam: i % 2 ? 'INSERT' : 'WIDE', say: i === 1 ? mid() : undefined });
    b.push({ act: 'home_stretch', sec: 5, say: this.pick(POOL.close), cam: 'MED' });
    return { mood: 'focus' };
  }

  k_stargaze(intent, k, { b, open, mid }) {
    b.push({ goto: 'telescope', say: open, cam: 'FOLLOW', activity: 'ngắm sao' });
    b.push({ act: 'home_look', sec: this.sec(40, 60), cam: 'WIDE', say: this.pick(['Thấy sao Bắc Đẩu rồi nè!', 'Trăng hôm nay tròn ghê.', 'Có ngôi sao băng kìa, ước đi mọi người!']) });
    b.push({ act: 'home_look', sec: this.sec(30, 60), cam: 'EST', say: mid() });
    return { mood: 'night' };
  }

  k_sleep(intent, k, { b, open }) {
    if (!intent.asleep) {
      b.push({ goto: 'bedSide', say: open, cam: 'FOLLOW', activity: 'đi ngủ', face: 'sleepy' });
      b.push({ act: 'life_yawn', sec: 4, cam: 'CLOSE' });
    }
    const n = 4 + Math.floor(this.rand() * 4);
    for (let i = 0; i < n; i += 1) b.push({ act: 'home_sleep', sec: 180, cam: i % 3 ? 'WIDE' : 'EST', talkable: false, say: i === 2 && this.rand() < 0.5 ? this.pick(POOL.sleepTalk) : undefined });
    return { mood: 'night' };
  }

  k_project(intent, k, { b, v, open, mid }) {
    const where = intent.spot || (/hoa|vườn|đất|gieo|tưới|cỏ/i.test(intent.step || '') ? 'gardenGate' : 'porch');
    b.push({ goto: where, say: open, cam: 'FOLLOW', activity: clip(intent.step || v.t, 60) });
    const act = intent.act || 'home_pick';
    b.push({ act, sec: this.sec(40, 60), cam: 'MED', say: clip(intent.step ? `Hôm nay: ${intent.step}` : mid(), 140) });
    b.push({ act, sec: this.sec(30, 60), cam: 'INSERT', say: mid() });
    b.push({ act: 'home_stretch', sec: 5, say: this.pick(POOL.close), cam: 'WIDE' });
    return { mood: 'focus' };
  }

  k_fish(intent, k, { b, open, mid }) {
    b.push({ goto: 'jettyEnd', say: open, cam: 'FOLLOW', activity: 'câu cá' });
    b.push({ act: 'fishing', sec: this.sec(50, 60), cam: 'WIDE', say: mid(), hold: 'rod' });
    b.push({ act: 'home_look', sec: this.sec(30, 50), cam: 'CLOSE', say: this.pick(['Cá không cắn câu gì hết trơn.', 'Ê có con cá nhỏ xíu nè, thả về thôi.', 'Ngồi câu cá là để ngắm nước thôi á.']) });
    return { mood: 'calm' };
  }

  // short request (< 1 min): dance, wave, clap, cheer, balloon
  k_perform(intent, k, { b, v }) {
    const act = intent.act || 'life_dance';
    const line = act === 'life_dance' ? `${v.who || 'Mọi người'} ơi, Nana múa cho bạn nè!` : `Nè ${v.who || 'bạn'}!`;
    b.push({ act, sec: act === 'life_dance' ? 20 : 5, face: 'happy', cam: 'MED', say: line, activity: 'múa cho người xem' });
    return { mood: 'bright' };
  }

  k_free(intent, k, { b, v, open, mid }) {
    b.push({ goto: intent.spot || 'porch', say: open, cam: 'FOLLOW', activity: clip(v.t, 60) });
    b.push({ act: intent.act || intent.topic || 'home_look', sec: this.sec(30, 50), cam: 'MED', say: mid() });
    k?.steps?.slice(0, 4).forEach((s) => b.push({ act: intent.act || 'home_look', sec: 30, say: clip(s.text, 140), cam: 'INSERT' }));
    return { mood: 'calm' };
  }
}

// Which knowledge a job needs: { kind, topic } or null.
export function knowledgeNeed(intent) {
  if (intent.kind === 'cook' && intent.topic) return { kind: 'recipes', topic: intent.topic };
  if (intent.kind === 'garden' && intent.topic) return { kind: 'garden', topic: intent.topic };
  if (intent.kind === 'free' && intent.topic && intent.requestedBy) return { kind: 'howto', topic: intent.topic };
  return null;
}

export class Planner {
  // mindFor(now) -> the mind to use (real or mock); cost(res, kind) records usage.
  constructor({ cfg, vocab, safety, knowledge, rand, mindFor, cost = () => 0, log = () => {} }) {
    Object.assign(this, { cfg, vocab, safety, knowledge, mindFor, cost, log });
    this.mock = new MockPlanner(rand);
    this.n = 0;
  }

  // intent: from the intent layer. ctx: { now, state, mood, memoryBlock, candidates, seen:Set(signatures), history }
  async plan(intent, ctx) {
    const now = ctx.now;
    const mind = this.mindFor(now);
    // cheap jobs (sleeping on, a short dance someone asked for) never call the model
    const real = mind && mind.kind !== 'mock' && !intent.cheap;
    const calls = [];
    let k = null;
    const need = knowledgeNeed(intent);
    if (need) {
      k = this.knowledge.get(need.kind, need.topic);
      if (!k && real && mind.research) {
        const r = await mind.research({ kind: need.kind, topic: need.topic, title: intent.title });
        calls.push({ kind: 'research', usd: this.cost(r, 'research'), error: r.error || null, searches: r.usage?.server_tool_use?.web_search_requests || 0 });
        if (r.data && r.data.fit !== false && Array.isArray(r.data.steps) && r.data.steps.length) k = this.knowledge.put(need.kind, need.topic, r.data, now);
        else if (r.data && r.data.fit === false) return { swap: true, why: r.data.summary || 'not fit', calls };
      }
    }
    this.n += 1;
    const meta = { now, title: intent.title, kind: intent.kind, mood: intent.mood, why: intent.why, requestedBy: intent.requestedBy, topic: intent.topic, id: `act-${dayStamp(now)}-${slugify(intent.title)}-${this.n}` };
    if (real && mind.plan) {
      const r = await mind.plan({ intent, knowledge: k, candidates: ctx.candidates || [], vocabText: this.vocab.promptText(), state: ctx.state, mood: ctx.mood, memoryBlock: ctx.memoryBlock, recent: ctx.recentTitles || [] });
      calls.push({ kind: 'plan', usd: this.cost(r, 'plan'), error: r.error || null });
      if (r.data) {
        const v = validatePlan(r.data, this, meta);
        if (v.plan.beats.length >= 2 && !ctx.seen?.has(sceneSignature(v.plan))) return { ...v, source: 'mind', knowledge: k, calls };
        this.log(`plan from the mind rejected (${v.plan.beats.length} beats${ctx.seen?.has(sceneSignature(v.plan)) ? ', repeat' : ''}): using the built-in planner`);
      }
    }
    // built-in: re-roll until the scene is new (no equal title + lines in the history)
    let last = null;
    for (let i = 0; i < 12; i += 1) {
      const raw = this.mock.build(intent, k, { rain: ctx.rain });
      if (i >= 6) raw.beats.splice(1, 0, { act: 'home_look', sec: 6, say: this.mock.pick(POOL.mid).replace('{w}', ctx.rain ? 'mưa' : 'đẹp') + (i >= 9 ? ` (${i})` : '') });
      last = validatePlan(raw, this, meta);
      if (!ctx.seen?.has(sceneSignature(last.plan))) break;
    }
    return { ...last, source: 'builtin', knowledge: k, calls };
  }
}
