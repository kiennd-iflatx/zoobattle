# VFX — bàn giao (theo VFX.md)

Trang xem: `npm run dev:client` rồi mở `http://localhost:5173/vfx-lab.html` (WebGL: thêm `?gpu=0`).
Lọc theo hệ / bậc / giai đoạn, bộ Chung, đổi mức low / medium / high, "Chuỗi gồng → bay → trúng", "Trường hợp nặng",
góc phải là số đo sống: lệnh vẽ (renderer.info), ms mỗi khung của phần hiệu ứng, ms cả khung, số hiệu ứng và số mảnh.
URL: `?name=hoa.impact.3`, `?el=kim&tier=3&phase=cast`, `?fxq=low`, `?heavy=1`, `?only=<regex>` (trường hợp nặng chỉ với các tên khớp).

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

## Danh sách tên mã (84)

Mẫu: `<hệ>.<giai đoạn>.<bậc>` (hệ kim, moc, thuy, hoa, tho, gio; giai đoạn cast, travel, impact, loop; bậc 1–3) và `common.<tên>`.
Bậc cao to hơn (×0,8 / ×1 / ×1,28), nhiều mảnh hơn (×0,65 / ×1 / ×1,45) và có thêm lớp. Mọi tên ≤ 1,5 s (có test).

