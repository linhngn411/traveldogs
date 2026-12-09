"use client";

import type { ReactNode } from "react";
import { Toaster, toast } from "sonner";
import {
  InfoBox,
  Sparkles,
  Trophy,
  WarningDiamond,
} from "pixelarticons/react";

export type AchievementVariant = "advancement" | "challenge" | "goal";

export interface AchievementToastOptions {
  /** Dòng tiêu đề vàng phía trên kiểu Minecraft (VD: "Đã đạt thành tựu!") */
  heading?: string;
  /** Nội dung chính màu trắng phía dưới */
  title: string;
  /** Dòng mô tả nhỏ phụ (tùy chọn) */
  subtitle?: string;
  /** Ảnh thumbnail pixel art hiển thị trong ô vật phẩm bên trái */
  thumbnailSrc?: string;
  /** Icon tùy chọn nếu không dùng thumbnail */
  icon?: ReactNode;
  /** Kiểu khung: advancement (vàng), challenge (tím/vàng rực), goal (ngọc lục bảo) */
  variant?: AchievementVariant;
  /** Thời gian hiển thị (ms), mặc định 4200ms */
  duration?: number;
}

const VARIANT_STYLES: Record<
  AchievementVariant,
  {
    headingColor: string;
    slotBorder: string;
    barColor: string;
    defaultHeading: string;
  }
> = {
  advancement: {
    headingColor: "text-[#FFFF55]",
    slotBorder: "border-[#D9A760]",
    barColor: "bg-[#F2C068]",
    defaultHeading: "Đã đạt thành tựu!",
  },
  challenge: {
    headingColor: "text-[#FF85FF]",
    slotBorder: "border-[#C084FC]",
    barColor: "bg-[#D8B4FE]",
    defaultHeading: "Hoàn thành thử thách!",
  },
  goal: {
    headingColor: "text-[#7CE89E]",
    slotBorder: "border-[#5AB87A]",
    barColor: "bg-[#5AB87A]",
    defaultHeading: "Đạt mục tiêu mới!",
  },
};

/**
 * Hiển thị thông báo kiểu Minecraft Advancement / Achievement trượt từ góc phải trên.
 */
export function showAchievementToast({
  heading,
  title,
  subtitle,
  thumbnailSrc,
  icon,
  variant = "advancement",
  duration = 4200,
}: AchievementToastOptions) {
  const palette = VARIANT_STYLES[variant];
  const headerText = heading ?? palette.defaultHeading;

  return toast.custom(
    (toastId) => (
      <button
        type="button"
        onClick={() => toast.dismiss(toastId)}
        className="mc-achievement-toast group relative flex w-[328px] max-w-[calc(100vw-24px)] items-center gap-3 overflow-hidden bg-[#212623] px-3 py-2.5 text-left border-2 border-[#0b0e0c] shadow-[inset_2px_2px_0_#4d5c54,inset_-2px_-2px_0_#111613,4px_4px_0_#0b0e0c] cursor-pointer select-none"
        aria-live="polite"
      >
        {/* 4 chấm đinh tán pixel ở góc khung gỗ/đá Minecraft */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[3px] left-[3px] h-[3px] w-[3px] bg-[#6d8075]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[3px] right-[3px] h-[3px] w-[3px] bg-[#6d8075]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[3px] left-[3px] h-[3px] w-[3px] bg-[#141a17]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[3px] right-[3px] h-[3px] w-[3px] bg-[#141a17]"
        />

        {/* Ô vật phẩm / khung huy hiệu bên trái kiểu Minecraft */}
        <div
          className={`mc-achievement-icon relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden bg-[#141816] border-2 ${palette.slotBorder} shadow-[inset_2px_2px_0_#090b0a,2px_2px_0_#0b0e0c]`}
        >
          {thumbnailSrc ? (
            <img
              src={thumbnailSrc}
              alt=""
              className="h-full w-full object-cover pixelated"
            />
          ) : (
            icon ?? (
              <Trophy
                className={`h-6 w-6 ${palette.headingColor} drop-shadow-[2px_2px_0_#0b0e0c]`}
              />
            )
          )}
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center bg-[#212623] border border-[#0b0e0c]"
          >
            <Sparkles className={`h-2.5 w-2.5 ${palette.headingColor}`} />
          </span>
        </div>

        {/* Nội dung 2 dòng chuẩn Minecraft Advancement */}
        <div className="min-w-0 flex-1 pr-1">
          <p
            className={`font-pixel text-[21px] leading-[0.95] tracking-wide ${palette.headingColor} [text-shadow:2px_2px_0_#0b0e0c]`}
          >
            {headerText}
          </p>
          <p className="mt-0.5 truncate text-[13px] font-semibold leading-snug text-[#F6F1E3] [text-shadow:1px_1px_0_#0b0e0c]">
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-[11px] font-medium text-[#b7cfc2]">
              {subtitle}
            </p>
          )}
        </div>

        {/* Thanh thời gian pixel phẳng chạy ở đáy khung */}
        <span
          aria-hidden="true"
          className={`mc-achievement-progress pointer-events-none absolute bottom-0 left-0 h-[3px] ${palette.barColor}`}
          style={{ animationDuration: `${duration}ms` }}
        />
      </button>
    ),
    {
      duration,
      className: "!bg-transparent !border-0 !p-0 !shadow-none",
    }
  );
}

/**
 * Toaster toàn cục phong cách Minecraft Advancement cho mọi toast (success, error, info, custom).
 */
export function MinecraftToaster() {
  return (
    <Toaster
      position="top-right"
      offset={{ top: 16, right: 16 }}
      mobileOffset={{ top: 12, left: 12, right: 12 }}
      gap={10}
      duration={3800}
      icons={{
        success: (
          <span className="flex h-9 w-9 items-center justify-center bg-[#141816] border-2 border-[#D9A760] shadow-[inset_2px_2px_0_#090b0a]">
            <Trophy className="h-5 w-5 text-[#FFFF55]" />
          </span>
        ),
        error: (
          <span className="flex h-9 w-9 items-center justify-center bg-[#141816] border-2 border-[#B94E2A] shadow-[inset_2px_2px_0_#090b0a]">
            <WarningDiamond className="h-5 w-5 text-[#FF7B6B]" />
          </span>
        ),
        info: (
          <span className="flex h-9 w-9 items-center justify-center bg-[#141816] border-2 border-[#2F5D73] shadow-[inset_2px_2px_0_#090b0a]">
            <InfoBox className="h-5 w-5 text-[#7DD3FC]" />
          </span>
        ),
        warning: (
          <span className="flex h-9 w-9 items-center justify-center bg-[#141816] border-2 border-[#D9A760] shadow-[inset_2px_2px_0_#090b0a]">
            <Sparkles className="h-5 w-5 text-[#F2C068]" />
          </span>
        ),
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "mc-sonner-toast",
          icon: "m-0 shrink-0 flex items-center justify-center",
          content: "min-w-0 flex-1 flex flex-col gap-0.5",
          title:
            "text-[13px] font-semibold leading-snug text-[#F6F1E3] [text-shadow:1px_1px_0_#0b0e0c]",
          description: "text-[11px] text-[#b7cfc2]",
          actionButton:
            "bg-[#6B442A] text-[#F6F1E3] border-2 border-[#0b0e0c] px-2 py-1 text-xs font-bold cursor-pointer",
          cancelButton:
            "bg-[#141816] text-[#b7cfc2] border-2 border-[#0b0e0c] px-2 py-1 text-xs font-bold cursor-pointer",
        },
      }}
    />
  );
}
