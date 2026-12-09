# Pixel Nature – hướng dẫn đưa game lên web

Game pixel 2D cho 4 người chơi, chat tiếng Việt và tiếng Anh. Thư mục này chạy được bằng Node.js 18 trở lên và không cần cài thêm thư viện nào.

## Chạy thử trên máy của bạn

1. Cài Node.js từ https://nodejs.org (bản LTS), cài xong thì khởi động lại máy nếu được yêu cầu.
2. Trên Windows: giải nén file zip, rồi bấm đúp vào `start.bat`. Trình duyệt sẽ tự mở http://localhost:3000. Đừng bấm đúp vào `server.js`, Windows sẽ báo lỗi cú pháp vì không chạy nó bằng Node.js.
3. Trên máy khác: mở terminal trong thư mục này, chạy `node server.js`, rồi mở http://localhost:3000.

Bạn bè dùng chung Wi-Fi có thể vào bằng `http://<địa chỉ IP máy bạn>:3000`.

## Đưa lên web để bạn bè ở xa chơi

Bạn cần một nơi chạy được Node.js và hỗ trợ WebSocket. Các cách phổ biến:

- **Render, Railway, Fly.io**: tạo một kho GitHub chứa các file này, tạo "Web Service" từ kho đó, lệnh khởi động là `node server.js`. Dịch vụ sẽ cấp một địa chỉ https để chia sẻ. Gói miễn phí có thể tự "ngủ" khi không ai dùng, lần mở đầu sẽ chậm vài chục giây. Điều kiện gói miễn phí có thể thay đổi, hãy xem trang của từng nhà cung cấp.
- **Replit**: tạo Repl Node.js, tải các file lên, bấm Run, sau đó dùng Deploy nếu muốn địa chỉ cố định.
- **Chạy trên máy bạn và mở đường hầm**: chạy `node server.js`, rồi dùng một công cụ như Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:3000`) để có địa chỉ https tạm thời. Máy bạn phải bật trong lúc mọi người chơi.

## Chơi cùng bạn bè

- Mở địa chỉ web trên điện thoại hoặc máy tính, ai vào cũng nhận một vùng đồng cỏ riêng (tối đa 4 người). Người thứ 5 trở đi xem cho đến khi có chỗ trống.
- Muốn tách nhóm riêng, thêm `?room=tennhom` vào cuối địa chỉ, ví dụ `https://ten-mien-cua-ban/?room=banbe`. Chỉ những ai dùng cùng tên nhóm mới thấy nhau.
- Di chuyển bằng WASD hoặc phím mũi tên (điện thoại có nút bấm trên màn hình), Enter để chat.

## Tệp trong thư mục

- `server.js`: máy chủ web và chuyển tiếp trạng thái người chơi.
- `public/index.html`: toàn bộ game.
- `public/audio/`: nhạc nền và tiếng chim hót.
- `data/players/`: hồ sơ người chơi (tự tạo khi chạy, xem phần "Lưu dữ liệu người chơi").
- `package.json`: khai báo để các dịch vụ nhận ra đây là ứng dụng Node.js.

## Nhạc nền

- Tiếng chim hót (`public/audio/nature.mp3`) phát lặp liền mạch ở mọi khu.
- Sảnh phát lần lượt `lobby1.mp3`, `lobby2.mp3`, `lobby3.mp3`. Khu câu cá phát `fish1.mp3`, `fish2.mp3`. Hết bài thì nghỉ 3 giây rồi sang bài kế, hết danh sách thì quay lại bài đầu.
- Mỗi bài mở đầu nhỏ dần lên mức trung bình và kết thúc nhỏ dần. Khi sang khu khác, nhạc khu cũ nhỏ dần trong lúc nhạc khu mới lớn dần.
- Trình duyệt chỉ cho phát âm thanh sau khi người chơi bấm hoặc nhấn phím lần đầu. Nút "Nhạc" và thanh âm lượng nằm dưới khung game.
- Muốn đổi bài, thay file trong `public/audio/` (giữ nguyên tên) hoặc sửa danh sách `TRACKS` và bảng `TRIM` trong `public/index.html`. Bảng `TRIM` cân độ lớn từng bài.
- Nhạc là file của bạn. Nếu đưa game lên web công khai, hãy chắc rằng bạn có quyền dùng các bài này.

## Lưu dữ liệu người chơi