| Tên mã | Mô tả |
|---|---|
| `kim.cast.1` | Kim, cast, bậc 1 (nhỏ): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.cast.2` | Kim, cast, bậc 2 (vừa): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.cast.3` | Kim, cast, bậc 3 (to, thêm lớp): tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong |
| `kim.travel.1` | Kim, travel, bậc 1 (nhỏ): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.travel.2` | Kim, travel, bậc 2 (vừa): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.travel.3` | Kim, travel, bậc 3 (to, thêm lớp): vệt vàng dài lao thẳng, tia lửa điện theo sau |
| `kim.impact.1` | Kim, impact, bậc 1 (nhỏ): nổ vàng, tia sáng bắn tỏa ra |
| `kim.impact.2` | Kim, impact, bậc 2 (vừa): nổ vàng, tia sáng bắn tỏa ra |
| `kim.impact.3` | Kim, impact, bậc 3 (to, thêm lớp): nổ vàng, tia sáng bắn tỏa ra |
| `kim.loop.1` | Kim, loop, bậc 1 (nhỏ): điện chớp lách tách quanh người |
| `kim.loop.2` | Kim, loop, bậc 2 (vừa): điện chớp lách tách quanh người |
| `kim.loop.3` | Kim, loop, bậc 3 (to, thêm lớp): điện chớp lách tách quanh người |
| `moc.cast.1` | Mộc, cast, bậc 1 (nhỏ): lá xoáy lên người, vòng xanh thu lại |
| `moc.cast.2` | Mộc, cast, bậc 2 (vừa): lá xoáy lên người, vòng xanh thu lại |
| `moc.cast.3` | Mộc, cast, bậc 3 (to, thêm lớp): lá xoáy lên người, vòng xanh thu lại |
| `moc.travel.1` | Mộc, travel, bậc 1 (nhỏ): hạt xanh bay kèm lá rơi lả tả |
| `moc.travel.2` | Mộc, travel, bậc 2 (vừa): hạt xanh bay kèm lá rơi lả tả |
| `moc.travel.3` | Mộc, travel, bậc 3 (to, thêm lớp): hạt xanh bay kèm lá rơi lả tả |
| `moc.impact.1` | Mộc, impact, bậc 1 (nhỏ): nổ xanh, lá văng lả tả |
| `moc.impact.2` | Mộc, impact, bậc 2 (vừa): nổ xanh, lá văng lả tả |
| `moc.impact.3` | Mộc, impact, bậc 3 (to, thêm lớp): nổ xanh, lá văng lả tả |
| `moc.loop.1` | Mộc, loop, bậc 1 (nhỏ): lá xoay quanh người |
| `moc.loop.2` | Mộc, loop, bậc 2 (vừa): lá xoay quanh người |
| `moc.loop.3` | Mộc, loop, bậc 3 (to, thêm lớp): lá xoay quanh người |
| `thuy.cast.1` | Thủy, cast, bậc 1 (nhỏ): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.cast.2` | Thủy, cast, bậc 2 (vừa): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.cast.3` | Thủy, cast, bậc 3 (to, thêm lớp): giọt và hơi nước hút vào, gợn nước tỏa ra |
| `thuy.travel.1` | Thủy, travel, bậc 1 (nhỏ): khối nước bay để lại giọt và hơi |
| `thuy.travel.2` | Thủy, travel, bậc 2 (vừa): khối nước bay để lại giọt và hơi |
| `thuy.travel.3` | Thủy, travel, bậc 3 (to, thêm lớp): khối nước bay để lại giọt và hơi |
| `thuy.impact.1` | Thủy, impact, bậc 1 (nhỏ): bắn nước, giọt văng và gợn nước |
| `thuy.impact.2` | Thủy, impact, bậc 2 (vừa): bắn nước, giọt văng và gợn nước |
| `thuy.impact.3` | Thủy, impact, bậc 3 (to, thêm lớp): bắn nước, giọt văng và gợn nước |
| `thuy.loop.1` | Thủy, loop, bậc 1 (nhỏ): bong bóng và giọt nước quanh người |
| `thuy.loop.2` | Thủy, loop, bậc 2 (vừa): bong bóng và giọt nước quanh người |
| `thuy.loop.3` | Thủy, loop, bậc 3 (to, thêm lớp): bong bóng và giọt nước quanh người |
| `hoa.cast.1` | Hỏa, cast, bậc 1 (nhỏ): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.cast.2` | Hỏa, cast, bậc 2 (vừa): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.cast.3` | Hỏa, cast, bậc 3 (to, thêm lớp): than hồng bay lên, khối lửa xoáy vào thân |
| `hoa.travel.1` | Hỏa, travel, bậc 1 (nhỏ): cầu lửa bay, khói và than theo sau |
| `hoa.travel.2` | Hỏa, travel, bậc 2 (vừa): cầu lửa bay, khói và than theo sau |
| `hoa.travel.3` | Hỏa, travel, bậc 3 (to, thêm lớp): cầu lửa bay, khói và than theo sau |
| `hoa.impact.1` | Hỏa, impact, bậc 1 (nhỏ): nổ lửa, than văng, khói bốc |
| `hoa.impact.2` | Hỏa, impact, bậc 2 (vừa): nổ lửa, than văng, khói bốc |
| `hoa.impact.3` | Hỏa, impact, bậc 3 (to, thêm lớp): nổ lửa, than văng, khói bốc |
| `hoa.loop.1` | Hỏa, loop, bậc 1 (nhỏ): than hồng bốc quanh người |
| `hoa.loop.2` | Hỏa, loop, bậc 2 (vừa): than hồng bốc quanh người |
| `hoa.loop.3` | Hỏa, loop, bậc 3 (to, thêm lớp): than hồng bốc quanh người |
| `tho.cast.1` | Thổ, cast, bậc 1 (nhỏ): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.cast.2` | Thổ, cast, bậc 2 (vừa): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.cast.3` | Thổ, cast, bậc 3 (to, thêm lớp): đá vụn bật lên, bụi tỏa quanh chân |
| `tho.travel.1` | Thổ, travel, bậc 1 (nhỏ): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.travel.2` | Thổ, travel, bậc 2 (vừa): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.travel.3` | Thổ, travel, bậc 3 (to, thêm lớp): đá ném vòng cung, rơi xuống nảy, kéo bụi |
| `tho.impact.1` | Thổ, impact, bậc 1 (nhỏ): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.impact.2` | Thổ, impact, bậc 2 (vừa): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.impact.3` | Thổ, impact, bậc 3 (to, thêm lớp): nổ đất, đá vụn nảy, vết lõm và bụi |
| `tho.loop.1` | Thổ, loop, bậc 1 (nhỏ): đá nhỏ quay quanh, bụi dưới chân |
| `tho.loop.2` | Thổ, loop, bậc 2 (vừa): đá nhỏ quay quanh, bụi dưới chân |
| `tho.loop.3` | Thổ, loop, bậc 3 (to, thêm lớp): đá nhỏ quay quanh, bụi dưới chân |
| `gio.cast.1` | Gió, cast, bậc 1 (nhỏ): gió xoáy rộng cuốn lá bay quanh |
| `gio.cast.2` | Gió, cast, bậc 2 (vừa): gió xoáy rộng cuốn lá bay quanh |
| `gio.cast.3` | Gió, cast, bậc 3 (to, thêm lớp): gió xoáy rộng cuốn lá bay quanh |
| `gio.travel.1` | Gió, travel, bậc 1 (nhỏ): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.travel.2` | Gió, travel, bậc 2 (vừa): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.travel.3` | Gió, travel, bậc 3 (to, thêm lớp): luồng gió bay kèm xoáy nhỏ dọc đường |
| `gio.impact.1` | Gió, impact, bậc 1 (nhỏ): gió tạt xoáy ra ngoài, khói tung |
| `gio.impact.2` | Gió, impact, bậc 2 (vừa): gió tạt xoáy ra ngoài, khói tung |
| `gio.impact.3` | Gió, impact, bậc 3 (to, thêm lớp): gió tạt xoáy ra ngoài, khói tung |
| `gio.loop.1` | Gió, loop, bậc 1 (nhỏ): gió xoáy quanh người |
| `gio.loop.2` | Gió, loop, bậc 2 (vừa): gió xoáy quanh người |
| `gio.loop.3` | Gió, loop, bậc 3 (to, thêm lớp): gió xoáy quanh người |
| `common.hit` | trúng đòn thường: tia nổ cam, vài tia lửa, vòng nhỏ |
| `common.dust` | bụi chân: vài cụm bụi và sỏi bắn ngược |
| `common.heal` | hồi máu: hạt xanh xoáy bay lên, vệt xanh nhẹ, vòng xanh |
| `common.stun` | choáng: sao và chim quay trên đầu, vòng vàng nhỏ |
| `common.buff` | tăng sức: vệt cam đỏ bắn lên, hai vòng tỏa |
| `common.debuff` | giảm sức: vệt tím rơi xuống, khói tím chìm, vòng thu lại |
| `common.freeze` | đóng băng: băng xoáy vào, vỡ thành mảnh, khối băng phủ |
| `common.burn` | bỏng: lửa xoáy bốc lên, than và khói |
| `common.vanish` | biến mất thành khói: đám khói lớn, vòng tỏa |
| `common.appear` | xuất hiện: tia vàng hút vào rồi bung ra khói và sao |
| `common.cheer` | ăn mừng: giấy màu bắn lên, sao vàng |
| `common.win` | thắng: hai đợt giấy màu, vàng xoáy, tia và vòng |

