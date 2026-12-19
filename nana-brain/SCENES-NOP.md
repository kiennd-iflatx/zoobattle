# SCENES-NOP: lớp diễn liền mạch cho bộ não Nana

Nhánh `agent/nana-scenes` (từ `main` b27b6cb). Làm theo `SCENES-DEV.md`. Chỉ sửa trong `nana-brain/`, không đụng code game.

## Chạy thử

```bash
cd nana-brain && npm install
node --test test/*.test.js                 # tất cả test (không mạng, không khoá); test lớp diễn: test/scenes.test.js
node scripts/scene-sim.js                  # 24 giờ tua nhanh, in số đo (npm run scenes:sim)
RESIDENT_BRIDGE_KEY=k node scripts/fake-game.js 3600 "Nana ơi, chỉ mình làm bánh bông lan đi" &
RESIDENT_BRIDGE_KEY=k node src/main.js --mock --game http://127.0.0.1:3600    # log có dòng [scene] start "..."
```

Bật/tắt: `config.json` → `scenes.enabled` (mặc định bật). Tắt thì bộ não chạy như cũ (gate + think).

## Đã làm gì

Thư mục mới `src/scene/` (4 lớp như mục 3 của spec, cộng mấy file phụ):

| File | Việc |
|---|---|
| `intent.js` | **Ý định.** Danh sách việc thường ngày theo giờ (gà, vườn, nấu, đọc, viết, trà, dạo, quét, ngắm sao, câu cá, ngủ, ngồi hiên khi mưa) + dự án dài ngày trong memory. Chấm điểm: hợp giờ, thời tiết, tâm trạng, **điểm mới lạ** (việc vừa làm, việc đã làm hôm nay bị trừ; bữa ăn/cho gà ăn chỉ một lần mỗi ngày). Lịch sử việc ở `data/scenes/history.jsonl`. Mỗi ngày nhắc một lần việc hôm qua làm cho ai ("Hôm qua Nana làm bánh bông lan cho Bin, hơi xẹp, hôm nay thử lại không ta?"). |
| `planner.js` | **Kế hoạch.** Biến việc thành danh sách nhịp JSON đúng dạng mục 5 (`goto, act, sec, say, face, hold, cam, talkable, wait, note, activity`). Có mind thật: 1 lần gọi Sonnet mỗi việc (structured output), AI thấy 5 ứng viên tốt nhất và tự chọn/nghĩ việc khác. Việc cần hiểu biết thật (công thức, cách trồng) thì gọi thêm **web search** một lần, tóm 5–8 bước, lưu `knowledge/<loại>/<slug>.json`, lần sau đọc lại. Món không hợp mọi lứa tuổi (rượu, thuốc lá, vũ khí…) thì đổi món. Không có mind / hết tiền / lỗi: bộ lên kế hoạch mẫu (13 loại việc, câu thoại xoay vòng, dùng kho hiểu biết). Mọi kế hoạch qua `validatePlan`: động tác/chỗ/đồ không có thật → thứ gần nhất + ghi `wish`; nén thời gian (một việc ≤ 30 phút, một nhịp ≤ 180 s); câu nói kiểm an toàn; nhịp ngủ không `talkable`. Chống lặp: "dấu vân tay" cảnh = tiêu đề + mọi câu nói; trùng trong 24 giờ thì làm lại. |
| `runner.js` | **Chạy.** Code thường, không token. Đầu nhịp gửi mặt, thẻ `activity` (kèm `cam`, `mood`), câu nói; rồi `goto` và `act` lần lượt, chờ `done` (act còn chờ đủ giây của nó, nên nhịp vẫn đúng nếu game trả `done` sớm). Act dài hơn 60 s cắt thành nhiều lệnh. `goto` lỗi → chọn chỗ gần nhất chưa lỗi, các nhịp sau cũng đổi chỗ đó. Chèn nhịp sau nhịp hiện tại, thay phần còn lại, dừng ở ranh giới nhịp. |
| `attention.js` | **Chú ý.** Phân loại chat không gọi AI: lời nhờ (ngắn < 1 phút: múa, vẫy, vỗ tay, cổ vũ, bóng bay, ôm thú; dài: nấu, tưới, đọc, dạo…), câu hỏi/gọi tên, tán gẫu. Hàng chờ lời nhờ tối đa 3, quá 1 giờ thì bỏ và nhắc nhẹ, mỗi người 3 lời nhờ/giờ. Câu hẹn/nhận lời là mẫu có sẵn (không tốn token). |
| `index.js` | Nối 4 lớp vào `brain.js`. P0: câu an toàn cũ + kế hoạch tạm dừng 90 s. P1: nhịp `talkable` thì trả lời ngay (vừa làm vừa nói), không thì cuối nhịp, tối đa 25 s. P2: việc của Nana tự nghĩ thì hẹn "đợi Nana … xong rồi mình làm nha" và chuyển ở ranh giới nhịp; đang làm việc người khác nhờ thì hẹn + xếp hàng (đang khuấy bột thì "tay Nana dính bột rồi, xong … nha"). Việc ngắn khi rảnh tay thì chèn ngay sau nhịp. P3: gom 20 s, trả lời 1–2 câu hay nhất. P4: mưa → một câu, kế hoạch giữ nguyên nếu đang trong nhà, đang ngoài trời thì vào hiên và đổi phần còn lại; khách vào → chào + vẫy tay rồi làm tiếp (10 phút/người); khịa → một câu + một động tác. Trong lúc AI đang nghĩ thì Nana làm động tác nhỏ (nhìn quanh, vươn vai), không đứng im. |
| `vocab.js` | Hợp đồng với game: chỗ (bản chép toạ độ spots của `homestead.json` trong `homestead-spots.json`, để chọn chỗ gần nhất), động tác, mặt, đồ đi theo động tác, góc máy, không khí. |
| `knowledge.js` | Kho hiểu biết. Có sẵn 4 mẫu viết tay: bánh bông lan, bánh flan, canh bí, chăm bí đỏ (để `--mock` chạy được ví dụ làm bánh). |
| `sim.js` | Thân Nana giả, đồng hồ ảo, và "mind có tính tiền" cho test và script số đo. |

