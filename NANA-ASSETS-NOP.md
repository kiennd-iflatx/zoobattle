# NANA-ASSETS — bản nộp

Nhánh `agent/nana-assets`, trên main `99aafeb`. Mỗi mục một commit (1 → 6), commit cuối là file này + ảnh trong `NANA-ASSETS-NOP/`.

Xem:
- `npm run dev:client` rồi mở `character-lab.html?char=nana&cam=3q` (mục 1–2: hàng nút **Động tác** có 14 `life_*`, hàng **Nét mặt**; nút `normal` = người thường của game để so).
- `review-lab.html` (mục 3: 6 loài mới nằm trong danh sách loài).
- `home-lab.html` (mục 4–6). Tham số: `?item=doghouse&night=1&q=low|medium|high&bake=0&hud=0&yaw=&pitch=&zoom=`; script: `window.__homelab`.

## 1. Động tác người — `client/src/game/life-acts.js`

Đăng ký bằng `Registry.defineArmPose` + `defineActBody` (và `definePosture` cho ngồi hiên). Được import từ `homestead/actions.js` nên mọi màn hình vẽ được khi máy chủ đặt `act`.

| id | mô tả |
|---|---|
| `life_cook` | tay cầm chảo đưa ra trước, hất lên mỗi 1,1 s; tay kia tựa bàn bếp |
| `life_stir` | khuấy vòng nhỏ, tay kia giữ miệng nồi, cúi người |
| `life_sweep` | hai tay thấp trên cán, quét qua lại theo hông |
| `life_water` | bình tưới đưa ra trước, nghiêng chậm |
| `life_feed_hens` | tay giữ bát ở eo, tay kia hất thóc thành vòng cung |
| `life_write` | cúi xuống trang sổ, tay bút viết lia lịa, tay kia giữ sổ |
| `life_read` | hai tay cầm sách, lật trang mỗi ~4 s |
| `life_yawn` | vươn hai tay lên, ngả ra sau, rồi hạ xuống (chu kỳ 3,2 s) |
| `life_sulk` | khoanh tay trước ngực, ngả ra sau, thỉnh thoảng hừ một cái |
| `life_hug_pet` | hai tay ôm thú nhỏ trước ngực, đung đưa |
| `life_sit_porch` | ngồi mép hiên, tay chống sàn, chân đung đưa (act + posture `life_sit_porch`; action nên đặt cả `posture`) |
| `life_dance` | hai tay lên xuống so le, nảy theo nhịp, lắc hông |
| `life_clap` | hai tay trước mặt vỗ liên tục |
| `life_cover_face` | hai tay lên che mặt, cúi người, run nhẹ |

Ghi chú: tay người trong game chỉ có một góc vung (trước/sau), nên "khoanh tay", "ôm" là hai tay đưa ra trước ngang ngực. Với Nana, `rig` của nhân vật dữ liệu đẩy tay giơ cao ra xa cái đầu to, nên `life_cover_face` trên Nana là hai tay giơ lên hai bên mặt, không che kín mặt.

## 2. Biểu cảm

- Nana (`characters/nana.js` → `faces`): `happy` (cười híp mắt, miệng mở có lưỡi, má hồng), `angry` (mắt nheo, lông mày xếch vào giữa, miệng dỗi), `sad` (mắt ướt, lông mày nhướn giữa, hai dòng nước mắt, miệng trễ), `love` (mắt tim, miệng cười mở, má hồng), `scared` (mắt trắng tròng đồng tử nhỏ, lông mày lo, miệng méo, giọt mồ hôi), `sleepy` (mắt nhắm thấp, miệng chữ o). Số hộp: 11 / 11 / 17 / 17 / 16 / 8 (neutral 13). `zZ` chưa làm: game đã có nhãn dán cảm xúc trên đầu.
- Bật mặt: `setFace(model, mood)` trong `characters/character-model.js` (null hoặc mood không có = về neutral). `moodsOf(id)` liệt kê mood của nhân vật.
- Người chơi (`face-styles.js` + `hair.json` + `i18n/en/hair.json`): `angry` "Giận dỗi" / "Grumpy" (giá 0), `love` "Mắt tim" / "Heart Eyes" (150 000). Thêm mắt `glare`, `heart`, miệng `frown`, kiểu lông mày `cross`.

## 3. Thú trại

Thêm vào `species.json` (vi) + `i18n/en/species.json`, `species.js` (`Registry.defineAnimal`, model trả `{ g, head, legs, tail?, wings?, legH, s }`), `ui/species-art.js` (32×32, phủ 39–68 %), `audio/sound.js` (bảng `FAMILY`).

