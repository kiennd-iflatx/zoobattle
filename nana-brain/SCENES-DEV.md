# Nana: diễn liền mạch, tự nghĩ ra việc để làm (yêu cầu cho dev)

> Trong repo này code bộ não nằm ở `nana-brain/` (bản chép của `nana-live/brain`; chỗ nào ghi `brain/src/...` thì hiểu là `nana-brain/src/...`). Chạy: `cd nana-brain && npm install && node --test test/*.test.js`; thử không cần game/khoá: `node src/main.js --mock` + `node scripts/fake-game.js`. Giao trên nhánh `agent/nana-scenes`.

Bạn làm phần **bộ não** của Nana: dự án `nana-live/brain` (Node, chạy trên máy nhà chủ, gọi Claude API).
Thân Nana sống trên server game và chỉ làm những lệnh nhỏ: đi, làm động tác, cầm đồ, đổi mặt, nói.
Việc của bạn là làm cho Nana **giống một người thật đang sống và đang stream**. Nana không đọc kịch bản viết sẵn. Nana tự nghĩ ra việc, tự lên kế hoạch, tự diễn, và người xem chen vào lúc nào cũng được.

## 1. Mục tiêu (đo được)

1. **Không kịch bản viết tay.** Mọi "cảnh" do bộ não tự nghĩ ra từ hoàn cảnh: giờ, thời tiết, tâm trạng, việc dở hôm qua, người xem nhờ, chuyện trong game. Chạy 24 giờ không lặp nguyên một cảnh.
2. **Liền mạch.** Nana luôn đang làm một việc có đầu có đuôi, kéo dài 5–30 phút: đi lấy đồ, làm từng bước, xong việc, nghỉ, rồi chuyển việc. Không có cảnh đứng im chờ lệnh.
3. **Người thật chen vào bất cứ lúc nào.** Nana phản ứng như streamer thật: câu hỏi thẳng thì đáp trong vài giây, vừa làm vừa nói. Ai nhờ đổi việc thì nhận lời hoặc hẹn lại cho hợp lý, không bỏ dở lung tung.
4. **Rẻ.** AI chỉ được gọi để nghĩ: lên kế hoạch, sửa kế hoạch, trả lời. Còn chạy kế hoạch từng giây thì là code thường, không tốn token. Trần mặc định 5 USD/ngày (`brain/config.json` budget).
5. **Khớp nhạc và máy quay.** Mỗi việc có "không khí" (êm, mưa, đêm, vui). Không khí quyết định bài nhạc, nhịp động tác và gợi ý góc quay.

## 2. Ví dụ phải chạy được: "Nana ơi, chỉ mình làm bánh bông lan đi"

1. **Nhận việc (Lớp Ý định).** Câu này là một *lời nhờ đổi việc*. Nếu Nana đang giữa một bước, ví dụ đang tưới dở luống bí, thì Nana đáp ngay: "Ôi bánh bông lan! Đợi Nana tưới nốt luống bí rồi mình làm nha". Xong bước đó thì chuyển việc. Không đứng im, không bỏ ngang.
2. **Tìm hiểu.** Bộ não tra công thức bằng công cụ web search của Claude API. Kết quả được tóm thành 5–8 bước ngắn, lưu vào kho hiểu biết (`knowledge/recipes/banh-bong-lan.json`) để lần sau khỏi tra lại. Món nguy hiểm hoặc không hợp người xem mọi lứa tuổi (rượu…) thì đổi sang món khác.
3. **Lên kế hoạch diễn (Lớp Kế hoạch).** Bộ não viết một danh sách *nhịp* (beat) bằng JSON. Nhịp chỉ dùng **vốn động tác có thật** của game (mục 4):
   - đi vào bếp → lấy bát (cầm `bowl`, nếu chưa có thì dùng đồ gần nhất và ghi `wish`) → nói "Bước 1: đánh trứng với đường nè" → `life_stir` 40 giây, mặt tập trung, gợi ý máy quay cận tay → nói bước 2 → …
   - đến lúc **chờ nướng 30 phút** thì nén thời gian lại: "Cho vào lò rồi, trong lúc chờ mình ngồi hiên uống trà nha". Nhịp chờ này là chỗ hợp nhất để Nana nói chuyện với người xem.
   - kết thúc: lấy bánh ra, nếm, khen, mời người đã nhờ ("Bin ơi bánh của bạn nè!"), ghi nhật ký.
4. **Diễn (Lớp Chạy).** Code thường chạy từng nhịp theo thời gian thật, nối mượt giữa các nhịp, gửi lệnh cho thân Nana, chờ `done`.
5. **Có người chen vào.** Trong lúc làm bánh:
   - người xem hỏi "Nana dùng bột gì?" → Nana vừa khuấy vừa đáp, không dừng tay;
   - người khác nhờ "Nana múa đi" → "Tay Nana dính bột rồi, xong bánh múa cho bạn nha". Lời nhờ được ghi vào hàng chờ, và làm thật sau khi xong bánh;
   - trời đổ mưa → Nana nhắc một câu ("mưa rồi, may mà đang ở trong bếp"), kế hoạch vẫn giữ nguyên;
   - có người vào nhà Nana trong game → Nana quay ra chào, rồi làm tiếp.