Sửa file cũ (ít nhất có thể): `brain.js` (chuyển chat/sự kiện sang lớp diễn khi bật, `sendHeavy`, `queueMusicTag`), `mind/claude.js` (`plan`, `research` với `web_search_20260318`, xử lý `pause_turn`), `mind/prompt.js` (schema kế hoạch, lời nhắc; khi trả lời trong lúc diễn chỉ được nói, không ra lệnh đi/làm khác), `music.js` + `music/catalog.md` (cột **Không khí**: êm / mưa / đêm / sáng vui / tập trung), `protocol.js` (activity mang thêm `cam`, `mood`), `cost.js` (tiền web search), `config.js`, `config.json` (khối `scenes`, model/effort cho plan, research, answer; thêm acts `life_wave`, `life_cheer`, `life_balloon`, `life_shock`). `test/loop.test.js`: hai test của vòng gate/think cũ chạy với `scenes.enabled: false`.

## Chạy thử ra sao

`node --test test/*.test.js`: **32/33 xanh.** Test đỏ duy nhất là `mock loop over the game link` ở dòng `music command sent`: đỏ sẵn trên `main` vì bản chép không có file mp3 (lớp diễn không liên quan).

Test lớp diễn (`test/scenes.test.js`, 8/8):
- **Làm bánh, 3 lần chen ngang**: Nana đang cho gà ăn → Bin "Nana ơi, chỉ mình làm bánh bông lan đi" → hẹn ngay, xong nhịp thì chuyển, đi bếp, "Bước 1: Đánh trứng với đường…" có góc INSERT. Mia hỏi "Nana dùng bột gì?" lúc đang khuấy → đáp ≤ 8 s ("Mia ơi, Nana dùng 100 g bột mì số 8 nè…"), không đi đâu. Lan "Nana múa đi" → hẹn kiểu "Tay Nana dính bột rồi, xong bánh bông lan Nana múa cho Lan nha". Trời mưa → một câu về mưa, kế hoạch không đổi. Kiểm thứ tự: hẹn → bếp → khuấy → đáp Mia → hẹn Lan → bánh cho Bin → múa. Wish ghi `đồ: bowl`, `đồ: oven`.
- **Chỗ lỗi**: `stove` trả `done ok:false` → đi chỗ gần nhất khác, vẫn nấu tiếp, không thử lại `stove`.
- **24 giờ tua nhanh**: không cảnh nào lặp nguyên văn, không đứng im ≥ 60 s, tiền ước tính ≤ trần.
- Đơn vị: phân loại chat, hàng chờ/quota, kiểm kế hoạch, nhạc theo không khí, tra web một lần rồi lưu kho + đổi món không hợp.

Chạy thật qua socket với `scripts/fake-game.js` ở chế độ `--mock`: kết nối, bắt đầu việc, câu hỏi được đáp sau 0,5 s.

## Số đo (`node scripts/scene-sim.js`, 24 giờ, 43 dòng chat, mưa 14–16 giờ)

| Đo | Kết quả |
|---|---|
| Số cảnh | 128, không trùng (24 cảnh là các quãng ngủ ban đêm) |
| Độ dài một việc | 5–21 phút, trung bình 11 phút |
| Lâu nhất không làm gì | 1,5 s |
| Gọi AI | 78 lần/ngày = 3,3 lần/giờ (41 kế hoạch, 1 tra web, 36 trả lời) |
| Tiền ước tính | 1,90 USD/ngày, ~0,08 USD/giờ (trần 5 USD) |
| Giá một lần gọi (Sonnet 5.5, ước tính bi quan: cache ghi lại mỗi lần lên kế hoạch) | kế hoạch 0,039; trả lời 0,006; tra web 0,059 (gồm 2 lần search) |

