# NANA-LIVE-DEV — bản nộp

Nhánh `agent/nana-live-dev`, trên main `04fbafa`. Mỗi việc một commit (thứ tự commit 3, 4, 1, 2 vì việc 3–4 chạy song song từ đầu), thêm một commit nối chất phim vào director-lab và commit file này. Ảnh trong `NANA-LIVE-DEV-NOP/`.

Bạn dặn **bỏ qua các bài kiểm nặng**: không đo tốc độ có hệ thống, không chạy trình duyệt lâu, không chạy toàn bộ jest. Phần "Chưa kiểm" ở cuối liệt kê để bạn chạy trên máy mình.

Xem: `npm run dev:client`, rồi mở
- `character-lab.html?char=nana&cam=3q` (việc 1–2): các nút `life_*` tự cầm đồ, nút `hold_<đồ>` cầm từng món; mood `sleepy` có zZ; `life_cover_face`; nút `normal` để so với người thường.
- `director-lab.html` (việc 3 + phần chất phim của việc 4): đạo diễn chạy thật trên sân nhà, nút từng góc máy, log mỗi lần cắt kèm lý do, ×4, và mục "Chất phim" bật/tắt từng hiệu ứng.
- `film-lab.html` (việc 4): chất phim riêng, thanh giờ, loại góc máy, số ms và lệnh vẽ.

## Việc 1 — làm nốt lượt trước (xong)

- **zZ** (`characters/character-model.js`): khi Nana ở mood `sleepy`, chữ z nhỏ và Z to bay lên cạnh đầu, lớn dần rồi nhỏ đi, lặp lại (không trong suốt). Mỗi chữ là một mesh gộp 3 hộp, dựng khi mood hiện lần đầu, nên tốn thêm 2 lệnh vẽ trong lúc ngủ gật. Số liệu trong `ZZ`.
- **Tiếng meo** (`audio/sound.js`): tiếng tổng hợp mới `meow` (giọng lên ở "mee", xuống ở "ow", kèm một bè mũi nhẹ cao hơn một quãng tám), `cat: 'meow'`.
- **Che mặt** (`life-acts.js`): `life_cover_face` xoay hai tay vào trong quanh trục trước sau (`rotation.x`, cộng dồn nên không phá tư thế khác), hai bàn tay gặp nhau trước mặt. Trên Nana, xoay này trừ cả phần `rig` đẩy tay ra xa cái đầu to. Tay Nana ngắn (chibi) chỉ tới cằm, nên khi che mặt Nana rụt đầu xuống và ra sau, úp mặt vào tay (`COVER.duck`, `COVER.back`). Tay xoay dần vào trong khi act chạy và trả lại sau đó bằng một frame hook.
- **Con non theo mẹ** (`homestead/young.js` `linkYoung`, gọi một lần trong `homestead/index.js` sau khi sinh thú): `chick`, `piglet`, `duckling` nhận `a.follow` là một con lớn cùng loài, ưu tiên cùng vùng, chia đều cho các con lớn. Loài nào không có con lớn trong nhà thì con non tự đi.
  Đề xuất dòng `homestead.animals` (chưa sửa bố cục):
  ```json
  {"species":"chick","n":3,"area":[-20,9.8,-3.2,16.8]},
  {"species":"rooster","n":1,"area":[-20,9.8,-3.2,16.8]},
  {"species":"duckling","n":3,"area":"<cùng area với dòng duck>"},
  {"species":"piglet","n":2,"area":"<cùng area với dòng pig>"}
  ```
  Con non phải nằm cùng `area` với mẹ thì mới đi theo sát được, vì mỗi con chỉ đi trong vùng của nó.

## Việc 2 — đồ cầm tay khi làm việc (xong)

