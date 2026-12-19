# VFX — bàn giao (theo VFX.md)

Trang xem: `npm run dev:client` rồi mở `http://localhost:5173/vfx-lab.html` (WebGL: thêm `?gpu=0`).
Mở ra là nhóm "Chiêu xịn (12)" (nút vàng, chữ "xịn"); lọc theo hệ / bậc / giai đoạn, bộ Chung, đổi mức low / medium / high,
nút "Rung và khựng" (bật rung camera và dừng khung theo nhịp đòn), "Chuỗi gồng → bay → trúng", "Trường hợp nặng",
góc phải là số đo sống: lệnh vẽ (renderer.info), ms mỗi khung của phần hiệu ứng, ms cả khung, số hiệu ứng và số mảnh.
URL: `?name=hoa.sig.meteor`, `?name=hoa.impact.3`, `?el=kim&tier=3&phase=cast`, `?fxq=low`, `?heavy=1`, `?only=<regex>` (trường hợp nặng chỉ với các tên khớp).

## Gọi bằng tên

```js
import { playVfx, preloadVfx } from './game/skill-fx/vfx-play.js';
preloadVfx();                                              // khi vào trận: nạp và nướng sẵn vài phim pixel
playVfx('hoa.cast.3', { model: caster });                  // gồng trên người
playVfx('hoa.travel.3', { from, to });                     // bay từ chân người đánh tới chân mục tiêu
playVfx('hoa.impact.3', { to, dir });                      // trúng
playVfx('hoa.loop.2', { model: target });                  // 1,5 s trên người (gọi lại để kéo dài)
playVfx('common.heal', { model });
```
`from` / `to` / `at` là chân nhân vật ({x, y, z}), `model` là thân ({ g } hoặc Object3D), `scale` nhân mọi cỡ (thú to).
Tên hệ của game cũng nhận: `wind.*` = `gio.*`. Danh sách duy nhất ở `client/src/game/skill-fx/vfx-names.js` (`VFX_NAMES`).

## Chiêu xịn (12 chiêu, đánh dấu "xịn")

Mỗi chiêu là một chiêu trọn vẹn tự chạy từ đầu tới cuối: gồng (báo trước), đòn chính (mạnh, ngắn, có rung và khựng),
dư âm (khói, mảnh, vết trên đất). Gọi một lần, không cần ghép cast / travel / impact. Tất cả ≤ 1,5 s.
Trong code: `vfxPremium(name)` trả về thông tin bên dưới (hoặc null nếu không phải chiêu xịn); `SIGNATURE` trong
`vfx-names.js` là nguồn của bảng này; cột "Chiêu xịn" trong danh sách tên mã ghi "xịn".

```js
import { playVfx } from './game/skill-fx/vfx-play.js';
playVfx('hoa.sig.meteor', {
  from: caster.position, to: target.position,     // chân người đánh, chân mục tiêu chính
  model: caster,                                   // phần gồng bám theo người đánh
  targets: [foe2.position, foe3.position],         // mục tiêu phụ (Lôi Xích nhảy qua, Trói Gai Leo trói từng con)
  onShake: s => camera.shake(s),                   // s từ 0 tới 1: rung camera lúc đòn rơi
  onHitStop: sec => battle.freeze(sec),            // dừng khung 0,04–0,1 s cho đòn nặng
  onHit: i => battle.applyDamage(i),               // lúc đòn chạm: trừ máu, nảy số đúng nhịp hình
});
```
`onHit(i)`: Lôi Xích gọi với `i` = mục tiêu thứ mấy trong chuỗi (0 là mục tiêu chính); chiêu có 2 nhịp đòn (Băng Lao: lồng khép rồi
vỡ; Cuồng Phong: hút vào rồi hất văng; Phong Nhận: hai nhát chém) gọi 0 rồi 1; Trói Gai Leo gọi một lần ở mỗi mục tiêu. Không truyền hàm nào thì chiêu vẫn chạy, chỉ không rung, không khựng.

