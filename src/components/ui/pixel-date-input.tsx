"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Close as X,
} from "pixelarticons/react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const MONTH_LABELS = [
  "Thg 1",
  "Thg 2",
  "Thg 3",
  "Thg 4",
  "Thg 5",
  "Thg 6",
  "Thg 7",
  "Thg 8",
  "Thg 9",
  "Thg 10",
  "Thg 11",
  "Thg 12",
] as const;

type PickerMode = "days" | "months" | "years";

function parseIsoDate(raw: string | null | undefined): {
  year: number;
  month: number; // 0-11
  day: number;
} | null {
  if (!raw) return null;
  const m = raw.trim().slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplayDate(raw: string | null | undefined): string {
  const parsed = parseIsoDate(raw);
  if (!parsed) return "";
  return `${String(parsed.day).padStart(2, "0")}/${String(parsed.month + 1).padStart(2, "0")}/${parsed.year}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export interface PixelDateInputProps {
  value: string;
  onChange: (nextIso: string) => void;
  min?: string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
}

export function PixelDateInput({
  value,
  onChange,
  min,
  placeholder = "Chọn ngày...",
  ariaLabel = "Chọn ngày",
  disabled = false,
  allowClear = true,
  className,
}: PixelDateInputProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<PickerMode>("days");

  const todayIso = useMemo(() => getTodayIso(), []);
  const parsedValue = useMemo(() => parseIsoDate(value), [value]);
  const parsedMin = useMemo(() => parseIsoDate(min), [min]);
  const minIso = parsedMin
    ? toIsoDate(parsedMin.year, parsedMin.month, parsedMin.day)
    : null;

  const initialAnchor = parsedValue ?? parsedMin ?? parseIsoDate(todayIso)!;
  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);
  const [yearPageStart, setYearPageStart] = useState(
    Math.floor(initialAnchor.year / 12) * 12
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const anchor =
      parseIsoDate(value) ?? parseIsoDate(min) ?? parseIsoDate(getTodayIso())!;
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
    setYearPageStart(Math.floor(anchor.year / 12) * 12);
    setMode("days");
  }, [open, value, min]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Luôn cố định đúng 42 ô (6 hàng x 7 cột) để khung lịch không bao giờ nhảy kích thước giữa các tháng
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // T2 = 0 ... CN = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthLastDate = new Date(viewYear, viewMonth, 0).getDate();

    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells: Array<{ day: number; iso: string; inCurrentMonth: boolean }> =
      [];

    for (let i = startWeekday - 1; i >= 0; i -= 1) {
      const d = prevMonthLastDate - i;
      cells.push({
        day: d,
        iso: toIsoDate(prevYear, prevMonth, d),
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        iso: toIsoDate(viewYear, viewMonth, d),
        inCurrentMonth: true,
      });
    }

    let nextDay = 1;
    while (cells.length < 42) {
      cells.push({
        day: nextDay,
        iso: toIsoDate(nextYear, nextMonth, nextDay),
        inCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearPageStart + idx),
    [yearPageStart]
  );

  function handlePrev() {
    if (mode === "years") {
      setYearPageStart((y) => y - 12);
      return;
    }
    if (mode === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNext() {
    if (mode === "years") {
      setYearPageStart((y) => y + 12);
      return;
    }
    if (mode === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const normalizedValue = parsedValue
    ? toIsoDate(parsedValue.year, parsedValue.month, parsedValue.day)
    : "";
  const displayText = formatDisplayDate(value);
  const canPickToday = !minIso || todayIso >= minIso;

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen(true)}
        className={cn(
          "flex min-h-[44px] w-full items-center justify-between gap-2 rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-3 py-2 text-left text-base sm:text-sm font-bold shadow-[inset_2px_2px_0_#e4dac6] transition cursor-pointer hover:border-[#b94e2a] disabled:cursor-not-allowed disabled:opacity-60 tabular-nums",
          displayText ? "text-[#241d18]" : "text-[#8d7e69]",
          className
        )}
      >
        <span className="truncate">{displayText || placeholder}</span>
        <Calendar className="h-4 w-4 shrink-0 text-[#6b442a]" />
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            data-top-layer-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            onClick={() => setOpen(false)}
            className="pointer-events-auto fixed inset-0 z-[900] flex items-center justify-center bg-black/55 p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="pixel-panel w-full max-w-[332px] overflow-hidden"
            >
              {/* Thanh tiêu đề: bấm riêng Tháng để chọn tháng, bấm riêng Năm để chọn năm */}
              <div className="flex items-center justify-between gap-2 border-b-2 border-[#241d18] bg-[#233d32] px-3 py-2.5 text-[#f6f1e3]">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Lùi"
                  className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#162920] bg-[#182d24] text-[#f2c068] hover:bg-[#2c4d3f] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setMode((m) => (m === "months" ? "days" : "months"))
                    }
                    className={cn(
                      "h-8 border-2 px-2.5 font-pixel text-xl leading-none transition cursor-pointer tabular-nums",
                      mode === "months"
                        ? "border-[#241d18] bg-[#f2c068] text-[#241d18]"
                        : "border-[#3a6150] bg-[#182d24] text-[#f2c068] hover:bg-[#2c4d3f]"
                    )}
                  >
                    Tháng {viewMonth + 1}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setYearPageStart(Math.floor(viewYear / 12) * 12);
                      setMode((m) => (m === "years" ? "days" : "years"));
                    }}
                    className={cn(
                      "h-8 border-2 px-2.5 font-pixel text-xl leading-none transition cursor-pointer tabular-nums",
                      mode === "years"
                        ? "border-[#241d18] bg-[#f2c068] text-[#241d18]"
                        : "border-[#3a6150] bg-[#182d24] text-[#f6f1e3] hover:bg-[#2c4d3f]"
                    )}
                  >
                    {viewYear}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Tiến"
                  className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#162920] bg-[#182d24] text-[#f2c068] hover:bg-[#2c4d3f] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="p-3 space-y-2.5 bg-[#fffdf7]">
                {/* Vùng thân cố định chiều cao 268px để mọi chế độ (Ngày / Tháng / Năm) không bao giờ thay đổi kích thước */}
                <div className="h-[268px]">
                  {mode === "days" && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-7 gap-1 text-center">
                        {WEEKDAYS.map((wd) => (
                          <span
                            key={wd}
                            className="py-1 text-[11px] font-extrabold text-[#6f6457]"
                          >
                            {wd}
                          </span>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 grid-rows-6 gap-1">
                        {calendarCells.map((cell) => {
                          const isSelected = cell.iso === normalizedValue;
                          const isToday = cell.iso === todayIso;
                          const isDisabled = Boolean(
                            minIso && cell.iso < minIso
                          );

                          return (
                            <button
                              key={cell.iso}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => {
                                onChange(cell.iso);
                                setOpen(false);
                              }}
                              className={cn(
                                "flex h-9 w-full items-center justify-center border-2 text-xs font-extrabold tabular-nums transition",
                                isDisabled
                                  ? "border-transparent bg-transparent text-[#b4a284] opacity-35 cursor-not-allowed"
                                  : isSelected
                                    ? "border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#241d18] cursor-pointer"
                                    : isToday
                                      ? "border-[#2f5d73] bg-[#e5f0f4] text-[#1e4354] hover:bg-[#d4e7ee] cursor-pointer"
                                      : cell.inCurrentMonth
                                        ? "border-transparent bg-[#f3ede0] text-[#241d18] hover:border-[#241d18] hover:bg-[#e7decb] cursor-pointer"
                                        : "border-transparent bg-transparent text-[#a3947e] hover:border-[#cfc2a8] hover:bg-[#f3ede0] cursor-pointer"
                              )}
                            >
                              {cell.day}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {mode === "months" && (
                    <div className="grid h-full grid-cols-3 grid-rows-4 gap-2 py-1">
                      {MONTH_LABELS.map((label, mIdx) => {
                        const isCurrentView = mIdx === viewMonth;
                        const lastDayOfMonth = new Date(
                          viewYear,
                          mIdx + 1,
                          0
                        ).getDate();
                        const monthEndIso = toIsoDate(
                          viewYear,
                          mIdx,
                          lastDayOfMonth
                        );
                        const isDisabled = Boolean(
                          minIso && monthEndIso < minIso
                        );

                        return (
                          <button
                            key={label}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              setViewMonth(mIdx);
                              setMode("days");
                            }}
                            className={cn(
                              "flex items-center justify-center border-2 text-sm font-extrabold transition tabular-nums",
                              isDisabled
                                ? "border-[#cfc2a8]/40 bg-[#f8f3e8] text-[#b4a284] opacity-45 cursor-not-allowed"
                                : isCurrentView
                                  ? "border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#241d18] cursor-pointer"
                                  : "border-[#241d18]/35 bg-[#f3ede0] text-[#241d18] hover:border-[#241d18] hover:bg-[#e7decb] cursor-pointer"
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {mode === "years" && (
                    <div className="grid h-full grid-cols-3 grid-rows-4 gap-2 py-1">
                      {yearOptions.map((yr) => {
                        const isCurrentView = yr === viewYear;
                        const isDisabled = Boolean(
                          parsedMin && yr < parsedMin.year
                        );

                        return (
                          <button
                            key={yr}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              setViewYear(yr);
                              setMode("months");
                            }}
                            className={cn(
                              "flex items-center justify-center border-2 text-sm font-extrabold transition tabular-nums",
                              isDisabled
                                ? "border-[#cfc2a8]/40 bg-[#f8f3e8] text-[#b4a284] opacity-45 cursor-not-allowed"
                                : isCurrentView
                                  ? "border-[#241d18] bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#241d18] cursor-pointer"
                                  : "border-[#241d18]/35 bg-[#f3ede0] text-[#241d18] hover:border-[#241d18] hover:bg-[#e7decb] cursor-pointer"
                            )}
                          >
                            {yr}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Thanh chân: Hôm nay · Xóa · Đóng */}
                <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-[#cfc2a8] pt-2.5">
                  <div className="flex items-center gap-1.5">
                    {canPickToday && (
                      <button
                        type="button"
                        onClick={() => {
                          onChange(todayIso);
                          setOpen(false);
                        }}
                        className="h-8 border-2 border-[#241d18] bg-[#e5f0f4] px-2.5 text-xs font-extrabold text-[#1e4354] shadow-[2px_2px_0_#241d18] hover:bg-[#d4e7ee] cursor-pointer"
                      >
                        Hôm nay
                      </button>
                    )}
                    {allowClear && normalizedValue && (
                      <button
                        type="button"
                        onClick={() => {
                          onChange("");
                          setOpen(false);
                        }}
                        className="h-8 border-2 border-[#241d18]/40 bg-[#fffdf7] px-2.5 text-xs font-bold text-[#6f6457] hover:border-[#241d18] hover:text-[#241d18] cursor-pointer"
                      >
                        Xóa
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex h-8 items-center gap-1 border-2 border-[#241d18] bg-[#efe7d6] px-2.5 text-xs font-extrabold text-[#241d18] hover:bg-[#e7decb] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Đóng</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
