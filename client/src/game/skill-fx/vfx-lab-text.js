/**
 * Dev-lab text of the code names (Vietnamese, for the vfx-lab page and the notes table; not shipped to players).
 * `vi` the name shown, `line` what it shows, `use` when to pick it, `targets` how many it reaches.
 */
import { parseVfx, VFX_NAMES } from './vfx-names.js';

const EL_VI = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ', gio: 'Gió' };
const PHASE_VI = {
  cast: { kim: 'tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong', moc: 'lá xoáy lên người, vòng xanh thu lại', thuy: 'giọt và hơi nước hút vào, gợn nước tỏa ra', hoa: 'than hồng bay lên, khối lửa xoáy vào thân', tho: 'đá vụn bật lên, bụi tỏa quanh chân', gio: 'gió xoáy rộng cuốn lá bay quanh' },
  travel: { kim: 'vệt vàng dài lao thẳng, tia lửa điện theo sau', moc: 'hạt xanh bay kèm lá rơi lả tả', thuy: 'khối nước bay để lại giọt và hơi', hoa: 'cầu lửa bay, khói và than theo sau', tho: 'đá ném vòng cung, rơi xuống nảy, kéo bụi', gio: 'luồng gió bay kèm xoáy nhỏ dọc đường' },
  impact: { kim: 'nổ vàng, tia sáng bắn tỏa ra', moc: 'nổ xanh, lá văng lả tả', thuy: 'bắn nước, giọt văng và gợn nước', hoa: 'nổ lửa, than văng, khói bốc', tho: 'nổ đất, đá vụn nảy, vết lõm và bụi', gio: 'gió tạt xoáy ra ngoài, khói tung' },
  loop: { kim: 'điện chớp lách tách quanh người', moc: 'lá xoay quanh người', thuy: 'bong bóng và giọt nước quanh người', hoa: 'than hồng bốc quanh người', tho: 'đá nhỏ quay quanh, bụi dưới chân', gio: 'gió xoáy quanh người' },
};
const TIER_VI = ['nhỏ', 'vừa', 'to, thêm lớp'];
const COMMON_VI = {
  hit: 'trúng đòn thường: tia nổ cam, vài tia lửa, vòng nhỏ',
  dust: 'bụi chân: vài cụm bụi và sỏi bắn ngược',
  heal: 'hồi máu: hạt xanh xoáy bay lên, vệt xanh nhẹ, vòng xanh',
  stun: 'choáng: sao và chim quay trên đầu, vòng vàng nhỏ',
  buff: 'tăng sức: vệt cam đỏ bắn lên, hai vòng tỏa',
  debuff: 'giảm sức: vệt tím rơi xuống, khói tím chìm, vòng thu lại',
  freeze: 'đóng băng: băng xoáy vào, vỡ thành mảnh, khối băng phủ',
  burn: 'bỏng: lửa xoáy bốc lên, than và khói',
  vanish: 'biến mất thành khói: đám khói lớn, vòng tỏa',
  appear: 'xuất hiện: tia vàng hút vào rồi bung ra khói và sao',
  cheer: 'ăn mừng: giấy màu bắn lên, sao vàng',
  win: 'thắng: hai đợt giấy màu, vàng xoáy, tia và vòng',
};


