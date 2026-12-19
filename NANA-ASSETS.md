# NANA-ASSETS — đồ, thú, động tác, biểu cảm cho nhà Nana (và mọi người chơi)

Code trong repo này = bản đang chạy trên zoosaga (`705e0c73`). Ảnh mẫu: `ref-nana/` (turnaround Nana, expressions, kitchen-cutaway, items-indoor, items-outdoor, animals-farm, animals-farm2, homestead, home-layout, world-map) + `ref-nana/nana-owner-fix.html` (bản Nana chủ dựng bằng Gemini).

## Mục tiêu
Nana là một cư dân AI sống trong game, nhà Nana = **nhà riêng** của game (homestead). Cần thêm **đồ, thú, động tác, biểu cảm** đúng cách game đang dựng, để:
- Nana có đủ "đồ nghề" sống một ngày (nấu ăn, tưới cây, cho gà ăn, quét nhà, viết nhật ký…);
- người chơi nào cũng dùng/thấy được (không phải đồ riêng của Nana).

**Bạn KHÔNG quyết định đặt đồ vào đâu trong nhà** (bố cục nhà dùng chung cho mọi nhà, phía game quyết). Việc của bạn: làm **bộ dựng (builder) + dữ liệu mẫu + trang xem thử**. Phía game đặt vào bố cục sau.

## Ảnh mẫu ≠ phong cách game (QUAN TRỌNG)
Ảnh trong `ref-nana/` là tranh minh hoạ (nét viền, đổ bóng mềm, nhiều chi tiết) — **không giống game**. Chỉ dùng ảnh để biết: **món gì, dáng tổng thể, tỉ lệ, màu chính**. Khi dựng phải **chuyển sang đúng phong cách game**:
- khối hộp low-poly như đồ đang có (`coop`, `hutch`, `well`, `bridge` trong `pieces.js`; bếp, giường trong `interior.js`; gà, bò trong `species.js`) — ít hộp, mặt phẳng, KHÔNG viền đen, KHÔNG vân gỗ vẽ từng sợi, KHÔNG bo tròn mềm;
- màu lấy từ bảng màu game gần nhất với màu trong ảnh;
- cỡ theo cỡ người trong game (người cao ~1.8, cửa cabin, bàn hiện có), không theo tỉ lệ tranh.
- **Thước đo:** trong `home-lab` mỗi món mới phải đứng **cạnh một món cũ cùng loại** (giếng, chuồng gà, bàn, gà…) — nhìn phải thấy **cùng một bộ**. Món nào lạc tông so với đồ cũ là làm lại.
- Mục 3 (thú): đặt cạnh gà/heo/bò hiện có trong `review-lab` để so; mục 1–2 (động tác, mặt): xem trên Nana và trên người thường trong `character-lab`.

## Cách game dựng từng loại (đọc kỹ, làm ĐÚNG như vậy)

### A. Đồ ngoài sân (yard pieces)
- Dữ liệu: `shared/game-data/homestead.json` → `homestead.pieces` (180 mục). Ví dụ `{"id":"well","kind":"well","x":11.8,"z":8.2,"solid":"round","r":1.0}`, `{"id":"coop","kind":"coop","x":-7.8,"z":13.2,"w":2.6,"d":2.4,"solid":"rect"}`; tuỳ chọn `rot` (độ), `scale`, `y`.
- Bộ dựng: `client/src/game/homestead/index.js:36-37` bảng `BUILDERS = { kind: fn }`; hàm `fn(g, p, r, { H, density, fruits })` viết trong `client/src/game/homestead/pieces.js` (mẫu: `coop` :93, `well` :231, `bridge` :257, `hutch` :293) hoặc `areas.js`. Vòng dựng `index.js` ~164-184. Kind chưa đăng ký sẽ bị bỏ qua im lặng.
- Vẽ bằng `client/src/game/homestead/paint.js`: `bx`, `cb` (hộp xoay), `rng(seed)` (ngẫu nhiên CỐ ĐỊNH theo seed — cấm `Math.random()`), `vary`, `tint`, `mix`, `pick`, `PAL`.
- Đồ tĩnh được nướng gộp (`bakeRegions`): KHÔNG có gì tự chuyển động dưới nó. Đồ có phần động (cửa, tay quay, xô, trứng) = `homestead.parts` + `homestead.actions` (xem B).
- Vật cản: `shared/homestead.ts` `homesteadSolids` (:94-121); `solid: 'rect'|'round'`; đồ ngồi được (bench, rocker, seesaw) là "seat".
- Đèn ban đêm: vật liệu phát sáng đăng ký vào `glowMats` (ambience.js), KHÔNG thêm PointLight.
- Đã có sẵn kind: beehive bench birdhouse block bouquet bridge bush cabin carousel cliff coop crates fence field flowers gate hay hutch jetty lamp laundry lilies logs pebbles plot reeds rocker scarecrow seesaw shed sign stairs stones sunflowers swing telescope terrace tree treehouse veg_bed water well windmill.

