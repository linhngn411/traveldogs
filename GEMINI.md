# GEMINI.md — Kiến Trúc & Quy Chuẩn Thiết Kế TravelDogs (16-Bit Pixel Art — Chuyến Đi Của Chó)

> **BẮT BUỘC TUÂN THỦ:** Mọi phiên làm việc và thay đổi giao diện/tính năng trong **TravelDogs** phải tuân thủ quy chuẩn **Game Pixel 16-bit (*Stardew Valley* × *A Short Hike* × *Minecraft GUI*)**: góc vuông sắc nét `0px`, màu phẳng tuyệt đối, khung viền vát nổi 3D (`2px–3px` `#241D18`) & bóng pixel cứng, bộ icon pixel **`pixelarticons/react`**, thông báo kiểu **Minecraft Advancement**, và luôn giữ nguyên **logo 4 chú chó pixel** ([traveldogs_logo.png](./public/traveldogs_logo.png) / [icon-mark.png](./public/icons/icon-mark.png) / [icon-192.png](./public/icons/icon-192.png)).

---

## 1. Cấu Trúc Dự Án & Công Nghệ

- **Stack:** Next.js 15 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, SQLite cục bộ (`node:sqlite`, không cần dịch vụ ngoài), SSE Realtime (`src/lib/realtime.ts`), PWA (`public/manifest.json`, `public/sw.js`).
- **Dữ liệu cục bộ:** `.local-data/traveldogs.sqlite` (DB SQLite chế độ WAL) + `.local-data/uploads/` (ảnh hóa đơn WebP nén bảo mật theo từng Dự án).

