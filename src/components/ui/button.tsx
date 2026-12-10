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
    "border-2 border-[#241d18] bg-[#6b442a] text-[#fffdf7] shadow-[inset_2px_2px_0_#916140,inset_-2px_-2px_0_#472b19,3px_3px_0_#241d18] hover:bg-[#5a3822] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#472b19]",
  secondary:
    "border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d8ccb4,3px_3px_0_#241d18] hover:bg-[#f3ede0] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#d8ccb4]",
  outline:
    "border-2 border-[#241d18] bg-[#f3ede0] text-bamboo-950 shadow-[inset_2px_2px_0_#fffdf7,inset_-2px_-2px_0_#cfc2a8,2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  campfire:
    "border-2 border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117,3px_3px_0_#241d18] hover:bg-[#9e3f20] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#7d3117]",
  ghost:
    "border-2 border-transparent bg-transparent text-bamboo-800 hover:border-[#241d18] hover:bg-[#e7decb] active:translate-y-[1px]",
  danger:
    "border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[inset_2px_2px_0_#d67067,inset_-2px_-2px_0_#7a2d26,3px_3px_0_#241d18] hover:bg-[#963c34] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_2px_2px_0_#7a2d26]",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-xs rounded-none gap-1.5",
  md: "min-h-[44px] px-4 py-2.5 text-sm rounded-none gap-2",
  lg: "min-h-[48px] px-5 py-3 text-sm rounded-none gap-2",
  icon: "h-11 w-11 rounded-none p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center font-bold tracking-[-0.01em] transition-[transform,background-color] duration-75 disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";