Vì sao rẻ: việc tự nghĩ chỉ gọi AI lên kế hoạch tối đa 1 lần/20 phút (`scenes.aiPlanEveryMin`), còn lại dùng mẫu; ngủ tiếp và múa theo lời nhờ không gọi AI; câu hẹn là mẫu; tra web chỉ một lần mỗi món. Hết trần thì như cũ: mock, chat thật 15 phút/lần. Số trên là ước tính bằng kích thước lời gọi giả định (`src/scene/sim.js` `EST_USAGE`), **chưa đo bằng Claude API thật** (máy này không có khoá).

## Phía game cần thêm (bên chủ làm)

1. **Trường `cam` và `mood` trên lệnh `activity`**: `{op:'activity', text, cam, mood}`. `cam` là id cảnh của director (`EST, WIDE, MED, CLOSE, INSERT, OTS, FOLLOW`), `mood` là `calm | happy | emotional`. Gợi ý: server chuyển nguyên cho trang live; trang gọi `__live.director.hint({ mood })` và ưu tiên cảnh `cam` ở lần cắt tới (gợi ý mềm, director vẫn giữ luật cắt). Server cũ bỏ qua trường lạ thì không sao.
2. **Danh sách act của server**: bộ não giờ dùng thêm `life_wave`, `life_cheer`, `life_balloon`, `life_shock` (có trong client) và `home_tea, home_sleep, home_look, home_stretch, home_water, home_pick, home_stir, home_crank, home_ring`. Nếu server chặn act nào thì `done ok:false`, bộ não vẫn chạy tiếp, nhưng nên cho phép.
3. **`done` của act**: bộ não chờ đủ `sec` của act dù `done` về sớm, và chờ `done` tối đa `sec + 15 s`. Nếu server trả `done` của act ngay lúc bắt đầu thì vẫn ổn.
4. **Danh sách wish** (sổ ước `data/so-uoc.md`, đếm số lần). Một ngày giả lập ra: `đồ: bowl` (bát khi đánh trứng) ×4, `đồ: oven` (lò khi chờ nướng) ×4, `động tác: fishing` ×6 và `đồ: rod` ×6 (cần câu có trong homestead `parts.rod` nhưng chưa có act cầm cần câu), `động tác: hát` (khi người xem nhờ hát, đang thay bằng múa).
5. **Tư thế** `sit_chair`, `sleep`, `dance` trong spec chưa dùng (chưa rõ lệnh nào đặt tư thế); ngồi hiên dùng `life_sit_porch`, ngủ dùng `home_sleep`.
6. Spots: bộ não dùng toàn bộ `homestead.spots` (bản chép). Nếu `hello`/`state` gửi kèm danh sách spots thật thì bộ não có thể lấy trực tiếp (hiện chỉ nhận `state.spot`).

## Chưa làm / chưa kiểm được / bỏ qua

- **Chưa gọi Claude API thật** (không có khoá): `plan` và `research` chỉ kiểm bằng mind giả trong test. Dạng lời gọi viết theo tài liệu SDK hiện hành (structured output cho kế hoạch; web search `web_search_20260318` không kèm structured output vì citations và JSON schema không đi chung; `pause_turn` gửi lại tối đa 2 lần). Lần đầu chạy thật nên xem `data/calls.jsonl` (lỗi, token, tiền) và `data/cost/`.
- Không chạy test nặng theo lời chủ: không đo hiệu năng/khung hình, không chạy trình duyệt headless, không chạy jest của game (không đụng code game). Cả bộ test chạy ~4 s trên máy này (24 giờ là giả lập tua nhanh).
- Test `music command sent` đỏ sẵn từ `main` vì không có mp3; khi có mp3 thì lớp diễn chọn bài theo cột Không khí (đã test bằng danh sách bài giả).
- Chưa có bài nhạc nào thật sự "sáng vui"; tạm gán bản staccato `rain-paper-window-4`.
- Câu hẹn/nhận lời và kế hoạch mẫu bằng tiếng Việt; người xem nói tiếng Anh thì câu trả lời (P1/P3) theo ngôn ngữ người xem, nhưng câu hẹn vẫn tiếng Việt.
- Phân loại chat bằng quy tắc: câu nhờ lạ ("Nana làm ảo thuật đi") rơi vào loại "free" và AI thật lên kế hoạch bằng động tác gần nhất; ở `--mock` thì làm mẫu chung chung.
- Chống lặp kiểm theo tiêu đề + câu nói trong 24 giờ; các quãng ngủ đêm đặt tên theo giờ phút ("Ngủ say (3:29)").
