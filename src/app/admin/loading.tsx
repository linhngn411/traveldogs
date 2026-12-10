import { PixelCampLoadingScreen } from "@/components/ui/pixel-loading-screen";

export default function AdminLoading() {
  return (
    <PixelCampLoadingScreen
      variant="admin"
      title="Đang mở bảng quản trị..."
      subtitle="Đang tải danh sách tài khoản & phân quyền Project"
    />
  );
}
