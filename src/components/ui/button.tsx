"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "campfire";
  size?: "sm" | "md" | "lg" | "icon";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "border-2 border-[#241d18] bg-bamboo-800 text-[#fffdf7] shadow-[2px_2px_0_#241d18] hover:bg-bamboo-900 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  secondary:
    "border-2 border-[#241d18]/80 bg-[#fffdf7] text-bamboo-950 shadow-[2px_2px_0_#cfc2a8] hover:bg-bamboo-100 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  outline:
    "border-2 border-[#241d18] bg-transparent text-bamboo-950 hover:bg-bamboo-100 active:translate-y-[1px]",
  campfire:
    "border-2 border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  ghost:
    "bg-transparent text-bamboo-800 hover:bg-bamboo-100 active:scale-[0.98]",
  danger:
    "border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[2px_2px_0_#241d18] hover:bg-[#963c34] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-xs rounded-lg gap-1.5",
  md: "min-h-[44px] px-4 py-2.5 text-sm rounded-lg gap-2",
  lg: "min-h-[50px] px-5 py-3 text-base rounded-xl gap-2",
  icon: "h-11 w-11 rounded-lg p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition-all disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";
