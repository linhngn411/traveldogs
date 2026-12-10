# 🐶 TravelDogs 2.0 (Local-First · Mobile & Desktop)

Ứng dụng web du lịch nhóm **hoàn toàn độc lập**, không phụ thuộc Google/Gmail OAuth hay bất kỳ dịch vụ bên ngoài nào ở môi trường local.

---

## ✨ Điểm nổi bật

- **1 Admin duy nhất & Phân quyền theo từng Project du lịch:**
  - Loại bỏ hoàn toàn đăng nhập Google/Gmail — sử dụng tài khoản nội bộ (**Tên đăng nhập + Mật khẩu** băm `scrypt`, session HTTP-Only Cookie).
  - Admin quản lý toàn bộ tài khoản tại `/admin`: tạo tài khoản, reset mật khẩu, khóa/mở khóa, và **tích chọn chính xác từng Project du lịch** cùng vai trò (`Chủ Project / Cộng tác / Chỉ xem`).
  - Tài khoản thường **chỉ thấy và chỉ truy cập được đúng các Project được cấp phép**.
- **Môi trường Local hoàn chỉnh 100% không cần dịch vụ bên ngoài:**
  - **Database:** SQLite tích hợp sẵn của Node 22 (`node:sqlite`) lưu tại `.local-data/traveldogs.sqlite` (tự khởi tạo bảng, tài khoản `admin / admin123`, và 1 Project mẫu *🌿 Chó đi Đà Lạt*).
  - **Kho hóa đơn & hình ảnh riêng tư:** Lưu cục bộ tại `.local-data/uploads/`, chỉ stream qua endpoint có kiểm tra session + quyền Project (`/api/trips/[tripId]/attachments/[id]`).
  - **Realtime Collab nội bộ:** Server-Sent Events (`/api/trips/[tripId]/events`) đồng bộ tức thì giữa nhiều tab/thiết bị.
  - **Google Maps nhúng trực tiếp ngay trong app (không cần API Key):** Hiển thị bản đồ Google Maps thật (có Bản đồ đường phố / Vệ tinh, tìm kiếm trực tiếp mọi địa điểm trên Google Maps, lưu địa điểm vào Project, tự tách tọa độ khi dán link Google Maps; và tự nâng cấp lên Google Maps JS SDK đa-marker nếu bạn thêm API key).
- **Mobile-First PWA & Desktop Split-View:**
  - Điện thoại: Bottom Navigation Bar, Bottom Sheet kéo vuốt 1 tay, chụp & nén ảnh hóa đơn từ camera, cài PWA + xem lịch trình offline.
  - Desktop: Top Navigation Bar, **Split-View Lịch trình + Bản đồ song song**, Modal Dialog giữa màn hình, Dashboard Chi phí & Nhóm 2 cột.

---

## 🚀 Chạy Local ngay trong 2 lệnh (không cần cấu hình ngoài)

Yêu cầu **Node.js >= 22.5** (để dùng `node:sqlite` tích hợp sẵn).

```bash
npm install
npm run dev
```

Mở trình duyệt tại **`http://localhost:3000`**:
- **Tên đăng nhập Admin mặc định:** `admin`
- **Mật khẩu mặc định:** `admin123`
- Sau khi đăng nhập, bấm nút **Phân quyền** (`/admin`) để tạo tài khoản cho bạn bè và cấp quyền truy cập cho từng Project du lịch!

*(Muốn đổi tài khoản Admin khởi tạo trước khi chạy lần đầu, copy `.env.example` thành `.env.local` và sửa `ADMIN_USERNAME` / `ADMIN_PASSWORD` rồi xóa `.local-data/` nếu đã tạo trước đó).*

---

## 🧪 Kiểm thử & Build

```bash
npm run typecheck   # Kiểm tra TypeScript
npm run lint        # Kiểm tra ESLint
npm test            # Chạy unit tests (chia tiền + băm mật khẩu scrypt)
npm run build       # Build production Next.js
```
