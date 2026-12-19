# Trận Sơn Nhà (battle demo)

Trang `client/battle.html`, code trong thư mục này. Không server, không đăng nhập, không lưu.

```
npm install
npx vite client
```
Mở `http://localhost:5173/battle.html`.

Tham số: `?q=low|medium|high` (mức đồ họa), `?auto=0` (máy không tự thả), `?speed=2` (đồng hồ chạy nhanh),
`?film=1` (không tự chạy: `__battle.film(n, dt)` bước từng khung, để quay phim), `?tune={"guardHp":1.6}` (thử số),
`?play=crush` (một người chơi mẫu tự bấm, có dấu ngón tay, dùng khi quay video), `?paint=0.68` (tốc độ sơn).

## Người chơi điều khiển gì
- **Chọn loài**: hàng nút trên 3 đợt. Mỗi nút là một kiểu thú (Húc trụ, Bầy 3 con, Đấu tay đôi, Chạy nhanh, Bay lên mái,
  Phun xa, Hồi máu) và số con còn lại. Lần thả tới là kiểu đang sáng. Bầy 3 con rơi cùng lúc.
- **Thả**: chạm ngoài vòng gác. Thú rơi đè lên địch thì hất văng chúng (ĐÈ!). Thả liền tay thì combo tăng, vòng đè to hơn.
- **Combo**: thả hoặc sét cách nhau dưới 0,75 giây. Combo 7, 16, 26 gây CUỒNG NỘ 4,5 giây: quân mình nhanh và đánh mạnh hơn.
- **Sét**: chạm vào lính gác hoặc trong vòng gác (tối đa 3 lần, hồi 1 lần mỗi 5 giây, chiếm trụ được thêm 1).
- **Đợt mở theo giờ**: đợt 1 lúc 0 giây, đợt 2 lúc 14, đợt 3 lúc 28. Có thể chọn sẵn loài cho đợt sắp tới.
- **Phe thủ**: 12 thú gác (khăn đỏ, vòng đỏ dưới chân), 3 con mỗi trụ. Trụ còn đứng thì gửi lính mới ra (tối đa 5)
  và lính của nó chạy ra chặn thú đang sơn góc nhà gần trụ. Thú Húc trụ đâm sập trụ để dứt hai việc đó.

## Thời gian thắng đo được (máy, không vẽ, 375×664)
- Người chơi mẫu "dồn đè lên lính gác + dùng sét": 37,6 đến 43,6 giây.
- Không bấm gì (máy tự thả từng đợt): 57,5 đến 83,9 giây.
- Thả cả đợt vào chỗ trống xa lính gác: 57 đến 81 giây.
- Thả lẻ tẻ từng con: 2 trên 4 trận hết giờ, 2 trận thắng ở 86 đến 88 giây.
Chạy lại: `tools` không nằm trong repo; dùng `__battle.advance(giây)`, `__battle.tapGround(x, z)`, `__battle.pick(vai)`.

## Các file
| File | Việc |
|---|---|
| `config.js` | Mọi con số: sân, trạm, đợt quân, cỡ thú, máu/sức gác, sơn, mức đồ họa |
| `main.js` | Dựng cảnh, luật trận, thả quân (chạm/giữ/kéo + máy tự thả), camera, cao trào, kết thúc, `window.__battle` |
| `units.js` | Thú: dựng (cỡ theo cân nặng của thẻ loài, khăn đỏ cho thú gác), nghĩ theo vai trò, đi, đòn (2 đòn nhẹ rồi 1 đòn hất văng, cú xông khi mới chạm mặt, húc, phun, bổ nhào, dậm), trúng đòn, choáng, khói |
| `bot.js` | Người chơi mẫu cho video (`?play=crush`) |
| `brawl.js` | Mây ẩu đả |
| `house.js` | Nhà gỗ (`homestead/cabin.js`) gộp thành 1 mesh, chia ô để sơn |
| `field.js` | Đất, trạm gác (khối `kit.js`), chỗ được thả, bản đồ khoảng cách tới nhà dùng chung |
| `overlays.js` | Vòng dưới chân, bóng khi rơi, thanh máu, đạn phun, mây (mỗi thứ 1 lệnh vẽ cho cả trận), chữ "BỐP!" |
| `sounds.js` | Âm thanh đòn, tiếng ồn trận, nhạc nền nhanh dần (tạo bằng code, không tải file) |
| `hud.js`, `battle.css` | Màn hình: % sơn + đồng hồ ở giữa trên; dưới cùng: nút chọn loài, sét, 3 đợt, combo; chữ THẮNG |

## Sửa ngoài thư mục này
- `client/src/game/animal-batch.js`, `client/src/game/animal-batch-shader.js`: thêm chớp trắng từng con trong khối vẽ gộp
  (`a._flash` 0..1, mặc định 0 nên trong game không đổi gì). Không đổi vật liệu của skin: đổi thì skin tự bỏ và con thú
  rời khối vẽ gộp.
- `client/vite.config.ts`: thêm `battle.html` vào danh sách trang khi build.
- Hiệu ứng chiêu dùng thư viện có sẵn `client/src/game/skill-fx/` (không sửa gì trong đó).