| id | tên | hộp / tam giác | cỡ dài × cao (m) | món thích | tiếng | ghi chú |
|---|---|---|---|---|---|---|
| `chick` | Gà con | 19 / 228 | 0,29 × 0,33 | grain, corn | chirp | `follows: 'chicken'` |
| `rooster` | Gà trống | 33 / 396 | 0,93 × 0,91 | corn, grain, sunflower | cluck | có trạng thái gáy (ngửa cổ, vỗ cánh) |
| `dog` | Chó (shiba) | 33 / 396 | 0,95 × 0,93 | pumpkin, carrot, apple | bark | nhảy chơi |
| `cat` | Mèo (mướp cam) | 33 / 396 | 0,68 × 0,65 | pumpkin, corn | squeak | game chưa có tiếng meo, tạm dùng squeak |
| `piglet` | Heo con | 33 / 396 | 0,70 × 0,54 | pumpkin, apple | oink | `follows: 'pig'` |
| `duckling` | Vịt con | 18 / 216 | 0,37 × 0,32 | grain, corn | quack | `follows: 'duck'` |

So với thú đang có (hộp / tam giác): gà 32/384, vịt 28/336, thỏ 26/312, dê 34/408, capybara 31/372, cừu 42/504, heo 45/540, bò 49/588. Dựng theo kiểu voxel của thú đang vẽ trong game (`voxel/v4-redo.js`, `v5-land.js`), vật liệu toon thường + màu phẳng nên vẫn gộp được (`animal-batch`).

Dữ liệu mẫu đề xuất `homestead.animals` (chưa thêm):
```json
{"species":"chick","n":3,"area":[-20,9.8,-3.2,16.8]},
{"species":"rooster","n":1,"area":[-20,9.8,-3.2,16.8]},
{"species":"duckling","n":3,"area":"<cùng khu với vịt>"},
{"species":"piglet","n":2,"area":"<cùng chuồng với heo>"},
{"species":"dog","n":1,"area":"<sân gần cabin>"},
{"species":"cat","n":1,"area":"<gần hiên>"}
```
Cần phía game kiểm: `follows` hiện chỉ được nối ở `levels.js:312` (bản đồ sinh tự động); bộ sinh thú của homestead cần đặt `a.follow` cho con non. Loài mới chưa có giá trong `playerZoo`.

Lệch ảnh mẫu ở loài cũ (không sửa): gà trong game (`voxel/v4-redo.js chicken`) thật ra vẽ là gà trống (thân nâu đỏ, ngực đen, đuôi cong), còn ảnh mẫu là gà mái màu kem; vịt trong game là vịt trời, ảnh mẫu có thêm vịt trắng.

## 4. Đồ ngoài sân — `homestead/pieces.js` + `BUILDERS` trong `homestead/index.js`

| kind | mô tả | hộp | lệnh vẽ (đã nướng) | tam giác |
|---|---|---|---|---|
| `doghouse` | chuồng chó ván gỗ, mái ngói đỏ hai mái, cửa tối có khung, khúc xương | 51 | 1 | 612 |
| `cat_bed` | giỏ mây có dải đan, quai hai đầu, đệm đỏ kẻ kem | 17 | 1 | 204 |
| `trough` | máng ván nghiêng đầy thóc trên chân choãi, dài theo z | 14 | 1 | 168 |
| `water_bowl` | bát tôn xanh, viền sáng, nước `PAL.water` | 11 | 1 | 132 |
| `mailbox` | cột trên chân đá, hộp gỗ nắp bậc, cửa hướng +x, cờ đỏ phía +z | 11 | 1 | 132 |
| `woodpile` | củi chẻ xếp giá (4/3/2 hàng, đầu cắt hướng +x), gốc chặt có rìu, 2 khúc rơi (low: 28 hộp) | 30 | 1 | 360 |
| `flower_box` | bồn ván có đất, tulip và cúc theo dáng `flowers` (low: 4 bông, 23 hộp) | 30 | 1 | 360 |

Chưa nướng: mỗi món tốn 2 × số hộp lệnh vẽ (lượt chính + bóng). Không có đèn hay vật liệu phát sáng.