export const SIGNATURE = {
  'kim.sig.chain': { vi: 'Lôi Xích', targets: 'nhiều (nhảy 3 mục tiêu)', line: 'sét gom ở người đánh rồi nhảy từ mục tiêu này sang mục tiêu khác, mỗi lần trúng chớp sáng, cháy sém và rung', use: 'chiêu cuối Linh Thú Kim hiếm; đánh cả nhóm địch đứng gần nhau' },
  'kim.sig.swords': { vi: 'Vạn Kiếm Quy Tông', targets: 'vùng', line: 'vòng vàng sáng dưới đất, 8 thanh kiếm từ trời cắm xuống quanh mục tiêu, thanh kiếm lớn rơi giữa làm nứt đất', use: 'chiêu cuối Linh Thú Kim huyền thoại, boss Kim; đòn kết liễu' },
  'moc.sig.vines': { vi: 'Trói Gai Leo', targets: 'nhiều (mỗi mục tiêu một bụi gai)', line: 'đất dưới mỗi mục tiêu sáng xanh, gai leo trồi lên khép lại trói, lá bay', use: 'chiêu khống chế của Linh Thú Mộc hiếm; trói cả nhóm' },
  'moc.sig.bloom': { vi: 'Hoa Nở Phấn Bay', targets: 'vùng', line: 'nụ hoa trồi lên, nở thành hoa lớn 2 lớp cánh rồi nổ tung phấn vàng và cánh hoa', use: 'chiêu cuối Linh Thú Mộc huyền thoại; hồi máu cả đội hoặc gây choáng vùng' },
  'thuy.sig.dragon': { vi: 'Thủy Long', targets: 'một', line: 'nước xoáy quanh người đánh, rồng nước uốn lượn lao tới rồi bùng thành cột nước, gợn nước 3 vòng', use: 'chiêu cuối Linh Thú Thủy huyền thoại, boss Thủy; đòn đơn mạnh nhất' },
  'thuy.sig.icecage': { vi: 'Băng Lao', targets: 'một', line: 'băng lan dưới chân, pha lê băng mọc lên khép thành lồng, giữ một nhịp rồi vỡ vụn', use: 'chiêu đóng băng của Linh Thú Thủy hiếm; khống chế một mục tiêu' },
  'hoa.sig.meteor': { vi: 'Thiên Hỏa Lưu Tinh', targets: 'vùng (4 điểm)', line: 'dấu đỏ hiện dưới đất, 4 thiên thạch khối kéo đuôi lửa lần lượt rơi, quả cuối to nhất rơi đúng mục tiêu', use: 'chiêu cuối Linh Thú Hỏa huyền thoại, boss Hỏa; dọn cả vùng' },
  'hoa.sig.phoenix': { vi: 'Phượng Hoàng Bổ Nhào', targets: 'một (nổ vùng nhỏ)', line: 'lửa xoáy lên người đánh, chim lửa sải cánh bổ nhào xuống mục tiêu, vòng lửa và lưỡi lửa bùng lên', use: 'chiêu cuối Linh Thú Hỏa hiếm; đòn kết liễu' },
  'tho.sig.spikes': { vi: 'Địa Thích', targets: 'hàng thẳng', line: 'dậm chân nứt đất, gai đá trồi lên thành hàng chạy tới mục tiêu, cụm gai lớn ở cuối', use: 'chiêu Linh Thú Thổ hiếm; đánh cả hàng địch' },
  'tho.sig.quake': { vi: 'Địa Chấn', targets: 'vùng', line: 'đá nhấc lên, bụi bị hút vào, rồi dậm mạnh: đất nứt, vòng cột đá bung ra, bụi cuộn', use: 'chiêu cuối Linh Thú Thổ huyền thoại, boss Thổ; choáng cả vùng' },
  'gio.sig.tornado': { vi: 'Cuồng Phong', targets: 'vùng', line: 'lốc xoáy lớn dần trên mục tiêu, hút lá và bụi vào rồi hất văng tất cả', use: 'chiêu cuối Linh Thú Gió huyền thoại; gom địch rồi hất văng' },
  'gio.sig.xslash': { vi: 'Phong Nhận Thập Tự', targets: 'một', line: 'gió gom ở người đánh, hai lưỡi gió hình trăng khuyết chém chéo thành chữ X qua mục tiêu, nổ gió', use: 'chiêu Linh Thú Gió hiếm; đòn đơn nhanh' },
};

/** The signature entry of a name (premium), or null for the rest. */
export function vfxPremium(name) {
  const v = parseVfx(name);
  return v && v.premium ? { name: v.name, ...SIGNATURE[v.name] } : null;
}

/** One line on what a code name shows (the list, the lab). */
export function vfxDescribe(name) {
  const v = parseVfx(name);
  if (!v) return '';
  if (v.common) return COMMON_VI[v.common];
  if (v.premium) { const S = SIGNATURE[v.name]; return `Chiêu xịn, ${EL_VI[v.el]}: ${S.vi}. ${S.line[0].toUpperCase()}${S.line.slice(1)}.`; }
  return `${EL_VI[v.el]}, ${v.phase}, bậc ${v.tier} (${TIER_VI[v.tier - 1]}): ${PHASE_VI[v.phase][v.el]}`;
}

/** The list as markdown rows: `| name | premium | description |` (VFX-NOP.md is written from it). */
export function vfxTable() {
  return ['| Tên mã | Chiêu xịn | Mô tả |', '|---|---|---|', ...VFX_NAMES.map(n => `| \`${n}\` | ${vfxPremium(n) ? 'xịn' : ''} | ${vfxDescribe(n)} |`)].join('\n');
}