- Vào game, người chơi phải **đăng ký** (tên tài khoản tự do 1–30 ký tự (có dấu, dấu cách, emoji đều được) + mật khẩu tự do 1–64 ký tự) hoặc **đăng nhập**. Sai tên/mật khẩu: "Bạn đã nhập sai tên hoặc mật khẩu". Đăng ký trùng tên: "Tài khoản này đã tồn tại".
- Mỗi tài khoản có một thư mục `data/players/<tên tài khoản>/` gồm `account.json` (mật khẩu được băm bằng scrypt, không lưu dạng chữ) và `profile.json` (tên nhân vật, trang phục, tiền, kho đồ, thuốc, sổ cá...). Tên thư mục là tên tài khoản viết thường; tên có ký tự đặc biệt thì thêm một mã băm ngắn để không bao giờ trùng nhau.
- Không còn dựa vào IP, Wi-Fi hay trình duyệt: cùng tên + mật khẩu thì ở máy nào, mạng nào cũng ra đúng nhân vật cũ. Đăng nhập tài khoản đang online ở nơi khác thì phiên cũ bị đăng xuất.
- Thư mục tài khoản cũ dạng mã hex của phiên bản trước (không có mật khẩu) không còn được dùng; có thể xóa. Muốn chuyển nhân vật cũ, tạo tài khoản mới rồi sửa `profile.json` trong thư mục mới bằng dữ liệu cũ. Thư mục tài khoản chép vào `data/players/` (kể cả khi máy chủ đang chạy) sẽ được nhận ở lần đăng nhập kế tiếp.
- Chặn đoán mật khẩu: sai quá 8 lần trong 5 phút từ một IP thì tạm khóa.
- Dữ liệu được ghi gần như ngay khi thay đổi (chậm khoảng 1 giây), ghi lại mỗi 15 giây và khi tắt máy chủ, nên tắt cmd rồi bật lại hoặc cập nhật game thì nhân vật vẫn còn. Khi cập nhật, giữ nguyên thư mục `data/`, chỉ thay `server.js` và `public/`.
- Nếu đưa game lên dịch vụ đứng sau proxy (Render, Railway, Cloudflare...), đặt `TRUST_PROXY=1` để việc chặn đoán mật khẩu tính đúng IP. Nên dùng HTTPS vì mật khẩu được gửi tới máy chủ. Một số dịch vụ miễn phí xóa ổ đĩa khi khởi động lại, khi đó cần gắn ổ đĩa lưu trữ cho thư mục `data/`.
- Muốn xóa nhân vật của ai, xóa thư mục tương ứng. Thư mục `data/` chứa thông tin người chơi, đừng đăng công khai.

## Khu vực mới

- Sảnh: đài phun nước ở giữa (bấm B gần đài để ném đồng xu), điểm hồi sinh dưới gốc bốn cây, bốn đường mòn: bắc đến nhà cộng đồng, đông đến khu câu cá, nam và tây hiện đóng ("Sắp mở").
- Nhà cộng đồng: sân có bàn ghế dài dưới gốc cây; đi vào cửa chính để vào trong nhà gồm phòng khách, bếp, đọc sách, phòng ngủ, phòng tắm, phòng vệ sinh. Bấm B gần ghế, sofa, giường hoặc bồn tắm để ngồi/nằm, bấm B lần nữa để đứng dậy.

## Kiếm tiền, cửa hàng và balo (bản mới)

- Góc trái dưới màn hình có thanh tiền **R** (và đồng hồ đếm ngược thuốc đang có tác dụng). Tiền, cá trong balo, vật phẩm, thuốc đang dùng và tình trạng cửa hàng đều được lưu trong `profile.json` của từng người chơi.
- Khu câu cá đã dời xuống phía nam: bến tàu chạy ra mặt nước, đứng trên bến hoặc bờ cát (cách mặt nước không quá xa) rồi giữ Space để quăng cần xuống nước.
- **Quầy bán cá** (bên trái): đứng gần rồi nhấn **F** để nói chuyện với Meow Man. Phím 1/2/3 hoặc bấm chuột: bán tất cả cá, bán cá đang cầm trên tay, đóng trò chuyện.
- **Quầy vật phẩm** (bên phải): nhấn **F** là mở thẳng bảng mua. Hàng làm mới mỗi 5 phút. Thuốc may mắn 15 R (+10% tỉ lệ cá hiếm), thuốc làm chậm cá 20 R (cá chạy chậm hơn 10%). Mỗi thuốc có tác dụng 5 phút sau khi dùng.
- **Bảng tỉ lệ** cạnh bến tàu: nhấn **F** để xem tỉ lệ ra và giá bán của từng loại cá.
- **Balo**: nhấn **I** (hoặc nút "Balo") để mở. "Lấy ra" để cầm cá, thuốc hoặc táo trên tay (người chơi khác nhìn thấy), **Q** để cất vào, **E** để dùng thuốc đang cầm hoặc ăn táo. Nút "Dùng" trong balo uống thuốc ngay.
- Giá cá (R): Cá rô 3, Cá chép 4, Cá trê 5, Giày cũ 1, Cá lóc 12, Cá hồi 15, Cá nóc 14, Cá koi 55, Lươn 20, Cá kiếm 90, Bạch tuộc 45, Cá mập con 70, Cá rồng vàng 200, Cá voi bé 300.

