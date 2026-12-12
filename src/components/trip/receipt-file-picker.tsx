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
      {options.map(({ label, capture, icon: Icon }) => (
        <label
          key={label}
          className={cn(
            "pixel-panel-warm flex min-h-[44px] items-center justify-center gap-1.5 border-dashed px-1.5 text-center text-xs font-bold text-bamboo-950 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bamboo-600",
            capture && "hidden [@media(any-pointer:coarse)]:flex",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-[#fffdf7]"
          )}
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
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
      ))}
    </div>
  );
}
