# Third’s Hideaway — Đặc tả Kỹ thuật & Kiểm định Nghiệp vụ 5W1H

Tài liệu đặc tả kiến trúc, nghiệp vụ và các bất biến logic cho hệ web game 3D tĩnh (Pure ES Modules + Three.js WebGL) tại repo `16-Doffy/videcode-chua-cau-nguyen`.

---

## 1. Ma trận 5W1H (+ Whose) Toàn Hệ thống

| Tiêu chí | Hub (`dist/index.html`) | Third’s Office (`dist/office/`) | Third’s Zoo (`dist/zoo/`) | Chùa cầu nguyện (`dist/chua.html`) |
|---|---|---|---|---|
| **WHO (Ai sử dụng / tác nhân)** | Người chơi truy cập trình duyệt Desktop & Mobile. | CEO (người chơi), 6 vai trò nhân sự Chibi (`ceo`, `dev`, `design`, `marketing`, `sales`, `reception`), khách đối tác Vũng Tàu, xe cộ & người đi bộ phố biển. | Quản lý vườn thú (người chơi), 8 loài động vật 3D có rig (Sư tử, Voi, Hươu cao cổ, Ngựa vằn, Gấu trúc, Gấu trúc đỏ, Gấu nâu, Chim cánh cụt), 5 loại nhân viên (`keeper`, `vet`, `mechanic`, `janitor`, `security`), du khách có 4 nhu cầu sinh lý. | Người dùng cần không gian thư giãn, rút quẻ, cầu bình an. |
| **WHAT (Làm gì / vòng lặp cốt lõi)** | Chọn trải nghiệm 3D phù hợp, xem ảnh bìa thực tế & thông tin nguồn 3D. | Xây phòng vách kính → đặt nội thất 3D → tuyển/đào tạo Chibi → ký & giao hợp đồng tăng MRR & Uy tín → nâng Trụ sở 1→3 tầng → mua & nâng cấp Lv.1–3 cho 7 công trình Vũng Tàu → ứng phó thời tiết & sự kiện đô thị. | Dựng lối đi mạng đồ thị → vẽ rào chuồng khép kín → tô tỉ lệ địa hình & đặt hồ/nhà trú/đồ chơi/cây đúng sinh cảnh → mua thú & thuê nhân viên → cân bằng 9 chỉ số phúc lợi → nghiên cứu & bảo tồn (nhân giống, thả về tự nhiên) → ứng phó thời tiết & sự kiện. | Thắp hương 3D, khấn nguyện, xem thông điệp ngày / tarot / hoàng đạo. |
| **WHERE (Bối cảnh không gian)** | Cổng chọn game responsive. | Mặt tiền **Đ. Thùy Vân – Bãi Sau, TP. Vũng Tàu**, kẹp giữa 4 tuyến phố (Thùy Vân, Lê Hồng Phong, Hoàng Hoa Thám, Hạ Long), phía Nam là công viên bờ kè & biển Bãi Sau + Hải đăng Núi Nhỏ, phía Bắc là dãy **Núi Lớn** che kín chân trời. | Đảo sinh thái ven biển nhiệt đới `140×140m` có cổng Safari, bãi cát, biển sóng bao quanh và mặt bằng lưới địa hình `2m/ô` chia 5 loại nền (cỏ, đất, cát, tuyết, đá). | Sân chùa Việt 3D tĩnh lặng. |
| **WHEN (Nhịp thời gian & trạng thái)** | Tải tức thì, không mô phỏng nền. | Chu kỳ ngày (`DAY_SECONDS`), tốc độ `0×/1×/2×/4×`, ánh sáng 3 chế độ (Ngày / Hoàng hôn / Đêm), thời tiết động (Nắng / Mây / Mưa nhiệt đới) & sự kiện thành phố kéo dài 2–3 ngày. | Chu kỳ ngày-đêm liên tục, tốc độ `0×/1×/2×/4×`, sinh trưởng thú (con non → trưởng thành → già), mang thai/sinh sản, thời tiết động (Nắng / Mây / Mưa) & sự kiện vườn thú. | Theo ngày dương lịch thực tế (rút thông điệp mỗi ngày). |
| **WHY (Mục tiêu & động lực)** | Trải nghiệm gọn, không cần cài app, tải nhanh từ GitHub Pages. | Tích lũy Uy tín (1→5 sao), mở rộng đế chế 7/7 bất động sản Vũng Tàu + Tháp HQ 3 tầng, đạt dòng tiền dương bền vững. | Đạt 5 sao đánh giá, phúc lợi đàn thú ≥ 80%, mở khóa loài nguy cấp (CR/EN/VU) bằng Điểm Bảo Tồn (CC), giữ tài chính có lãi. | Thư giãn tinh thần, tương tác nhẹ nhàng. |
| **WHOSE (Quyền sở hữu dữ liệu & tài sản)** | Trạng thái thuộc trình duyệt người dùng (`localStorage`). Tài sản 3D/font hoàn toàn tự host trong `dist/`. | Tiến trình lưu riêng trên máy (`thirds_office_save_v1`); model nội thất/đô thị thuộc **Kenney CC0** (`dist/office/credits.html`). | Tiến trình lưu riêng (`thirds-zoo-v3` / `thirds-zoo-admin-v3`); model thú thuộc **Sketchfab CC BY 4.0** (`dist/zoo/credits.html`). | Tiến trình lưu cục bộ trên máy; không gửi dữ liệu cá nhân ra ngoài. |
| **HOW (Kiến trúc kỹ thuật)** | HTML/CSS tĩnh thuần, CSP chặt (`default-src 'self'`). | Pure ES Modules (`data.js` → `sim.js` → `world.js`/`vungtau.js` → `ui.js`/`main.js`) dùng chung engine `dist/shared/` (`audio.js`, `vfx.js`, `realism.js`). | Pure ES Modules (`data.js`/`geom.js` → `sim.js` → `models3d.js`/`world.js` → `ui.js`/`main.js`) dùng chung engine `dist/shared/`. | Pure ES Modules + Three.js, test tự động bằng `tests/core.mjs` & `tests/analytics.mjs`. |