| Tên mã | Tên | Đánh | Trông thế nào | Dùng khi nào | Dài |
|---|---|---|---|---|---|
| `kim.sig.chain` | Lôi Xích | nhiều (nhảy 3 mục tiêu) | sét gom ở người đánh rồi nhảy từ mục tiêu này sang mục tiêu khác, mỗi lần trúng chớp sáng, cháy sém và rung | chiêu cuối Linh Thú Kim hiếm; đánh cả nhóm địch đứng gần nhau | 1,41 s |
| `kim.sig.swords` | Vạn Kiếm Quy Tông | vùng | vòng vàng sáng dưới đất, 8 thanh kiếm từ trời cắm xuống quanh mục tiêu, thanh kiếm lớn rơi giữa làm nứt đất | chiêu cuối Linh Thú Kim huyền thoại, boss Kim; đòn kết liễu | 1,47 s |
| `moc.sig.vines` | Trói Gai Leo | nhiều (mỗi mục tiêu một bụi gai) | đất dưới mỗi mục tiêu sáng xanh, gai leo trồi lên khép lại trói, lá bay | chiêu khống chế của Linh Thú Mộc hiếm; trói cả nhóm | 1,47 s |
| `moc.sig.bloom` | Hoa Nở Phấn Bay | vùng | nụ hoa trồi lên, nở thành hoa lớn 2 lớp cánh rồi nổ tung phấn vàng và cánh hoa | chiêu cuối Linh Thú Mộc huyền thoại; hồi máu cả đội hoặc gây choáng vùng | 1,48 s |
| `thuy.sig.dragon` | Thủy Long | một | nước xoáy quanh người đánh, rồng nước uốn lượn lao tới rồi bùng thành cột nước, gợn nước 3 vòng | chiêu cuối Linh Thú Thủy huyền thoại, boss Thủy; đòn đơn mạnh nhất | 1,48 s |
| `thuy.sig.icecage` | Băng Lao | một | băng lan dưới chân, pha lê băng mọc lên khép thành lồng, giữ một nhịp rồi vỡ vụn | chiêu đóng băng của Linh Thú Thủy hiếm; khống chế một mục tiêu | 1,48 s |
| `hoa.sig.meteor` | Thiên Hỏa Lưu Tinh | vùng (4 điểm) | dấu đỏ hiện dưới đất, 4 thiên thạch khối kéo đuôi lửa lần lượt rơi, quả cuối to nhất rơi đúng mục tiêu | chiêu cuối Linh Thú Hỏa huyền thoại, boss Hỏa; dọn cả vùng | 1,45 s |
| `hoa.sig.phoenix` | Phượng Hoàng Bổ Nhào | một (nổ vùng nhỏ) | lửa xoáy lên người đánh, chim lửa sải cánh bổ nhào xuống mục tiêu, vòng lửa và lưỡi lửa bùng lên | chiêu cuối Linh Thú Hỏa hiếm; đòn kết liễu | 1,49 s |
| `tho.sig.spikes` | Địa Thích | hàng thẳng | dậm chân nứt đất, gai đá trồi lên thành hàng chạy tới mục tiêu, cụm gai lớn ở cuối | chiêu Linh Thú Thổ hiếm; đánh cả hàng địch | 1,42 s |
| `tho.sig.quake` | Địa Chấn | vùng | đá nhấc lên, bụi bị hút vào, rồi dậm mạnh: đất nứt, vòng cột đá bung ra, bụi cuộn | chiêu cuối Linh Thú Thổ huyền thoại, boss Thổ; choáng cả vùng | 1,50 s |
| `gio.sig.tornado` | Cuồng Phong | vùng | lốc xoáy lớn dần trên mục tiêu, hút lá và bụi vào rồi hất văng tất cả | chiêu cuối Linh Thú Gió huyền thoại; gom địch rồi hất văng | 1,48 s |
| `gio.sig.xslash` | Phong Nhận Thập Tự | một | gió gom ở người đánh, hai lưỡi gió hình trăng khuyết chém chéo thành chữ X qua mục tiêu, nổ gió | chiêu Linh Thú Gió hiếm; đòn đơn nhanh | 1,15 s |

Gợi ý chọn: chiêu cuối của Linh Thú huyền thoại và boss lấy chiêu ghi "huyền thoại"; Linh Thú hiếm lấy chiêu ghi "hiếm".
Chiêu thường vẫn dùng bộ `<hệ>.<giai đoạn>.<bậc>` bên dưới. Đừng dùng chiêu xịn cho đòn đánh thường: nó dài và rung
mạnh, xài nhiều sẽ mất cảm giác đặc biệt.