Dữ liệu mẫu `homestead.pieces` (chưa thêm; vị trí chỉ để thử, bố cục do game quyết):
```json
{"id":"doghouse","kind":"doghouse","x":25.0,"z":14.4,"w":1.3,"d":1.5,"solid":"rect"}
{"id":"cat_bed","kind":"cat_bed","x":-14.6,"z":12.9,"w":0.66,"d":0.86,"solid":"rect"}
{"id":"trough","kind":"trough","x":-5.6,"z":15.0,"w":0.75,"d":1.75,"solid":"rect"}
{"id":"water_bowl","kind":"water_bowl","x":13.4,"z":9.6,"solid":"round","r":0.35}
{"id":"mailbox","kind":"mailbox","x":-2.2,"z":-4.6,"solid":"round","r":0.2,"rot":0}
{"id":"woodpile","kind":"woodpile","x":-17.0,"z":1.4,"w":1.3,"d":2.8,"solid":"rect"}
{"id":"flower_box","kind":"flower_box","x":2.6,"z":3.8,"w":0.6,"d":1.55,"solid":"rect"}
```
Hướng: chuồng chó quay cửa về +z (như `hutch`); máng và bồn hoa dài theo z; cửa hòm thư hướng +x. `woodpile` d 2,8 đã gồm cả gốc chặt.

## 5. Đồ trong nhà — `homestead/furniture-kit.js`

Mỗi món một hàm `(g, at) => void`, `at` = `[x, y, z]` hoặc `{x, y, z}`, y là mặt sàn/mặt đặt (với `wall_shelf` là độ cao kệ), món quay mặt về +x (xoay bằng group). Có thêm bảng `FURNITURE` theo id.

| id | mô tả | hộp | tam giác |
|---|---|---|---|
| `desk` | bàn 4 chân, mặt 3 ván, hộc 2 ngăn kéo có núm, 1,25 × 0,62 × 0,8 | 13 | 156 |
| `chalkboard` | giá chữ A, bảng ngả sau, mặt đá xanh, khay phấn, 3 dòng chữ và mặt trời nhỏ | 13 | 156 |
| `wall_shelf` | tấm kệ trên 2 ke, 2 hũ (kiểu hũ trong cabin), 2 cốc có quai | 15 | 180 |
| `potted_fern` | chậu đất nung như chậu trong cabin, 8 lá dương xỉ cong 2 đốt, 2 lá non | 22 | 264 |
| `potted_cactus` | chậu nhỏ, xương rồng một thân 2 nhánh, gân, gai, hoa hồng | 16 | 192 |
| `diary` | bìa đỏ gạch, giấy kem, gáy, dây da, dải lụa đánh dấu | 7 | 84 |
| `broom` | đầu rơm 3 bậc loe, 2 vòng dây buộc, cán 1,4 m | 7 | 84 |
| `watering_can` | thân xanh, cổ rót, vòi có sen hướng +x, quai trên | 8 | 96 |
| `hammer` | nằm nghiêng: cán, chỗ cầm, đầu sắt có mặt búa và móc | 5 | 60 |
| `wood_bucket` | ván ghép (kiểu thùng gỗ), 2 đai sắt, tai, quai sắt | 11 | 132 |

Mỗi món đã nướng = 1 lệnh vẽ.

Đề xuất `buildings.cabin.furniture` (chưa chèn; `kit` và `ry` là trường mới đề xuất, schema hiện là `id, x, z, w, d, solid, seat`):
```json
{"id":"desk","kit":"desk","x":-12.55,"z":-2.27,"w":1.25,"d":0.62,"ry":-90,"solid":"rect"}
{"id":"chalkboard","kit":"chalkboard","x":-10.25,"z":3.2,"w":0.8,"d":1.05,"solid":"rect"}
{"id":"wall_shelf","kit":"wall_shelf","x":-11.7,"y":1.62,"z":-2.6,"ry":-90}
{"id":"potted_fern","kit":"potted_fern","x":-13.7,"z":-2.18,"w":0.5,"d":0.5,"solid":"rect"}
{"id":"potted_cactus","kit":"potted_cactus","x":-12.15,"y":0.85,"z":-2.3}
```
Đề xuất `homestead.parts` cho món cầm được (`at` là đáy món; trong `parts.js` dựng ở gốc, ví dụ `diary(g) { FK.diary(g, [0, 0, 0]); }`):
```json
"diary":        {"at":[-12.85,0.85,-2.18],"traits":["holdable","writable"]},
"broom":        {"at":[-14.3,0.07,2.86],"traits":["holdable","sweeps"]},
"watering_can": {"at":[-13.95,0.07,0.75],"traits":["holdable","holdsWater"]},
"hammer":       {"at":[-15.0,0.94,1.1],"traits":["holdable","tool"]},
"wood_bucket":  {"at":[-13.85,0.07,-0.15],"traits":["holdable","holdsWater","liftable"]}
```
Trait có sẵn: `holdable`, `holdsWater`, `liftable`. Trait mới (chưa có code đọc): `writable`, `sweeps`, `tool`. Động tác đi kèm gợi ý: sổ → `life_write`, chổi → `life_sweep`, bình tưới → `life_water`.

## 6. Trang xem đồ — `client/home-lab.html` + `client/src/home-lab.js`