---

## 2. Kiến trúc Module Dùng Chung (`dist/shared/`)

1. **`dist/shared/audio.js`** *(ZzFX-inspired Web Audio Synthesizer)*
   - Tạo hiệu ứng SFX thủ tục (~1KB, 0 file MP3 ngoài) cho xây dựng, đặt đồ, nhận tiền, nâng cấp, hoàn thành mục tiêu, cảnh báo.
   - Tạo âm thanh nền không gian nhẹ (`coastal` sóng biển Bãi Sau cho Office; `zoo` gió rừng & chim hót cho Zoo; lớp tiếng mưa `rain` tự hòa âm khi trời mưa).
   - Tuân thủ chính sách Autoplay của trình duyệt (chỉ kích hoạt `AudioContext` sau tương tác đầu tiên) và lưu trạng thái Mute vào `localStorage`.

2. **`dist/shared/vfx.js`** *(Pooled 3D Particles & Dynamic Weather)*
   - Object-pooled particle bursts (bụi xây dựng, pháo giấy ăn mừng, tia nước, trái tim/lấp lánh phúc lợi) — không tạo rác bộ nhớ mỗi frame.
   - Hệ thống thời tiết 3D (`sunny`, `cloudy`, `rain`): vệt mưa rơi nghiêng theo gió, vòng sóng bắn nước trên mặt đất/nước, điều chỉnh ánh sáng & sương mù mượt.

3. **`dist/shared/realism.js`** *(PBR Realism Toolkit)*
   - **Procedural Sky IBL (`PMREMGenerator`)**: tạo environment map bầu trời + mặt trời + phản xạ mặt đất theo từng chế độ ánh sáng/thời tiết, giúp kính cao ốc, xe hơi, mặt biển, hồ nước và model `.glb` thú có phản xạ vật lý thật.
   - **Procedural PBR Textures**: sinh texture màu + bump map cho vỏ cây, đá tảng, gỗ, mái lá, lát đá và mặt nước gợn sóng.
   - **Multi-Branch Procedural Flora** *(ez-tree inspired)*: cây keo savanna tán tầng, thông rừng nhiều tán, cây bóng mát đô thị phân cành, bụi tre có đốt, dừa biển tán cong nhiều lá; kèm đá tảng điêu khắc và nhân vật người 3D có tay chân cử động.

