# Battle POC — yêu cầu

## Chạy
```
npm install
npx vite client
```
Mở `http://localhost:5173/spirit-lab.html` (xem thú) hoặc `/skill-fx-lab.html` (xem chiêu, hiệu ứng). Không cần server.

## Việc cần làm
Một **trang battle demo** chạy một mình: `client/battle.html` + code trong `client/src/battle/`.
Không làm server, không đăng nhập, không lưu. Công và thủ đều tự chạy (máy tự đánh), người xem chạm để thả quân thêm.

Mục tiêu duy nhất: **xem trận phải đã mắt** như Clash of Clans: thả quân dồn dập, tiết tấu nhanh, đánh nhau ra đánh, vui nhộn.

## Luật trận
- Mảnh đất trống, giữa là **nhà chính**. Quanh nhà có **4 trạm gác**, mỗi trạm 3 thú gác đi loanh quanh trong vòng của trạm.
- Bên công có **27 thú, thả thành 3 đợt** (mỗi đợt 9 con).
- Thả ở đất trống ngoài vòng gác: chạm thả 1 con, giữ ngón tuôn liên tục, kéo ngón rải theo đường.
- Thú công tự tìm đường vào nhà. Gặp thú gác thì lao vào đánh nhau, kiểu Tom & Jerry.
- Vào tới nhà thì **không phá mà sơn màu nhà**. Mỗi cú đánh vào nhà để lại một vệt sơn màu hệ của con thú.
- **Sơn kín 100% là thắng**. Có sao ở 50% và 100%, trận dài 90 giây.
- Mỗi loại thú một mục tiêu:
  - thú to húc trạm gác;
  - thú nhỏ nhanh chạy thẳng vào nhà;
  - chim bay qua mọi thứ, đậu lên mái;
  - thú bầy đi theo nhóm 3 con, xúm đánh một con gác;
  - thú hỗ trợ đi theo đám đông nhất, hồi máu nhẹ (vòng xanh);
  - con nào bị đánh cũng đánh trả.
- Loại thú (vai trò, cân nặng, tốc độ, đi/bơi/bay) lấy từ `shared/creature-card.ts`.
- Thú gác: thấy địch vào vòng thì lao ra, không đuổi quá xa vòng, đánh xong quay về trạm.
- Đường đi: một bản đồ khoảng cách tới nhà dùng chung cho cả đàn (mỗi kiểu đi một bản), không tìm đường riêng từng con. Chim bay thẳng.
- Màn hình: % sơn to và đồng hồ ở giữa trên; thanh 3 đợt ở dưới (ảnh 1 con + số còn lại, đợt đang thả sáng lên). Giữa màn để trống.

## Cảm giác (quan trọng nhất)
- **Thả quân:** con thú rơi xuống có bóng, chạm đất thì nhún, tung bụi, kêu "bộp", rồi chạy ngay.
- **Đánh:** lấy đà lùi lại rồi lao vào. Con bị trúng chớp trắng, khựng hình khoảng 0,05 s, rồi văng ra theo cân nặng.
- **5 kiểu đòn:**
  1. cắn/cào (đa số): ngả người lấy đà, lao ngắn, đớp; đẩy lùi nhẹ;
  2. húc (thú nặng): lùi, chạy lấy đà, đâm; con nhẹ hơn **bay văng** theo chênh cân nặng, lộn nhào;
  3. phun/ném xa: đứng xa, lấy đà, viên đạn bay vòng cung, trúng thì bắn tóe;
  4. bổ nhào (chim): lượn trên cao, bổ xuống, trúng, bay lên lại;
  5. dậm đất (con to nhất): chồm lên, dậm xuống, vòng sóng hất văng mọi con xung quanh.
- Khựng hình khoảng 50 ms, cú mạnh 80 ms. Thanh máu mảnh chỉ hiện khi con thú đã bị đánh.
- **Giằng co lâu:** gộp thành đám mây ẩu đả (chân tay, sao, chữ "BỐP" thò ra). Con thua ngồi choáng có sao quay trên đầu rồi biến mất thành khói. **Không có cảnh chết.**
- **Thắng:** màu tràn khắp nhà, thú nhảy mừng, chữ THẮNG.
- **Camera tầm trung:** thấy cả nhà, các trạm và chỗ thả; trôi theo chỗ đánh đông nhất; rung nhẹ khi có cú mạnh.
- **Âm thanh:** mỗi kiểu đòn một tiếng; thả liên tục thì tiếng cao dần; có tiếng ồn nền trận.

## Đã thử và hỏng (tránh)
- Camera quá xa: thú chỉ như chấm. Camera quá sát: một con chiếm nửa màn hình.
- Thú gác to gần bằng nhà. Trong trận, mọi con thú chênh nhau tối đa 2 lần, và nhà cao ít nhất gấp 3 con to nhất.
- Thắng sau 16 giây là quá nhanh. Mục tiêu: thắng trong khoảng **45–70 giây**.
- Thả rơi ngay trong vòng gác thì vừa chạm đất đã đánh. Phải thấy rõ các bước: thả → chạy → va → đánh → sơn.

## Đồ có sẵn để dùng
| Thứ | File |
|---|---|
| Dựng thú theo loài | `client/src/game/mounts.js` → `animalModel(species, scale)`; danh sách loài trong `client/src/game/species*.js` |
| Động tác thú (đi, lấy đà, lao, trúng đòn, ngã) | `client/src/game/wild-beast/beast-body.js` → `buildRig`, `poseRig` |
| Phản ứng trúng đòn (văng, xoay, tung) | `client/src/game/hit-react.js` |
| Rung màn hình | `client/src/game/screen-shake.js` |
| Hạt hiệu ứng chạy trên card đồ họa | `client/src/game/gpu-particles.js` |
| Cái nhà gỗ (nhà chính) | `client/src/game/homestead/cabin.js` → `buildCabin` |
| Lưới đường đi | `client/src/game/nav.js` |
| Màu theo hệ | `HANH_HEX` trong `beast-body.js` |
| Hiệu ứng (vòng, bụi, tia lửa, nổ, sao) | `client/src/game/fx.js` → `fxRing`, `fxPuffs`, `fxSparks`, `fxBurst`, `fxImpact`, `fxStars` |
| Hiệu ứng chiêu | `client/src/game/skill-fx/` |
| Âm thanh | `client/src/audio/sound.js` (tạo bằng code), `client/public/sfx/*.mp3` |
| Dựng khối 3D | `client/src/engine/kit.js` |
| Trang mẫu dựng cảnh không cần server | `client/src/spirit-lab.js`, `client/src/skill-fx-lab.js` |

Phong cách: thú khối vuông kiểu toon, trạm gác dựng bằng khối (`kit.js`) như mọi thứ khác.

Máy yếu (iPad 2015) phải mượt với 27 thú công + 12 thú gác cùng lúc:
- vẽ gộp đàn thú (`client/src/game/animal-batch*.js`, `crowd-instanced*.js`);
- con ở xa cập nhật thưa hơn (2–3 khung một lần);
- hiệu ứng ngắn, không thêm lệnh vẽ riêng cho mỗi con;
- mức đồ họa thấp/vừa/cao đọc từ `Settings.qualityProfile()` để giảm hạt, mây ẩu đả và rung.

## Nộp
Trang `client/battle.html` chạy được, kèm một đoạn video quay một trận. Code trận nằm gọn trong `client/src/battle/`; chỗ nào phải sửa ngoài thư mục đó thì ghi rõ.