## Đưa vật phẩm

Cầm vật phẩm trên tay (mở balo bấm "Lấy ra"), đứng gần người chơi khác rồi mở Tương tác (B) -> "Đưa vật phẩm". Đưa một món mỗi lần (cá, thuốc hoặc táo); món chỉ bị trừ khỏi balo bạn sau khi người kia nhận được. Người kia đầy balo (60 cá, 999 thuốc, 9 táo) hoặc đang là skin mèo thì không nhận được.

## Cần câu

Ở quầy vật phẩm khu câu cá có tab "Cần câu": cần câu nhựa (1500 R: +15% may mắn, cá kháng cự -10%, thanh xanh +1 cm) và cần câu cơ bản (2000 R: +10% may mắn, cá kháng cự -15%, thanh xanh +2 cm). Mua một lần, dùng mãi, mỗi lúc trang bị một cần; may mắn cộng dồn với thuốc may mắn. 1 cm thanh xanh = 4% chiều dài thanh. Dữ liệu cần câu lưu trong profile.json.

## NPC Musician và kèn Harmonica

Ở sảnh có NPC "Musician" (đứng cạnh đường phía đông đài phun nước). Đứng gần bấm F để nói chuyện, chọn câu 1 để mở cửa hàng nhạc cụ. Hiện bán Kèn Harmonica 1000 R (mua một lần, dùng mãi, lưu trong profile.json). Cầm kèn trên tay (balo -> Lấy ra) thì dưới màn hình game hiện thanh chọn bài: `‹` `tên bài` `›`. Bấm tên bài để chơi, bấm lần nữa để dừng. Khi có người chơi nhạc, nhạc nền lobby/hồ nhỏ lại (tiếng thiên nhiên giữ nguyên) và mọi người trong phòng cùng nghe, càng gần càng to. 5 bản nhạc nằm ở `public/audio/harm1..5.mp3`.

Ghi chú nhạc: máy chủ chuyển tiếp vị trí đang phát của người chơi nhạc mỗi giây nên những người ở gần nghe đúng đoạn đang phát (lệch dưới 0,1 giây), kể cả khi vào muộn. Quá xa hoặc khác khu vực thì không nghe thấy.

## Quyền admin

Tài khoản admin (mặc định: thư mục `long_nhon-9ef0898d`) thấy thêm nút "🛡️ Admin" dưới màn hình game. Trong đó có thể: (1) dịch chuyển đến Sảnh, Khu câu cá, Sân nhà chung, Trong nhà chung; (2) tạo tiền cho bất kỳ tài khoản nào (gõ tên tài khoản, để trống là chính mình; tài khoản đang online nhận ngay, đang offline thì cộng vào profile.json). Muốn thêm admin: tạo file `data/admins.json` dạng `["ten tai khoan", "ten khac"]`. Chỉ có ở bản chạy bằng server.js, bản claude.ai không có.

## Chép thư mục tài khoản từ bản trước

Chỉ cần chép thư mục tài khoản (có `account.json` + `profile.json`) vào `data/players/` của bản mới. Máy chủ tìm tài khoản theo tên ghi trong `account.json`, không phụ thuộc tên thư mục, nên thư mục tạo bởi bản cũ hay đã đổi tên vẫn dùng được. Mỗi lần đăng nhập máy chủ đọc lại thư mục từ ổ đĩa, nên chép đè lúc máy chủ đang chạy cũng được (trừ tài khoản đang online lúc đó). Thư mục kiểu mã hex của bản trước khi có tài khoản không có mật khẩu nên không dùng trực tiếp được.

