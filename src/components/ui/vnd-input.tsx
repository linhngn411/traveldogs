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
 * Ô nhập tiền VNĐ chuẩn pixel-slot tự động phân tách hàng ngàn bằng dấu phẩy (VD: 1,000 · 5,000,000)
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
          "w-full rounded-none border-2 border-[#241d18] bg-[#fffdf7] pl-3.5 pr-11 py-3 tabular-nums font-bold text-bamboo-950 placeholder:text-bamboo-500 shadow-[inset_2px_2px_0_#e4dac6] outline-none transition focus:border-[#b94e2a] disabled:bg-bamboo-100/60",
          className
        )}
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border border-[#241d18] bg-[#e7decb] px-1.5 py-0.5 font-pixel text-base leading-none text-bamboo-950">
        đ
      </span>
    </div>
  );
}
