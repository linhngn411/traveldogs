"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "pixelarticons/react";
import { cn } from "@/lib/utils";

export interface PixelSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface PixelSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: PixelSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  variant?: "parchment" | "pine";
  size?: "sm" | "md";
  align?: "left" | "right";
  className?: string;
}

interface MenuCoords {
  position: "fixed" | "absolute";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  upward: boolean;
}

/**
 * Dropdown chuẩn Game Pixel RPG 16-bit (Stardew Valley × Minecraft × GBA RPG):
 * - Nút trigger chia 2 khoang: hốc chữ vát lõm + nút gạt mũi tên 3D nổi riêng ở cạnh phải
 * - Hộp menu RPG viền 3px #241d18, đinh tán vàng 4 góc, khung kép, con trỏ ▶ nhấp nháy kiểu RPG
 * - Render qua Portal z-[1000] để luôn nổi trên bản đồ Google Maps, Leaflet (z-400) & BottomSheet
 */
export function PixelSelect({
  value,
  onValueChange,
  options,
  placeholder = "Chọn...",
  disabled = false,
  ariaLabel,
  variant = "parchment",
  size = "md",
  align = "left",
  className,
}: PixelSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const minMenuWidth = Math.max(rect.width, 184);
    const width = Math.min(minMenuWidth, vw - margin * 2);

    let left = align === "right" ? rect.right - width : rect.left;
    if (left + width > vw - margin) left = vw - width - margin;
    if (left < margin) left = margin;

    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;
    const upward = spaceBelow < 190 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(130, Math.min(264, upward ? spaceAbove : spaceBelow));

    // Nếu nằm bên trong Vaul BottomSheet ([data-vaul-drawer]), portal trực tiếp vào trong Drawer
    // để không bị Radix Dialog khóa pointer-events / focus-trap / scroll-lock trên mobile.
    const drawerHost = el.closest("[data-vaul-drawer]") as HTMLElement | null;
    setPortalContainer(drawerHost ?? document.body);

    if (drawerHost) {
      const hostRect = drawerHost.getBoundingClientRect();
      const originLeft = hostRect.left + drawerHost.clientLeft;
      const originTop = hostRect.top + drawerHost.clientTop;
      const originBottom = originTop + drawerHost.clientHeight;

      if (upward) {
        setCoords({
          position: "absolute",
          bottom: originBottom - (rect.top - 6),
          left: left - originLeft,
          width,
          maxHeight,
          upward: true,
        });
      } else {
        setCoords({
          position: "absolute",
          top: rect.bottom + 6 - originTop,
          left: left - originLeft,
          width,
          maxHeight,
          upward: false,
        });
      }
      return;
    }

    if (upward) {
      setCoords({
        position: "fixed",
        bottom: vh - rect.top + 6,
        left,
        width,
        maxHeight,
        upward: true,
      });
    } else {
      setCoords({
        position: "fixed",
        top: rect.bottom + 6,
        left,
        width,
        maxHeight,
        upward: false,
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords, options.length]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) || menuRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev < options.length - 1 ? prev + 1 : 0));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          prev > 0 ? prev - 1 : Math.max(0, options.length - 1)
        );
        return;
      }
      if (e.key === "Enter" && highlightedIdx >= 0 && options[highlightedIdx]) {
        const chosen = options[highlightedIdx];
        if (!chosen.disabled) {
          e.preventDefault();
          onValueChange(chosen.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    const onWindowScrollOrResize = (e: Event) => {
      if (
        e.type === "scroll" &&
        e.target instanceof Node &&
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      computeCoords();
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onWindowScrollOrResize);
    window.addEventListener("scroll", onWindowScrollOrResize, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onWindowScrollOrResize);
      window.removeEventListener("scroll", onWindowScrollOrResize, true);
    };
  }, [open, options, highlightedIdx, onValueChange, computeCoords]);

  function handleToggle() {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = options.findIndex((o) => o.value === value);
        setHighlightedIdx(idx >= 0 ? idx : 0);
      }
      return next;
    });
  }

  const isPine = variant === "pine";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          "group inline-flex w-full items-stretch overflow-hidden rounded-none border-2 text-left outline-none transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed active:translate-y-[1px]",
          size === "sm" ? "min-h-[34px]" : "min-h-[42px]",
          isPine
            ? "border-[#162920] bg-[#182d24] text-[#f6f1e3] shadow-[3px_3px_0_#162920]"
            : "border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[3px_3px_0_#241d18] focus-visible:border-[#b94e2a]",
          open && (isPine ? "border-[#f2c068]" : "border-[#b94e2a]"),
          className
        )}
      >
        {/* Khoang trái: ô hiển thị giá trị vát lõm kiểu hốc vật phẩm RPG */}
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 font-bold",
            size === "sm" ? "px-2.5 text-xs" : "px-3 text-sm",
            isPine
              ? "shadow-[inset_2px_2px_0_#0f1f18]"
              : "shadow-[inset_2px_2px_0_#e4dac6]",
            !selectedOption && (isPine ? "text-[#b7cfc2]" : "text-bamboo-500")
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1.5 w-1.5 shrink-0",
              isPine ? "bg-[#f2c068]" : "bg-[#b94e2a]"
            )}
          />
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        {/* Khoang phải: nút gạt mũi tên 3D pixel tách biệt kiểu máy game cổ điển */}
        <span
          aria-hidden="true"
          className={cn(
            "flex shrink-0 items-center justify-center border-l-2 transition",
            size === "sm" ? "w-8" : "w-10",
            isPine
              ? "border-[#162920] bg-[#f2c068] text-[#241d18] shadow-[inset_2px_2px_0_#fff1cc,inset_-2px_-2px_0_#c2903c] group-hover:bg-[#f7cd7c]"
              : open
                ? "border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117]"
                : "border-[#241d18] bg-[#6b442a] text-[#fffdf7] shadow-[inset_2px_2px_0_#916140,inset_-2px_-2px_0_#472b19] group-hover:bg-[#563520]"
          )}
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </span>
      </button>

      {open &&
        coords &&
        portalContainer &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            data-pixel-select-menu="true"
            data-vaul-no-drag=""
            style={{
              position: coords.position,
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
            }}
            className={cn(
              "pointer-events-auto z-[1000] overflow-hidden rounded-none border-[3px] animate-in fade-in duration-100",
              coords.upward ? "slide-in-from-bottom-1" : "slide-in-from-top-1",
              isPine
                ? "border-[#162920] bg-[#233d32] shadow-[inset_2px_2px_0_#3a6150,inset_-2px_-2px_0_#162920,5px_5px_0_#162920]"
                : "border-[#241d18] bg-[#fffdf7] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#cfc2a8,5px_5px_0_#241d18]"
            )}
          >
            {/* Danh sách lựa chọn dạng hộp thoại RPG */}
            <div
              data-vaul-no-drag=""
              style={{ maxHeight: coords.maxHeight, touchAction: "pan-y" }}
              className={cn(
                "overflow-y-auto overscroll-contain p-1.5 space-y-1",
                isPine ? "bg-[#1d332a]" : "bg-[#fffdf7]"
              )}
            >
              {options.length === 0 ? (
                <div
                  className={cn(
                    "px-2.5 py-2 text-xs font-semibold",
                    isPine ? "text-[#b7cfc2]" : "text-bamboo-500"
                  )}
                >
                  Không có lựa chọn nào
                </div>
              ) : (
                options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      data-vaul-no-drag=""
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (opt.disabled) return;
                        onValueChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus({ preventScroll: true });
                      }}
                      className={cn(
                        "flex w-full items-center gap-1.5 rounded-none border-2 px-2 py-2 text-left text-xs font-extrabold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
                        isPine
                          ? isSelected
                            ? "border-[#162920] bg-[#f2c068] text-[#241d18] shadow-[inset_2px_2px_0_#fff1cc,2px_2px_0_#162920]"
                            : isHighlighted
                              ? "border-[#3a6150] bg-[#233d32] text-[#f2c068]"
                              : "border-transparent text-[#f6f1e3]"
                          : isSelected
                            ? "border-[#162920] bg-[#233d32] text-[#f2c068] shadow-[inset_2px_2px_0_#3a6150,2px_2px_0_#241d18]"
                            : isHighlighted
                              ? "border-[#b94e2a] bg-[#fdf3e7] text-bamboo-950"
                              : "border-transparent bg-transparent text-bamboo-900 hover:border-[#241d18]/30"
                      )}
                    >
                      <span
                        className={cn(
                          "font-pixel text-base leading-none shrink-0",
                          isSelected || isHighlighted
                            ? cn(
                                "pixel-cursor-blink",
                                isSelected
                                  ? isPine
                                    ? "text-[#241d18]"
                                    : "text-[#f2c068]"
                                  : "text-[#b94e2a]"
                              )
                            : "opacity-0"
                        )}
                      >
                        ▶
                      </span>
                      <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          portalContainer
        )}
    </>
  );
}