## Khu mới: đất trống, nông trại, thời tiết (v6)

- **Khu đất trống**: đi xuống phía nam sảnh. Bên phải khu đất trống là cổng sang **khu trồng trọt**.
- **Khu trồng trọt** (kiểu Grow a Garden): mỗi người có 1 vườn 9 ô (theo màu/slot). Đứng cạnh ô của mình rồi bấm **F**: ô trống → chọn hạt để gieo; cây chín → thu hoạch. Vườn của người khác hiện ở chế độ chỉ xem.
  - **Quầy MUA** (bên phải) bán hạt giống, kho làm mới mỗi 5 phút; khi làm mới có dòng thông báo xanh phía trên màn hình game.
  - **Quầy BÁN** (bên trái) thu mua nông sản đã thu hoạch (giá theo cân nặng, có cây "Khổng lồ" hiếm).
  - 7 loại: cà rốt, dâu tây, việt quất, cà chua, ngô, bí ngô, dưa hấu (giá/thời gian lớn chỉnh ở mảng `CROPS` trong index.html).
- **Thời tiết** theo đồng hồ chung (mọi người thấy giống nhau): mỗi chu kỳ 10 phút có 25% mưa (kéo dài 5 phút), 25% nắng (10 phút). Mưa: cây lớn x2, nắng: x1.5 (`WX_RAIN_MUL`, `WX_SUN_MUL`). Mưa có hạt rơi/bắn lên mặt hồ, vũng nước, nhân vật đi bộ bắn nước, mèo và chim trú dưới gốc cây, Musician bật ô.
- Dữ liệu vườn/hạt/nông sản lưu trong `profile.json` của từng tài khoản (các khóa `sd`, `cr`, `pl`, `sb`).
- Quyền admin có thêm dịch chuyển tới 2 khu mới.
- Đồ họa pixel chi tiết hơn: cỏ nhiều sắc độ, cây nhiều lớp, đài phun nước, nhà/quầy, nhân vật, hiệu ứng cảm xúc vẽ pixel, ánh sáng.

## Trang phục mới (v7)
- Mũ: ushanka, mũ sĩ quan, nón lá (mục "Mũ").
- Kiểu áo: Trơn / Áo vest / Áo sọc (mục "Kiểu áo"; vest và sọc dùng màu cố định).
- Dữ liệu cũ vẫn tương thích (trường `ts` mặc định 0).

## Cây anh đào cổ thụ, nghe nhạc cụ, điện thoại (v8)
- Khu mới "Cây anh đào cổ thụ": đi từ Sân nhà cộng đồng sang bên phải. Không có mưa/nắng. 4 bài nhạc nền: `public/audio/sakura1-4.mp3`.
- Nhạc cụ: người khác chỉ nghe khi bạn đứng gần người đang chơi và chọn Tương tác → "Lắng nghe" (nghe được trong cả khu vực đó, không phụ thuộc khoảng cách). Khi chơi/nghe nhạc cụ, nhạc nền khu vực tắt hẳn.
- Điện thoại: tự chuyển bố cục ngang khi xoay máy; nút "Màn hình ngang" xoay cưỡng bức nếu máy khóa xoay. Nút "Trò chuyện" hiện khi đứng gần NPC Musician (hoặc chạm vào NPC).

## v9 notes
- **Cho nghe (share music):** a player holding an instrument uses Interact -> "Cho nghe" on nearby players; only those players hear the music (several at once).
- **Weapon shop** (west of the lobby): exterior with sign, bench, concrete floor; interior with glass cabinets and a shopkeeper NPC (press F / tap Talk). Melee: short knife 550R, officer's sabre 1000R, katana 2500R, spear 50100R (kept as specified, possibly a typo). Ranged: revolver 1500R (6 rounds, reload 6s), silver pistol 2500R (7 rounds, reload 4s). 4 loadout slots.
- **Arena** (east of the farm): two pads; when both are occupied a 3s countdown starts a duel, others cannot interfere; first to 0% HP loses. Weapons only work in the arena. Click/tap/Space attacks in the facing direction; keys 1-4 select slots.
- Music: put `arena1.mp3` and `sakura1-4.mp3` into `public/audio/` (shipped in the separate audio zip).

