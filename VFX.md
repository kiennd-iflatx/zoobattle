# VFX — yêu cầu làm thêm hiệu ứng skill / hạt

Code trong repo này đã cập nhật lên bản mới nhất của game (có thêm `client/src/game/brawl-fx/`: ẩu đả, 5 kiểu đòn, chữ đòn, phe ta/địch). Chạy như BATTLE.md.

## Mục tiêu
Làm **thêm nhiều hiệu ứng skill / hạt** đẹp, **nhẹ**, **hợp phong cách game**, chia sẵn theo tên mã để sau này gắn vào thú (chiêu của từng loài) và vào battle chỉ bằng cách gọi tên.

## Luật bắt buộc
1. **Ưu tiên dùng và mở rộng 4 thư viện game đang có:**
   - `client/src/game/skill-fx/` — chiêu theo công thức: `playSkillFx({ recipe, element, tier, from, to, … })`, đang có 14 công thức (projectile, strike, cone, ring, zone, orbit, dash, wall, snare, surf, flash, tornado, summon, slash), bảng phối ở `skill-fx-rules.js`.
   - `client/src/game/skill-show/vfx.js` (+ `library.js`, `recipes.js`) — lớp hạt, 2 bộ vệt dải (ribbon), 2 bộ dấu dưới đất (decal), dùng chung cho mọi chiêu.
   - `client/src/game/pixel-fx.js` + `client/src/vendor/pixelfx/` — phim pixel dựng bằng khối toon (định nghĩa bằng code, không phải ảnh).
   - `client/src/game/gpu-particles.js` + `client/src/game/fx.js` — hạt chạy trên card đồ họa, vòng, bụi, tia lửa, sao, nổ.
   **Được làm loại hiệu ứng MỚI** khi 4 thư viện trên không làm được (ví dụ vệt kiểu khác, sóng xung kích khối, méo không khí, mảnh vỡ văng, chớp màn…), với điều kiện: làm thành một mô-đun **dùng chung** (không viết riêng cho một chiêu), theo đúng các luật 2–7 bên dưới, có trong trang xem hiệu ứng kèm số đo, và ghi 1–2 dòng **vì sao thư viện cũ không đủ**.
2. **Một lệnh vẽ cho mỗi loại:** mọi hiệu ứng cùng loại dùng chung một khối vẽ gộp (InstancedMesh / pool hạt). Không tạo mesh, material, lệnh vẽ riêng cho từng hiệu ứng hay từng con thú.
3. **Không file ảnh, không file mô hình.** Mọi thứ dựng bằng code (khối, hạt, công thức).
4. **Nhẹ:** mỗi hiệu ứng ≤ 1,5 giây; 3 mức đồ họa đọc từ `Settings.qualityProfile()` (low / medium / high: low ít hạt, ít khối). Máy đích yếu nhất: iPad 2015.
5. **Shader mới** (nếu có) phải có bản cho WebGPU (`client/src/engine/gpu/looks.js`), test `webgpu-twins` phải xanh.
6. **Phong cách:** khối vuông toon, bảng màu của game (`client/src/game/config.js` C, màu 5 hệ `HANH_HEX` trong `client/src/game/wild-beast/beast-body.js`), không neon, không phát sáng trắng chói đè lên chỗ sáng.
7. Mọi vòng lặp khung hình qua `client/src/game/frame-hooks.js` (`onFrame`), không tự gọi `requestAnimationFrame`.

## Chia theo tên mã
- **Hệ:** kim, mộc, thủy, hỏa, thổ, gió.
- **Bậc:** 1–3 (bậc cao to hơn, nhiều lớp hơn, rực hơn).
- **Giai đoạn:** `cast` (gồng), `travel` (bay), `impact` (trúng), `loop` (kéo dài trên người).
- **Bộ chung (không theo hệ):** trúng đòn, bụi chân, hồi máu, choáng, tăng sức, giảm sức, đóng băng, bỏng, biến mất thành khói, xuất hiện, ăn mừng, thắng.
- Mỗi hiệu ứng một **tên mã cố định**, ví dụ `hoa.impact.3`, `common.heal`. Một danh sách tên mã ở một chỗ.

## Tham khảo
Xem thoải mái để lấy ý tưởng, nhịp chuyển động, cách phân lớp, rồi **tự làm lại bằng khối toon của game** (không chép y nguyên ảnh của ai):
- TsubuNova (kho 240 mẫu hiệu ứng): https://github.com/HarukiExplorer/tsubunova
- Các bộ pixel effect miễn phí trên itch.io / OpenGameArt (nổ, chém, phép, khói, hồi máu).
- Hiệu ứng đang có của game: trang `client/skill-fx-lab.html` (có cả nút Brawl).

## Nộp
1. **Trang xem tất cả hiệu ứng** (ví dụ `client/vfx-lab.html`): lọc theo hệ / bậc / giai đoạn, đổi mức đồ họa, có số đo: số lệnh vẽ (renderer.info), mili giây mỗi khung của phần hiệu ứng.
2. **Danh sách tên mã** + một dòng mô tả mỗi cái.
3. Số đo ở trường hợp nặng (nhiều hiệu ứng cùng lúc, mức low, CPU chậm ×4 trong Chrome DevTools): mili giây mỗi khung của phần hiệu ứng phải < 1 ms.
4. Ghi rõ file nào sửa ngoài 4 thư viện trên, và mỗi loại hiệu ứng mới (nếu có) kèm lý do.