## Danh sách tên mã (96)

Mẫu: `<hệ>.<giai đoạn>.<bậc>` (hệ kim, moc, thuy, hoa, tho, gio; giai đoạn cast, travel, impact, loop; bậc 1–3),
`<hệ>.sig.<tên>` (chiêu xịn) và `common.<tên>`. Mọi tên ≤ 1,5 s (có test).

Bậc khác nhau cả về hình, không chỉ to nhỏ (×0,8 / ×1 / ×1,28) và nhiều mảnh hơn:
- travel: bậc 1 bay thẳng; bậc 2 thân chiêu uốn sóng; bậc 3 thêm một thân thứ hai xoắn ngược (xoắn kép).
- impact: bậc 2 thêm vết cháy trên đất; bậc 3 thêm hình riêng của hệ mọc quanh mục tiêu (Kim kiếm cắm, Thổ gai đá,
  Thủy pha lê băng, Mộc gai mảnh, Hỏa lưỡi lửa, Gió phễu lốc).
- cast: bậc 2 thêm vết dưới chân; bậc 3 thêm cột sáng.

| Tên mã | Chiêu xịn | Mô tả |
|---|---|---|
| `kim.cast.1` |  | Kim, cast, bậc 1 (nhỏ): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.cast.2` |  | Kim, cast, bậc 2 (vừa): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.cast.3` |  | Kim, cast, bậc 3 (to, thêm lớp): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.travel.1` |  | Kim, travel, bậc 1 (nhỏ): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.travel.2` |  | Kim, travel, bậc 2 (vừa): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.travel.3` |  | Kim, travel, bậc 3 (to, thêm lớp): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.impact.1` |  | Kim, impact, bậc 1 (nhỏ): nổ vàng, tia sáng bắn tỏa ra |
| `kim.impact.2` |  | Kim, impact, bậc 2 (vừa): nổ vàng, tia sáng bắn tỏa ra |
| `kim.impact.3` |  | Kim, impact, bậc 3 (to, thêm lớp): nổ vàng, tia sáng bắn tỏa ra |
| `kim.loop.1` |  | Kim, loop, bậc 1 (nhỏ): điện chớp lách tách quanh người |
| `kim.loop.2` |  | Kim, loop, bậc 2 (vừa): điện chớp lách tách quanh người |
| `kim.loop.3` |  | Kim, loop, bậc 3 (to, thêm lớp): điện chớp lách tách quanh người |
| `moc.cast.1` |  | Mộc, cast, bậc 1 (nhỏ): lá xoáy lên người, vòng xanh thu lại |
| `moc.cast.2` |  | Mộc, cast, bậc 2 (vừa): lá xoáy lên người, vòng xanh thu lại |
| `moc.cast.3` |  | Mộc, cast, bậc 3 (to, thêm lớp): lá xoáy lên người, vòng xanh thu lại |
| `moc.travel.1` |  | Mộc, travel, bậc 1 (nhỏ): hạt xanh bay kèm lá rơi lả tả |
| `moc.travel.2` |  | Mộc, travel, bậc 2 (vừa): hạt xanh bay kèm lá rơi lả tả |
| `moc.travel.3` |  | Mộc, travel, bậc 3 (to, thêm lớp): hạt xanh bay kèm lá rơi lả tả |
| `moc.impact.1` |  | Mộc, impact, bậc 1 (nhỏ): nổ xanh, lá văng lả tả |
| `moc.impact.2` |  | Mộc, impact, bậc 2 (vừa): nổ xanh, lá văng lả tả |
| `moc.impact.3` |  | Mộc, impact, bậc 3 (to, thêm lớp): nổ xanh, lá văng lả tả |
| `moc.loop.1` |  | Mộc, loop, bậc 1 (nhỏ): lá xoay quanh người |
| `moc.loop.2` |  | Mộc, loop, bậc 2 (vừa): lá xoay quanh người |
| `moc.loop.3` |  | Mộc, loop, bậc 3 (to, thêm lớp): lá xoay quanh người |
| `thuy.cast.1` |  | Thủy, cast, bậc 1 (nhỏ): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.cast.2` |  | Thủy, cast, bậc 2 (vừa): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.cast.3` |  | Thủy, cast, bậc 3 (to, thêm lớp): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.travel.1` |  | Thủy, travel, bậc 1 (nhỏ): khối nước bay để lại giọt và hơi |
| `thuy.travel.2` |  | Thủy, travel, bậc 2 (vừa): khối nước bay để lại giọt và hơi |
| `thuy.travel.3` |  | Thủy, travel, bậc 3 (to, thêm lớp): khối nước bay để lại giọt và hơi |
| `thuy.impact.1` |  | Thủy, impact, bậc 1 (nhỏ): bắn nước, giọt văng và gợn nước |
| `thuy.impact.2` |  | Thủy, impact, bậc 2 (vừa): bắn nước, giọt văng và gợn nước |
| `thuy.impact.3` |  | Thủy, impact, bậc 3 (to, thêm lớp): bắn nước, giọt văng và gợn nước |
| `thuy.loop.1` |  | Thủy, loop, bậc 1 (nhỏ): bong bóng và giọt nước quanh người |
| `thuy.loop.2` |  | Thủy, loop, bậc 2 (vừa): bong bóng và giọt nước quanh người |
| `thuy.loop.3` |  | Thủy, loop, bậc 3 (to, thêm lớp): bong bóng và giọt nước quanh người |
| `hoa.cast.1` |  | Hỏa, cast, bậc 1 (nhỏ): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.cast.2` |  | Hỏa, cast, bậc 2 (vừa): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.cast.3` |  | Hỏa, cast, bậc 3 (to, thêm lớp): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.travel.1` |  | Hỏa, travel, bậc 1 (nhỏ): cầu lửa bay, khói và than theo sau |
| `hoa.travel.2` |  | Hỏa, travel, bậc 2 (vừa): cầu lửa bay, khói và than theo sau |
| `hoa.travel.3` |  | Hỏa, travel, bậc 3 (to, thêm lớp): cầu lửa bay, khói và than theo sau |
| `hoa.impact.1` |  | Hỏa, impact, bậc 1 (nhỏ): nổ lửa, than văng, khói bốc |
| `hoa.impact.2` |  | Hỏa, impact, bậc 2 (vừa): nổ lửa, than văng, khói bốc |
| `hoa.impact.3` |  | Hỏa, impact, bậc 3 (to, thêm lớp): nổ lửa, than văng, khói bốc |
| `hoa.loop.1` |  | Hỏa, loop, bậc 1 (nhỏ): than hồng bốc quanh người |
| `hoa.loop.2` |  | Hỏa, loop, bậc 2 (vừa): than hồng bốc quanh người |
| `hoa.loop.3` |  | Hỏa, loop, bậc 3 (to, thêm lớp): than hồng bốc quanh người |
| `tho.cast.1` |  | Thổ, cast, bậc 1 (nhỏ): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.cast.2` |  | Thổ, cast, bậc 2 (vừa): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.cast.3` |  | Thổ, cast, bậc 3 (to, thêm lớp): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.travel.1` |  | Thổ, travel, bậc 1 (nhỏ): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.travel.2` |  | Thổ, travel, bậc 2 (vừa): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.travel.3` |  | Thổ, travel, bậc 3 (to, thêm lớp): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.impact.1` |  | Thổ, impact, bậc 1 (nhỏ): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.impact.2` |  | Thổ, impact, bậc 2 (vừa): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.impact.3` |  | Thổ, impact, bậc 3 (to, thêm lớp): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.loop.1` |  | Thổ, loop, bậc 1 (nhỏ): đá nhỏ quay quanh, bụi dưới chân |
| `tho.loop.2` |  | Thổ, loop, bậc 2 (vừa): đá nhỏ quay quanh, bụi dưới chân |
| `tho.loop.3` |  | Thổ, loop, bậc 3 (to, thêm lớp): đá nhỏ quay quanh, bụi dưới chân |
| `gio.cast.1` |  | Gió, cast, bậc 1 (nhỏ): gió xoáy rộng cuốn lá bay quanh |
| `gio.cast.2` |  | Gió, cast, bậc 2 (vừa): gió xoáy rộng cuốn lá bay quanh |
| `gio.cast.3` |  | Gió, cast, bậc 3 (to, thêm lớp): gió xoáy rộng cuốn lá bay quanh |
| `gio.travel.1` |  | Gió, travel, bậc 1 (nhỏ): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.travel.2` |  | Gió, travel, bậc 2 (vừa): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.travel.3` |  | Gió, travel, bậc 3 (to, thêm lớp): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.impact.1` |  | Gió, impact, bậc 1 (nhỏ): gió tạt xoáy ra ngoài, khói tung |
| `gio.impact.2` |  | Gió, impact, bậc 2 (vừa): gió tạt xoáy ra ngoài, khói tung |
| `gio.impact.3` |  | Gió, impact, bậc 3 (to, thêm lớp): gió tạt xoáy ra ngoài, khói tung |
| `gio.loop.1` |  | Gió, loop, bậc 1 (nhỏ): gió xoáy quanh người |
| `gio.loop.2` |  | Gió, loop, bậc 2 (vừa): gió xoáy quanh người |
| `gio.loop.3` |  | Gió, loop, bậc 3 (to, thêm lớp): gió xoáy quanh người |
| `kim.sig.chain` | xịn | Chiêu xịn, Kim: Lôi Xích. Sét gom ở người đánh rồi nhảy từ mục tiêu này sang mục tiêu khác, mỗi lần trúng chớp sáng, cháy sém và rung. |
| `kim.sig.swords` | xịn | Chiêu xịn, Kim: Vạn Kiếm Quy Tông. Vòng vàng sáng dưới đất, 8 thanh kiếm từ trời cắm xuống quanh mục tiêu, thanh kiếm lớn rơi giữa làm nứt đất. |
| `moc.sig.vines` | xịn | Chiêu xịn, Mộc: Trói Gai Leo. Đất dưới mỗi mục tiêu sáng xanh, gai leo trồi lên khép lại trói, lá bay. |
| `moc.sig.bloom` | xịn | Chiêu xịn, Mộc: Hoa Nở Phấn Bay. Nụ hoa trồi lên, nở thành hoa lớn 2 lớp cánh rồi nổ tung phấn vàng và cánh hoa. |
| `thuy.sig.dragon` | xịn | Chiêu xịn, Thủy: Thủy Long. Nước xoáy quanh người đánh, rồng nước uốn lượn lao tới rồi bùng thành cột nước, gợn nước 3 vòng. |
| `thuy.sig.icecage` | xịn | Chiêu xịn, Thủy: Băng Lao. Băng lan dưới chân, pha lê băng mọc lên khép thành lồng, giữ một nhịp rồi vỡ vụn. |
| `hoa.sig.meteor` | xịn | Chiêu xịn, Hỏa: Thiên Hỏa Lưu Tinh. Dấu đỏ hiện dưới đất, 4 thiên thạch khối kéo đuôi lửa lần lượt rơi, quả cuối to nhất rơi đúng mục tiêu. |
| `hoa.sig.phoenix` | xịn | Chiêu xịn, Hỏa: Phượng Hoàng Bổ Nhào. Lửa xoáy lên người đánh, chim lửa sải cánh bổ nhào xuống mục tiêu, vòng lửa và lưỡi lửa bùng lên. |
| `tho.sig.spikes` | xịn | Chiêu xịn, Thổ: Địa Thích. Dậm chân nứt đất, gai đá trồi lên thành hàng chạy tới mục tiêu, cụm gai lớn ở cuối. |
| `tho.sig.quake` | xịn | Chiêu xịn, Thổ: Địa Chấn. Đá nhấc lên, bụi bị hút vào, rồi dậm mạnh: đất nứt, vòng cột đá bung ra, bụi cuộn. |
| `gio.sig.tornado` | xịn | Chiêu xịn, Gió: Cuồng Phong. Lốc xoáy lớn dần trên mục tiêu, hút lá và bụi vào rồi hất văng tất cả. |
| `gio.sig.xslash` | xịn | Chiêu xịn, Gió: Phong Nhận Thập Tự. Gió gom ở người đánh, hai lưỡi gió hình trăng khuyết chém chéo thành chữ X qua mục tiêu, nổ gió. |
| `common.hit` |  | trúng đòn thường: tia nổ cam, vài tia lửa, vòng nhỏ |
| `common.dust` |  | bụi chân: vài cụm bụi và sỏi bắn ngược |
| `common.heal` |  | hồi máu: hạt xanh xoáy bay lên, vệt xanh nhẹ, vòng xanh |
| `common.stun` |  | choáng: sao và chim quay trên đầu, vòng vàng nhỏ |
| `common.buff` |  | tăng sức: vệt cam đỏ bắn lên, hai vòng tỏa |
| `common.debuff` |  | giảm sức: vệt tím rơi xuống, khói tím chìm, vòng thu lại |
| `common.freeze` |  | đóng băng: băng xoáy vào, vỡ thành mảnh, khối băng phủ |
| `common.burn` |  | bỏng: lửa xoáy bốc lên, than và khói |
| `common.vanish` |  | biến mất thành khói: đám khói lớn, vòng tỏa |
| `common.appear` |  | xuất hiện: tia vàng hút vào rồi bung ra khói và sao |
| `common.cheer` |  | ăn mừng: giấy màu bắn lên, sao vàng |
| `common.win` |  | thắng: hai đợt giấy màu, vàng xoáy, tia và vòng |