## v10 notes
- Day/night cycle (shared wall clock, 40 min): 30 min day (dawn, morning, noon, afternoon, dusk; 5:00 AM-7:00 PM game time) + 10 min night (7 PM-5 AM). Clock chip top-right. Night: dark tint, moonlight, fireflies, sparkles, soft player glow, in every area.
- Night audio: area BGM stops everywhere except the cherry-tree area; `night1.mp3` / `night2.mp3` play instead; day bird ambience is replaced by `nightsound.mp3`.
- No rain/sunshine at night (also no growth bonus). The lobby's west gate fence was removed - the west trail now leads to the weapon shop.
- New audio files in `public/audio/`: night1.mp3, night2.mp3, nightsound.mp3 (in the audio zip).

## v11 notes
- New instrument **Khaen** (2500R) sold at the Musician's instrument shop in the lobby, with 5 songs (Lovely Night, Khaen Symphony, Low Key Gliding - extended, Hauxenz - Great Little Things, Demey). Works like the Harmonica (hold, pick song, "Cho nghe" to share). Audio: `public/audio/khaen1-5.mp3` (in the khaen audio zip).

## v12 notes
- **Pet shop** replaces the empty land south of the lobby (the old plaza). Inside: Clara (light-blue apron, closed smiling eyes) sells 3 eggs (F to talk): Common 20000R/5 min (white spotted dog, white rabbit, orange cat, 1/3 each), Uncommon 40000R/10 min (black cat 25, fawn 15), Rare 60000R/20 min (golden dog 20, odd-eyed white cat 10). Uncommon/rare percentages are used as relative weights (25:15, 20:10).
- **Shared incubator** (right half): 4 columns x 3 nests; each player can place up to 3 eggs. Timers use wall-clock time, so eggs keep hatching while you are offline.
- **Pets**: Pets button / P. Hold in hand, put in bag (Q puts the held pet away), release (max 2 out), whistle (Y) calls pets, leash to walk them, feed (hold an apple or fish), pat head, rub belly, lift up -> down -> up (3.6s animation). Un-leashed pets wander freely between areas. Pets out are not saved between sessions (they return to the bag).
- **Interact menu** now has 3 tabs: People (shake hands, carry, give, listen), Animals (rub belly, pat head, lift, leash, feed), Other (toss coin, sit here, sleep here). Number keys act on the open tab.
- **Leaderboard**: press Tab (or the Ranking button): top 10 by playtime and by money (R), read from the player accounts in `data/players`. Playtime is tracked by the server (`playMs` in profile.json, +30 s ticks while logged in).
- New profile fields: pets, eb (egg bag), inc (incubator), ps, playMs.

## v13 notes
- Game renamed **Pixel Nature**.
- Up to **8 players** per room (slots 1P-8P, 8 colors). Characters default to the 4 base looks (slot mod 4); outfits are customizable as before.
- **Farm 1** (players 1-4, same place) and new **Farm 2** (players 5-8) south of Farm 1: walk through the gap in the bottom fence. Gardens are bigger: 12 plots per player (3 x 4) instead of 9. Old saves keep their plots; the new row is empty.
- Pet-shop incubator now has 8 player rows (3 nests each); the talk/placing zone is the strip in front of it.
- Server: slot 0-7, scene `farm2`, `pl`/`fp` arrays of 12.

## v14
- New uncommon-egg pet: Sheep (Cừu). Uncommon egg now: black cat ~42%, sheep ~33%, fawn 25%.
- Pet nicknames (max 12 chars): name field when an egg hatches, ✏️ button in the Pets panel; shown above the pet and synced to other players, saved in the profile.
- New pet interactions (Animals tab): sit / lie down (up to 2 min, or toggle again / whistle / leash to stand).
- Identical pets can be released together (2 out at once).
- Sakura area: green bushes removed, random young cherry trees added around the ancient tree (which stays).
- HUD: weather bar moved below the clock so they no longer overlap.

## v15
- Sakura: new ancient tree (gnarled trunk, flared roots, wider/taller canopy of double blossoms swaying in wind, twinkles, drifting petals), soft canopy shadow that darkens players/pets standing under it, rocks removed, livelier young trees.
- Pet shop: eggs now 8000 R (common), 12000 R (uncommon), 25000 R (rare).
- v15b: removed the two big lower branches of the ancient tree; emotes "Shake head/Nod" are now "No" / "ok!" speech bubbles; new sleeping animation (breathing body, drifting growing Zs, snore bubble).

