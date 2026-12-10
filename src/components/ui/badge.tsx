import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-none border-2 border-[#241d18]/75 px-2 py-0.5 text-[11px] font-bold tracking-tight whitespace-nowrap shadow-[2px_2px_0_rgba(36,29,24,0.2)]",
        className
      )}
    >
      {children}
    </span>
  );
}