6. **Ghi nhớ.** Ngày mai Nana có thể nhắc: "Hôm qua làm bánh bông lan cho Bin, hơi xẹp, hôm nay thử lại không ta?"

## 3. Kiến trúc: 4 lớp, giống cách người thật sống

| Lớp | Làm gì | Gọi AI? | Khi nào chạy |
|---|---|---|---|
| **Ý định** | Chọn việc tiếp theo. Nguồn: lời nhờ của người xem, danh sách mong muốn và dự án của Nana (memory), giờ, thời tiết, mùa, tâm trạng, chuyện trong game, đôi khi một chuyện vui trên mạng. Có **điểm mới lạ**: việc vừa làm hôm qua bị trừ điểm. | Có (Sonnet) | Hết việc, hoặc có lời nhờ đổi việc |
| **Kế hoạch** | Biến việc đã chọn thành danh sách nhịp (mục 5). Dùng web search khi cần hiểu biết thật (công thức, cách trồng cây, câu chuyện…). Sửa *phần còn lại* của kế hoạch khi hoàn cảnh đổi. | Có (Sonnet + web search) | 1 lần mỗi việc, sửa ở ranh giới nhịp |
| **Chạy** | Chạy nhịp theo thời gian thật, gửi lệnh cho thân, chờ `done`, xử lý lỗi (không tới được chỗ thì chọn chỗ gần nhất), nối mượt, giữ nhạc theo không khí, gửi gợi ý máy quay. | **Không** | Liên tục |
| **Chú ý** | Hàng đợi sự kiện có ưu tiên (mục 6): quyết định chen ngay, chen ở ranh giới nhịp, hay để đó. Biết lúc nào "tay đang bận" mà miệng vẫn nói được. | Chỉ khi cần trả lời | Mỗi sự kiện |

Nguyên tắc: **AI nghĩ, code làm.** AI không bao giờ ra lệnh từng giây.

## 4. Vốn động tác (hợp đồng với game, chỉ được dùng những thứ có thật)

Lấy từ server lúc kết nối (event `hello`/`state`) hoặc từ `shared/game-data/resident.json` của game:
- **Chỗ (spot):** `porch`, `bedPumpkin`, `coop`, `bench`, `lamp`, bếp, … (tên trong `homestead.spots`).
- **Động tác (act):** `life_stir`, `life_cook`, `life_read`, `life_write`, `life_sweep`, `life_water`, `life_feed_hens`, `life_hug_pet`, `life_sit_porch`, `life_dance`, `life_wave`, `life_yawn`, `life_cheer`, `life_clap`, `life_balloon`, `life_sulk`, `life_shock`, `life_cover_face`, `home_tea`, `home_sleep`, `home_stretch`, `home_look`, `home_water`; tư thế `sit_chair`, `sleep`, `dance`.
- **Đồ cầm:** đi theo động tác (bình tưới, chổi, muôi, sách, nhật ký và bút, xẻng múc cám, tách trà).
- **Mặt:** `happy`, `sleepy`, … (xem `face` của server).
- **Nhạc:** các file trong `music/` + `music/catalog.md`. Bạn **thêm nhãn không khí** cho từng bài: êm / mưa / đêm / sáng vui / tập trung.
- **Câu nói:** một dòng, tối đa 140 ký tự.

Khi kế hoạch cần thứ game chưa có (cái bát, cái lò, bột mì…), Nana diễn bằng thứ gần nhất và bộ não ghi một dòng `wish` (đồ hoặc động tác còn thiếu, kèm số lần cần). Chủ nhìn danh sách này để quyết định vẽ thêm gì cho game. Đây là cách nội dung game lớn dần theo đúng nhu cầu.

## 5. Dạng dữ liệu (bạn chốt chi tiết, giữ tinh thần)

```json
{ "id": "act-2026-12-20-banh-bong-lan", "title": "Làm bánh bông lan cho Bin", "why": "Bin nhờ lúc 20:14",
  "mood": "warm", "music": "focus", "requestedBy": "Bin", "estMin": 25,
  "beats": [
    { "goto": "kitchen", "say": "Vào bếp thôi!", "cam": "follow" },
    { "act": "life_stir", "sec": 40, "face": "focus", "say": "Bước 1: đánh trứng với đường cho bông lên nè", "cam": "insert_hands", "talkable": true },
    { "wait": "oven", "sec": 120, "goto": "porch", "act": "home_tea", "talkable": true, "note": "chờ nướng = giờ nói chuyện" },
    { "act": "life_cheer", "say": "Bánh chín rồi! Bin ơi bánh của bạn nè", "cam": "medium" }
  ] }
```
- `talkable`: nhịp này vừa làm vừa nói được không. Ngủ thì không, khuấy bột thì có.
- `cam`: gợi ý cho máy quay điện ảnh của game (đã có: `client/src/game/live-view/director`). Bạn gửi qua lệnh `activity`, hoặc thêm trường `cam`, báo lại để bên game nhận.
- Thời gian trong game được **nén**: một việc thật 1 giờ diễn trong 10–30 phút.

