"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const NAV_EVENT_NAME = "traveldogs:nav-loading";
export const RUNNING_DOG_LOADER_GIF =
  "/assets/pixel/pochita-walk-loader.gif";

interface NavLoadingDetail {
  active: boolean;
  label?: string;
}

export function startNavigationLoading(label?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<NavLoadingDetail>(NAV_EVENT_NAME, {
      detail: { active: true, label },
    })
  );
}

export function stopNavigationLoading() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<NavLoadingDetail>(NAV_EVENT_NAME, {
      detail: { active: false },
    })
  );
}

function getLoadingLabelForPath(pathname: string): string {
  if (pathname.startsWith("/trips/")) return "Đang mở chuyến đi...";
  if (pathname.startsWith("/admin")) return "Đang mở quản trị...";
  if (pathname.startsWith("/login")) return "Đang mở đăng nhập...";
  if (pathname.startsWith("/invite/")) return "Đang mở lời mời...";
  if (pathname === "/") return "Đang về trại chính...";
  return "Đang tải dữ liệu...";
}

function PixelNavigationLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? "";

  const [active, setActive] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState("Đang tải dữ liệu...");

  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (overlayTimerRef.current) {
      clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = null;
    }
    if (trickleTimerRef.current) {
      clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const finishLoading = useCallback(() => {
    clearTimers();
    setProgress((prev) => (prev > 0 ? 100 : 0));
    setShowOverlay(false);
    hideTimerRef.current = setTimeout(() => {
      setActive(false);
      setProgress(0);
    }, 160);
  }, [clearTimers]);

  const beginLoading = useCallback(
    (nextLabel?: string) => {
      clearTimers();
      setLabel(nextLabel || "Đang tải dữ liệu...");
      setActive(true);
      setProgress(20);

      // Hiện hộp chó chạy giữa màn hình gần như ngay lập tức (60ms để tránh nháy trên trang đã cache)
      overlayTimerRef.current = setTimeout(() => {
        setShowOverlay(true);
      }, 60);

      // Tăng tiến từng bước kiểu thanh loading game 16-bit (chậm dần tới 90%)
      trickleTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return prev;
          const step = prev < 45 ? 12 : prev < 72 ? 6 : 2;
          return Math.min(90, prev + step);
        });
      }, 220);

      // Tự động dọn sau 15 giây phòng trường hợp điều hướng bị hủy
      safetyTimerRef.current = setTimeout(() => {
        finishLoading();
      }, 15_000);
    },
    [clearTimers, finishLoading]
  );

  // Khi route thay đổi hoàn tất -> kết thúc loading
  useEffect(() => {
    finishLoading();
  }, [pathname, searchKey, finishLoading]);

  // Lắng nghe sự kiện điều hướng thủ công & click vào mọi liên kết nội bộ <a href="...">
  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<NavLoadingDetail>).detail;
      if (detail?.active) {
        beginLoading(detail.label);
      } else {
        finishLoading();
      }
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      let targetUrl: URL;
      try {
        targetUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (targetUrl.origin !== window.location.origin) return;

      const currentUrl = new URL(window.location.href);
      if (
        targetUrl.pathname === currentUrl.pathname &&
        targetUrl.search === currentUrl.search
      ) {
        return;
      }

      beginLoading(getLoadingLabelForPath(targetUrl.pathname));
    };

    const handlePageShow = () => finishLoading();

    window.addEventListener(NAV_EVENT_NAME, handleCustomEvent);
    document.addEventListener("click", handleClick, true);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      clearTimers();
      window.removeEventListener(NAV_EVENT_NAME, handleCustomEvent);
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [beginLoading, finishLoading, clearTimers]);

  return (
    <>
      {/* Preload sẵn GIF chó chạy (8 KB) để hiện ngay 0ms khi bấm chuyển trang */}
      <img
        src={RUNNING_DOG_LOADER_GIF}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] h-1 w-1 opacity-0"
      />

      {(active || progress > 0) && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[96] h-[5px] bg-[#162920] border-b border-[#241d18]"
        >
          <div
            className="h-full bg-[#b94e2a] border-r-[4px] border-[#f2c068] transition-[width] duration-200 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Animation Chó Chạy 16-bit căn chính giữa màn hình */}
      {showOverlay && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#241d18]/45 px-4"
        >
          <div className="w-full max-w-[290px] border-[3px] border-[#241d18] bg-[#fffdf7] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#dfd4be,6px_6px_0_#241d18]">
            {/* Thanh tiêu đề Rừng Thông */}
            <div className="flex items-center justify-between border-b-[3px] border-[#241d18] bg-[#233d32] px-3.5 py-2 shadow-[inset_2px_2px_0_#3a6150]">
              <span className="font-pixel text-xl leading-none text-[#f2c068] [text-shadow:2px_2px_0_#162920]">
                TRAVELDOGS
              </span>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-[#f2c068] border border-[#162920] pixel-dot-1" />
                <span className="h-2.5 w-2.5 bg-[#dd724d] border border-[#162920] pixel-dot-2" />
                <span className="h-2.5 w-2.5 bg-[#7ea383] border border-[#162920] pixel-dot-3" />
              </div>
            </div>

            {/* Sân khấu GIF Pochita Chạy Pixel (tách nền trong suốt) + Đường cỏ cuộn ngược */}
            <div className="flex flex-col items-center bg-[#f3ede0] pt-4 px-4">
              <img
                src={RUNNING_DOG_LOADER_GIF}
                alt="Pochita đang chạy tải trang"
                className="h-24 w-36 object-contain pixelated -mb-1"
              />
              <div className="w-full overflow-hidden border-t-[3px] border-b-[2px] border-[#241d18] bg-[#7ea383]">
                <div className="flex w-[calc(100%+32px)] h-2.5 pixel-trail-track">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <span key={idx} className="flex h-full w-8 shrink-0">
                      <span className="h-full w-2 bg-[#527a5b]" />
                      <span className="h-full w-2 bg-[#7ea383]" />
                      <span className="h-full w-1 bg-[#6b442a]" />
                      <span className="h-full w-3 bg-[#7ea383]" />
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Nhãn trạng thái & Thanh tiến độ */}
            <div className="p-4 text-center space-y-2.5">
              <p className="font-pixel text-2xl leading-none text-bamboo-950">
                {label}
              </p>
              <div className="h-3.5 w-full overflow-hidden border-2 border-[#241d18] bg-[#e7decb] shadow-[inset_2px_2px_0_#cfc2a8]">
                <div
                  className="h-full bg-[#b94e2a] border-r-[4px] border-[#f2c068] transition-[width] duration-200 ease-linear"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function PixelNavigationLoader() {
  return (
    <Suspense fallback={null}>
      <PixelNavigationLoaderInner />
    </Suspense>
  );
}
