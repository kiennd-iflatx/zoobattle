# Trận Sơn Nhà (battle demo)

Trang `client/battle.html`, code trong thư mục này. Không server, không đăng nhập, không lưu.

```
npm install
npx vite client
```
Mở `http://localhost:5173/battle.html`.

Tham số: `?q=low|medium|high` (mức đồ họa), `?auto=0` (máy không tự thả), `?speed=2` (đồng hồ chạy nhanh),
`?film=1` (không tự chạy: `__battle.film(n, dt)` bước từng khung, để quay phim), `?tune={"guardHp":1.6}` (thử số).

## Các file
| File | Việc |
|---|---|
| `config.js` | Mọi con số: sân, trạm, đợt quân, cỡ thú, máu/sức gác, sơn, mức đồ họa |
| `main.js` | Dựng cảnh, luật trận, thả quân (chạm/giữ/kéo + máy tự thả), camera, cao trào, kết thúc, `window.__battle` |
| `units.js` | Thú: dựng (cỡ theo cân nặng của thẻ loài, khăn đỏ cho thú gác), nghĩ theo vai trò, đi, 5 kiểu đòn, trúng đòn, choáng, khói |
| `brawl.js` | Mây ẩu đả |
| `house.js` | Nhà gỗ (`homestead/cabin.js`) gộp thành 1 mesh, chia ô để sơn |
| `field.js` | Đất, trạm gác (khối `kit.js`), chỗ được thả, bản đồ khoảng cách tới nhà dùng chung |
| `overlays.js` | Vòng dưới chân, bóng khi rơi, thanh máu, đạn phun, mây (mỗi thứ 1 lệnh vẽ cho cả trận), chữ "BỐP!" |
| `sounds.js` | Âm thanh đòn, tiếng ồn trận, nhạc nền nhanh dần (tạo bằng code, không tải file) |
| `hud.js`, `battle.css` | Màn hình: % sơn + đồng hồ ở giữa trên, 3 đợt ở dưới, chữ THẮNG |

## Sửa ngoài thư mục này
- `client/src/game/animal-batch.js`, `client/src/game/animal-batch-shader.js`: thêm chớp trắng từng con trong khối vẽ gộp
  (`a._flash` 0..1, mặc định 0 nên trong game không đổi gì). Không đổi vật liệu của skin: đổi thì skin tự bỏ và con thú
  rời khối vẽ gộp.
- `client/vite.config.ts`: thêm `battle.html` vào danh sách trang khi build.