- `client/src/game/life-items.js`: đồ cầm mới, đăng ký bằng `Registry.defineItem`, tên qua `t()` (`shared/i18n/vi|en/home.json`):

  | id | món | tên vi / en |
  |---|---|---|
  | `watering_can` | bình tưới, cầm quai trên | bình tưới / watering can |
  | `broom` | chổi, cán xuyên tay, đầu rơm chạm đất phía trước | chổi / broom |
  | `pot_ladle` | muôi (chỉ muôi, nồi là đồ của bếp) | cái muôi / ladle |
  | `book` | sách mở, trang quay về phía người đọc | quyển sách / book |
  | `diary_pen` | bút trong tay, sổ mở nằm ngay dưới ngòi | sổ và bút / diary and pen |
  | `feed_scoop` | gáo gỗ đầy thóc | gáo thóc / feed scoop |
  | `teacup` | dùng lại tách trà của `homestead/rest.js` | (đã có) |

- `LIFE_ITEMS` (cùng file): act → món + cách cầm. Món đánh dấu `upright` được xoay ngược lại góc vung tay mỗi khung nên vẫn đứng thẳng, cộng thêm độ nghiêng riêng của act (bình tưới chúc vòi, chổi quét qua lại, gáo hất). Gồm: `life_water`→bình tưới, `life_sweep`→chổi, `life_cook`/`life_stir`→muôi, `life_read`→sách, `life_write`→sổ bút, `life_feed_hens`→gáo, `life_sit_porch`→tách trà.
- `life-acts.js`: mỗi khung act chạy, tư thế tay của act đặt món vào `tempItem`, nhưng chỉ khi tay đang trống hoặc đang cầm chính món này. Món do action cho, hay đồ người chơi cầm thật, đều giữ nguyên. Một frame hook trả tay khi act đổi. Chạy trên tay riêng của Nana (`character-model.js` `hand`) như người thường; tay Nana duỗi dài thì `hand` đã tự bù cỡ.
- Character-lab: thêm nút `hold_<món>`, và import `rest.js` để có tách trà.

## Việc 3 — đạo diễn camera điện ảnh (code xong, ảnh/đo bị ngắt giữa chừng)

Thư mục mới `client/src/game/live-view/director/`: `shots.js` (bảng góc máy, dữ liệu), `core.js` (đạo diễn thuần, không THREE/DOM), `frame.js` (toán camera), `stage.js` (đặt camera, màn tối, kiểm vật che), `live.js` (nối vào game).

| góc | cỡ (lần chiều cao người) | độ cao nhìn | FOV | giữ min–max (s) | dùng khi |
|---|---|---|---|---|---|
| EST | 11 | 24° | 46 | 12–25 | đầu cảnh, nơi mới, buổi mới |
| WIDE | 4,6 | 12° | 38 | 15–35 | góc chính, cả người |
| MED | 1,6 | 5° | 31 | 10–25 | từ eo lên, đang làm việc |
| CLOSE | 1,65 (đầu to) | 3° | 21 | 5–12 | cảm xúc, câu nói |
| INSERT | 1,05, nhìn tay/đồ | 45° | 22 | 4–5 | chi tiết tay, nồi, bình, trang sổ |
| OTS | qua vai khách | 4° | 27 | 4–7 | Nana nói với khách, luôn một phía |
| FOLLOW | bám theo khi đi | — | — | — | Nana đi lại |

Bố cục 1/3 (`third`), góc theo hướng mặt Nana, chừa khoảng trước mặt (`lead room`) đều ở `shots.js`.

Luật trong `core.js`: cắt thẳng; chỉ cắt ở điểm cắt (act bắt đầu/xong, hết câu) sau khi đã giữ đủ min; ≥ 4 s giữa hai lần cắt; không cắt khi đang nói; luật 30° và 180° (giữ một phía của đường Nana–khách); cắt theo hành động; mờ dần 1,5–2,5 s khi đổi nơi hoặc buổi; tối đen khi sang ngày mới; sự kiện (chat, khách) chờ điểm cắt tối đa 8 s rồi chèn cảnh ngắn; chọn góc bằng rng theo seed. Tránh vật che bằng tia kiểm (`stage.js` `sceneSight`); trong nhà dùng góc nhà búp bê (`DOLLHOUSE_AZ`, khớp `building-view.js`).

