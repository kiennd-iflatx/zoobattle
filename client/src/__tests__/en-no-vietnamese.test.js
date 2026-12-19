// Guard: English text packs never carry Vietnamese (diacritics or known Vietnamese words).
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '../../../shared/i18n/en');
// Proper names that stay as they are in English (the game title and the like).
const ALLOW = ['Linh Thú', 'MadZoo: Spirit Beast Duel', 'Đấu Linh Thú', 'Đua Mây', 'Đua Thú', 'Thú Hoang', 'Bản đồ săn', 'Bản Đồ Săn', 'Chuồng Linh Thú', 'LINH THÚ'];
const DIACRITICS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const VI_WORDS = /\b(khách|mộc|thủy|hỏa|thổ|kim|xu|sở thú|nhà|bạn|của|không|được)\b/i;

function walk(o, pre, out) {
  if (typeof o === 'string') out.push([pre, o]);
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k], pre ? pre + '.' + k : k, out);
}

test('no English text contains Vietnamese', () => {
  const bad = [];
  for (const f of fs.readdirSync(DIR).filter(n => n.endsWith('.json'))) {
    const out = [];
    walk(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), '', out);
    for (const [k, v] of out) {
      if (/^settings\.json (language|langAuto)$/.test(f + ' ' + k)) continue; // the language picker is bilingual on purpose
      let s = v;
      for (const a of ALLOW) s = s.split(a).join('');
      if (DIACRITICS.test(s) || VI_WORDS.test(s)) bad.push(`${f} ${k}: ${v}`);
    }
  }
  expect(bad).toEqual([]);
});