---

## 3. 12 Bất biến Nghiệp vụ & Vật lý Bắt buộc (Verified by Tests & QA)

1. **Tài chính minh bạch, không NaN/âm vô lý**: Mọi chi phí xây dựng, thuê nhân sự, mua/nâng BĐS hay thú đều kiểm tra đủ tiền trước khi trừ (trừ chế độ `?admin` miễn phí, `cost === 0`). Mọi chỉ số tiền, MRR, tiến độ dự án, phúc lợi thú đều hữu hạn (`Number.isFinite`).
2. **Logic thời tiết có ý nghĩa kinh tế thực tế**:
   - *Office*: Trời mưa giảm nhẹ doanh thu Quầy Bar ngoài trời (`-15%`), nhưng tăng nhu cầu Café & Khách sạn trong nhà (`+20%`) và tăng nhẹ tốc độ làm việc tập trung.
   - *Zoo*: Trời mưa tự bổ sung độ ẩm/nước chuồng, tăng doanh thu đồ uống/quà trong nhà (`+25%`), đồng thời khiến thú cần nhà trú hơn nếu chuồng chưa có mái che.
3. **Sự kiện ngẫu nhiên minh bạch & có thời hạn**: Mỗi sự kiện thành phố (Office) hay sự kiện sở thú (Zoo) có tên, mô tả tác động, hệ số rõ ràng, đếm ngược số ngày còn lại và tự kết thúc sạch sẽ không cộng dồn vô hạn.
4. **Hợp lý kiến trúc 3D (Office)**: Cuộn zoom ra xa tự đóng mái (`zoom < 0.54`), không bao giờ để trụ sở mất mái giữa khu cao ốc; nâng 1→3 tầng dựng kiến trúc giật cấp thật; dãy Núi Lớn + sương mù che kín chân trời.
5. **Giao thông không xuyên nhau (Office)**: Xe trên 4 trục đường Vũng Tàu có khoảng cách an toàn theo làn và nhường nhau khi tiếp cận 4 ngã tư, tránh xuyên cắt nhau vô lý.
6. **Bản đồ nhiệt trung thực (Office & Zoo)**: Heatmap đọc trực tiếp dữ liệu mô phỏng thật (tiện nghi/buff phòng, ROI BĐS Vũng Tàu; độ vui của từng du khách & sức khỏe chuồng ở Zoo).
7. **Phúc lợi động vật dựa trên sinh học thật (Zoo)**: 9 chỉ số (`food`, `water`, `social`, `habitat`, `shelter`, `enrich`, `health`, `clean`, `stress`) phản ánh đúng địa hình, kích thước đàn, tương thích loài (thú ăn thịt làm thú ăn cỏ hoảng sợ; loài cộng sinh như Ngựa vằn & Hươu cao cổ tăng hòa đồng), độ bền rào so với sức loài.
8. **AI bầy đàn & tách va chạm (Zoo)**: Thú cùng chuồng áp dụng lực tách (separation) để không đi xuyên chồng lên nhau, giữ khoảng cách bầy đàn (cohesion) với loài sống theo đàn và luôn nằm trong đa giác hàng rào (trừ khi xổng chuồng).
9. **Đồ thị đường đi liên thông (Zoo)**: Khách và nhân viên chỉ tiếp cận được chuồng/tiện ích nối với cổng chính qua mạng lưới lối đi.
10. **Tương thích ngược file Save**: Tải file save cũ (chưa có `hqFloors`, `properties`, `weather`, `activeEvent`) luôn tự điền giá trị mặc định hợp lệ, không crash.
11. **Bảo mật & CSP tĩnh**: Giữ nguyên CSP `default-src 'self'`, không phụ thuộc CDN ngoài khi chạy game, mọi asset/module đều phục vụ từ `dist/`.
12. **Tách biệt dự án & không deploy tự ý**: Mọi thay đổi nằm gọn trong `d:\Desktop\videcode-chua-cau-nguyen`, nhánh `main`; chỉ deploy `gh-pages` khi có xác nhận rõ ràng.
