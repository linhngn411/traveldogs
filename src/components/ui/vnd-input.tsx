"use client";

import * as React from "react";
import { cn, formatNumberWithCommas, parseVndInput } from "@/lib/utils";

interface VndInputProps {
  value: number;
  onValueChange: (value: number) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
}

/**
 * Ô nhập tiền VNĐ tự động phân tách hàng ngàn bằng dấu phẩy (VD: 1,000 · 5,000,000)
 * Dùng inputMode="numeric" để điện thoại mở bàn phím số và tabular-nums cho số thẳng hàng.
 */
export function VndInput({
  value,
  onValueChange,
  placeholder = "0",
  disabled = false,
  required = false,
  id,
  className,
}: VndInputProps) {
  const displayValue =
    Number.isFinite(value) && value > 0 ? formatNumberWithCommas(value) : "";

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const numeric = parseVndInput(e.target.value);
    onValueChange(numeric);
  }

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        required={required}
        placeholder={placeholder}
        value={displayValue}
        onChange={handleChange}
        className={cn(
          "w-full rounded-xl border border-bamboo-200 bg-white pl-4 pr-10 py-3 tabular-nums text-bamboo-950 placeholder:text-bamboo-500 outline-none transition focus:border-bamboo-800 focus:ring-2 focus:ring-bamboo-800/15 disabled:bg-bamboo-100/60",
          className
        )}
      />
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-bamboo-500">
        đ
      </span>
    </div>
  );
}