### B. Đồ trong nhà (cabin)
- Dữ liệu: `homestead.json` → `homestead.buildings.cabin.furniture`, ví dụ `{"id":"bed","x":-12.2,"z":4.0,"w":2.2,"d":1.2,"solid":"rect","seat":true}` (đang có: bed, stove, counter, sink, table, stool_a, stool_b, cupboard).
- Vẽ: `client/src/game/homestead/interior.js` `buildInterior(g, b)` — mỗi món là hộp nhỏ bằng `bx(g, màu, x, y, z, w, h, d)`, vị trí lấy từ `F(b,'stove')` (:11; mẫu bếp ~:28-43). Đồ trang trí không có dữ liệu (thảm, kệ, đèn lồng, chậu cây) đang viết cứng trong interior.js.
- Đồ cầm/dùng được = `homestead.parts` (ví dụ `"stove_pot": {"at":[-14.9,0.99,-1.3],"traits":["holdsSoup","hot","holdable"]}`) + `homestead.actions` (`client/src/game/homestead/parts.js`, `actions.js`, `rest.js`). Mỗi action phải có chữ 2 thứ tiếng.
- Góc "nhà búp bê" (ẩn mái + tường gần khi vào nhà) ĐÃ CÓ: `client/src/game/homestead/building-view.js`.

### C. Thú trại
- Nhà đang có: chicken, rabbit, sheep, cow, pig, duck, capybara (+ goat, horse có loài). Danh sách nuôi ở nhà: `homestead.animals` (ví dụ `{"species":"chicken","n":5,"area":[-20,9.8,-3.2,16.8]}`).
- Một loài mới cần ĐỦ 6 thứ:
  1. `shared/game-data/species.json`: `{"rarity","name","zone":"farm","favorite":[món nhà trồng được],"personality","age":[a,b],"facts":[5 câu]}` + tên tiếng Anh `shared/game-data/i18n/en/species.json`;
  2. `Registry.defineAnimal({ id, speed, r, reach, behavior, headPose, pose, model })` trong `client/src/game/species.js` (mẫu gà :1148-1170, bò :1074, cừu :1112; capybara `species-extra.js:112`; thú 4 chân dùng `quadruped(...)` ~:34, `quadLegs`, `pairZ`; con non dùng `follows: '<loài mẹ>'`);
  3. model trả về các "tay cầm" `{ g, head, legs, tail, wings, legH, s }` (chỉ các phần này được tách khi gộp, còn lại gộp thành 1 mesh);
  4. ảnh pixel 32×32 `client/src/ui/species-art.js` (mẫu `chicken(p)` :1100; test `species-art.test.js` đòi phủ > 20 %);
  5. tiếng: `client/src/audio/sound.js:596` bảng loài → tên tiếng (chicken 'cluck', duck 'quack');
  6. luật nhà (`server/src/__tests__/homestead.test.js` :67-96): thú nhà phải thích ít nhất 1 món nhà trồng, không ăn thịt/cá/côn trùng.