```text
traveldogs/
├── GEMINI.md                              # Tài liệu quy chuẩn bắt buộc này
├── next.config.ts                         # optimizePackageImports: ["pixelarticons/react", "lucide-react"]
├── public/
│   ├── traveldogs_logo.png                # Logo gốc 4 chú chó pixel
│   ├── icons/                             # icon-mark.png, icon-192.png, icon-512.png, maskable, favicon
│   └── assets/pixel/
│       ├── CREDITS.md                     # Nguồn & bản quyền toàn bộ pixel art đã tải
│       ├── animated_bg/                   # 9 GIF tối giản động + detailed/ (7 GIF chi tiết động)
│       └── curated/                       # 3 cảnh cổ điển OpenGameArt (scene-*.png) + sprite lưu trữ
├── src/
│   ├── app/
│   │   ├── globals.css                    # Token màu, --radius-*: 0px, .pixel-panel*, RPG inputs, MC Toast CSS
│   │   ├── layout.tsx                     # Root layout: <PixelCampBackdrop /> + <PwaProvider /> + <MinecraftToaster />
│   │   ├── page.tsx                       # Trang chủ (tải danh sách Dự án + thành viên từng Dự án)
│   │   ├── login/page.tsx                 # Trang đăng nhập + banner pixel động
│   │   ├── admin/page.tsx                 # Quản trị tài khoản & phân quyền theo từng Dự án
│   │   ├── invite/[token]/page.tsx        # Tham gia Dự án qua link mời / QR
│   │   ├── offline/page.tsx               # Chế độ ngoại tuyến đọc snapshot localStorage
│   │   ├── trips/[tripId]/page.tsx        # Workspace từng Dự án
│   │   └── api/
│   │       ├── auth/                      # login, logout, password
│   │       ├── admin/users/               # CRUD tài khoản & phân quyền Dự án
│   │       ├── invites/join/              # Chấp nhận lời mời
│   │       ├── places/
│   │       │   ├── search/route.ts        # Tìm kiếm (Google Places nếu có key -> DB nội bộ -> Photon/Nominatim)
│   │       │   ├── reverse/route.ts       # Nhận diện tên & địa chỉ khi chấm điểm trực tiếp trên bản đồ
│   │       │   ├── resolve-url/route.ts   # Giải mã link Google Maps (?cid=..., maps.app.goo.gl, /maps/place)
│   │       │   └── route/route.ts         # Tính khoảng cách từng chặng (OSRM + Haversine) & tối ưu lộ trình
│   │       └── trips/
│   │           ├── route.ts               # GET/POST Dự án (có cột thumbnail)
│   │           └── [tripId]/              # route, days, items, places, expenses, attachments, members, invites, events (SSE)
│   ├── components/
│   │   ├── ui/
│   │   │   ├── button.tsx                 # Nút bấm 3D pixel vát nổi (primary, secondary, outline, campfire, danger, ghost)
│   │   │   ├── badge.tsx                  # Nhãn pixel vuông viền 2px
│   │   │   ├── bottom-sheet.tsx           # Hộp thoại RPG pixel (Mobile Drawer / Desktop Centered Modal, đinh tán vàng)
│   │   │   ├── minecraft-toaster.tsx      # <MinecraftToaster /> & showAchievementToast() trượt góc phải trên
│   │   │   ├── vnd-input.tsx              # Ô nhập tiền VNĐ tách dấu phẩy hàng ngàn (tabular-nums)
│   │   │   └── app-icons.tsx              # Mapping icon pixelarticons/react theo danh mục & chuyến đi
│   │   ├── pixel/
│   │   │   └── lakeside-camp-scene.tsx    # 19 cảnh Pixel Art, <LakesideCampBanner />, <TripPixelThumbnail />, <PixelCampBackdrop />, <TripThumbnailPicker />
│   │   ├── trip/
│   │   │   ├── trips-home-client.tsx      # Trang chủ: thẻ Dự án hiển thị danh sách thành viên + tạo Dự án
│   │   │   ├── trip-workspace.tsx         # Khung Workspace: Top Pine Nav, Split-View Desktop, Bottom Dock Mobile, đồng bộ nền Dự án
│   │   │   ├── itinerary-tab.tsx          # Lịch trình: Timeline theo ngày <-> Tổng, sắp xếp/sửa/xóa ngày, nút Lộ trình, kéo thả hoạt động
│   │   │   ├── map-places-tab.tsx         # Bản đồ & Kho địa điểm: Google Maps mặc định + Chọn trên Map + Chuỗi đường + sửa địa điểm
│   │   │   ├── google-maps-embed.tsx      # Google Maps nhúng (xem điểm, chỉ đường 2 điểm, chuỗi chỉ đường phân theo ngày)
│   │   │   ├── interactive-pin-map.tsx    # Bản đồ Leaflet tương tác chạm-để-ghim tọa độ (dynamic ssr: false)
│   │   │   ├── expenses-tab.tsx           # Quỹ chi tiêu (HP/Gold Bar), hóa đơn Private Storage & chia tiền tối giản
│   │   │   └── members-tab.tsx            # Thành viên, QR mời & mục "Cài đặt Dự án" (chọn 19 Thumbnail/nền + Icon + Tên + Ngân sách)
│   │   └── admin/admin-users-client.tsx   # UI Quản trị phân quyền
│   ├── lib/
│   │   ├── db.ts                          # SQLite singleton + SCHEMA_VERSION auto-migration + toPlain()
│   │   ├── auth.ts                        # Session cookie HMAC, requireTripRole, loadTripWorkspaceData
│   │   ├── google-maps-url.ts             # Parse coords/CID, build embed URL (đơn điểm, 2 điểm, chuỗi nhiều điểm +to:)
│   │   ├── route-optimizer.ts             # Thuật toán tối ưu chuỗi đường ngắn nhất (exact <= 9 điểm, NN + 2-opt > 9 điểm)
│   │   ├── settlement.ts                  # Thuật toán chia tiền tối giản số lần chuyển khoản
│   │   ├── validators.ts                  # Zod schemas
│   │   ├── utils.ts                       # formatVnd, formatShortVnd, parseVndInput, CATEGORY_META
│   │   ├── realtime.ts, storage.ts, crypto.ts, rate-limit.ts
│   └── types/database.ts                  # Toàn bộ TypeScript types
└── tests/                                 # Unit tests chạy bằng `node --experimental-strip-types --test`
```