## v16
- 3 new cat skins (Noble/Bengal, odd-eyed white, black & white) in the outfit panel.
- Fishing: Little whale now sells for 2500 R and is rarer; new catches: King crab (1000 R), Shrimp, Flying fish. Server bag accepts fish ids < 20.
- Outfit panel: new "Expression" option (default / closed eyes / smile / angry / sad), synced to other players (13th field of the outfit string; older strings still parse).

## v17
- Farming: crops are single-harvest (carrot, pumpkin, watermelon, bamboo) or multi-harvest (strawberry, blueberry, tomato, corn: fruits regrow on the mature plant and are picked with F). New crop: Bamboo. New seed stats (price, grow time, fruit time, value, tier, stock chance) shown in the seed shop.
- Shovel button at the bottom of farm scenes: hold it, press F next to a crop and confirm to remove it.
- Pets: up to 4 pets can be out at once. Sleep emote no longer shows the snore bubble.
- Server: seeds/crops arrays now 8 long, plots and presence carry a harvested-fruit counter.

## v31
- Seed stock per restock: bamboo 5–10, pumpkin and watermelon 1–5.
- Removed the "garden of ..." labels in the farm areas.
- Pets can be given to other players (hold the pet, stand next to the player, Interact > Give pet). Server relay accepts rq `givepet`/`gotpet` with pet name `pn`.
- New outfit items: Korean layered hair (female), cowboy hat, shearling hat, Peaky Blinders cap, round glasses, cable-knit sweater.
- New "Curious" emote (server emote whitelist updated).

## v32
- New scene "flower" (Flower field), reached from the left edge of the community yard. Neat rows of roses, tulips, orchids, hydrangeas, cherry blossoms, peonies and lavender, a spinning windmill, butterflies, and the NPC Hường with a flower shop.
- Flowers are inventory items (hold ids 40-46, profile field `fl`) and can be given to other players with Interact > Give item. Server limits raised: hold/hf and rq.h up to 63, scene whitelist includes `flower`.

- v32b: flowers planted more sparsely; flower stall shrunk and moved next to the windmill with Hường standing beside it.

## v34
- Chat card moved above the players card; fish log moved from the bag into a new Index panel (M key / Index button).

## v35
- Detailed sit and sleep poses for all 8 pet species (breathing, tail wag, blinking, ear twitch, drifting Zs).
- Pets now sit down or lie down on their own at random (more often to sleep at night); they get up and follow when the owner walks away.

- v36: Redesigned khaen (bamboo pipe bundle + red gourd icon; vertical sprite held/played with both hands).

## v37 — Christmas event (admin-controlled, standalone server only)
- Admin panel > Christmas button toggles the event for everyone. 50 s countdown banner with gentle snow, 5 s blackout with pixel "Merry Christmas" and the ho-ho-ho sound, then the world lights up. Turning it off darkens the screen and returns everything to normal.
- During the event: permanent night (darker, warm LED glow, no moon), weather (rain/sun) disabled, snow covers every ground including trails and buildings, gentle falling snow (none inside shops), snow pines (not at the cherry tree), snowmen, LED strings and wreaths, lobby fountain becomes a decorated Christmas tree, drifting warm orange glow orbs.
- Christmas playlist replaces all area and night music (Mariah first). Audio files: public/audio/xmas1..6.mp3, xmasho.mp3.
- All NPCs wear Christmas outfits; new "event outfit" section (female/male) and Santa hat in outfit customization.
- Footprints and thin breath mist; "Snow angel" emoji with a lasting imprint.
- NPC Luna (lobby) sells: candy cane, hot chocolate, empty gift box (fill with any item, give, receiver opens it), glass snow globe (once), wooden sled (place, pull it, 1 passenger behind, leaves runner tracks).
- Snowballs lie on the ground: pick up by walking over them, throw with E (hold it) at other players.
- Server: xmas state + admin act, presence fields `sd` (placed sled) and `sl` (driving), profile field `xm`, emotes/acts/requests whitelisted.

- v38: Christmas music starts the moment the event is switched on (all area/night music stops at once). Brighter tree LEDs and star. Sled now has a front seat (owner, steers) and a back seat (another player); menu items "Sit in front" / "Sit in back" / "Get off".

## v39
- Sửa lỗi xe trượt tuyết: nhấn B khi đang lái sẽ xuống xe; đứng gần xe đã đặt thì B mở menu (ngồi/kéo/cất).
- Quầy Luna: **Trứng Giáng sinh** 2412 R (nở sau 2 phút) → tuần lộc / người tuyết / sói trắng đội mũ ông già Noel. Đặt vào khu ấp trứng ở cửa hàng pet.
- Nút "Ăn (E)": ăn hoặc uống món đang cầm (táo, kẹo gậy, sô-cô-la nóng).
- Server: nới giới hạn pet/trứng cho loại mới.