Gợi ý từ não: `__live.director.hint({ mood: 'calm'|'happy'|'emotional', focus: personId|null })`, sự kiện: `__live.director.event({ kind: 'chat'|'guest', priority, focus })`; `log()`, `stats()`, `current()`.

**Một dòng phía game cần thêm** — trong `client/src/game/live-view/view.js`, thay `startCamera();` bằng:
```js
import('./director/live.js').then((m) => m.startDirector());
```
Nếu bật cả chất phim (việc 4) thì dùng dòng này thay cho dòng trên, để mỗi lần cắt báo góc cho chất phim:
```js
Promise.all([import('./director/live.js'), import('./film/index.js')]).then(([d, f]) => { const film = f.createFilmLook(getEngine()); d.startDirector({ onCut: (e) => film.setShot(e.to) }); });
```
(`getEngine` từ `../state.js`.)

Lỗi đã thấy, chưa sửa: góc **INSERT** đôi khi đặt máy quá sát, khung chỉ còn cánh tay và áo (ảnh `3-goc-may.png`, ô giữa). Phụ tá việc 3 đang chụp kiểm và chỉnh góc thì bị ngắt, nên khoảng cách/`ahead` của INSERT cần chỉnh lại.

## Việc 4 — chất phim cho tab live (xong)

Thư mục mới `client/src/game/live-view/film/`: `index.js` (`createFilmLook`), `rules.js` (số liệu thuần: màu theo giờ, cỡ dải đen, nhoè theo góc), `passes-gl.js`, `passes-gpu.js` (bản WebGPU/TSL), `panel.js` (`mountFilmPanel`, bảng bật/tắt cho trang lab).

Theo thứ tự: dải đen (2,39 / 2,0 / 1,85 / tắt, chỉ vẽ phần giữa nên dải đen không tốn gì), màu theo giờ (sáng ấm, trưa trong, chiều cam, đêm xanh, chuyển mượt), tối góc nhẹ, sương mỏng theo giờ, đèn/cửa sổ toả sáng ban đêm (nửa độ phân giải, ban ngày bỏ qua), hạt phim rất nhẹ đổi 24 lần/giây, nhoè hậu cảnh chỉ ở CLOSE/INSERT. Không có rung, nhoè chuyển động, lệch màu.

Cách vẽ (không sửa `engine.js`): một frame hook (thứ tự 1000, cuối cùng trước khi vẽ) trỏ renderer vào target riêng; engine vẽ như thường; `engine.afterRender` chạy hậu kỳ: ban đêm 3 lượt toả sáng nửa độ phân giải, khi CLOSE/INSERT 3 lượt nhoè nửa độ phân giải, còn lại gộp trong **một** lượt toàn khung. WebGPU: các lượt tương ứng bằng TSL, chỉ tải trên đường WebGPU. Ảnh `4-webgpu.png`: WebGPU chạy được, không lỗi shader; ảnh đọc lại từ render target vì chụp canvas WebGPU headless ra đen.

API: `createFilmLook(engine)`, `film.setHour(h|null)`, `film.setShot(type)`, `film.set(effect, on)`, `film.set('aspect', 2.39)`, `film.setFocus(v)`, `film.setEnabled(false)`, `film.stats()`, `film.dispose()`. Chỉ chạy khi được tạo, nên màn của người chơi không bị ảnh hưởng.

Director-lab: mục "Chất phim" dùng chính `mountFilmPanel`; mỗi lần cắt báo góc cho chất phim; đổi buổi thì đặt giờ (sáng 8, chiều 16, chạng vạng 18,5, đêm 22).

## Thay đổi `shared/`

- `shared/i18n/vi/home.json`, `shared/i18n/en/home.json`: thêm `itemWateringCan`, `itemBroom`, `itemLadle`, `itemBook`, `itemDiaryPen`, `itemFeedScoop`.
- Không đổi `shared/game-data/*`.