---

## 2. Quy Tắc Giao Diện Game Pixel 16-Bit (Bất Di Bất Dịch)

1. **TUYỆT ĐỐI KHÔNG DÙNG GRADIENT MỊN, BÓNG MỜ LOANG LỔ HAY BO TRÒN MỀM SAAS:**
   - Cấm `linear-gradient`, `radial-gradient`, `bg-gradient-to-*`, `blur-2xl` / `blur-3xl`.
   - Trong [globals.css](./src/app/globals.css), toàn bộ `--radius-xs` đến `--radius-4xl` được khóa cứng về **`0px`**. Mọi thẻ, nút, hộp thoại, ô nhập liệu đều dùng góc vuông sắc nét, viền `2px–3px solid #241D18`, viền vát nổi/lõm phẳng (`.pixel-panel`, `.pixel-panel-sm`, `.pixel-panel-warm`, `.pixel-panel-pine`, `.pixel-slot`) và bóng pixel cứng (`2px–6px`).
   - Toàn bộ `input`, `select`, `textarea` tự đồng bộ kiểu hốc vật phẩm RPG (trừ input nội tuyến gắn class `.pixel-input-bare`).
2. **NAV BAR & BOTTOM DOCK RỪNG THÔNG VEN HỒ:**
   - Top Header & Mobile Floating Bottom Dock dùng nền **Rừng Thông (`#233D32`)**, viền `#162920`, chữ trắng kem (`#F6F1E3`), active nổi **Giấy Nhật Ký (`#F3EDE0`)** trên Desktop hoặc **Vàng Đèn Lồng (`#F2C068`)** trên Mobile, nút CTA chính màu **Đỏ Cam (`#B94E2A`)**.
3. **ICON PIXEL (`pixelarticons/react`) — CẤM OS EMOJI LÀM ICON UI:**
   - Ưu tiên dùng `pixelarticons/react` (kế thừa `currentColor`, lưới 24×24, khai báo trong `next.config.ts` `optimizePackageImports`).
   - **KHÔNG tự ghép các sprite nhỏ li ti** (chim, bướm, đồng xu, nhân vật nhỏ...) đè lên giao diện trừ khi người dùng yêu cầu lại.
4. **HÌNH NỀN ĐỘNG & 19 THUMBNAIL PIXEL ART:**
   - Quản lý tập trung tại [lakeside-camp-scene.tsx](./src/components/pixel/lakeside-camp-scene.tsx): **9 Tối giản động** + **7 Chi tiết động** + **3 Pixel cổ điển** = **19 cảnh**.
   - `<PixelCampBackdrop />` hiển thị ảnh động mờ nhẹ (`blur-[3px]`) + lớp phủ giấy ấm. Khi mở bất kỳ Dự án nào (`/trips/[tripId]`), tự động đồng bộ nền toàn trang theo đúng **Thumbnail của Dự án đó** (`setProjectBackdropScene`), và trả về nền mặc định khi quay lại Trang chủ.
5. **TOAST PHONG CÁCH MINECRAFT ADVANCEMENT:**
   - Dùng `<MinecraftToaster />` và `showAchievementToast()` tại [minecraft-toaster.tsx](./src/components/ui/minecraft-toaster.tsx): khung đá/thông tối vát 3 lớp trượt từ góc phải trên, tiêu đề pixel vàng `#FFFF55` (`Đã đạt thành tựu!`), thanh thời gian phẳng ở đáy, hỗ trợ hiển thị ảnh Thumbnail thật trong ô vật phẩm bên trái.
6. **TYPOGRAPHY & TIỀN TỆ:**
   - Tiêu đề, số liệu lớn, tên Dự án dùng font pixel tiếng Việt nội bộ **`VT323`** (`.font-pixel`, `@fontsource/vt323`). Nội dung chi tiết, input, bảng biểu giữ Sans-serif sạch + `tabular-nums`.
   - Tiền VNĐ luôn phân tách hàng ngàn bằng dấu phẩy (`1,000đ`, `5,000,000đ`) trên cả hiển thị lẫn `<VndInput />`.

