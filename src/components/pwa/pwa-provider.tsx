"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "traveldogs:pwa-install-dismissed-at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaProvider() {
  const [isOffline, setIsOffline] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showAndroidBanner, setShowAndroidBanner] = useState(false);
  const [showIosBanner, setShowIosBanner] = useState(false);
  const [openIosGuide, setOpenIosGuide] = useState(false);

  // 1. Đăng ký Service Worker
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        // Bỏ qua nhẹ nếu trình duyệt chặn SW ở chế độ ẩn danh
      });
  }, []);

  // 2. Theo dõi trạng thái Online / Offline
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      toast.success("Đã kết nối mạng trở lại!");
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // 3. Bắt sự kiện cài PWA trên Android/Chrome và phát hiện iOS Safari
  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // iOS Safari standalone flag
      Boolean(
        (window.navigator as Navigator & { standalone?: boolean }).standalone
      );

    if (isStandalone || isDismissedRecently()) return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowAndroidBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // Kiểm tra iOS Safari (không có beforeinstallprompt)
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIosBanner(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  function dismissBanner() {
    setShowAndroidBanner(false);
    setShowIosBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }

  async function handleAndroidInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      toast.success("Đang cài TravelDogs lên màn hình chính!");
    }
    setDeferredPrompt(null);
    setShowAndroidBanner(false);
  }

  return (
    <>
      {/* Thanh báo mất mạng khi đi du lịch vùng sóng yếu */}
      {isOffline && (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-bamboo-950 shadow-sm pt-safe"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Đang ngoại tuyến — hiển thị dữ liệu lưu gần nhất</span>
        </div>
      )}

      {/* Banner cài app trên Mobile (phẳng tối giản với logo 4 chú chó gốc) */}
      {(showAndroidBanner || showIosBanner) && (
        <div className="fixed inset-x-3 bottom-[84px] z-40 mx-auto max-w-md lg:hidden">
          <div className="flex items-center gap-3 rounded-2xl border border-bamboo-200 bg-white p-3 text-bamboo-950 shadow-[var(--shadow-float)]">
            <img
              src="/icons/icon-mark.png"
              alt="TravelDogs"
              className="h-11 w-11 shrink-0 rounded-xl border border-bamboo-200 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold leading-tight text-bamboo-950">
                Cài TravelDogs lên màn hình chính
              </p>
              <p className="text-[11px] text-bamboo-600 leading-snug mt-0.5">
                Mở toàn màn hình như app thật, xem lịch trình nhanh hơn
              </p>
            </div>
            {showAndroidBanner ? (
              <button
                type="button"
                onClick={handleAndroidInstall}
                className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-bamboo-800 px-3 text-xs font-bold text-white active:scale-95 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Cài
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpenIosGuide(true)}
                className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-bamboo-800 px-3 text-xs font-bold text-white active:scale-95 transition cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Hướng dẫn
              </button>
            )}
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Ẩn gợi ý cài app"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-bamboo-500 hover:bg-bamboo-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Sheet hướng dẫn cài PWA cho iPhone Safari */}
      <BottomSheet
        open={openIosGuide}
        onOpenChange={setOpenIosGuide}
        title="Cài TravelDogs trên iPhone"
        description="Chỉ mất 5 giây trên Safari — không cần App Store."
      >
        <div className="space-y-3.5 text-sm text-bamboo-600">
          <div className="flex items-start gap-3 rounded-2xl bg-white border border-bamboo-200 p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bamboo-100 text-bamboo-950">
              <Share className="h-5 w-5" />
            </div>
            <div>
              <p className="font-extrabold">Bước 1: Bấm nút Chia sẻ</p>
              <p className="text-xs text-bamboo-600 mt-0.5">
                Nhấn biểu tượng hình vuông có mũi tên hướng lên ở thanh dưới cùng
                của Safari.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl bg-white border border-bamboo-200 p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bamboo-100 text-bamboo-950">
              <PlusSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="font-extrabold">
                Bước 2: Chọn &ldquo;Thêm vào MH chính&rdquo;
              </p>
              <p className="text-xs text-bamboo-600 mt-0.5">
                Cuộn xuống và chọn <strong>Thêm vào MH chính</strong> (Add to
                Home Screen), sau đó bấm <strong>Thêm</strong>.
              </p>
            </div>
          </div>

          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              setOpenIosGuide(false);
              dismissBanner();
            }}
          >
            Đã hiểu
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
