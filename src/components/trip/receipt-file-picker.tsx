"use client";

import { Camera, ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const options = [
  { label: "Chọn ảnh", capture: undefined, icon: ImageIcon },
  { label: "Chụp ảnh", capture: "environment", icon: Camera },
] as const;

export function ReceiptFilePicker({
  disabled = false,
  onSelect,
}: {
  disabled?: boolean;
  onSelect: (file: File) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 [@media(any-pointer:coarse)]:grid-cols-2">
      {options.map(({ label, capture, icon: Icon }) => {
        const isCamera = Boolean(capture);
        return (
          <label
            key={label}
            className={cn(
              "flex min-h-[44px] items-center justify-center gap-1.5 border-2 border-[#241d18] px-2 text-center text-xs font-extrabold transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bamboo-600",
              isCamera
                ? "hidden [@media(any-pointer:coarse)]:flex bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117,2px_2px_0_#241d18]"
                : "bg-[#efe7d6] text-[#241d18] shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#d4c7ac,2px_2px_0_#241d18]",
              disabled
                ? "cursor-not-allowed opacity-60"
                : isCamera
                  ? "cursor-pointer hover:bg-[#9e3f20] active:translate-y-[1px]"
                  : "cursor-pointer hover:bg-[#e7decb] active:translate-y-[1px]"
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn("h-4 w-4 shrink-0", !isCamera && "text-[#2f5d73]")}
            />
            {label}
            <input
              type="file"
              accept="image/*"
              capture={capture}
              disabled={disabled}
              className="sr-only"
              onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                input.value = "";
                if (file) onSelect(file);
              }}
            />
          </label>
        );
      })}
    </div>
  );
}
