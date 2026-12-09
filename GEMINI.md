# GEMINI.md — Quy Chuẩn Thiết Kế UX/UI Cho TravelDogs (Pixel Art Lakeside Camping)

> **BẮT BUỘC TUÂN THỦ:** Mọi phiên làm việc và thay đổi giao diện trong **TravelDogs** phải tuân thủ quy chuẩn **Pixel Art Cắm Trại Bên Hồ (Lakeside Camping — lấy cảm hứng từ *Stardew Valley* & *A Short Hike*)** với **màu phẳng sắc nét**, **viền & bóng pixel cứng (hard pixel shadow)**, bộ icon pixel đổi màu được (**`pixelarticons`**), và luôn giữ nguyên **logo 4 chú chó cắm trại pixel** ([traveldogs_logo.png](./public/traveldogs_logo.png) / [icon-mark.png](./public/icons/icon-mark.png) / [icon-192.png](./public/icons/icon-192.png)).

---

## 1. Quy Tắc Bất Di Bất Dịch

1. **TUYỆT ĐỐI KHÔNG DÙNG GRADIENT MỊN HAY BÓNG MỜ LOANG LỔ:** Cấm `linear-gradient`, `radial-gradient`, `bg-gradient-to-*`, `blur-2xl` / `blur-3xl`. Mọi cảnh pixel dùng các dải màu phẳng tách bước (`shape-rendering="crispEdges"`), mọi thẻ/nút dùng viền `2px` (`#241D18`) và bóng đổ pixel cứng (`2px 2px 0` – `4px 4px 0`).
2. **NAV BAR RỪNG THÔNG VEN HỒ:**
   - Top Header (Trang chủ, Workspace, Admin) và Floating Bottom Dock (Mobile) dùng nền **Rừng Thông Ven Hồ (`#233D32`)**, viền đáy `3px` thông đậm (`#162920`), chữ trắng kem (`#F6F1E3`), tab đang chọn nổi màu **Giấy Nhật Ký (`#F3EDE0`)** trên Desktop hoặc **Vàng Đèn Lồng (`#F2C068`)** trên Mobile, nút `+` nổi màu **Lửa Trại (`#B94E2A`)**.
3. **ICON PIXEL ĐỔI MÀU ĐƯỢC (`pixelarticons`) — CẤM OS EMOJI LÀM ICON UI:**
   - Mọi icon danh mục, biểu tượng chuyến đi, tab điều hướng và hành động dùng **`pixelarticons/react`** (qua `src/components/ui/app-icons.tsx`, lưới 24×24, kế thừa `currentColor`).
   - Hình nền động & banner cắm trại bên hồ dùng **GIF Pixel Art động nguyên bản** tại `public/assets/pixel/animated_bg/` qua `src/components/pixel/lakeside-camp-scene.tsx` (`<LakesideCampBanner />`, `<TripPixelThumbnail />`, và `<PixelCampBackdrop />` làm nền toàn trang mờ nhẹ `blur-[3px]` + lớp phủ giấy ấm `bg-[#f3ede0]/48` tự đồng bộ theo 8 bối cảnh người dùng chọn). Không ghép các sprite nhỏ li ti lên trên trừ khi người dùng yêu cầu.
4. **LUÔN GIỮ LOGO 4 CHÚ CHÓ CẮM TRẠI PIXEL:** Hiển thị ảnh logo trích từ `public/traveldogs_logo.png` (`/icons/icon-mark.png` cho Nav Bar/Login cạnh tiêu đề và `/icons/icon-192.png` cho trang Mời thành viên & PWA) trong khung viền pixel sắc nét.
5. **Typography Song Hành (Pixel + Đọc Dễ):**
   - Tiêu đề lớn, tên brand, tiêu đề thẻ dùng font pixel hỗ trợ đầy đủ dấu tiếng Việt **`VT323`** (`.font-pixel`, bundle nội bộ `@fontsource/vt323`, không cần mạng).
   - Nội dung lịch trình, form input, tiền tệ VNĐ giữ Sans-serif sạch (`Inter / system-ui`) + `tabular-nums` để dễ đọc trên cả Mobile & Desktop.

---

## 2. Bảng Token Màu Cắm Trại Bên Hồ (Lakeside Camping Pixel)

| Vai trò | Token / Mã Hex | Mục đích & Tương phản WCAG 2.2 |
|---|---|---|
| **Nav Bar & Bottom Dock** | `#233D32` (viền `#162920`) | Rừng Thông Ven Hồ — chữ `#F6F1E3` (`10.4:1`), active `#F2C068` (`7.0:1`), chữ phụ `#B7CFC2` (`7.1:1`). |
| **Canvas nền trang (60%)** | `bg-bamboo-50` (`#F3EDE0`) | Giấy nhật ký cắm trại ấm dịu mắt (`14.2:1` với chữ chính). |
| **Thẻ & Hộp thoại** | `#FFFDF7` | Giấy sáng phẳng viền `2px solid #241D18`, bóng pixel `3px 3px 0 #241D18`. |
| **Bề mặt phụ / Viền** | `bg-bamboo-100` (`#E7DECB`) / `border-bamboo-200` (`#CFC2A8`) | Chip trung tính, ô phụ, đường kẻ phân cách. |
| **Chữ chính / Phụ** | `text-bamboo-950` (`#241D18`) / `text-bamboo-600` (`#554B41`) | Đen gỗ Espresso sắc nét (`16.3:1`) và xám nâu ấm (`6.7:1`). |
| **Chủ đạo Gỗ Ấm (Timber)** | `bg-bamboo-800` (`#6B442A`, hover `#52321D`) | Nút chính & điểm nhấn gỗ (`8.45:1` với chữ trắng). |
| **Lửa Trại (Campfire CTA)** | `#B94E2A` (hover `#9E3F20`) | Nút `+` FAB, nút Tạo mới trên Nav Bar, chấm Live nổi bật. |
| **Mặt Hồ (Lake Blue)** | `#2F5D73` / nền nhạt `#E5F0F4` | Nhãn phụ, Di chuyển, Buổi tối, Bản đồ (`7.16:1`). |
| **Rêu Thông (Pine Moss)** | `#2E5B45` / nền nhạt `#E7F1EA` | Hoàn thành, Dương tiền, Trạng thái Live (`7.78:1`). |

---

## 3. Quy Chuẩn Kỹ Thuật & Nghiệm Thu

- **Tiền tệ VNĐ:** Luôn phân tách hàng ngàn bằng dấu phẩy (`1,000đ`, `5,000,000đ`) trên cả hiển thị lẫn `<VndInput />`, luôn dùng `tabular-nums`.
- **Mobile & Desktop:** Vùng chạm `>= 44×44px`, input `>= 16px`; Mobile dùng Bottom Sheet + Deep Pine Floating Dock; Desktop dùng Top Pine Nav Bar + Split-View Lịch trình & Google Maps trực tiếp (không bật popup che bản đồ khi chọn gợi ý tìm kiếm; chỉ đường trực tiếp trong trang).
- **Nghiệm thu:** Luôn chạy `npm run typecheck`, `npm run lint`, và `npm test` không lỗi hay cảnh báo (không chạy `npm run build` khi người dùng đang mở `npm run dev`).