## Số đo trường hợp nặng

Trang `vfx-lab.html?gpu=0`, nút "Trường hợp nặng": mỗi giây 10 tên mã ngẫu nhiên trong cả 96 tên (có 12 chiêu xịn)
ở 12 chỗ, 13–14 hiệu ứng chạy cùng lúc. Đo bằng Chromium headless (Chrome for Testing 153, vẽ bằng phần mềm), cửa sổ
800×500, CPU chậm ×4 như DevTools (`Emulation.setCPUThrottlingRate`), 12–15 giây mỗi lần. "Hiệu ứng" = khởi động hiệu
ứng mới + bước mọi hiệu ứng (fx.js updateFx). Máy đo dùng chung CPU với phần vẽ bằng phần mềm nên số dao động.

| Mức | CPU | ms hiệu ứng / khung (trung bình) | p95 | Lệnh vẽ (trống → nặng) | Mảnh |
|---|---|---|---|---|---|
| low | ×4 | **0,55 / 0,61 / 0,76 / 0,84 / 0,91** (5 lần) | 2,2–3,8 | 32 → 40–44 | 240–360 |
| medium | ×4 | 3,5 (một khung giật 345 ms lần đầu) | 8,7 | 32 → 71 | 560 |
| high | ×4 | 2,8 | 11,6 | 32 → 71 | 530 |
| high, chỉ 12 chiêu xịn, WebGPU | ×1 | 0,45 | 2,5 | 81 | 2000 |

