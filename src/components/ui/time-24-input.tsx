"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Clock, Close } from "pixelarticons/react";
import { cn, normalizeTime24 } from "@/lib/utils";

export interface Time24InputProps {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

interface PopoverCoords {
  position: "fixed" | "absolute";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  upward: boolean;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, "0")
);
const MINUTES_STEP_5 = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, "0")
);

function splitTime(value: string): { hour: string; minute: string } {
  const normalized = normalizeTime24(value);
  if (!normalized) return { hour: "", minute: "" };
  const [hour, minute] = normalized.split(":");
  return { hour, minute };
}

/**
 * Ô nhập & chọn giờ 24h chuẩn Game Pixel RPG 16-bit (00:00 – 23:59, tuyệt đối không AM/PM):
 * - Gõ trực tiếp HH:mm (tự nhảy sang ô phút, hỗ trợ dán, mũi tên lên/xuống)
 * - Nút đồng hồ pixel bên phải mở bảng chọn 2 cột Giờ (00–23) & Phút (00–55) qua Portal an toàn trong Vaul Drawer
 */
export function Time24Input({
  value,
  onValueChange,
  disabled = false,
  ariaLabel = "Chọn giờ (24h)",
  className,
}: Time24InputProps) {
  const normalizedValue = normalizeTime24(value);
  const initialParts = splitTime(normalizedValue);

  const [hourDraft, setHourDraft] = useState(initialParts.hour);
  const [minuteDraft, setMinuteDraft] = useState(initialParts.minute);
  const [focusedField, setFocusedField] = useState<"hour" | "minute" | null>(
    null
  );
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null
  );

  const popoverId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const hourInputRef = useRef<HTMLInputElement>(null);
  const minuteInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeHourBtnRef = useRef<HTMLButtonElement>(null);

  // Đồng bộ draft khi prop `value` đổi từ bên ngoài (không ghi đè khi người dùng đang gõ)
  const displayHour =
    focusedField === "hour" ? hourDraft : splitTime(normalizedValue).hour;
  const displayMinute =
    focusedField === "minute" ? minuteDraft : splitTime(normalizedValue).minute;

  const currentParts = splitTime(normalizedValue);
  const hasValue = Boolean(normalizedValue);

  const commitTime = useCallback(
    (hRaw: string, mRaw: string) => {
      const hClean = hRaw.replace(/\D/g, "");
      const mClean = mRaw.replace(/\D/g, "");
      if (!hClean && !mClean) {
        onValueChange("");
        return;
      }
      const hNum = Math.min(23, Math.max(0, Number.parseInt(hClean || "0", 10)));
      const mNum = Math.min(59, Math.max(0, Number.parseInt(mClean || "0", 10)));
      const hh = String(hNum).padStart(2, "0");
      const mm = String(mNum).padStart(2, "0");
      onValueChange(`${hh}:${mm}`);
    },
    [onValueChange]
  );

  const computeCoords = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const width = Math.min(Math.max(rect.width, 224), vw - margin * 2);
    let left = rect.right - width;
    if (left < margin) left = rect.left;
    if (left + width > vw - margin) left = vw - width - margin;
    if (left < margin) left = margin;

    const estimatedHeight = 290;
    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;
    const upward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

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
          upward: true,
        });
      } else {
        setCoords({
          position: "absolute",
          top: rect.bottom + 6 - originTop,
          left: left - originLeft,
          width,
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
        upward: true,
      });
    } else {
      setCoords({
        position: "fixed",
        top: rect.bottom + 6,
        left,
        width,
        upward: false,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      activeHourBtnRef.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (wrapperRef.current?.contains(target) ||
          menuRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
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
  }, [open, computeCoords]);

  function handleHourChange(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    if (!digits) {
      setHourDraft("");
      if (!currentParts.minute) {
        onValueChange("");
      }
      return;
    }

    if (digits.length === 1) {
      const n = Number.parseInt(digits, 10);
      if (n >= 3) {
        const padded = `0${n}`;
        setHourDraft(padded);
        commitTime(padded, currentParts.minute || "00");
        minuteInputRef.current?.focus();
        minuteInputRef.current?.select();
      } else {
        setHourDraft(digits);
      }
      return;
    }

    const clamped = Math.min(23, Number.parseInt(digits, 10));
    const padded = String(clamped).padStart(2, "0");
    setHourDraft(padded);
    commitTime(padded, currentParts.minute || "00");
    minuteInputRef.current?.focus();
    minuteInputRef.current?.select();
  }

  function handleMinuteChange(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    if (!digits) {
      setMinuteDraft("");
      if (!currentParts.hour) {
        onValueChange("");
      }
      return;
    }

    if (digits.length === 1) {
      const n = Number.parseInt(digits, 10);
      if (n >= 6) {
        const padded = `0${n}`;
        setMinuteDraft(padded);
        commitTime(currentParts.hour || "00", padded);
      } else {
        setMinuteDraft(digits);
      }
      return;
    }

    const clamped = Math.min(59, Number.parseInt(digits, 10));
    const padded = String(clamped).padStart(2, "0");
    setMinuteDraft(padded);
    commitTime(currentParts.hour || "00", padded);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text");
    const parsed = normalizeTime24(pasted);
    if (parsed) {
      e.preventDefault();
      const parts = splitTime(parsed);
      setHourDraft(parts.hour);
      setMinuteDraft(parts.minute);
      onValueChange(parsed);
    }
  }

  function stepHour(delta: number) {
    const current = currentParts.hour
      ? Number.parseInt(currentParts.hour, 10)
      : delta > 0
        ? -1
        : 0;
    const next = (current + delta + 24) % 24;
    const padded = String(next).padStart(2, "0");
    setHourDraft(padded);
    commitTime(padded, currentParts.minute || "00");
  }

  function stepMinute(delta: number) {
    const current = currentParts.minute
      ? Number.parseInt(currentParts.minute, 10)
      : 0;
    const next = (current + delta + 60) % 60;
    const padded = String(next).padStart(2, "0");
    setMinuteDraft(padded);
    commitTime(currentParts.hour || "00", padded);
  }

  function handleClear() {
    if (disabled) return;
    setHourDraft("");
    setMinuteDraft("");
    onValueChange("");
  }

  return (
    <>
      <div
        ref={wrapperRef}
        role="group"
        aria-label={ariaLabel}
        className={cn(
          "group inline-flex w-full min-h-[42px] items-stretch overflow-hidden rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[3px_3px_0_#241d18] transition",
          (focusedField !== null || open) && "border-[#b94e2a]",
          disabled && "opacity-55 cursor-not-allowed",
          className
        )}
      >
        {/* Khoang trái: ô nhập trực tiếp HH : mm (luôn 24h) */}
        <div
          className="flex min-w-0 flex-1 items-center justify-between gap-1 px-2 shadow-[inset_2px_2px_0_#e4dac6]"
          onClick={(e) => {
            if (disabled) return;
            if (e.target === e.currentTarget) {
              hourInputRef.current?.focus();
            }
          }}
        >
          <div className="flex items-center">
            <input
              ref={hourInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              disabled={disabled}
              aria-label="Giờ (00 đến 23)"
              placeholder="--"
              value={displayHour}
              onFocus={(e) => {
                setFocusedField("hour");
                setHourDraft(currentParts.hour);
                e.currentTarget.select();
              }}
              onBlur={() => {
                setFocusedField(null);
                if (hourDraft) {
                  commitTime(hourDraft, currentParts.minute || "00");
                } else if (!currentParts.minute) {
                  onValueChange("");
                }
              }}
              onChange={(e) => handleHourChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === ":" || e.key === "ArrowRight") {
                  e.preventDefault();
                  minuteInputRef.current?.focus();
                  minuteInputRef.current?.select();
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  stepHour(1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  stepHour(-1);
                }
              }}
              className="pixel-input-bare w-7 bg-transparent text-center text-base sm:text-sm font-bold tabular-nums text-bamboo-950 placeholder:text-bamboo-400 outline-none"
            />
            <span
              aria-hidden="true"
              className="select-none font-bold text-bamboo-700"
            >
              :
            </span>
            <input
              ref={minuteInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              disabled={disabled}
              aria-label="Phút (00 đến 59)"
              placeholder="--"
              value={displayMinute}
              onFocus={(e) => {
                setFocusedField("minute");
                setMinuteDraft(currentParts.minute);
                e.currentTarget.select();
              }}
              onBlur={() => {
                setFocusedField(null);
                if (minuteDraft) {
                  commitTime(currentParts.hour || "00", minuteDraft);
                } else if (currentParts.hour) {
                  commitTime(currentParts.hour, "00");
                }
              }}
              onChange={(e) => handleMinuteChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (
                  (e.key === "Backspace" && !minuteDraft) ||
                  e.key === "ArrowLeft"
                ) {
                  e.preventDefault();
                  hourInputRef.current?.focus();
                  hourInputRef.current?.select();
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  stepMinute(e.shiftKey ? 5 : 1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  stepMinute(e.shiftKey ? -5 : -1);
                }
              }}
              className="pixel-input-bare w-7 bg-transparent text-center text-base sm:text-sm font-bold tabular-nums text-bamboo-950 placeholder:text-bamboo-400 outline-none"
            />
          </div>

          {hasValue && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Xóa giờ"
              title="Xóa giờ"
              className="flex h-6 w-6 shrink-0 items-center justify-center text-bamboo-500 hover:bg-[#e7decb] hover:text-bamboo-950 transition cursor-pointer"
            >
              <Close className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Khoang phải: nút đồng hồ pixel 3D mở bảng chọn giờ 24h */}
        <button
          type="button"
          disabled={disabled}
          aria-controls={popoverId}
          aria-expanded={open}
          aria-label="Mở bảng chọn giờ 24h"
          title="Chọn giờ (24h)"
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => !prev);
          }}
          className={cn(
            "flex w-10 shrink-0 items-center justify-center border-l-2 border-[#241d18] transition cursor-pointer disabled:cursor-not-allowed",
            open
              ? "bg-[#b94e2a] text-[#fffdf7] shadow-[inset_2px_2px_0_#dd724d,inset_-2px_-2px_0_#7d3117]"
              : "bg-[#6b442a] text-[#fffdf7] shadow-[inset_2px_2px_0_#916140,inset_-2px_-2px_0_#472b19] hover:bg-[#563520]"
          )}
        >
          <Clock className="h-4 w-4" />
        </button>
      </div>

      {open &&
        coords &&
        portalContainer &&
        createPortal(
          <div
            ref={menuRef}
            id={popoverId}
            role="dialog"
            aria-label="Bảng chọn giờ 24h"
            data-vaul-no-drag=""
            style={{
              position: coords.position,
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
            }}
            className={cn(
              "pointer-events-auto z-[1000] overflow-hidden rounded-none border-[3px] border-[#241d18] bg-[#fffdf7] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#cfc2a8,5px_5px_0_#241d18] animate-in fade-in duration-100",
              coords.upward ? "slide-in-from-bottom-1" : "slide-in-from-top-1"
            )}
          >
            {/* Header RPG */}
            <div className="flex items-center justify-between border-b-2 border-[#241d18] bg-[#233d32] px-2.5 py-1.5 text-[#f6f1e3]">
              <span className="font-pixel text-base leading-none text-[#f2c068]">
                Chọn giờ (24h)
              </span>
              {hasValue && (
                <button
                  type="button"
                  onClick={() => {
                    handleClear();
                    setOpen(false);
                  }}
                  className="text-[11px] font-bold text-[#f6f1e3]/85 hover:text-[#f2c068] cursor-pointer"
                >
                  Xóa giờ
                </button>
              )}
            </div>

            {/* 2 cột Giờ (00-23) & Phút (00-55) */}
            <div className="grid grid-cols-2 divide-x-2 divide-[#241d18]/20">
              <div className="flex flex-col">
                <div className="border-b border-bamboo-200 bg-[#efe7d6] py-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-bamboo-700">
                  Giờ (00–23)
                </div>
                <div
                  data-vaul-no-drag=""
                  style={{ touchAction: "pan-y" }}
                  className="h-48 overflow-y-auto overscroll-contain p-1 space-y-0.5"
                >
                  {HOURS_24.map((h) => {
                    const selected = currentParts.hour === h;
                    return (
                      <button
                        key={h}
                        ref={selected ? activeHourBtnRef : undefined}
                        type="button"
                        data-vaul-no-drag=""
                        onClick={() => {
                          setHourDraft(h);
                          commitTime(h, currentParts.minute || "00");
                        }}
                        className={cn(
                          "flex w-full items-center justify-center rounded-none border-2 py-1.5 text-xs font-extrabold tabular-nums transition cursor-pointer",
                          selected
                            ? "border-[#162920] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#241d18]"
                            : "border-transparent text-bamboo-900 hover:border-[#b94e2a] hover:bg-[#fdf3e7]"
                        )}
                      >
                        {h}h
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col">
                <div className="border-b border-bamboo-200 bg-[#efe7d6] py-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-bamboo-700">
                  Phút
                </div>
                <div
                  data-vaul-no-drag=""
                  style={{ touchAction: "pan-y" }}
                  className="h-48 overflow-y-auto overscroll-contain p-1 space-y-0.5"
                >
                  {MINUTES_STEP_5.map((m) => {
                    const selected = currentParts.minute === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-vaul-no-drag=""
                        onClick={() => {
                          setMinuteDraft(m);
                          commitTime(currentParts.hour || "08", m);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-center rounded-none border-2 py-1.5 text-xs font-extrabold tabular-nums transition cursor-pointer",
                          selected
                            ? "border-[#162920] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#241d18]"
                            : "border-transparent text-bamboo-900 hover:border-[#b94e2a] hover:bg-[#fdf3e7]"
                        )}
                      >
                        :{m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t-2 border-[#241d18]/20 bg-[#f3ede0] px-2.5 py-1.5">
              <span className="text-[11px] font-bold tabular-nums text-bamboo-700">
                {normalizedValue || "--:--"}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-none border-2 border-[#241d18] bg-[#6b442a] px-2.5 py-0.5 text-[11px] font-extrabold text-[#fffdf7] shadow-[2px_2px_0_#241d18] hover:bg-[#563520] cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>,
          portalContainer
        )}
    </>
  );
}