---

## 3. Bảng Token Màu Nhật Ký Pixel

| Vai trò | Token / Mã Hex | Mục đích & Tương phản |
|---|---|---|
| **Nav Bar & Bottom Dock** | `#233D32` (viền `#162920`, vát sáng `#3A6150`) | Rừng Thông Ven Hồ — chữ `#F6F1E3`, active `#F2C068`, chữ phụ `#B7CFC2`. |
| **Canvas nền trang** | `bg-bamboo-50` (`#F3EDE0`) | Giấy nhật ký ấm dịu mắt. |
| **Thẻ & Hộp thoại** | `#FFFDF7` (`.pixel-panel`) | Giấy sáng phẳng viền `2px–3px solid #241D18`, bóng pixel `3px–6px`. |
| **Bề mặt phụ / Hốc slot** | `#E7DECB` / `#EFE7D6` (`.pixel-slot`) | Ô thống kê, ô thành viên, chip trung tính, rãnh thanh tiến độ. |
| **Chữ chính / Phụ** | `#241D18` / `#554B41` | Đen gỗ Espresso sắc nét & xám nâu ấm. |
| **Gỗ Ấm (Primary CTA)** | `#6B442A` (vát `#916140` / `#472B19`) | Nút chính, tab ngày đang chọn. |
| **Đỏ Cam (Campfire CTA)** | `#B94E2A` (vát `#DD724D` / `#7D3117`) | Nút `+`, `Thêm hoạt động`, `Chuỗi đường`, `Tối ưu đường ngắn nhất`. |
| **Mặt Hồ (Lake Blue)** | `#2F5D73` / nền nhạt `#E5F0F4` | Nhãn địa điểm, Di chuyển, Bản đồ. |
| **Rêu Thông (Pine Moss)** | `#2E5B45` / nền nhạt `#E7F1EA` | Hoàn thành, Thanh ngân sách HP/Gold bar, Live status, Dương tiền. |

---

## 4. Quy Chuẩn Hành Vi Sản Phẩm (UX Đã Thống Nhất Với Người Dùng)

- **Trang chủ (Danh sách Dự án):**
  - Tên Dự án **tự động xuống dòng đầy đủ**, KHÔNG dùng `truncate` cắt `...`.
  - KHÔNG hiện nút Cài đặt trên thẻ Dự án hay trên Top Nav Workspace — toàn bộ cài đặt Dự án (chọn 19 Thumbnail/nền kèm xem trước trực tiếp, Biểu tượng, Tên, Ngân sách) nằm gọn trong tab **`Nhóm & Mời → Cài đặt Dự án`**.
  - KHÔNG hiện nhãn `Chủ dự án` trên góc ảnh thumbnail và KHÔNG hiện dòng mô tả mặc định; thay bằng **danh sách thành viên tham gia** dạng thẻ pixel.
- **Lịch trình (`ItineraryTab`):**
  - Thanh ngày dính trên cùng gồm: nút ghim **`Tổng`** (chuyển đổi mượt giữa **Timeline theo ngày ↔ Timeline tổng liền mạch**), các tab ngày, **`+ Thêm ngày`** (hỗ trợ chèn **Đầu lịch trình — VD: Ngày 0** hoặc **Cuối lịch trình**), **`Sắp xếp`** (kéo thả, `↑`/`↓`, sắp tự động theo ngày dương lịch, sửa tên/ngày, xóa ngày), và **`Lộ trình (N)`** khi ngày có `>= 2` điểm. KHÔNG gắn thêm banner ngày thừa dưới thanh ngày.
  - **Bấm vào thẻ hoạt động → nhảy thẳng tới vị trí đó trên Bản đồ** (không bật popup che bản đồ). Chỉnh sửa/xem chi tiết hoạt động dùng **nút bút chì riêng** ở góc trên phải thẻ.