## Số đo trường hợp nặng

Trang `vfx-lab.html?gpu=0`, nút "Trường hợp nặng": mỗi giây 10 tên mã ngẫu nhiên trong cả 84 tên ở 12 chỗ, 13–14 hiệu ứng
chạy cùng lúc. Đo bằng Chromium headless (Chrome for Testing 153, vẽ bằng phần mềm), CPU chậm ×4 như DevTools
(`Emulation.setCPUThrottlingRate`), 10 giây mỗi lần. "Hiệu ứng" = khởi động hiệu ứng mới + bước mọi hiệu ứng (fx.js updateFx).

| Mức | CPU | ms hiệu ứng / khung (trung bình) | p95 | Lệnh vẽ (trống → nặng) | Mảnh nhiều nhất |
|---|---|---|---|---|---|
| low | ×4 | **0,64 / 0,73 / 0,78** (3 lần) | 2,3–3,1 | 18 → 25 | 154–167 |
| low, không có hiệu ứng nào | ×4 | 0,13 | 0,8 | 18 | 0 |
| low | ×1 | 0,14 | 0,4 | 18 → 25 | 154 |

- Mức low đạt yêu cầu < 1 ms. Trong 0,64–0,78 ms có khoảng 0,13 ms là phần nền của updateFx khi không có gì chạy.
- p95 cao hơn trung bình vì có khung phải khởi động 2–3 hiệu ứng cùng lúc.
- Mọi hiệu ứng cùng loại chung một lệnh vẽ: cả 84 tên chạy cùng lúc chỉ thêm 7 lệnh vẽ (7 bể: ring, puff, spark, sparkGlow, chip, swirl, streak).
- Medium / high (×4) tốn hơn nhiều (3–7 ms mỗi khung, có khung giật tới 280 ms): phần lớn là các thư viện cũ dựng
  vụ nổ fxImpact trên CPU lúc bắt đầu và nướng phim pixel lần đầu. Mức low không dùng hai thứ này.