- Mức low đạt yêu cầu < 1 ms ở cả 5 lần đo; khoảng 0,13 ms trong đó là phần nền của updateFx khi không có gì chạy.
- Khởi động một tên mã tốn trung bình 0,03 ms (CPU ×1), nặng nhất là `hoa.cast.3` 0,21 ms và `kim.sig.chain` 0,19 ms.
- Trang trống giờ có 32 lệnh vẽ (vòng 1 là 18) vì trang lab có thêm 2 con thú làm mục tiêu phụ; phần hiệu ứng thêm
  8–12 lệnh vẽ dù chạy bao nhiêu tên, vì mỗi kiểu hạt là một lệnh vẽ.
- Medium / high chưa đạt < 1 ms ở ×4: phần lớn là vụ nổ fxImpact dựng trên CPU, phim pixel nướng lần đầu (khung giật)
  và gấp 2–3 lần số mảnh. Mức low không dùng hai thứ đầu.

## File sửa ngoài 4 thư viện

- `client/src/engine/gpu/looks.js`: bản WebGPU của 3 kiểu hạt mới (swirl, streak, stake) (luật 5).
- `client/src/game/impact-pool.js`: mỗi mảnh nhận thêm cỡ `s`, để fx.js dùng lại mảnh vỡ dựng sẵn.
- `client/src/game/settings.js`: thêm khóa `vfx` vào 3 mức đồ họa (low 0,35, medium 0,75, high 1).
- `client/vfx-lab.html`, `client/src/vfx-lab.js`: trang xem (vòng 2: nhóm Chiêu xịn, nút "Rung và khựng", 2 mục tiêu
  phụ, `__vfx.bench()` đo giá khởi động từng tên); `client/vite.config.ts`: thêm trang vào bản build.