- Thú được vẽ gộp (`animal-batch`) chỉ khi dùng vật liệu toon thường + màu đỉnh, không texture/phát sáng/trong suốt/shader riêng.
- Xem thử: `client/review-lab.html` (mọi loài trong Registry.animals; xem không cần server).

### D. Động tác người
- `client/src/engine/registry.js`: `defineArmPose(act, (t, agent) => gócTay | [phải, trái] | null)` (:103), `defineActBody(act, t => ({ y, rx, rz }))` (:108), `definePosture` (:114), `defineAction` (:128).
- Mẫu: `client/src/game/ca-khia/crowd.js:19-22` (`khia_pump`). Đang có: carried carry_back chaos_watch eat feed hold_hand … home_crank home_look home_pick home_ring home_sleep home_stir home_stretch home_tea home_water khia_* lab_toss life_balloon life_cheer life_shock life_wave pet_animal point toss train.
- Xem thử: `client/character-lab.html` (nút gọi act: `client/src/character-lab/main.js:63`).

### E. Biểu cảm mặt
- Người chơi: `client/src/game/face-styles.js` (lưới 16×16, chữ cái màu ở đầu file; `EYES`, `MOUTHS`, `FACE_STYLES` :66; `marks` vẽ cuối) + `shared/game-data/hair.json` `hair.faces` `{"name","price"}` + tên tiếng Anh `shared/game-data/i18n/en/hair.json`. Test `person-skin.test.js`. Mặt nằm x ≤ 0.29 (kính vẽ đè từ 0.28). Đang có 28: plain sparkle happy sleepy brows blush freckles smile tongue moustache roundglass cool cross dizzy oddeyes bulgy crying drool derp unibrow bigmoustache gaptooth panic stars cat shades clown.
- Nhân vật dữ liệu (Nana): mặt riêng trong `faces` (hiện có neutral + blink) dựng bằng `client/src/game/characters/face-kit.js`.

### F. Nana
- Nana ĐÃ CÓ trong game: `client/src/game/characters/nana.js` (bản chuyển từ file Gemini), đăng ký ở `character-model.js:25`. Xem: `character-lab.html?char=nana&cam=3q`. Test `character-model.test.js` (khớp, đứng y=0, nhìn +x, nháy mắt, tầm tay…).

## Luật chung (bắt buộc, sai là không lắp)
- Chỉ dựng bằng `client/src/engine/kit.js` (`B`, `add(G.box|cone|cyl|ico…)`, `grp`, `limb`, `kit.mat`) hoặc `homestead/paint.js`. Vật liệu toon; KHÔNG Standard/Phong/PBR; KHÔNG file ảnh/mô hình; trụ/nón 6-12 cạnh; khối vuông low-poly.
- Màu: bảng màu game (`C` trong shared/config, `PAL` của paint.js), đất/gỗ/lá ấm; không neon, không đen tuyền mảng lớn; không tự làm tối màu trắng.
- Ngẫu nhiên phải cố định theo seed (`rng`, `hash01`).
- Không tự gọi `requestAnimationFrame` (dùng `client/src/game/frame-hooks.js`). Shader mới phải có bản WebGPU (`client/src/engine/gpu/looks.js`).
- Chữ người chơi thấy: qua `t(key)`, tiếng Việt + tiếng Anh, không viết chữ Việt thẳng trong code. Số/giá ở game-data.
- KHÔNG sửa lõi (registry, rigid-skin, vòng vẽ, máy chủ). Cần sửa thì ghi rõ vì sao trong file nộp.
- Nhẹ: mỗi món đồ tĩnh vài chục hộp là đủ; thú ≈ thú hiện có (đếm hộp); trang xem thử phải in số lệnh vẽ và tam giác.

