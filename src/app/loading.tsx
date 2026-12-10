import { PixelCampLoadingScreen } from "@/components/ui/pixel-loading-screen";

export default function RootLoading() {
  return (
    <PixelCampLoadingScreen
      variant="home"
      title="Đang dựng trại TravelDogs..."
      subtitle="Đang tải danh sách chuyến đi & nhóm của bạn"
    />
  );
}