- `client/src/__tests__/frame-loop.test.js`: cho trang vfx-lab một vòng khung của riêng nó như các trang lab khác.
- Test: `client/src/__tests__/vfx-names.test.js` (mới; vòng 2 thêm test chiêu xịn: đủ 2 chiêu mỗi hệ, có tên Việt,
  có "dùng khi nào", đòn mạnh nhất đến sau gồng ≥ 0,15 s và còn dư âm ≥ 0,25 s; bậc 3 có hình mà bậc 1 không có),
  `gpu-particles.test.js` (thêm 4 test).

Trong 4 thư viện: `skill-fx/vfx-names.js`, `skill-fx/vfx-play.js`, `skill-fx/vfx-signature.js` (mới, vòng 2: 12 chiêu xịn), `gpu-particles.js`, `gpu-particles-rules.js`,
`fx.js` (fxImpact nhận màu theo hệ `ramps`, mảnh vỡ dựng một lần rồi dùng lại).

## Loại hiệu ứng mới

Không có mô-đun mới. Thêm 3 kiểu hạt vào bể hạt GPU có sẵn (gpu-particles.js), mỗi hình một lệnh vẽ:
- **swirl**: khối toon quay quanh một điểm, bán kính co/giãn, bay lên. Lý do: 4 kiểu cũ (vòng, khói, tia, mảnh) chỉ
  bay thẳng hoặc rơi, không quay quanh thân được; gồng, hào quang, hồi máu, lốc xoáy cần chuyển động xoáy này.