- **Bản đồ & Chỉ đường (`MapPlacesTab`, `GoogleMapsEmbed`, `InteractivePinMap`):**
  - **Google Maps nhúng** là bản đồ mặc định; có nút **`Chọn trên Map`** để chuyển sang bản đồ Leaflet chạm chọn tọa độ tự do (`/api/places/reverse`).
  - Hỗ trợ **dán trực tiếp mọi link Google Maps** (`google.com/maps?cid=...`, `maps.app.goo.gl/...`, `/maps/place/...`) vào ô tìm kiếm hoặc form `+ Lưu` → giải mã qua `/api/places/resolve-url` (ưu tiên endpoint `output=embed` cho CID để **không bao giờ lấy nhầm tọa độ IP**), cho phép **sửa tên địa điểm trực tiếp ngay trên thanh nổi** trước khi bấm **`Thêm hoạt động`** hoặc **`Lưu`**, và cho phép sửa tên/địa chỉ/tọa độ địa điểm đã lưu.
  - Nút **`Chỉ đường`** tự động dẫn đường **từ địa điểm của hoạt động liền trước trong lịch trình → địa điểm vừa bấm** (không tự ghi đè bằng GPS ở nhà; người dùng vẫn chọn được GPS trong ô `Từ:`).
  - **`Chuỗi đường` / `Lộ trình`** phân tách **theo từng ngày** (có thanh chọn `Ngày 0`, `Ngày 1`... + `Tự chọn`), hiển thị toàn tuyến `A → B → C → D` trực tiếp trên Google Maps (`+to:`), kèm nút **`Tối ưu đường ngắn nhất`** và **`Áp dụng vào lịch ngày`**.

---

## 5. Quy Chuẩn Kỹ Thuật & Nghiệm Thu

- **SQLite (`src/lib/db.ts`):** Mọi row trả về từ `node:sqlite` PHẢI đi qua `toPlain()` trước khi truyền sang Client Component / JSON API. Khi thêm cột/bảng mới, tăng `SCHEMA_VERSION` trong `src/lib/db.ts` để server `npm run dev` đang chạy tự migrate không cần restart.
- **Mobile & Desktop:** Vùng chạm `>= 44×44px`, input `>= 16px` chống iOS Safari tự zoom.
- **Nghiệm thu bắt buộc sau mỗi thay đổi:**
  - Chạy `npm run typecheck`, `npm run lint` (0 lỗi, 0 cảnh báo) và `npm test` (tất cả unit test pass).
  - **TUYỆT ĐỐI KHÔNG chạy `npm run build`** khi người dùng đang mở `npm run dev` (tránh làm hỏng thư mục `.next/` của dev server).

---

## 6. Quy Ước Xưng Hô & Thuật Ngữ Giao Diện (Bắt Buộc)

- Trên **toàn bộ giao diện** (nhãn, badge, thông báo, toast, mô tả, văn bản copy thông tin tài khoản):
  - Tài khoản quản trị (`system_role = "admin"`) gọi là **`Normal Dog`** — KHÔNG hiển thị "Admin" / "Quản trị viên".
  - Tài khoản thường (`system_role = "user"`) gọi là **`Not A Dog`** — KHÔNG hiển thị "User" / "Tài khoản thường" / "Thành viên / Cộng tác" khi nói về vai trò hệ thống.
  - Gọi nhóm chuyến đi là **`Dự án`** (VD: `Dự án mới`, `Cài đặt Dự án`, `Chủ dự án`, `Tất cả chuyến đi của chó`) — KHÔNG hiển thị chữ "Project" trên giao diện người dùng.
  - KHÔNG dùng chữ **"cắm trại"**, **"trại"**, **"dựng trại"**, **"vào trại"**, **"lửa trại"**, hay badge **`CAMP`** trên giao diện người dùng; chủ đề là **tất cả chuyến đi của chó**.
- Chỉ đổi **chữ hiển thị**. Giữ nguyên giá trị kỹ thuật `"admin"` / `"user"` trong DB, API, type, route `/admin` và biến môi trường.
- Mọi tính năng/văn bản mới có nhắc đến vai trò hoặc chuyến đi phải tuân thủ đúng quy ước trên.