## File sửa ngoài phạm vi + lý do

- `client/src/game/characters/character-model.js`: zZ của mood `sleepy` (rig là chỗ duy nhất biết mặt nào đang hiện).
- `client/src/game/homestead/index.js`: 1 import + 1 dòng gọi `linkYoung(mine.animals)`.
- `client/src/__tests__/frame-loop.test.js`: thêm `director-lab.js` và `film-lab.js` vào danh sách trang lab được tự chạy vòng khung hình (như home-lab).
- `client/vite.config.ts`: thêm `directorLab`, `filmLab`.
- Không sửa registry, rigid-skin, vòng vẽ, engine.js, máy chủ. Không sửa file live-view cũ; việc nối là dòng ở việc 3.

## Ảnh (`NANA-LIVE-DEV-NOP/`, ≤ 1600 px)

- `1-che-mat-zz.png`: che mặt (Nana bản đầu, người thường) và zZ trên Nana. `1-che-mat-nana.png`: bản cuối, Nana úp mặt vào tay, người thường nhìn nghiêng.
- `2-do-cam-tay.png`: tưới, quét, nấu, đọc, viết, rắc thóc, ngồi hiên; hàng trên Nana, hàng dưới người thường.
- `3-goc-may.png`: EST, WIDE, MED, CLOSE, INSERT, FOLLOW, OTS (có khách), WIDE chiều, MED đêm trong nhà.
- `3-4-director-lab.png`: trang director-lab có bảng chất phim và dải đen.
- `4-chat-phim.png`: sáng, trưa, chiều, đêm, CLOSE trưa (nhoè hậu cảnh), INSERT đêm. `4-webgpu.png`: đường WebGPU.

Ảnh chụp bằng Chrome headless (SwiftShader).

## Số đo (chỉ headless, chưa đo có hệ thống)

- Director-lab, WebGL SwiftShader, khung 1100×650, có chất phim: 2,30 ms/khung, 117 lệnh vẽ, 190 687 tam giác (một lần đọc trên trang).
- Riêng phần đạo diễn: khoảng 0,1–4 ms mỗi khung theo lần đo dở của phụ tá việc 3 trước khi bị ngắt.
- Chưa có số CPU chậm ×4, chưa đo trên iPad/máy thật.

## Test đã chạy (nhanh)

Repo không có cấu hình jest; chạy bằng cấu hình tạm ngoài repo (ts-jest).

```
npx jest frame-loop webgpu-twins character-model person-skin species-art i18n live-view live-director live-film
Tests: 232 passed, 232 total          (trước việc 1–2)

npx jest home-young nana-life character-model sound-defs frame-loop
Tests: 25 passed, 25 total            (sau việc 1)

npx jest nana-life frame-loop i18n character-model
Tests: 32 passed, 32 total            (sau việc 2)

npx jest frame-loop live-film live-director
Tests: 45 passed, 45 total            (sau khi nối chất phim vào director-lab)

npx tsc --noEmit -p .   → exit 0 (chạy lại sau mỗi việc)
npm run build           → exit 0 (sau việc 3–4, và lại ở bản cuối)
```
Test mới: `live-director.test.js` (26 test luật cắt), `live-film.test.js` (15), `home-young.test.js`, thêm vào `nana-life.test.js` (cầm và trả đồ).

## Chưa kiểm (bạn chạy trên máy mình)

- `node scripts/test-pick.js`: repo này không có thư mục `scripts/`.
- Toàn bộ jest (`npm test`).
- Đo ms/khung và lệnh vẽ có hệ thống ở máy mạnh và CPU chậm ×4 cho director-lab và film-lab, từng hiệu ứng bật/tắt.
- Chụp lại đủ các góc của director-lab sau khi chỉnh INSERT; video nhiều lần cắt liên tiếp.
- WebGPU trên máy thật (headless chỉ đọc được render target).
