import { PixelCampLoadingScreen } from "@/components/ui/pixel-loading-screen";

export default function TripWorkspaceLoading() {
  return (
    <PixelCampLoadingScreen
      variant="workspace"
      title="Đang mở lịch trình chuyến đi..."
      subtitle="Đang tải lịch trình, bản đồ địa điểm & quỹ chi tiêu"
    />
  );
}
