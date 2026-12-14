"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Xóa",
  cancelLabel = "Hủy",
  onConfirm,
}: ConfirmDialogProps) {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onOpenChange]);

  if (!open || typeof document === "undefined") return null;

  async function handleConfirmClick() {
    try {
      setLoading(true);
      await onConfirm();
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }

  return createPortal(
    <div
      data-top-layer-modal="true"
      className="pointer-events-auto fixed inset-0 z-[1200] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      {/* Nền phủ tối */}
      <div
        className="absolute inset-0 bg-[#1a1410]/70"
        onClick={() => {
          if (!loading) onOpenChange(false);
        }}
      />

      {/* Hộp thoại xác nhận RPG Pixel 16-bit */}
      <div className="pixel-panel relative z-10 w-full max-w-md overflow-hidden bg-[#fffdf7] animate-in fade-in zoom-in-95 duration-150">
        {/* 4 đinh tán góc */}
        <span className="pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 bg-[#241d18]/35" />
        <span className="pointer-events-none absolute top-1.5 right-1.5 h-1.5 w-1.5 bg-[#241d18]/35" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 bg-[#241d18]/35" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 bg-[#241d18]/35" />

        <div className="flex items-start gap-3 border-b-2 border-[#241d18] bg-[#fdf1f0] px-5 py-4">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[2px_2px_0_#241d18]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="confirm-dialog-title"
              className="font-pixel text-2xl leading-tight text-[#7a1f1a]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            aria-label="Đóng hộp thoại"
            className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 hover:bg-[#e7decb] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          <p
            id="confirm-dialog-desc"
            className="text-sm leading-relaxed font-medium text-bamboo-900 whitespace-pre-line"
          >
            {description}
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmClick}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                confirmLabel
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