- Đồ sân trên nền cỏ, 6 ô, mỗi món cạnh đồ cũ cùng loại: chuồng chó giữa `hutch` và `coop`; ổ mèo cạnh `bench`; máng và bát nước cạnh `well`; hòm thư cạnh `lamp` và biển "Đất trống"; củi cạnh `logs`, `crates`; bồn hoa cạnh tulip, cúc và `veg_bed`.
- Đồ trong nhà đặt trong cabin thật (`buildCabin(...).still` + `buildInterior`): bàn, dương xỉ, xương rồng dưới cửa sổ cạnh tủ; kệ cạnh tủ; bảng cạnh bàn ăn; búa trên bàn bếp; chổi giữa bàn bếp và bồn rửa; xô và bình tưới cạnh bếp.
- Xoay quanh (cuộn để phóng), ngày/đêm (LOOK + đèn `glowMats` như ambience), chất lượng low/medium/high (`Settings.set('quality')` rồi dựng lại theo density), bật/tắt nướng, tự quay, bảng số lệnh vẽ + tam giác từng món và cả cảnh.
- Thêm `homeLab` vào danh sách trang trong `client/vite.config.ts`.

## Ảnh (thư mục `NANA-ASSETS-NOP/`, mỗi ảnh ≤ 1600 px)

- `1-dong-tac.png`: 14 động tác trên Nana (hàng trên) và người thường (hàng dưới), theo thứ tự bảng mục 1.
- `2-mat-nana-va-nguoi-thuong.png`: neutral, happy, angry, sad, love, scared, sleepy trên Nana và mặt pixel tương ứng của người thường (plain, happy, angry, crying, love, panic, sleepy).
- `3-thu-trai.png`: gà con + gà trống cạnh gà; heo con cạnh heo; vịt con cạnh vịt; chó, mèo cạnh cừu, dê. `3-anh-pixel.png`: ảnh 32×32.
- `6-home-lab-ngay.png`, `6-home-lab-dem.png`: từng món mục 4–5 cạnh đồ cũ, ghi số hộp, lệnh vẽ, tam giác.

Ảnh chụp bằng Chrome headless (SwiftShader), không phải máy thật; chưa đo trên iPad.

## File sửa ngoài phạm vi + lý do

- `client/src/game/characters/character-model.js`: thêm `setFace` / `moodsOf`, mặt mood dựng khi hiện lần đầu (test `character-model` đòi lúc dựng chỉ có neutral + blink và giới hạn số đỉnh). Mặt mood là mesh riêng, không gộp vào rigid skin: thêm 1 lệnh vẽ khi đang hiện mood.
- `client/src/game/homestead/actions.js`: 1 dòng `import '../life-acts.js'` để mọi màn hình có các act.
- `client/src/__tests__/person-skin.test.js`: số mặt 27 → 29 (thêm `angry`, `love` theo mục 2).
- `client/src/__tests__/frame-loop.test.js`: thêm `'home-lab.js': 2` vào danh sách trang được tự chạy vòng khung hình (như vfx-lab, review-lab).
- Test mới `client/src/__tests__/nana-life.test.js`: 14 act có tư thế tay hợp lệ; 6 mood của Nana dựng khi hiện, mỗi lúc chỉ một mặt.
- Không sửa registry, rigid-skin, vòng vẽ, máy chủ.

## Test đã chạy

Repo này không có cấu hình jest, nên chạy bằng cấu hình tạm ngoài repo (ts-jest). Bốn file test máy chủ trong danh sách (`server/src/__tests__/homestead`, `map-props-resolve`, `clean-guards`, `i18n-ratchet`) không có trong repo này (`server/src` chỉ có 2 file), nên không chạy được; luật thú nhà (thích ít nhất 1 món nhà trồng, không ăn thịt/cá/côn trùng) đã kiểm bằng tay theo `homestead.crops`.

```
npx jest character-model person-skin species-art hair-styles nana-life
Test Suites: 5 passed, 5 total
Tests:       183 passed, 183 total

npx tsc --noEmit -p .      → exit 0, không lỗi
npm run build              → exit 0 (✓ built), có home-lab.html trong dist

Toàn bộ jest (cấu hình tạm): Test Suites 17 failed, 212 passed, 229 total; Tests 17 failed, 2141 passed.
Trên main 99aafeb cùng cấu hình: 17 failed, 211 passed, 228 total. Danh sách 17 file đỏ giống hệt nhau
(frame-loop, luat-choi-numbers, no-text-stroke, asset-url, look-lint, species-profile-rules, quick-food,
games, sound-juice, ui-arch-lint, npc-flair, smart-line, quest-pick, games-card-rules và 3 file helper/setup
bị jest coi là test), tức là không có đỏ mới.
```
