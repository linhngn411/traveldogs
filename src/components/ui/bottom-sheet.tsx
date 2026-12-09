"use client";

import * as React from "react";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Responsive Sheet / Modal theo chuẩn GEMINI.md:
 * - Mobile (< 768px): Vaul Bottom Sheet kéo vuốt từ đáy màn hình (thao tác 1 tay).
 * - Desktop (>= 768px): Centered Modal Dialog gọn gàng, bo góc đồng tâm, hỗ trợ phím Esc.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: BottomSheetProps) {
  const [isDesktop, setIsDesktop] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    if (!isDesktop || !open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDesktop, open, onOpenChange]);

  if (isDesktop) {
    if (!open) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-bamboo-950/35 p-4 backdrop-blur-[3px]"
        onClick={() => onOpenChange(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "flex max-h-[86vh] w-full max-w-lg flex-col rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] shadow-[4px_4px_0_#241d18] overflow-hidden",
            className
          )}
        >
          {(title || description) && (
            <div className="flex items-start justify-between gap-4 border-b-2 border-bamboo-200 bg-[#233d32] px-6 py-4 shrink-0">
              <div className="min-w-0">
                {title && (
                  <h2 className="font-pixel text-2xl leading-none text-[#f6f1e3] truncate">
                    {title}
                  </h2>
                )}
                {description && (
                  <p className="text-xs text-[#b7cfc2] mt-1 leading-relaxed">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Đóng"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#3a6150] bg-[#182d24] text-[#f6f1e3] hover:bg-[#2c4d3f] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="overflow-y-auto px-6 py-5 flex-1 bg-bamboo-50/40">
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-bamboo-950/35 backdrop-blur-[3px]" />
        <Drawer.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-[#fffdf7] shadow-[0_-6px_0_#241d18] outline-none border-t-2 border-x-2 border-[#241d18]",
            className
          )}
        >
          <div className="flex justify-center pt-3 pb-1 shrink-0">
            <div className="h-1 w-10 rounded-full bg-bamboo-300" />
          </div>

          {(title || description) && (
            <div className="flex items-start justify-between gap-3 px-5 pt-2.5 pb-3.5 border-b-2 border-[#162920] bg-[#233d32] shrink-0">
              <div className="min-w-0">
                {title && (
                  <Drawer.Title className="font-pixel text-2xl leading-none text-[#f6f1e3] truncate">
                    {title}
                  </Drawer.Title>
                )}
                {description && (
                  <Drawer.Description className="text-xs text-[#b7cfc2] mt-1 leading-relaxed">
                    {description}
                  </Drawer.Description>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Đóng"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#3a6150] bg-[#182d24] text-[#f6f1e3] active:scale-95 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="overflow-y-auto px-5 py-4 pb-safe flex-1 bg-bamboo-50/40">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