## File sửa ngoài 4 thư viện

- `client/src/engine/gpu/looks.js`: bản WebGPU của 2 kiểu hạt mới (luật 5).
- `client/src/game/impact-pool.js`: mỗi mảnh nhận thêm cỡ `s`, để fx.js dùng lại mảnh vỡ dựng sẵn.
- `client/src/game/settings.js`: thêm khóa `vfx` vào 3 mức đồ họa (low 0,35, medium 0,75, high 1).
- `client/vfx-lab.html`, `client/src/vfx-lab.js`: trang xem; `client/vite.config.ts`: thêm trang vào bản build.
- `client/src/__tests__/frame-loop.test.js`: cho trang vfx-lab một vòng khung của riêng nó như các trang lab khác.
- Test: `client/src/__tests__/vfx-names.test.js` (mới), `gpu-particles.test.js` (thêm 4 test).

Trong 4 thư viện: `skill-fx/vfx-names.js`, `skill-fx/vfx-play.js` (mới), `gpu-particles.js`, `gpu-particles-rules.js`,
`fx.js` (fxImpact nhận màu theo hệ `ramps`, mảnh vỡ dựng một lần rồi dùng lại).

## Loại hiệu ứng mới

Không có mô-đun mới. Thêm 2 kiểu hạt vào bể hạt GPU có sẵn (gpu-particles.js), mỗi kiểu một lệnh vẽ:
- **swirl**: khối toon quay quanh một điểm, bán kính co/giãn, bay lên. Lý do: 4 kiểu cũ (vòng, khói, tia, mảnh) chỉ
  bay thẳng hoặc rơi, không quay quanh thân được; gồng, hào quang, hồi máu cần chuyển động xoáy này.
- **streak**: khối dài theo hướng bay (không chiếu sáng), có kiểu chậm dần đến dừng. Lý do: kiểu cũ không xoay theo
  hướng bay nên không vẽ được vệt tốc độ, tia hút vào khi gồng, tia bắn ra khi trúng, thân chiêu đang bay.

## Ghi chú

- Không file ảnh, không file mô hình; không shader mới ngoài 2 kiểu trên (có bản WebGPU, test webgpu-twins xanh).
  Đường WebGPU chạy được trên Chromium headless không báo lỗi shader, nhưng máy mình không chụp được ảnh WebGPU nên
  chưa nhìn tận mắt; nên mở `vfx-lab.html` (mặc định WebGPU) trên máy thật để xem.
- Không gọi requestAnimationFrame trong thư viện: phần trễ (vụ nổ, phim, đợt phát của loop) chờ ticker của fx.js,
  trang lab chạy frame hooks giống app.js.
- Các phim pixel nghiêng về camera (nổ lửa, nổ đất, lông vũ, gồng phép) bị nhòe thành vệt ngang dài ở camera game với
  cỡ này, nên không dùng cho impact và cast; chỉ giữ ở choáng, đóng băng, khói biến mất, và loop bậc 3 của Hỏa, Kim.
- Test toàn bộ (jest) có ~56 test hỏng sẵn trên main (repo rút gọn thiếu file); nhánh này không thêm test hỏng nào.