## Danh sách việc (làm theo thứ tự, mỗi mục một commit)
1. **Động tác người** (D) — 14 act, tên tiền tố `life_`: `life_cook` (đảo chảo), `life_stir` (khuấy nồi), `life_sweep` (quét), `life_water` (tưới), `life_feed_hens` (rắc thóc), `life_write` (viết sổ), `life_read`, `life_yawn`, `life_sulk` (dỗi, khoanh tay), `life_hug_pet` (ôm thú nhỏ), `life_sit_porch` (ngồi hiên), `life_dance`, `life_clap`, `life_cover_face`. Thêm nút trong character-lab để xem trên Nana và người thường.
2. **Biểu cảm Nana** (E, F) — theo `expressions.png`: thêm vào `faces` của Nana: `happy`, `angry`, `sad` (có nước mắt), `love` (mắt tim), `scared`, `sleepy` (zZ có thể là khối nhỏ hoặc để sau). Thêm cho người chơi (FACE_STYLES + hair.json, giá 0 hoặc nhẹ): `angry`, `love` (2 cái game chưa có). Xem trong character-lab (thêm nút đổi mặt).
3. **Thú trại mới** (C) — kiểm `animals-farm*.png`; game CHƯA có: `chick` (follows chicken), `rooster`, `dog` (shiba), `cat`, `piglet` (follows pig), `duckling` (follows duck). Mỗi loài đủ 6 thứ ở mục C. Loài đã có (gà, bò, cừu, heo, vịt, capybara, thỏ) KHÔNG làm lại; chỉ ghi chú nếu thấy lệch ảnh mẫu.
4. **Đồ ngoài sân mới** (A) — theo `items-outdoor.png`, game CHƯA có kind: `doghouse`, `cat_bed`, `trough` (máng ăn), `water_bowl`, `mailbox`, `woodpile`, `flower_box`. Mỗi kind: builder trong `pieces.js` + đăng ký `BUILDERS` + MỘT mục dữ liệu mẫu ghi trong file nộp (KHÔNG thêm vào `homestead.pieces`).
5. **Đồ trong nhà mới** (B) — theo `items-indoor.png`, game CHƯA có: `desk`, `chalkboard`, `wall_shelf`, `potted_fern`, `potted_cactus`, `diary`, `broom`, `watering_can`, `hammer`, `wood_bucket`. Làm mỗi món một hàm dựng xuất ra từ một file mới `client/src/game/homestead/furniture-kit.js` (hàm `(g, at) => void`, dùng `paint.js`), KHÔNG chèn vào bố cục cabin. Món cầm được (sổ, chổi, bình tưới, búa, xô) ghi đề xuất `parts` (traits) trong file nộp.
6. **Trang xem đồ** — `client/home-lab.html` + `client/src/home-lab.js` (học `review-lab`): dựng từng builder mục 4–5 trên nền cỏ/sàn gỗ, **đặt cạnh một món cũ cùng loại để so phong cách**, xoay quanh, ngày/đêm, mức chất lượng low/medium/high, in số lệnh vẽ + tam giác từng món. Thêm vào danh sách trang của `client/vite.config.ts` (như vfx-lab).

## Kiểm (phải xanh trước khi nộp)
`npx jest client/src/__tests__/character-model.test.js client/src/__tests__/person-skin.test.js client/src/__tests__/species-art.test.js client/src/__tests__/hair-styles.test.js server/src/__tests__/homestead.test.js server/src/__tests__/map-props-resolve.test.js server/src/__tests__/clean-guards.test.js server/src/__tests__/i18n-ratchet.test.js` + `npx tsc --noEmit -p .` + `npm run build`. Đỏ sẵn có thể bỏ qua: frame-loop (danh sách rAF), luat-choi-numbers, no-text-stroke, asset-url, visible-boolean, no-undef.

## Nộp
- Một nhánh (ví dụ `agent/nana-assets`), commit theo từng mục 1–6.
- File `NANA-ASSETS-NOP.md`: danh sách id mới theo mục, mỗi id một dòng mô tả; dữ liệu mẫu đề xuất (pieces/furniture/parts/animals); ảnh chụp trang xem thử (ghép ≤ 1600 px); số lệnh vẽ/tam giác; file nào sửa ngoài phạm vi + lý do; test đã chạy (dán kết quả).