## v40
- Bảng xếp hạng: thêm mục "🐟 Câu nhiều cá nhất" (tổng số cá đã câu, tính từ sổ cá).
- Admin: **Xóa tiền** (số tiền tùy ý của bất kỳ tài khoản), **Tạo vật phẩm** (cá, thuốc, nhạc cụ, táo, hoa, đồ Giáng sinh, cần câu), **Tạo pet / trứng** cho người chơi khác. Người offline sẽ nhận quà ở lần đăng nhập tiếp theo.
- Mật khẩu lưu dạng băm scrypt một chiều nên không thể xem; nếu cần có thể thêm chức năng đặt lại mật khẩu.
- Khi cập nhật: không ghi đè thư mục data/players và public/audio của bạn.

## v41
- Khu mới: **Cửa hàng tiện lợi** (phía nam khu cửa hàng pet): bên ngoài (đường, vạch qua đường, 3 dãy bàn ghế dài, 2 lối vào) và bên trong (8 kệ hàng, tủ lạnh, quầy nhân viên + NPC trò chuyện, 4 ghế, dãy bàn đặt thức ăn, bàn nước nóng, tủ kem, 2 lò vi sóng). Kệ/tủ hiện còn trống để bổ sung hàng ở bản sau.
- Ba lô chia mục: Thực phẩm (đồ ăn / đồ uống), Hải sản, Nông sản, Hoa, Sự kiện, Nhạc cụ, Hạt giống.

## v42
- Cửa hàng tiện lợi: vẽ lại 3 bàn ghế dài theo ảnh mẫu (bàn dọc, 2 ghế băng hai bên, mỗi bàn 4 chỗ ngồi); 4 ghế trong sảnh to hơn và người chơi ngồi lên ghế.

## v43
- Trong cửa hàng tiện lợi không còn nhạc nền: nhạc đến từ **radio** đặt trên quầy nhân viên. Radio phát lần lượt 17 bài theo thứ tự (hết bài tự chuyển bài kế, như nhạc nền); đứng gần radio nhấn F để xem danh sách (nhóm NewJeans / ILLIT), bài đang phát và chọn đổi bài (có nút phát ngẫu nhiên).
- File nhạc: `public/audio/radio/nj01..nj11.mp3`, `il01..il06.mp3` (gói riêng radio-audio-*.zip).
- Bình nước nóng đã đưa sát tường.

## v45
- Radio: nếu thiếu file mp3 trong `public/audio/radio/` thì bảng radio hiện cảnh báo (kèm tên file thiếu) thay vì tự nhảy qua các bài. Bài đang phát sẽ không đổi tên khi tải lỗi.

## v46
- Radio: bảng báo lỗi nay hiện địa chỉ file và mã HTTP (404 = không thấy file / sai thư mục; 200 = thấy file nhưng trình duyệt không phát được).
- Khi khởi động, server in dòng `[radio] N/17 mp3 files found in <đường dẫn>` để kiểm tra nhanh thư mục nhạc.

- v47: Giáng sinh cho cửa hàng tiện lợi (ngoài + trong): đèn LED, vòng hoa, cây thông mini, hộp quà; bên trong không có tuyết/cục tuyết.
- v47b: radio trên điện thoại: mở khóa sẵn các phần tử âm thanh (radio/sakura/arena/night) ngay lần chạm đầu tiên; đổi bài/chạm màn hình sẽ phát lại ngay trong thao tác chạm.
- v48: tắt âm thiên nhiên trong nhà (cửa hàng, cửa hàng pet, vũ khí, trong nhà); kệ hàng 1 (Ghana, Blue Lemonade) + tủ kem (cốc đá), ăn/uống nhiều lần, animation ăn/uống; server: nhận scene mart/martin, ac.v, profile.mx, quà admin m60-m62.
- v49: ăn/uống khi đang ngồi (animation giữ nguyên tư thế ngồi).
- v50: sửa lỗi ba tay khi cầm vật phẩm (tay cầm chính là tay đưa ra); tư thế ngồi quay lưng không còn dùng phần chân phía trước; ghế cửa hàng tiện lợi: nhân vật ngồi lên đệm ghế, cẳng chân và giày thả phía trước.
- v51: tay cầm đồ áp dụng cho mọi trang phục (áo sọc, áo be, áo khoác, bộ Giáng sinh); dáng ngồi phía trước trả về như cũ; ghế cửa hàng tiện lợi: nhân vật ngồi trong khung tựa lưng, đệm ghế và chân ghế hiện bên dưới.
- v52: điện thoại: chạm trực tiếp vào ô gợi ý phím (F/B) trong khung game; thêm nút trong suốt nhỏ cạnh cần điều khiển (F, B, E).
- v53: táo cũng phải cầm mới ăn được (E); nút E trong khung game chỉ hiện khi cầm đồ ăn/uống; thêm nút Túi đồ và nút Cất vào (khi đang cầm vật phẩm) trong khung game.