## 6. Ưu tiên khi người thật chen vào

| Mức | Sự kiện | Xử lý |
|---|---|---|
| P0 | Tin nhắn khủng hoảng, nguy hiểm (đã có `safety.js`) | Dừng ngay, trả lời bằng câu an toàn, kế hoạch tạm dừng |
| P1 | Câu hỏi, gọi tên Nana trực tiếp | Trả lời trong ≤ 8 giây. Nhịp `talkable` thì vừa làm vừa nói. Không thì xong nhịp này mới nói (≤ 30 giây) |
| P2 | Lời nhờ đổi việc ("múa đi", "làm bánh đi") | Việc ngắn (< 1 phút) thì chèn ngay sau nhịp hiện tại. Việc dài thì hẹn ("xong bánh nha") và cho vào hàng chờ. Hàng chờ tối đa 3 việc, cũ quá 1 giờ thì bỏ (Nana nhắc nhẹ) |
| P3 | Chat tán gẫu đông | Gom lại, trả lời vài câu hay nhất như streamer thật, không đáp từng câu. Không ai chat thì Nana gần như im, chỉ thỉnh thoảng lẩm bẩm |
| P4 | Thời tiết, khách vào nhà, sáng/tối, chuyện trong game | Nhắc một câu, hoặc sửa phần còn lại của kế hoạch ở ranh giới nhịp |

Một người xem không được chiếm Nana quá lâu. Mỗi người có quota lời nhờ mỗi giờ. Người hay quay lại thì được nhớ tên.

## 7. Trí nhớ và độ phong phú

- **Nhật ký việc** (`data/journal`): việc gì, cho ai, kết quả (thành công, hỏng, vui). Lớp Ý định đọc phần tóm tắt.
- **Kho hiểu biết** (`knowledge/`): công thức, cách làm đã tra. Dùng lại, đỡ tra web.
- **Dự án dài ngày:** ví dụ "trồng vườn bí 7 ngày", "đan khăn cho mùa đông". Mỗi ngày làm một đoạn, người xem theo dõi được. Đã có `seed-projects.json`.
- **Chống lặp:** đổi việc theo điểm mới lạ, đổi giờ giấc, đổi câu mở đầu. Kiểm 24 giờ chạy giả lập: không cảnh nào lặp nguyên văn.

## 8. Đã có sẵn (dùng, đừng viết lại)

- `brain/src/`: `gate.js` (gom sự kiện, gọi AI khi cần), `mind/claude.js` (persona được cache, JSON-only), `mood.js`, `memory.js` (ngẫm đêm), `cost.js`, `safety.js`, `commands.js`, `inbox.js`, `replay.js`, `protocol.js`, kết nối server socket.io namespace `/resident` (khoá trong `.env`, không bao giờ in ra).
- Lệnh server nhận: `say`, `act {name, sec}`, `goto {spot}`, `face {name, sec}`, `activity {text}`, `music {url,title,volume}`, `chatEcho`, `body {on}`, `presence {on}`. Mỗi lệnh trả `done {ok, err}`.
- Sự kiện server gửi: `state` (2 giây/lần), `visitor`, `left`, `chat {from, text, src}`.
- Giả lập server không cần game: `brain/scripts/fake-game.js`.

## 9. Bàn giao

1. Code trong `brain/src/` (thư mục mới `scene/`: `intent.js`, `planner.js`, `runner.js`, `attention.js`). Giữ các file cũ, sửa tối thiểu.
2. Test `node --test`, chạy được **không cần mạng và không cần khoá**:
   - kịch bản "làm bánh" có 3 lần chen ngang (hỏi, nhờ múa, trời mưa) → kiểm thứ tự lệnh gửi ra và câu trả lời P1 ≤ 8 giây;
   - 24 giờ giả lập tua nhanh → không cảnh lặp, không đứng im quá 60 giây, tiền AI ước tính ≤ trần;
   - lệnh lỗi (spot không có) → kế hoạch tự chọn chỗ khác.
3. Chế độ `--mock` vẫn chạy (AI giả trả kế hoạch mẫu).
4. Một file `SCENES-NOP.md`: đã làm gì, chạy thử ra sao, số đo (số lần gọi AI mỗi giờ, tiền mỗi giờ), những gì còn thiếu phía game (danh sách `wish`, trường `cam`).
5. Không sửa code game. Cần game thêm gì thì ghi vào NOP, bên chủ sẽ làm.
