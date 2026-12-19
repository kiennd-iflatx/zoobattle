# NANA-LIVE-DEV — 4 việc tiếp cho Nana live

Code trong repo = bản mới nhất của game (`06e597a2`): có màn live (`client/src/game/live-view/`), đồ lượt trước của bạn (đã lắp vào game), VFX. Đọc thêm: `docs/claude/render.md`, `docs/claude/people.md`, `docs/claude/home.md`, `docs/nana-live/camera-film-research.md`. Luật chung giống `NANA-ASSETS.md` (khối toon, `kit.js`/`paint.js`, không file ảnh/mô hình, `t()` + 2 thứ tiếng, ngẫu nhiên theo seed, `onFrame`/`nextFrame` của `client/src/game/frame-hooks.js` — không tự gọi `requestAnimationFrame` ngoài trang lab, shader mới phải có bản WebGPU, không sửa lõi; cần thì ghi lý do).

**Repo này KHÔNG có máy chủ.** Mọi việc dưới đây ở phía client. Nếu buộc phải đổi `shared/game-data/*` (loài, đồ, giá…), ghi rõ trong file nộp; phía game sẽ chạy kiểm máy chủ khi lắp. Nhắc lại bài học lượt trước: **mỗi loài mới cần đủ** `species.json` + `creatures.json` (thẻ sinh vật: kinds, element, role, body, base, kit, sfx, skillTags — chép theo `chicken`) + tên tiếng Anh + ảnh pixel + tiếng.

## Việc 1 — làm nốt lượt trước (nhỏ, làm trước)
- Mặt `sleepy` của Nana có chữ **zZ** nhỏ bay lên (khối nhỏ hoặc phim pixel `pixelFxOn`, không ảnh).
- **Mèo kêu meo**: tiếng tổng hợp mới trong `client/src/audio/sound.js` (như các tiếng khác), gán cho `cat`.
- **Che mặt** (`life_cover_face`): hai bàn tay úp lên mặt thật (không chỉ giơ hai bên), đúng cả trên Nana lẫn người thường.
- **Con non theo mẹ** trong sân nhà: `chick` theo `chicken`, `piglet` theo `pig`, `duckling` theo `duck` (`follows` trong `Registry.defineAnimal`); ghi đề xuất dòng `homestead.animals` (số con, vùng) trong file nộp, KHÔNG tự sửa bố cục nhà.

## Việc 2 — đồ cầm tay khi làm việc
Cách game gắn đồ vào tay: người có nhóm `hand` (`client/src/game/world.js:130`, "món cầm tay gắn vào đây"); mỗi khung `syncHeld` (`client/src/game/ai.js:630`) lấy `a.tempItem || a.carry || a.handItem || a.toolItem`, dựng `Registry.items.get(id).model(g)` vào tay một lần rồi giữ cache. Nhân vật dữ liệu (Nana) có `hand` riêng trong `client/src/game/characters/character-model.js` — kiểm và làm cho đồ cầm tay chạy trên Nana giống người thường.
- Làm đồ cầm (item, khối nhỏ, cỡ hợp tay): `watering_can`, `broom`, `pot_ladle` (nồi + muôi, hoặc chỉ muôi), `book`, `teacup` (đã có `teacup`? kiểm `client/src/game/homestead/rest.js:135` — dùng lại), `diary_pen` (sổ + bút), `feed_scoop` (gáo thóc).
- Mỗi động tác `life_*` tự cầm đúng đồ lúc chạy và trả tay khi xong: `life_water`→bình tưới, `life_sweep`→chổi, `life_cook`/`life_stir`→nồi/muôi, `life_read`→sách, `life_write`→sổ bút, `life_feed_hens`→gáo, `life_sit_porch`→tách trà (tuỳ). Dùng `tempItem` (không đổi đồ người chơi đang cầm thật).
- Xem trong `character-lab` (thêm nút từng động tác có đồ) trên Nana và người thường.

