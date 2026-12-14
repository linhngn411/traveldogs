"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "pixelarticons/react";
import { cn } from "@/lib/utils";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

export interface ZoomableImageStageProps {
  src: string;
  alt: string;
  /** Chặn click bong bóng ra backdrop ngoài khi người dùng đang thao tác trên ảnh */
  onBackgroundClick?: () => void;
  /** Hiện cụm nút +, -, 100% nổi gọn ở đáy */
  showZoomControls?: boolean;
  className?: string;
}

/**
 * Khung xem ảnh hỗ trợ thu phóng mượt dùng chung (cho Lightbox hóa đơn, xem trước ảnh trước khi tải lên...):
 * - Pinch 2 ngón neo đúng tâm giữa 2 ngón, tự kẹp biên & trượt mượt về chính giữa khi thu nhỏ về 1x
 * - Kéo 1 ngón / kéo chuột khi đang phóng to
 * - Chạm đúp / double-click phóng to 2.5x ngay tại điểm chạm hoặc thu về 1x
 * - Cuộn chuột (wheel) + nút -, 100%, + gọn ở đáy
 */
export function ZoomableImageStage({
  src,
  alt,
  onBackgroundClick,
  showZoomControls = true,
  className,
}: ZoomableImageStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
  const touchPanRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
  const pinchRef = useRef({
    active: false,
    startDist: 1,
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    startMidX: 0,
    startMidY: 0,
  });
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });

  const isLoaded = loadedSrc === src;

  const clampPan = useCallback(
    (nextPan: { x: number; y: number }, targetZoom: number) => {
      if (targetZoom <= 1.001) return { x: 0, y: 0 };
      const stage = stageRef.current;
      const img = imgRef.current;
      if (!stage || !img) return nextPan;
      const maxX = Math.max(
        0,
        (img.offsetWidth * targetZoom - stage.clientWidth) / 2
      );
      const maxY = Math.max(
        0,
        (img.offsetHeight * targetZoom - stage.clientHeight) / 2
      );
      return {
        x: Math.max(-maxX, Math.min(maxX, nextPan.x)),
        y: Math.max(-maxY, Math.min(maxY, nextPan.y)),
      };
    },
    []
  );

  const commitTransform = useCallback(
    (nextZoom: number, nextPan: { x: number; y: number }) => {
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    },
    []
  );

  const resetZoom = useCallback(() => {
    setIsInteracting(false);
    commitTransform(1, { x: 0, y: 0 });
  }, [commitTransform]);

  const applyZoom = useCallback(
    (nextZoom: number, focalPoint?: { clientX: number; clientY: number }) => {
      const clamped = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number(nextZoom.toFixed(3)))
      );
      if (clamped <= 1.01) {
        commitTransform(1, { x: 0, y: 0 });
        return;
      }

      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      let rawPan = prevPan;

      if (focalPoint && stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        const midX = focalPoint.clientX - (rect.left + rect.width / 2);
        const midY = focalPoint.clientY - (rect.top + rect.height / 2);
        const ratio = clamped / prevZoom;
        rawPan = {
          x: midX - (midX - prevPan.x) * ratio,
          y: midY - (midY - prevPan.y) * ratio,
        };
      } else if (prevZoom > 1) {
        const ratio = (clamped - 1) / (prevZoom - 1);
        rawPan = {
          x: prevPan.x * ratio,
          y: prevPan.y * ratio,
        };
      }

      commitTransform(clamped, clampPan(rawPan, clamped));
    },
    [clampPan, commitTransform]
  );

  useEffect(() => {
    resetZoom();
  }, [src, resetZoom]);

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsInteracting(false);
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    applyZoom(zoomRef.current + delta, {
      clientX: e.clientX,
      clientY: e.clientY,
    });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    if (zoomRef.current <= 1) return;
    setIsInteracting(true);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch" || !dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    const nextPan = clampPan(
      {
        x: dragRef.current.originX + dx,
        y: dragRef.current.originY + dy,
      },
      zoomRef.current
    );
    panRef.current = nextPan;
    setPan(nextPan);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsInteracting(false);
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      touchPanRef.current.active = false;
      dragRef.current.active = false;
      setIsInteracting(true);

      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const rect = stageRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : 0;
      const centerY = rect ? rect.top + rect.height / 2 : 0;

      pinchRef.current = {
        active: true,
        startDist: Math.hypot(dx, dy) || 1,
        startZoom: zoomRef.current,
        startPan: { ...panRef.current },
        startMidX: (t0.clientX + t1.clientX) / 2 - centerX,
        startMidY: (t0.clientY + t1.clientY) / 2 - centerY,
      };
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = Date.now();
      const tapDist = Math.hypot(
        touch.clientX - lastTapRef.current.x,
        touch.clientY - lastTapRef.current.y
      );
      if (now - lastTapRef.current.time < 280 && tapDist < 36) {
        touchPanRef.current.active = false;
        setIsInteracting(false);
        if (zoomRef.current > 1.05) {
          resetZoom();
        } else {
          applyZoom(2.5, { clientX: touch.clientX, clientY: touch.clientY });
        }
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        return;
      }
      lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };

      if (zoomRef.current > 1.01) {
        setIsInteracting(true);
        touchPanRef.current = {
          active: true,
          startX: touch.clientX,
          startY: touch.clientY,
          originX: panRef.current.x,
          originY: panRef.current.y,
        };
      }
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (pinchRef.current.active && e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchRef.current.startDist;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchRef.current.startZoom * ratio)
      );

      if (nextZoom <= 1.005) {
        commitTransform(1, { x: 0, y: 0 });
        return;
      }

      const rect = stageRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : 0;
      const centerY = rect ? rect.top + rect.height / 2 : 0;
      const midX = (t0.clientX + t1.clientX) / 2 - centerX;
      const midY = (t0.clientY + t1.clientY) / 2 - centerY;
      const scaleRatio = nextZoom / pinchRef.current.startZoom;

      const rawPan = {
        x:
          midX -
          (pinchRef.current.startMidX - pinchRef.current.startPan.x) *
            scaleRatio,
        y:
          midY -
          (pinchRef.current.startMidY - pinchRef.current.startPan.y) *
            scaleRatio,
      };

      commitTransform(nextZoom, clampPan(rawPan, nextZoom));
      return;
    }

    if (
      touchPanRef.current.active &&
      e.touches.length === 1 &&
      zoomRef.current > 1
    ) {
      const touch = e.touches[0];
      const nextPan = clampPan(
        {
          x:
            touchPanRef.current.originX +
            (touch.clientX - touchPanRef.current.startX),
          y:
            touchPanRef.current.originY +
            (touch.clientY - touchPanRef.current.startY),
        },
        zoomRef.current
      );
      panRef.current = nextPan;
      setPan(nextPan);
    }
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    if (pinchRef.current.active) {
      pinchRef.current.active = false;
      if (e.touches.length === 1) {
        if (zoomRef.current > 1.05) {
          const remaining = e.touches[0];
          touchPanRef.current = {
            active: true,
            startX: remaining.clientX,
            startY: remaining.clientY,
            originX: panRef.current.x,
            originY: panRef.current.y,
          };
          return;
        }
        setIsInteracting(false);
        commitTransform(1, { x: 0, y: 0 });
        return;
      }
      setIsInteracting(false);
      if (zoomRef.current <= 1.05) {
        commitTransform(1, { x: 0, y: 0 });
      } else {
        commitTransform(
          zoomRef.current,
          clampPan(panRef.current, zoomRef.current)
        );
      }
      return;
    }

    if (touchPanRef.current.active) {
      touchPanRef.current.active = false;
      if (e.touches.length === 0) {
        setIsInteracting(false);
        if (zoomRef.current <= 1.05) {
          commitTransform(1, { x: 0, y: 0 });
        } else {
          commitTransform(
            zoomRef.current,
            clampPan(panRef.current, zoomRef.current)
          );
        }
      }
    }
  }

  return (
    <div
      ref={stageRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && zoomRef.current <= 1.01) {
          onBackgroundClick?.();
        }
      }}
      className={cn(
        "relative flex min-h-0 flex-1 items-center justify-center overflow-hidden select-none touch-none",
        zoom > 1 ? "cursor-grab active:cursor-grabbing" : "",
        className
      )}
    >
      <img
        key={src}
        ref={(el) => {
          imgRef.current = el;
          if (el && el.complete && el.naturalWidth > 0 && loadedSrc !== src) {
            setLoadedSrc(src);
          }
        }}
        src={src}
        alt={alt}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={() => setLoadedSrc(src)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setIsInteracting(false);
          if (zoomRef.current > 1.05) resetZoom();
          else
            applyZoom(2.5, {
              clientX: e.clientX,
              clientY: e.clientY,
            });
        }}
        onClick={(e) => e.stopPropagation()}
        style={
          isLoaded
            ? {
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }
            : undefined
        }
        className={cn(
          "max-h-full max-w-full object-contain",
          isLoaded ? "opacity-100" : "opacity-0",
          isLoaded &&
            (isInteracting
              ? "transition-none"
              : "transition-[opacity,transform] duration-200 ease-out")
        )}
      />

      {showZoomControls && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 border-2 border-white/35 bg-black/65 p-1 backdrop-blur-sm"
        >
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => {
              setIsInteracting(false);
              applyZoom(zoomRef.current - 0.5);
            }}
            aria-label="Thu nhỏ"
            title="Thu nhỏ"
            className="flex h-8 w-8 items-center justify-center border border-white/25 bg-black/40 text-white hover:bg-black/75 disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            title="Về kích thước gốc"
            className="min-w-[48px] px-2 text-center font-pixel text-base leading-none text-[#f2c068] tabular-nums hover:text-white cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => {
              setIsInteracting(false);
              applyZoom(zoomRef.current + 0.5);
            }}
            aria-label="Phóng to"
            title="Phóng to"
            className="flex h-8 w-8 items-center justify-center border border-white/25 bg-black/40 text-white hover:bg-black/75 disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