- **streak**: khối dài theo hướng bay (không chiếu sáng). Lý do: kiểu cũ không xoay theo hướng bay nên không vẽ được
  vệt tốc độ, tia hút vào, thân chiêu đang bay. Vòng 2 thêm 2 cách chạy trong cùng bể (không thêm lệnh vẽ):
  đoạn đứng yên mọc ra rồi chập chờn (sét, nhát chém trăng khuyết, vết nứt, cột sáng) và đi uốn quanh đường bay
  (rồng nước, đuôi xoắn kép bậc 3).
- **stake** (vòng 2): hình khối có hướng cắm xuống từ trời hoặc trồi lên từ đất có nảy, nghiêng dần, rồi thu nhỏ.
  5 hình chung một vật liệu: kiếm, gai, pha lê, cột, cánh hoa (dựng bằng code, không file mô hình). Lý do: chiêu xịn
  cần vật thể lớn đứng yên trên sân (kiếm cắm, gai trồi, lồng băng, hoa nở, cột đá), mà các kiểu cũ đều là hạt bay.

## Ghi chú

- Không file ảnh, không file mô hình; không shader mới ngoài 3 kiểu trên (có bản WebGPU, test webgpu-twins xanh).
  Đường WebGPU chạy được trên Chromium headless, cả 12 chiêu xịn không báo lỗi shader, nhưng máy mình không chụp được
  ảnh WebGPU nên chưa nhìn tận mắt; nên mở `vfx-lab.html` (mặc định WebGPU) trên máy thật để xem.
- Rung và khựng là móc cho game gọi (`onShake`, `onHitStop`); thư viện không tự rung camera hay dừng trận.
  Trang lab làm mẫu: rung = dời cảnh một chút rồi thả về, khựng = bỏ qua bước hiệu ứng trong thời gian đó.
- Ở mức low, chiêu xịn bỏ các nét mảnh phụ (nét chém đôi của Phong Nhận) và bớt mảnh, giữ nguyên nhịp và đòn chính.
- Không gọi requestAnimationFrame trong thư viện: phần trễ (vụ nổ, phim, đợt phát của loop) chờ ticker của fx.js,
  trang lab chạy frame hooks giống app.js.
- Các phim pixel nghiêng về camera (nổ lửa, nổ đất, lông vũ, gồng phép) bị nhòe thành vệt ngang dài ở camera game với
  cỡ này, nên không dùng cho impact và cast; chỉ giữ ở choáng, đóng băng, khói biến mất, và loop bậc 3 của Hỏa, Kim.
- Test toàn bộ (jest) có ~56 test hỏng sẵn trên main (repo rút gọn thiếu file); nhánh này không thêm test hỏng nào.