## Việc 3 — đạo diễn camera điện ảnh cho màn live
Đọc kỹ `docs/nana-live/camera-film-research.md` (mục 7 là bộ luật làm được ngay). Màn live hiện có camera bám đơn giản `client/src/game/live-view/camera.js` (đi qua `app.viewFocus`). Làm **một mô-đun mới** `client/src/game/live-view/director/` (không sửa file live-view cũ ngoài 1 chỗ gọi ghi rõ trong file nộp):
- Bộ góc máy bằng **dữ liệu** (một file): EST, WIDE, MED, CLOSE, INSERT, OTS, FOLLOW — mỗi góc: cỡ (khoảng cách theo người), góc nhìn, ống kính (FOV), thời gian giữ min/max, bố cục 1/3.
- Luật: **cắt thẳng** là chính (đặt camera thẳng vào chỗ mới, không lướt); chỉ cắt ở "điểm cắt đẹp" (bắt đầu/xong động tác, hết câu nói) và đã giữ đủ lâu; luật 30° và 180° (Nana với khách); cắt theo hành động; không cắt khi đang nói; ≥ 4 s giữa hai lần cắt; mờ dần 1,5–2,5 s khi đổi nơi/đổi buổi; tối đen khi sang ngày mới; sự kiện bất ngờ (chat, khách tới) chờ điểm cắt ≤ 8 s rồi chèn cảnh ngắn.
- Tránh vật che Nana: tia kiểm như camera sau lưng của game; trong nhà dùng kiểu nhà búp bê có sẵn (`client/src/game/homestead/building-view.js`).
- Đầu vào: trạng thái Nana (đang làm gì, ở đâu, ai gần, có đang nói không) + "gợi ý" từ não (mood: êm/vui/xúc động; focus: một người) — định nghĩa một hàm nhận gợi ý, phía game sẽ nối.
- **Trang thử** `client/director-lab.html` (+ `client/src/director-lab.js`): dựng sân nhà + Nana đi lại / nấu ăn / có khách / có chat giả, chạy đạo diễn thật, có nút xem từng góc, log mỗi lần cắt (vì sao cắt), tua nhanh ×4.

## Việc 4 — "chất phim" cho tab live (chỉ màn live, không ảnh hưởng người chơi)
Theo `camera-film-research.md` mục 7(b), xếp theo thứ tự đáng làm: dải đen điện ảnh (tỉ lệ chọn được, có giảm vùng vẽ), chỉnh màu theo giờ trong game (sáng ấm / trưa trong / chiều cam / đêm xanh), tối góc nhẹ, sương mỏng theo giờ, đèn/cửa sổ hơi toả sáng ban đêm (nửa độ phân giải), hạt phim rất nhẹ (24 Hz, YouTube nén được), nhoè hậu cảnh chỉ khi CLOSE/INSERT. KHÔNG: rung tay, nhoè chuyển động, lệch màu mép. Gộp vào **một lượt vẽ hậu kỳ** nếu được; có bản WebGPU (`client/src/engine/gpu/looks.js` / `shader-looks.js`); bật/tắt từng hiệu ứng trong trang `director-lab`; in số ms mỗi khung và lệnh vẽ.

## Kiểm (phải xanh trước khi nộp)
`npx jest client/src/__tests__/frame-loop.test.js client/src/__tests__/webgpu-twins.test.js client/src/__tests__/character-model.test.js client/src/__tests__/person-skin.test.js client/src/__tests__/species-art.test.js client/src/__tests__/i18n.test.js` + `node scripts/test-pick.js` nếu có + `npx tsc --noEmit -p .` + `npm run build`. Đỏ sẵn có thể bỏ qua: luat-choi-numbers, no-text-stroke, asset-url, visible-boolean, no-undef, ui-arch-lint/look-lint.

## Nộp
Nhánh `agent/nana-live-dev`, mỗi việc một commit (1→4). File `NANA-LIVE-DEV-NOP.md`: việc nào xong/thiếu, id/tên mới, chỗ nối cần phía game làm (đúng 1 dòng gọi cho việc 3), mọi thay đổi `shared/game-data`, file sửa ngoài phạm vi + lý do, ảnh trang thử (ghép ≤ 1600 px), số đo (ms mỗi khung, lệnh vẽ) ở máy mạnh và khi CPU chậm ×4, kết quả test dán nguyên.
