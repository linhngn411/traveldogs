"use client";

import * as React from "react";
import { Drawer } from "vaul";
import { Close } from "pixelarticons/react";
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
 * Hộp thoại RPG Pixel 16-bit responsive:
 * - Mobile (< 768px): Vaul Bottom Sheet viền pixel đậm 3px, kéo vuốt 1 tay.
 * - Desktop (>= 768px): Cửa sổ hộp thoại game pixel căn giữa, đinh tán góc vàng, hỗ trợ phím Esc.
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
      if (e.key === "Escape") {
        if (
          document.querySelector("[data-pixel-select-menu]") ||
          document.querySelector("[data-top-layer-modal]")
        ) {
          return;
        }
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDesktop, open, onOpenChange]);

  if (isDesktop) {
    if (!open) return null;
    return (
      <div
        className="fixed inset-0 z-[500] flex items-center justify-center bg-[#141a17]/60 p-4"
        onClick={() => onOpenChange(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "relative flex max-h-[86vh] w-full max-w-lg flex-col rounded-none border-[3px] border-[#241d18] bg-[#fffdf7] shadow-[6px_6px_0_#162920] overflow-hidden",
            className
          )}
        >
          {(title || description) && (
            <div className="relative flex items-start justify-between gap-4 border-b-[3px] border-[#162920] bg-[#233d32] px-6 py-4 shrink-0 shadow-[inset_2px_2px_0_#3a6150]">
              {/* Đinh tán pixel góc tiêu đề kiểu bảng RPG */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 bg-[#f2c068]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 bg-[#162920]"
              />
              <div className="min-w-0 pl-1">
                {title && (
                  <h2 className="font-pixel text-[28px] leading-none text-[#f6f1e3] truncate [text-shadow:2px_2px_0_#162920]">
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
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none border-2 border-[#162920] bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,2px_2px_0_#162920] hover:bg-[#9e3f20] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition cursor-pointer"
              >
                <Close className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="overflow-y-auto px-6 py-5 flex-1 bg-[#f3ede0]">
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[500] bg-[#141a17]/60" />
        <Drawer.Content
          onPointerDownOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target?.closest?.("[data-pixel-select-menu]") ||
              target?.closest?.("[data-top-layer-modal]")
            ) {
              e.preventDefault();
            }
          }}
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target?.closest?.("[data-pixel-select-menu]") ||
              target?.closest?.("[data-top-layer-modal]")
            ) {
              e.preventDefault();
            }
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-[500] mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-none bg-[#fffdf7] shadow-[0_-4px_0_#241d18] outline-none border-t-[3px] border-x-[3px] border-[#241d18]",
            className
          )}
        >
          <div className="flex justify-center pt-2.5 pb-1.5 bg-[#233d32] shrink-0">
            <div className="h-1.5 w-12 bg-[#f2c068] border border-[#162920]" />
          </div>

          {(title || description) && (
            <div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3.5 border-b-[3px] border-[#162920] bg-[#233d32] shrink-0">
              <div className="min-w-0">
                {title && (
                  <Drawer.Title className="font-pixel text-[26px] leading-none text-[#f6f1e3] truncate [text-shadow:2px_2px_0_#162920]">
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
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none border-2 border-[#162920] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#162920] active:translate-y-[1px] transition"
              >
                <Close className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="overflow-y-auto px-5 py-4 pb-safe flex-1 bg-[#f3ede0]">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