- v54: shop/table lists are now displayed small -> large (fish odds/log/bag by rarity then price; seeds, produce, flowers, weapons by price; egg odds most common first). Display-only; data order and saved indices unchanged.
- v54b: eating apples (and candy cane/cocoa) while seated works again.
- v55: phone layout mirrored (joystick + quick buttons left, money right); E button for gift boxes; admin panel has a player-name field in every section (money, item, pet/egg), gifts reach other players.
- v57: passwords. Players change theirs with the 🔑 button (old + new). Admins can set a temporary password for any account (admin panel > Reset password; signs that account out). Server: POST /api/auth mode "change", admin act "resetpw".
- v58: handing an item or pet to another player puts it in the receiver's hand.

## v59 (Christmas update 2)
- Warm indoor light, LED/bauble tree decorations, brighter lobby tree & star.
- ~10 elf NPCs (shared-clock simulation, identical for all players): couples holding hands, skipping, chatting, snowball fights with face-only expressions; some visit the convenience store, grab a snack, pay and eat/drink it.
- One shared rule `consumeOk` for eating/drinking (standing or seated) for every consumable.
- Gift box holds 1 or 2 items (server: `xm.gf` entries "h:k" or "h:k,h2:k2"; `rq.w` cap raised to 1000000) with a centre-screen opening animation.
- Yellow "new!" tag in the backpack for newly arrived items, cleared when taken out.

## v60
- Fix: eating an apple while seated is drawn seated (was drawn standing).
- Christmas: LED strings removed inside the convenience store.
- Crops (hold id 64-71) and seeds (72-79) can be taken out / put away; crops can be given to other players (weight sent as `w` = weight*100). Seeds cannot be given.
- Server: hold / hf / rq.h cap raised from 63 to 127.

## v61
- Every consumable (apple, candy cane, cocoa, luck/slow potions, store foods/drinks) now plays an eat/drink animation, standing or seated, through one shared `startConsume` + `consumeOk` rule. Generic animation = `ac.v === 3` with `f` = item id (server: `ac.v` up to 3).

## v62
- Held item stays visible while seated (drawn at the lap, bobbing slightly).

## v63 — instant noodles
- Convenience store shelf 2: Shin Ramyun Cup, Deulkkae Ramyeon; shelf 3: Buldak Bokkeum Myeon, Paldo Dosirak, Buldak Ramen Carbonara, Nongshim Chapagetti Beombeok (shelf stock drawn on the shelves).
- Flow: E opens the lid -> F at the hot-water table pours water (animation) -> 30 s wait (lid closed) -> ready (steam) -> soup types: 7 slurps; mixed types (Buldak x2): F at the table drains water into the bin, E stirs, 7 bites; Chapagetti: E stirs (no draining), 7 bites.
- Noodles are individual items in `eco.mx.nd` = [product, stage, readyAtMs, bitesLeft]; hold ids 80-103 = 80 + product*4 + look (server hold cap 127). Server sanitises `mx.nd`; presence `ac.f` up to 127.
- Noodles cannot be given away.

## v64
- Noodle icons redrawn after the real packaging photos; every store shelf now draws its stock automatically from `MXSH[].items` (9 slots per shelf).
- New slurp animation (`ac.v === 4`, `f` = hold id, `w` = bites left; server allows v<=4): noodles are pulled up with chopsticks, slurped in strand by strand, then a reaction (spicy Shin/Buldak: red face, sweat, tongue; others: rosy, happy).

## v65
- Open / pour / drain / stir noodle animations are now synced to other players (presence acts `open`, `pour`, `drain`, `stir`, `f` = product; server whitelist extended).

## v66
- Phone Eat button now also appears for held instant noodles.
