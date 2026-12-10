import { RUNNING_DOG_LOADER_GIF } from "@/components/ui/pixel-navigation-loader";

interface PixelCampLoadingScreenProps {
  title?: string;
  subtitle?: string;
  variant?: "home" | "workspace" | "admin";
}

export function PixelCampLoadingScreen({
  title = "Đang dựng trại TravelDogs...",
  subtitle = "Đang đồng bộ dữ liệu chuyến đi",
}: PixelCampLoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[100dvh] w-full items-center justify-center bg-transparent px-4 py-10"
    >
      <div className="w-full max-w-[310px] border-[3px] border-[#241d18] bg-[#fffdf7] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#dfd4be,6px_6px_0_#241d18]">
        {/* Thanh tiêu đề Rừng Thông */}
        <div className="flex items-center justify-between border-b-[3px] border-[#241d18] bg-[#233d32] px-4 py-2.5 shadow-[inset_2px_2px_0_#3a6150]">
          <span className="font-pixel text-xl leading-none text-[#f2c068] [text-shadow:2px_2px_0_#162920]">
            TRAVELDOGS
          </span>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 bg-[#f2c068] border border-[#162920] pixel-dot-1" />
            <span className="h-2.5 w-2.5 bg-[#dd724d] border border-[#162920] pixel-dot-2" />
            <span className="h-2.5 w-2.5 bg-[#7ea383] border border-[#162920] pixel-dot-3" />
          </div>
        </div>

        {/* Sân khấu GIF Pochita Chạy chính giữa màn hình */}
        <div className="flex flex-col items-center bg-[#f3ede0] pt-5 px-5">
          <img
            src={RUNNING_DOG_LOADER_GIF}
            alt="Pochita đang chạy tải trang"
            className="h-28 w-40 object-contain pixelated -mb-1"
          />
          <div className="w-full overflow-hidden border-t-[3px] border-b-[2px] border-[#241d18] bg-[#7ea383]">
            <div className="flex w-[calc(100%+32px)] h-2.5 pixel-trail-track">
              {Array.from({ length: 12 }).map((_, idx) => (
                <span key={idx} className="flex h-full w-8 shrink-0">
                  <span className="h-full w-2 bg-[#527a5b]" />
                  <span className="h-full w-2 bg-[#7ea383]" />
                  <span className="h-full w-1 bg-[#6b442a]" />
                  <span className="h-full w-3 bg-[#7ea383]" />
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Chữ trạng thái & Thanh tiến độ Pixel chạy từng nấc */}
        <div className="p-4 text-center space-y-2.5">
          <p className="font-pixel text-2xl leading-tight text-bamboo-950">
            {title}
          </p>
          <p className="text-xs font-medium text-bamboo-600">{subtitle}</p>
          <div className="relative h-3.5 w-full overflow-hidden border-2 border-[#241d18] bg-[#e7decb] shadow-[inset_2px_2px_0_#cfc2a8]">
            <div className="pixel-loader-slide h-full w-1/3 bg-[#b94e2a] border-r-[4px] border-[#f2c068]" />
          </div>
        </div>
      </div>
    </div>
  );
}
