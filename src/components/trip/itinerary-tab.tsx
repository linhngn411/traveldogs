"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarDays,
  CloudRain,
  Droplets,
  GripVertical,
  Loader2,
  MapPin,
  Navigation,
  Paperclip,
  Plus,
  Route,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Close as X,
  Cloud,
  CloudSun,
  Download,
  ListBox,
  Pencil,
  Receipt,
  Snowflake,
  SortVertical,
  Sun,
  Trash,
  Wind,
  Zap,
} from "pixelarticons/react";
import type {
  ActivityType,
  Attachment,
  Expense,
  ItineraryItem,
  SavedPlace,
  TripDay,
  TripMember,
} from "@/types/database";
import {
  CATEGORY_META,
  cn,
  formatTime24,
  formatVnd,
} from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PixelSelect } from "@/components/ui/pixel-select";
import { PixelDateInput } from "@/components/ui/pixel-date-input";
import { Time24Input } from "@/components/ui/time-24-input";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/app-icons";
import { VndInput } from "@/components/ui/vnd-input";
import { MediaLightbox } from "@/components/trip/media-lightbox";
import { ActivityMosaicOverlay } from "@/components/trip/media-mosaic-grid";
import { MediaUploadSheet } from "@/components/trip/media-upload-sheet";
import { UserDogAvatar } from "@/components/pixel/dog-avatars";
import { getAttachmentMediaUrls } from "@/lib/media-url";
import type { UploadJobInput } from "@/components/trip/upload-queue";
import type { RouteStop } from "@/lib/route-optimizer";
import {
  describeWmoWeatherCode,
  pickHourlyWeatherForTime,
  type DayWeatherInfo,
  type HourlyWeatherPoint,
  type WeatherApiResponse,
  type WeatherIconKind,
} from "@/lib/weather";

interface ItineraryTabProps {
  tripId: string;
  canEdit: boolean;
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  expenses: Expense[];
  attachments: Attachment[];
  members: TripMember[];
  selectedDayId: string;
  focusedItemId?: string | null;
  tripRouteStops: RouteStop[];
  onSelectDay: (dayId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenPlaceOnMap: (itemId: string, placeId: string) => void;
  onDirectToPlaceOnMap: (
    destinationPlaceId: string,
    originPlaceId?: string | null
  ) => void;
  onOpenRoute: (stops: RouteStop[], day?: TripDay) => void;
  onOpenAddItem: (dayId: string) => void;
  onAddExpenseForItem: (item: ItineraryItem) => void;
  onOpenGalleryForItem?: (itemId: string) => void;
  onQuickUploadForItem?: (item: ItineraryItem, files: File[]) => void;
  onEnqueueUpload?: (jobs: UploadJobInput[]) => void;
  onRetryUpload?: (id: string) => void;
  onCancelUpload?: (id: string) => void;
}

function WeatherPixelIcon({
  kind,
  className,
}: {
  kind: WeatherIconKind;
  className?: string;
}) {
  switch (kind) {
    case "sun":
      return <Sun className={cn("text-[#c97a16]", className)} />;
    case "partly-cloudy":
      return <CloudSun className={cn("text-[#b96b20]", className)} />;
    case "cloud":
      return <Cloud className={cn("text-[#4c6473]", className)} />;
    case "fog":
      return <Wind className={cn("text-[#5a6c75]", className)} />;
    case "rain":
      return <CloudRain className={cn("text-[#245c82]", className)} />;
    case "storm":
      return <Zap className={cn("text-[#8a3b1a]", className)} />;
    case "snow":
      return <Snowflake className={cn("text-[#2f6d91]", className)} />;
  }
}

const TIMELINE_NODE_THEME: Record<
  ActivityType,
  { nodeBg: string; iconColor: string }
> = {
  food: { nodeBg: "bg-[#faefe3]", iconColor: "text-[#9c4621]" },
  coffee: { nodeBg: "bg-[#f4ece2]", iconColor: "text-[#6b442a]" },
  photo: { nodeBg: "bg-[#e7f2ec]", iconColor: "text-[#2e5b45]" },
  travel: { nodeBg: "bg-[#e5f0f4]", iconColor: "text-[#245166]" },
  hotel: { nodeBg: "bg-[#f1ecf6]", iconColor: "text-[#5b3f75]" },
  shop: { nodeBg: "bg-[#fbf1dc]", iconColor: "text-[#8a5b14]" },
  night: { nodeBg: "bg-[#eaedf6]", iconColor: "text-[#354470]" },
  sleep: { nodeBg: "bg-[#ece8e1]", iconColor: "text-[#554b41]" },
  other: { nodeBg: "bg-[#efe7d6]", iconColor: "text-[#554b41]" },
};

interface ItineraryCardProps {
  item: ItineraryItem;
  place?: SavedPlace;
  thumbnailUrl?: string | null;
  actualSpentVnd: number;
  expenseCount: number;
  attachmentCount: number;
  hasUploadingMedia?: boolean;
  hourlyWeather?: HourlyWeatherPoint | null;
  canEdit: boolean;
  isEditMode: boolean;
  isLast: boolean;
  isFocused?: boolean;
  onOpenDetail: () => void;
  onDeleteRequest: () => void;
  onAddExpense: () => void;
  onOpenExpenses?: () => void;
  onOpenGallery?: () => void;
  onQuickUploadMedia?: () => void;
  onOpenMap: (itemId: string, placeId: string) => void;
}

function ItineraryTimelineCard({
  item,
  place,
  thumbnailUrl,
  actualSpentVnd,
  expenseCount,
  attachmentCount,
  hasUploadingMedia = false,
  hourlyWeather,
  canEdit,
  isEditMode,
  isLast,
  isFocused = false,
  onOpenDetail,
  onDeleteRequest,
  onAddExpense,
  onOpenExpenses,
  onOpenGallery,
  onQuickUploadMedia,
  onOpenMap,
  isDragging = false,
  dragHandle,
}: ItineraryCardProps & {
  isDragging?: boolean;
  dragHandle?: React.ReactNode;
}) {
  const [thumbLoaded, setThumbLoaded] = useState(false);

  useEffect(() => {
    setThumbLoaded(false);
  }, [thumbnailUrl]);

  const meta = CATEGORY_META[item.type] ?? CATEGORY_META.other;
  const nodeTheme = TIMELINE_NODE_THEME[item.type] ?? TIMELINE_NODE_THEME.other;
  const hourlyDesc = hourlyWeather
    ? describeWmoWeatherCode(hourlyWeather.weatherCode)
    : null;

  function handleCardClick() {
    if (isEditMode) {
      onOpenDetail();
      return;
    }
    if (place) {
      onOpenMap(item.id, place.id);
    } else {
      onOpenDetail();
    }
  }

  return (
    <div
      data-itinerary-item-id={item.id}
      className={cn("flex items-stretch gap-2.5", !isLast && "pb-3")}
    >
      {/* CỘT TIMELINE DỌC THẲNG HÀNG TUYỆT ĐỐI: Node Icon ngang tâm tiêu đề + Giờ + Nhiệt độ + Đường nối xuyên suốt */}
      <div className="flex w-[50px] shrink-0 flex-col items-center select-none">
        <div
          title={meta.label}
          className={cn(
            "mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-none border-2 border-[#241d18] transition",
            isFocused
              ? "bg-[#b94e2a] text-[#fffdf7] shadow-[2px_2px_0_#241d18]"
              : cn(nodeTheme.nodeBg, nodeTheme.iconColor, "shadow-[2px_2px_0_#241d18]")
          )}
        >
          <CategoryIcon category={item.type} className="h-4 w-4" />
        </div>

        <span className="mt-1.5 font-sans text-xs font-extrabold leading-none tracking-tight tabular-nums text-[#241d18]">
          {formatTime24(item.start_time)}
        </span>

        {hourlyWeather && hourlyDesc && (
          <span
            title={`${hourlyDesc.label} · ${hourlyWeather.tempC}°C${
              hourlyWeather.rainProb !== null ? ` · Mưa ${hourlyWeather.rainProb}%` : ""
            }`}
            className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold leading-none text-[#2f5d73] tabular-nums"
          >
            <WeatherPixelIcon kind={hourlyDesc.icon} className="h-3 w-3 shrink-0" />
            <span>{hourlyWeather.tempC}°</span>
          </span>
        )}

        {!isLast && (
          <div className="mt-1.5 -mb-3 w-[2px] flex-1 min-h-[12px] bg-[#241d18]/30" />
        )}
      </div>

      {/* THẺ HOẠT ĐỘNG SẠCH GỌN — Căn đỉnh khớp 100% với trục timeline */}
      <div
        className={cn(
          "group/card relative flex min-w-0 flex-1 flex-col overflow-hidden border-2 border-[#241d18] transition",
          thumbnailUrl ? "min-h-[212px] sm:min-h-[228px]" : "min-h-[82px]",
          isEditMode
            ? "border-dashed bg-[#fffcf4] shadow-[2px_2px_0_#6b442a]"
            : "bg-[#fffdf7] shadow-[2px_2px_0_#241d18] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0_#241d18]",
          isFocused && "border-solid border-[#b94e2a] ring-2 ring-[#b94e2a]/35",
          isDragging && "z-30 shadow-[5px_5px_0_#241d18] ring-2 ring-[#b94e2a] opacity-95"
        )}
      >
        {/* Ảnh thumbnail tràn toàn bộ nền thẻ (skeleton + fade-in giống Gallery, không lớp phủ đen) */}
        {thumbnailUrl && (
          <>
            {!thumbLoaded && (
              <div
                aria-hidden="true"
                className="pixel-skeleton pointer-events-none absolute inset-0 border-0"
              />
            )}
            <img
              ref={(el) => {
                if (el && el.complete && el.naturalWidth > 0 && !thumbLoaded) {
                  setThumbLoaded(true);
                }
              }}
              src={thumbnailUrl}
              alt={`Thumbnail ${item.title}`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setThumbLoaded(true)}
              onError={() => setThumbLoaded(true)}
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-300 group-hover/card:scale-[1.03]",
                thumbLoaded ? "opacity-100" : "opacity-0"
              )}
            />
          </>
        )}

        {/* Dải thao tác chỉ xuất hiện khi bật CHẾ ĐỘ CHỈNH SỬA */}
        {isEditMode && (
          <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#241d18]/15 bg-[#f6ecd9] px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[11px] font-bold text-bamboo-700">
              {dragHandle ?? (
                <span className="text-[10px] font-bold text-bamboo-600">
                  {meta.label}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDetail();
                }}
                className="inline-flex h-7 items-center gap-1 border border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-extrabold text-[#6b442a] hover:bg-[#efe4ce] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Sửa</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteRequest();
                }}
                aria-label="Xóa hoạt động"
                className="inline-flex h-7 w-7 items-center justify-center border border-[#b44c43] bg-[#fdf0ef] text-[#b44c43] hover:bg-[#fae0de] cursor-pointer"
              >
                <Trash className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Vùng trống trên cùng khi có ảnh nền — bấm vào để mở ảnh hoạt động */}
        {thumbnailUrl && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isEditMode) {
                onOpenDetail();
              } else {
                onOpenGallery?.();
              }
            }}
            aria-label={`Xem ảnh của ${item.title}`}
            title="Bấm xem ảnh của hoạt động"
            className="relative z-10 flex-1 min-h-[104px] sm:min-h-[116px] w-full cursor-pointer"
          />
        )}

        {/* Thân thẻ — Nội dung bên trái, nút Hình ảnh & Chi phí xếp chồng bên phải */}
        <div
          className={cn(
            "relative z-10 flex min-w-0 items-center justify-between gap-2.5 px-3 py-2.5 cursor-pointer",
            !thumbnailUrl && "flex-1"
          )}
          onClick={handleCardClick}
        >
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
            <div className="space-y-1">
              <h3
                className={cn(
                  "min-w-0 text-[15px] font-extrabold leading-snug break-words",
                  thumbnailUrl
                    ? "text-white [text-shadow:0_2px_6px_rgba(0,0,0,1),0_0_8px_rgba(0,0,0,0.95),1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]"
                    : "text-bamboo-950"
                )}
              >
                {item.title}
              </h3>

              {place && (
                <p
                  className={cn(
                    "flex items-center gap-1 text-xs font-bold min-w-0",
                    thumbnailUrl
                      ? "text-[#e0f6ff] [text-shadow:0_2px_6px_rgba(0,0,0,1),0_0_8px_rgba(0,0,0,0.95),1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]"
                      : "text-[#2f5d73]"
                  )}
                >
                  <MapPin
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      thumbnailUrl &&
                        "drop-shadow-[0_1px_3px_rgba(0,0,0,1)]"
                    )}
                  />
                  <span className="truncate">{place.name}</span>
                </p>
              )}

              {item.note && (
                <p
                  className={cn(
                    "text-xs leading-relaxed line-clamp-2",
                    thumbnailUrl
                      ? "font-bold text-white [text-shadow:0_2px_6px_rgba(0,0,0,1),0_0_8px_rgba(0,0,0,0.95),1px_1px_0_#000,-1px_-1px_0_#000]"
                      : "text-bamboo-600"
                  )}
                >
                  {item.note}
                </p>
              )}
            </div>

            {(actualSpentVnd > 0 ||
              item.estimated_cost_vnd > 0 ||
              item.transport ||
              item.pre_book ||
              attachmentCount > 0) && (
              <div
                className={cn(
                  "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-extrabold tabular-nums pt-0.5",
                  thumbnailUrl
                    ? "text-white [text-shadow:0_2px_6px_rgba(0,0,0,1),0_0_8px_rgba(0,0,0,0.95),1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]"
                    : "font-bold text-bamboo-600"
                )}
              >
                {actualSpentVnd > 0 ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 font-extrabold",
                      thumbnailUrl ? "text-[#b6f7d2]" : "text-[#2e5b45]"
                    )}
                  >
                    <Wallet
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        thumbnailUrl &&
                          "drop-shadow-[0_1px_3px_rgba(0,0,0,1)]"
                      )}
                    />
                    {formatVnd(actualSpentVnd)}
                  </span>
                ) : item.estimated_cost_vnd > 0 ? (
                  <span>~{formatVnd(item.estimated_cost_vnd)}</span>
                ) : (
                  <span
                    className={
                      thumbnailUrl ? "text-white" : "text-bamboo-500"
                    }
                  >
                    {meta.label}
                  </span>
                )}

                {item.transport && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.transport}</span>
                  </>
                )}

                {item.pre_book && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        thumbnailUrl ? "text-[#f2c068]" : "text-[#b94e2a]"
                      }
                    >
                      Đặt trước
                    </span>
                  </>
                )}

                {attachmentCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Paperclip
                        className={cn(
                          "h-3 w-3 shrink-0",
                          thumbnailUrl &&
                            "drop-shadow-[0_1px_3px_rgba(0,0,0,1)]"
                        )}
                      />
                      {attachmentCount}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {!isEditMode &&
            (canEdit || attachmentCount > 0 || expenseCount > 0) && (
              <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                {attachmentCount > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenGallery?.();
                    }}
                    title={`Xem ${attachmentCount} ảnh/video của hoạt động này`}
                    className="inline-flex h-8 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-none border-2 border-[#2f5d73] bg-[#e5f0f4] px-2 text-xs font-extrabold text-[#1e4354] shadow-[2px_2px_0_#162920] hover:bg-[#d4e7ee] active:translate-y-[1px] transition cursor-pointer tabular-nums"
                  >
                    <Camera className="h-4 w-4 shrink-0" />
                    <span>{attachmentCount}</span>
                    {hasUploadingMedia && (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#b94e2a]" />
                    )}
                  </button>
                ) : (
                  canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickUploadMedia?.();
                      }}
                      title="Thêm nhanh ảnh / video cho hoạt động này"
                      aria-label="Thêm ảnh hoặc video cho hoạt động này"
                      className="inline-flex h-8 min-w-[44px] shrink-0 items-center justify-center rounded-none border-2 border-[#2f5d73] bg-[#e5f0f4] px-2 text-[#1e4354] shadow-[2px_2px_0_#162920] hover:bg-[#d4e7ee] active:translate-y-[1px] transition cursor-pointer"
                    >
                      <Camera className="h-4 w-4 shrink-0" />
                    </button>
                  )
                )}

                {expenseCount > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenExpenses?.();
                    }}
                    title={`Xem ${expenseCount} khoản chi phí của hoạt động này`}
                    className="inline-flex h-8 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-none border-2 border-[#2e5b45] bg-[#e7f1ea] px-2 text-xs font-extrabold text-[#1f4232] shadow-[2px_2px_0_#162920] hover:bg-[#d6e8dc] active:translate-y-[1px] transition cursor-pointer tabular-nums"
                  >
                    <Receipt className="h-4 w-4 shrink-0" />
                    <span>{expenseCount}</span>
                  </button>
                ) : (
                  canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddExpense();
                      }}
                      title="Ghi chi phí & Bill cho hoạt động này"
                      aria-label="Ghi chi phí cho hoạt động này"
                      className="inline-flex h-8 min-w-[44px] shrink-0 items-center justify-center rounded-none border-2 border-[#2e5b45] bg-[#e7f1ea] px-2 text-[#1f4232] shadow-[2px_2px_0_#162920] hover:bg-[#d6e8dc] active:translate-y-[1px] transition cursor-pointer"
                    >
                      <Receipt className="h-4 w-4 shrink-0" />
                    </button>
                  )
                )}
              </div>
            )}
        </div>
      </div>
    </div>
  );
}

function SortableItineraryCard(props: ItineraryCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.item.id, disabled: !props.isEditMode });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <ItineraryTimelineCard
        {...props}
        isDragging={isDragging}
        dragHandle={
          props.isEditMode ? (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label="Kéo để đổi thứ tự"
              title="Giữ và kéo để đổi thứ tự"
              className="inline-flex h-6 touch-none items-center gap-1 px-1 text-[11px] font-bold text-bamboo-700 hover:bg-[#e7decb] hover:text-bamboo-950 cursor-grab"
            >
              <GripVertical className="h-3.5 w-3.5" />
              <span>Kéo sắp xếp</span>
            </button>
          ) : null
        }
      />
    </div>
  );
}

function SortableDayManageRow({
  day,
  index,
  total,
  itemCount,
  disabled,
  onMove,
  onEdit,
  onDelete,
}: {
  day: TripDay;
  index: number;
  total: number;
  itemCount: number;
  disabled: boolean;
  onMove: (fromIdx: number, toIdx: number) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: day.id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "pixel-panel-sm flex items-center gap-2 px-2.5 py-2",
        isDragging && "z-30 opacity-95 ring-2 ring-[#b94e2a]"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label="Kéo để đổi vị trí ngày"
        className="flex h-9 w-7 shrink-0 touch-none items-center justify-center rounded-lg text-bamboo-500 hover:bg-bamboo-100 hover:text-bamboo-950 cursor-grab disabled:opacity-40"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-bamboo-950">
          {day.label}
        </p>
        <p className="text-[11px] text-bamboo-600 tabular-nums">
          {day.date
            ? new Date(`${day.date}T00:00:00`).toLocaleDateString("vi-VN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })
            : "Chưa đặt ngày dương lịch"}{" "}
          · {itemCount} hoạt động
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={disabled || index === 0}
          onClick={() => onMove(index, index - 1)}
          aria-label="Đưa ngày lên trước"
          title="Đưa lên trước"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-bamboo-200 bg-bamboo-50 text-bamboo-950 hover:bg-bamboo-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled || index === total - 1}
          onClick={() => onMove(index, index + 1)}
          aria-label="Đưa ngày xuống sau"
          title="Đưa xuống sau"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-bamboo-200 bg-bamboo-50 text-bamboo-950 hover:bg-bamboo-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onEdit}
          aria-label="Sửa ngày"
          title="Sửa tên & ngày dương lịch"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-bamboo-200 bg-white text-bamboo-800 hover:bg-brand-soft cursor-pointer disabled:opacity-40"
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onDelete}
          aria-label="Xóa ngày"
          title="Xóa ngày này"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-40"
        >
          <Trash className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function ItineraryTab({
  tripId,
  canEdit,
  days,
  items,
  places,
  expenses,
  attachments,
  members,
  selectedDayId,
  focusedItemId,
  tripRouteStops,
  onSelectDay,
  onRefresh,
  onOpenPlaceOnMap,
  onDirectToPlaceOnMap,
  onOpenRoute,
  onOpenAddItem,
  onAddExpenseForItem,
  onOpenGalleryForItem,
  onQuickUploadForItem,
  onEnqueueUpload,
  onRetryUpload,
  onCancelUpload,
}: ItineraryTabProps) {
  const quickMediaInputRef = useRef<HTMLInputElement | null>(null);
  const quickMediaItemRef = useRef<ItineraryItem | null>(null);
  const [mosaicItemId, setMosaicItemId] = useState<string | null>(null);
  const [lightboxActiveId, setLightboxActiveId] = useState<string | null>(null);
  const [uploadSheetItem, setUploadSheetItem] = useState<ItineraryItem | null>(
    null
  );
  const [viewMode, setViewMode] = useState<"day" | "all">("day");
  const [isEditMode, setIsEditMode] = useState(false);
  const [weatherData, setWeatherData] = useState<WeatherApiResponse | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [localOrderIds, setLocalOrderIds] = useState<string[] | null>(null);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Day sheet
  const [openAddDay, setOpenAddDay] = useState(false);
  const [newDayLabel, setNewDayLabel] = useState("");
  const [newDayDate, setNewDayDate] = useState("");
  const [newDayPosition, setNewDayPosition] = useState<"start" | "end">("end");
  const [addingDay, setAddingDay] = useState(false);

  // Manage / Edit / Reorder Days state
  const [openManageDays, setOpenManageDays] = useState(false);
  const [localDayOrderIds, setLocalDayOrderIds] = useState<string[] | null>(null);
  const [reorderingDays, setReorderingDays] = useState(false);
  const [editingDay, setEditingDay] = useState<TripDay | null>(null);
  const [editDayLabel, setEditDayLabel] = useState("");
  const [editDayDate, setEditDayDate] = useState("");
  const [savingDay, setSavingDay] = useState(false);
  const [deletingDayId, setDeletingDayId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const orderedDays = useMemo(() => {
    if (!localDayOrderIds) return days;
    const rank = new Map(localDayOrderIds.map((id, idx) => [id, idx]));
    return [...days].sort(
      (a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999)
    );
  }, [days, localDayOrderIds]);

  const activeDayId = selectedDayId || orderedDays[0]?.id || "";

  const lastScrolledFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!focusedItemId || lastScrolledFocusIdRef.current === focusedItemId) {
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      const escapedId =
        typeof window.CSS?.escape === "function"
          ? window.CSS.escape(focusedItemId)
          : focusedItemId;
      const targetEl = document.querySelector<HTMLElement>(
        `[data-itinerary-item-id="${escapedId}"]`
      );
      if (targetEl) {
        lastScrolledFocusIdRef.current = focusedItemId;
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusedItemId, activeDayId, viewMode]);

  const placeById = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  const expensesByItemId = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const e of expenses) {
      if (!e.itinerary_item_id) continue;
      const list = map.get(e.itinerary_item_id) ?? [];
      list.push(e);
      map.set(e.itinerary_item_id, list);
    }
    return map;
  }, [expenses]);

  const spentByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const [itemId, list] of expensesByItemId.entries()) {
      map.set(
        itemId,
        list.reduce((sum, e) => sum + e.amount_vnd, 0)
      );
    }
    return map;
  }, [expensesByItemId]);

  const memberById = useMemo(
    () => new Map(members.map((m) => [m.user_id, m])),
    [members]
  );

  const receiptsByExpenseId = useMemo(() => {
    const map = new Map<string, Attachment[]>();
    for (const a of attachments) {
      if (!a.expense_id) continue;
      const list = map.get(a.expense_id) ?? [];
      list.push(a);
      map.set(a.expense_id, list);
    }
    return map;
  }, [attachments]);

  const [expensePopupItemId, setExpensePopupItemId] = useState<string | null>(
    null
  );
  const [expensePopupPage, setExpensePopupPage] = useState(0);
  const [selectedPopupExpenseId, setSelectedPopupExpenseId] = useState<
    string | null
  >(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    id: string;
    url: string;
    downloadUrl: string | null;
    title: string;
  } | null>(null);
  const [deletingReceiptId, setDeletingReceiptId] = useState<string | null>(
    null
  );

  async function handleDeleteReceiptInPopup(attachmentId: string) {
    setDeletingReceiptId(attachmentId);
    try {
      const res = await fetch(
        `/api/trips/${tripId}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        toast.error("Không thể xóa ảnh hóa đơn");
        return;
      }
      toast.success("Đã xóa ảnh hóa đơn");
      setReceiptPreview((prev) => (prev?.id === attachmentId ? null : prev));
      await onRefresh();
    } finally {
      setDeletingReceiptId(null);
    }
  }

  const expensePopupItem = useMemo(
    () =>
      expensePopupItemId
        ? items.find((i) => i.id === expensePopupItemId) ?? null
        : null,
    [items, expensePopupItemId]
  );

  const expensePopupList = useMemo(
    () =>
      expensePopupItemId ? expensesByItemId.get(expensePopupItemId) ?? [] : [],
    [expensesByItemId, expensePopupItemId]
  );

  const activePopupExpense = useMemo(() => {
    if (expensePopupList.length === 0) return null;
    if (selectedPopupExpenseId) {
      return (
        expensePopupList.find((e) => e.id === selectedPopupExpenseId) ?? null
      );
    }
    if (expensePopupList.length === 1) {
      return expensePopupList[0];
    }
    return null;
  }, [expensePopupList, selectedPopupExpenseId]);

  const activePopupExpenseIdx = activePopupExpense
    ? expensePopupList.findIndex((e) => e.id === activePopupExpense.id)
    : -1;

  const EXPENSES_PER_PAGE = 2;
  const expensePopupTotalPages = Math.max(
    1,
    Math.ceil(expensePopupList.length / EXPENSES_PER_PAGE)
  );
  const safeExpensePopupPage = Math.min(
    expensePopupPage,
    expensePopupTotalPages - 1
  );
  const visiblePopupExpenses = expensePopupList.slice(
    safeExpensePopupPage * EXPENSES_PER_PAGE,
    safeExpensePopupPage * EXPENSES_PER_PAGE + EXPENSES_PER_PAGE
  );

  function openItemExpenses(itemId: string) {
    const list = expensesByItemId.get(itemId) ?? [];
    setExpensePopupPage(0);
    setSelectedPopupExpenseId(list.length === 1 ? list[0].id : null);
    setExpensePopupItemId(itemId);
  }

  const attachmentById = useMemo(
    () => new Map(attachments.map((a) => [a.id, a])),
    [attachments]
  );

  function getItemThumbnailUrl(item: ItineraryItem): string | null {
    if (!item.thumbnail_attachment_id) return null;
    const att = attachmentById.get(item.thumbnail_attachment_id);
    if (!att) return null;
    return getAttachmentMediaUrls(att).thumbUrl;
  }

  const galleryAttachmentsByItemId = useMemo(() => {
    const map = new Map<string, Attachment[]>();
    for (const a of attachments) {
      if (!a.itinerary_item_id || a.kind === "receipt") continue;
      const list = map.get(a.itinerary_item_id) ?? [];
      list.push(a);
      map.set(a.itinerary_item_id, list);
    }
    return map;
  }, [attachments]);

  const attachCountByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const [itemId, list] of galleryAttachmentsByItemId.entries()) {
      map.set(itemId, list.length);
    }
    return map;
  }, [galleryAttachmentsByItemId]);

  function openItemMosaic(itemId: string) {
    const list = galleryAttachmentsByItemId.get(itemId) ?? [];
    if (list.length > 0) {
      setMosaicItemId(itemId);
      return;
    }
    onOpenGalleryForItem?.(itemId);
  }

  const mosaicItem = useMemo(
    () => (mosaicItemId ? items.find((i) => i.id === mosaicItemId) ?? null : null),
    [items, mosaicItemId]
  );

  const mosaicDay = useMemo(
    () => (mosaicItem ? days.find((d) => d.id === mosaicItem.day_id) ?? null : null),
    [days, mosaicItem]
  );

  const mosaicPlace = useMemo(
    () =>
      mosaicItem?.place_id ? placeById.get(mosaicItem.place_id) ?? null : null,
    [placeById, mosaicItem]
  );

  const mosaicAttachments = useMemo(() => {
    const list = mosaicItemId
      ? galleryAttachmentsByItemId.get(mosaicItemId) ?? []
      : [];
    return [...list].sort((a, b) => {
      const ta = new Date(a.created_at).getTime();
      const tb = new Date(b.created_at).getTime();
      if (Number.isNaN(ta) || Number.isNaN(tb)) {
        return b.created_at.localeCompare(a.created_at);
      }
      return tb - ta;
    });
  }, [galleryAttachmentsByItemId, mosaicItemId]);

  const itemsByDayId = useMemo(() => {
    const map = new Map<string, ItineraryItem[]>();
    for (const item of items) {
      const list = map.get(item.day_id) ?? [];
      list.push(item);
      map.set(item.day_id, list);
    }
    return map;
  }, [items]);

  const dayItems = useMemo(() => {
    const filtered = itemsByDayId.get(activeDayId) ?? [];

    if (!localOrderIds) return filtered;
    const rank = new Map(localOrderIds.map((id, idx) => [id, idx]));
    return [...filtered].sort(
      (a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999)
    );
  }, [itemsByDayId, activeDayId, localOrderIds]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 6 },
    })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = dayItems.findIndex((i) => i.id === active.id);
    const newIndex = dayItems.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(dayItems, oldIndex, newIndex);
    setLocalOrderIds(reordered.map((i) => i.id));

    const res = await fetch(`/api/trips/${tripId}/items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reorder: reordered.map((item, idx) => ({
          id: item.id,
          sort_order: idx,
        })),
      }),
    });

    if (!res.ok) {
      toast.error("Không thể lưu thứ tự mới");
      setLocalOrderIds(null);
      return;
    }

    await onRefresh();
    setLocalOrderIds(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;

    try {
      setSavingEdit(true);
      const res = await fetch(`/api/trips/${tripId}/items`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem.id,
          day_id: editingItem.day_id,
          place_id: editingItem.place_id || null,
          title: editingItem.title,
          type: editingItem.type,
          start_time: editingItem.start_time || "",
          transport: editingItem.transport || null,
          estimated_cost_vnd: Number(editingItem.estimated_cost_vnd) || 0,
          pre_book: editingItem.pre_book,
          note: editingItem.note || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Lưu thay đổi thất bại");
        return;
      }
      toast.success("Đã cập nhật hoạt động");
      setEditingItem(null);
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/items?itemId=${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa hoạt động");
      return;
    }
    toast.success("Đã xóa hoạt động");
    setEditingItem(null);
    await onRefresh();
  }

  async function handleAddDay(e: React.FormEvent) {
    e.preventDefault();
    if (!newDayLabel.trim()) return;
    try {
      setAddingDay(true);
      const res = await fetch(`/api/trips/${tripId}/days`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newDayLabel.trim(),
          date: newDayDate || null,
          position: newDayPosition,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể thêm ngày");
        return;
      }
      toast.success(
        newDayPosition === "start"
          ? "Đã thêm ngày mới vào đầu lịch trình"
          : "Đã thêm ngày mới"
      );
      setOpenAddDay(false);
      setNewDayLabel("");
      setNewDayDate("");
      setNewDayPosition("end");
      await onRefresh();
      if (data.day?.id) onSelectDay(data.day.id);
    } finally {
      setAddingDay(false);
    }
  }

  function openEditDaySheet(day: TripDay) {
    setEditingDay(day);
    setEditDayLabel(day.label);
    setEditDayDate(day.date ?? "");
  }

  async function persistDayOrder(nextDays: TripDay[], successMessage?: string) {
    setLocalDayOrderIds(nextDays.map((d) => d.id));
    try {
      setReorderingDays(true);
      const res = await fetch(`/api/trips/${tripId}/days`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reorder: nextDays.map((day, idx) => ({
            id: day.id,
            day_index: idx,
          })),
        }),
      });
      if (!res.ok) {
        toast.error("Không thể lưu vị trí ngày mới");
        setLocalDayOrderIds(null);
        return;
      }
      if (successMessage) toast.success(successMessage);
      await onRefresh();
      setLocalDayOrderIds(null);
    } finally {
      setReorderingDays(false);
    }
  }

  async function handleMoveDay(fromIndex: number, toIndex: number) {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= orderedDays.length ||
      toIndex >= orderedDays.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const nextDays = arrayMove(orderedDays, fromIndex, toIndex);
    await persistDayOrder(nextDays, "Đã cập nhật vị trí ngày");
  }

  async function handleDaysDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedDays.findIndex((d) => d.id === active.id);
    const newIndex = orderedDays.findIndex((d) => d.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const nextDays = arrayMove(orderedDays, oldIndex, newIndex);
    await persistDayOrder(nextDays, "Đã sắp xếp lại thứ tự ngày");
  }

  async function handleSortDaysByDate() {
    const withDate = orderedDays
      .filter((d) => Boolean(d.date))
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    const withoutDate = orderedDays.filter((d) => !d.date);
    const sorted = [...withDate, ...withoutDate];
    await persistDayOrder(sorted, "Đã sắp xếp các ngày theo ngày dương lịch");
  }

  async function handleSaveDayEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDay || !editDayLabel.trim()) return;
    try {
      setSavingDay(true);
      const res = await fetch(`/api/trips/${tripId}/days`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingDay.id,
          label: editDayLabel.trim(),
          date: editDayDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể cập nhật ngày");
        return;
      }
      toast.success("Đã cập nhật thông tin ngày");
      setEditingDay(null);
      await onRefresh();
    } finally {
      setSavingDay(false);
    }
  }

  async function executeDeleteDay(day: TripDay) {
    try {
      setDeletingDayId(day.id);
      const res = await fetch(
        `/api/trips/${tripId}/days?dayId=${encodeURIComponent(day.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        toast.error("Không thể xóa ngày");
        return;
      }
      toast.success(`Đã xóa ${day.label}`);
      if (editingDay?.id === day.id) {
        setEditingDay(null);
      }
      const remaining = orderedDays.filter((d) => d.id !== day.id);
      if (activeDayId === day.id) {
        onSelectDay(remaining[0]?.id ?? "");
      }
      await onRefresh();
    } finally {
      setDeletingDayId(null);
    }
  }

  function handleDeleteDay(day: TripDay) {
    const count = items.filter((i) => i.day_id === day.id).length;
    setConfirmState({
      title: "Xác nhận xóa ngày lịch trình?",
      description:
        count > 0
          ? `Xóa "${day.label}" cùng toàn bộ ${count} hoạt động trong ngày này?\nThao tác này không thể hoàn tác.`
          : `Xóa "${day.label}" khỏi lịch trình?`,
      confirmLabel: "Xóa ngày",
      onConfirm: () => executeDeleteDay(day),
    });
  }

  const activeDayStops = useMemo<RouteStop[]>(() => {
    return dayItems
      .map((item) => {
        if (!item.place_id) return null;
        const place = placeById.get(item.place_id);
        if (!place) return null;
        return {
          id: place.id,
          name: place.name,
          lat: place.lat,
          lng: place.lng,
          itemId: item.id,
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);
  }, [dayItems, placeById]);

  const activeDayObj = orderedDays.find((d) => d.id === activeDayId);
  const routeStops = viewMode === "all" ? tripRouteStops : activeDayStops;

  // Tọa độ đại diện để tải dự báo thời tiết (ưu tiên điểm đầu tiên của ngày đang chọn -> điểm đầu tiên của Project)
  const weatherAnchorPlace = useMemo(() => {
    const firstDayStop = activeDayStops[0];
    if (firstDayStop) {
      return {
        lat: firstDayStop.lat,
        lng: firstDayStop.lng,
        name: firstDayStop.name,
      };
    }
    const firstPlace = places.find(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
    );
    if (firstPlace) {
      return {
        lat: firstPlace.lat,
        lng: firstPlace.lng,
        name: firstPlace.name,
      };
    }
    return null;
  }, [activeDayStops, places]);

  const weatherDatesKey = useMemo(
    () =>
      Array.from(
        new Set(
          orderedDays
            .map((d) => d.date?.trim() ?? "")
            .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        )
      )
        .sort()
        .join(","),
    [orderedDays]
  );

  const weatherLatKey = weatherAnchorPlace ? weatherAnchorPlace.lat.toFixed(2) : "";
  const weatherLngKey = weatherAnchorPlace ? weatherAnchorPlace.lng.toFixed(2) : "";

  useEffect(() => {
    if (!weatherLatKey || !weatherLngKey) {
      setWeatherData(null);
      return;
    }
    const controller = new AbortController();
    async function loadWeather() {
      try {
        setLoadingWeather(true);
        const qs = new URLSearchParams({
          lat: weatherLatKey,
          lng: weatherLngKey,
        });
        if (weatherDatesKey) qs.set("dates", weatherDatesKey);
        const res = await fetch(`/api/weather?${qs.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as WeatherApiResponse;
        setWeatherData(json);
      } catch {
        // Bỏ qua lỗi mạng/abort
      } finally {
        setLoadingWeather(false);
      }
    }
    void loadWeather();
    return () => controller.abort();
  }, [weatherLatKey, weatherLngKey, weatherDatesKey]);

  const activeDayWeather: DayWeatherInfo | undefined = activeDayObj?.date
    ? weatherData?.days?.[activeDayObj.date]
    : undefined;

  const effectiveEditMode = canEdit && isEditMode;

  const editingPlace = editingItem?.place_id
    ? placeById.get(editingItem.place_id)
    : undefined;

  const daysWithDateCount = orderedDays.filter((d) => Boolean(d.date)).length;
  const editingDayIndex = editingDay
    ? orderedDays.findIndex((d) => d.id === editingDay.id)
    : -1;

  return (
    <div className="pb-28 lg:pb-10">
      <input
        ref={quickMediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          const targetItem = quickMediaItemRef.current;
          if (files.length > 0 && targetItem) {
            onQuickUploadForItem?.(targetItem, files);
          }
          e.target.value = "";
        }}
      />
      {/* Header Sticky 2 hàng gọn gàng: Hàng 1 lướt chọn ngày — Hàng 2 thanh công cụ cố định luôn thấy */}
      <div className="sticky top-[57px] lg:top-0 z-20 border-b-[3px] border-[#241d18] bg-[#e7decb]/95">
        {/* HÀNG 1: Nút ghim Tổng + Dải chọn ngày cuộn ngang mượt */}
        <div className="flex items-center gap-2 px-3 py-2 lg:px-5">
          <div className="shrink-0 border-r-2 border-dashed border-[#b4a284] pr-2">
            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === "all" ? "day" : "all"))
              }
              title={
                viewMode === "all"
                  ? "Đang xem Timeline tổng — bấm để quay lại xem theo từng ngày"
                  : "Chuyển sang Timeline tổng toàn bộ chuyến đi"
              }
              className={cn(
                "flex min-h-[40px] flex-col items-start justify-center rounded-none border-2 px-2.5 py-1 text-left transition cursor-pointer",
                viewMode === "all"
                  ? "border-[#162920] bg-[#233d32] text-[#f6f1e3] shadow-[inset_2px_2px_0_#3a6150,2px_2px_0_#162920]"
                  : "border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#241d18] hover:bg-bamboo-100"
              )}
            >
              <span className="inline-flex items-center gap-1 text-xs font-extrabold whitespace-nowrap leading-none">
                <ListBox
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    viewMode === "all" ? "text-[#f2c068]" : "text-bamboo-800"
                  )}
                />
                Tổng
              </span>
              <span
                className={cn(
                  "mt-0.5 text-[10px] font-bold tabular-nums whitespace-nowrap leading-none",
                  viewMode === "all" ? "text-[#b7cfc2]" : "text-bamboo-600"
                )}
              >
                {items.length} điểm
              </span>
            </button>
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
            {orderedDays.map((day) => {
              const active = viewMode === "day" && day.id === activeDayId;
              const count = itemsByDayId.get(day.id)?.length ?? 0;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => {
                    setLocalOrderIds(null);
                    setViewMode("day");
                    onSelectDay(day.id);
                  }}
                  className={cn(
                    "flex min-h-[40px] shrink-0 flex-col items-start justify-center rounded-none border-2 px-3 py-1 text-left transition cursor-pointer",
                    active
                      ? "border-[#241d18] bg-[#6b442a] text-[#fffdf7] shadow-[inset_2px_2px_0_#916140,inset_-2px_-2px_0_#472b19,2px_2px_0_#241d18]"
                      : "border-[#241d18] bg-[#fffdf7] text-bamboo-800 shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_#cfc2a8] hover:bg-[#f3ede0] hover:text-bamboo-950"
                  )}
                >
                  <span className="text-xs font-extrabold whitespace-nowrap leading-none">
                    {day.label}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 text-[10px] font-bold tabular-nums leading-none",
                      active ? "text-[#f2c068]" : "text-bamboo-600"
                    )}
                  >
                    {day.date
                      ? new Date(`${day.date}T00:00:00`).toLocaleDateString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                        })
                      : `${count} điểm`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* HÀNG 2: Thanh công cụ cố định — Tách rõ Chế độ Xem (sạch) ↔ Chế độ Sửa (đầy đủ công cụ) */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-t-2 border-[#241d18]/15 px-3 py-1.5 lg:px-5 transition",
            effectiveEditMode ? "bg-[#f8ead4]" : "bg-[#f3ede0]"
          )}
        >
          {effectiveEditMode ? (
            <>
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar">
                {orderedDays.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOpenManageDays(true)}
                    title="Sắp xếp, sửa tên hoặc xóa các ngày"
                    className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-[11px] font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <SortVertical className="h-3.5 w-3.5 shrink-0 text-bamboo-800" />
                    <span>Sắp xếp ngày</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setNewDayLabel(`Ngày ${orderedDays.length + 1}`);
                    setNewDayDate("");
                    setNewDayPosition("end");
                    setOpenAddDay(true);
                  }}
                  title="Thêm ngày mới vào đầu hoặc cuối lịch trình"
                  className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-dashed border-[#241d18] bg-[#fffdf7] px-2.5 text-[11px] font-extrabold text-bamboo-950 hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Ngày</span>
                </button>

                {activeDayId && viewMode === "day" && (
                  <button
                    type="button"
                    onClick={() => onOpenAddItem(activeDayId)}
                    className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-[#162920] bg-[#233d32] px-2.5 text-[11px] font-extrabold text-[#f2c068] shadow-[2px_2px_0_#162920] hover:bg-[#1a3027] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Hoạt động</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsEditMode(false)}
                className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-[#162920] bg-[#2e5b45] px-3 text-[11px] font-extrabold text-[#f6f1e3] shadow-[inset_1px_1px_0_#5b9475,2px_2px_0_#162920] hover:bg-[#244a38] active:translate-y-[1px] transition cursor-pointer"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-[#f2c068]" />
                <span>Xong</span>
              </button>
            </>
          ) : (
            <>
              {/* Tóm tắt lịch trình gọn bên trái */}
              <div className="flex min-w-0 items-center">
                <span className="truncate text-[11px] font-extrabold text-bamboo-800 tabular-nums">
                  {viewMode === "all"
                    ? `Toàn chuyến · ${orderedDays.length} ngày · ${items.length} hoạt động`
                    : `${activeDayObj?.label ?? "Lịch trình"} · ${dayItems.length} hoạt động`}
                </span>
              </div>

              {/* Nhóm nút gọn ở Chế độ Xem: Lộ trình + Bật Chế độ Sửa */}
              <div className="flex shrink-0 items-center gap-1.5">
                {routeStops.length >= 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenRoute(routeStops, viewMode === "day" ? activeDayObj : undefined)
                    }
                    title={viewMode === "all" ? "Xem lộ trình toàn chuyến" : "Xem lộ trình trong ngày"}
                    className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-[#241d18] bg-[#b94e2a] px-2.5 text-[11px] font-extrabold text-white shadow-[inset_1px_1px_0_#dd724d,2px_2px_0_#241d18] hover:bg-[#9e3f20] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Route className="h-3.5 w-3.5 shrink-0" />
                    <span>Lộ trình ({routeStops.length})</span>
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setIsEditMode(true)}
                    title="Bật chế độ chỉnh sửa để kéo thả, thêm, sửa hoặc xóa lịch trình"
                    className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-[11px] font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-[#6b442a]" />
                    <span>Sửa lịch</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Danh sách hoạt động: chế độ Timeline tổng hoặc Timeline theo ngày */}
      <div className="px-3 pt-3 space-y-2.5 lg:px-5 lg:pt-4">
        {/* Thanh dự báo thời tiết gọn 1 dòng cho ngày đang chọn */}
        {viewMode === "day" && (activeDayWeather || weatherData?.current || loadingWeather) && (
          <div className="flex items-center justify-between gap-2 border-2 border-[#241d18] bg-[#e9f2f6] px-3 py-2 text-xs shadow-[2px_2px_0_#241d18]">
            {activeDayWeather ? (
              <>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7]">
                    <WeatherPixelIcon
                      kind={activeDayWeather.icon}
                      className="h-4 w-4"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-1.5 font-extrabold text-bamboo-950 leading-tight tabular-nums">
                      <span>{activeDayWeather.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeDayWeather.tempMin}° – {activeDayWeather.tempMax}°C
                      </span>
                      {activeDayWeather.rainProb !== null &&
                        activeDayWeather.rainProb >= 15 && (
                          <span className="inline-flex items-center gap-0.5 text-[#1f5678]">
                            <Droplets className="h-3 w-3 shrink-0" />
                            {activeDayWeather.rainProb}%
                          </span>
                        )}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-[#3a5c6e]">
                      {activeDayWeather.source === "historical"
                        ? "Thời tiết tham khảo cùng kỳ năm trước"
                        : "Dự báo thời tiết"}
                      {weatherAnchorPlace ? ` · ${weatherAnchorPlace.name}` : ""}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 border border-[#2f5d73] bg-[#fffdf7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1f3f50]">
                  {activeDayWeather.source === "historical" ? "Cùng kỳ" : "Dự báo"}
                </span>
              </>
            ) : weatherData?.current ? (
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7]">
                  <WeatherPixelIcon
                    kind={weatherData.current.icon}
                    className="h-4 w-4"
                  />
                </span>
                <div className="min-w-0">
                  <p className="font-extrabold text-bamboo-950 leading-tight tabular-nums">
                    Hiện tại: {weatherData.current.tempC}°C · {weatherData.current.label}
                  </p>
                  <p className="truncate text-[10px] font-semibold text-[#3a5c6e]">
                    {activeDayObj?.date
                      ? weatherAnchorPlace?.name ?? "Khu vực chuyến đi"
                      : "Đặt ngày dương lịch cho ngày này để xem dự báo đúng ngày"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#3a5c6e]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Đang tải dự báo thời tiết...</span>
              </div>
            )}
          </div>
        )}

        {viewMode === "all" ? (
          orderedDays.length === 0 ? (
            <div className="pixel-panel p-8 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#e7decb] text-bamboo-800 shadow-[2px_2px_0_#241d18]">
                <CalendarDays className="h-6 w-6" />
              </div>
              <p className="font-pixel text-2xl text-bamboo-950">
                Chuyến đi chưa có ngày nào
              </p>
              {canEdit && (
                <Button
                  onClick={() => {
                    setNewDayLabel("Ngày 1");
                    setNewDayDate("");
                    setNewDayPosition("end");
                    setOpenAddDay(true);
                  }}
                  className="mx-auto"
                >
                  <Plus className="h-4 w-4" />
                  Thêm ngày đầu tiên
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-4 pt-0.5">
              {orderedDays.map((day, dayIdx) => {
                const list = itemsByDayId.get(day.id) ?? [];
                const isLastDay = dayIdx === orderedDays.length - 1;
                const dayWeather = day.date ? weatherData?.days?.[day.date] : undefined;
                const fullDate = day.date
                  ? new Date(`${day.date}T00:00:00`).toLocaleDateString("vi-VN", {
                      weekday: "short",
                      day: "2-digit",
                      month: "2-digit",
                    })
                  : null;

                return (
                  <div key={day.id} className="space-y-2.5">
                    {/* Thanh tiêu đề ngày gọn sắc nét kèm thời tiết ngày */}
                    <div className="flex items-center justify-between gap-2 border-2 border-[#162920] bg-[#233d32] px-3 py-2 text-[#f6f1e3] shadow-[inset_2px_2px_0_#3a6150,3px_3px_0_#162920]">
                      <button
                        type="button"
                        onClick={() => {
                          setLocalOrderIds(null);
                          onSelectDay(day.id);
                          setViewMode("day");
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <span className="block truncate font-pixel text-2xl leading-none text-[#f2c068] group-hover:underline">
                          {day.label}
                        </span>
                        <span className="text-[11px] font-bold text-[#b7cfc2] tabular-nums">
                          {fullDate ? `${fullDate} · ` : ""}
                          {list.length} hoạt động
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {dayWeather && (
                          <span
                            title={`${dayWeather.label} (${dayWeather.source === "historical" ? "Tham khảo cùng kỳ" : "Dự báo"})`}
                            className="inline-flex items-center gap-1 border border-[#3a6150] bg-[#182d24] px-2 py-1 text-[11px] font-bold text-[#f6f1e3] tabular-nums"
                          >
                            <WeatherPixelIcon
                              kind={dayWeather.icon}
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span>
                              {dayWeather.tempMin}°–{dayWeather.tempMax}°
                            </span>
                          </span>
                        )}

                        {effectiveEditMode && (
                          <button
                            type="button"
                            onClick={() => onOpenAddItem(day.id)}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-none border-2 border-[#162920] bg-[#f2c068] px-2 text-xs font-extrabold text-[#241d18] shadow-[2px_2px_0_#162920] hover:bg-[#f7cd7c] active:translate-y-[1px] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Thêm
                          </button>
                        )}
                      </div>
                    </div>

                    {list.length === 0 ? (
                      <div className="border-2 border-dashed border-[#c8b99e] bg-[#fffdf7]/80 px-3 py-2.5 text-xs font-semibold text-bamboo-600">
                        Chưa có hoạt động trong ngày này
                      </div>
                    ) : (
                      <div>
                        {list.map((item, itemIdx) => (
                          <ItineraryTimelineCard
                            key={item.id}
                            item={item}
                            place={
                              item.place_id
                                ? placeById.get(item.place_id)
                                : undefined
                            }
                            thumbnailUrl={getItemThumbnailUrl(item)}
                            actualSpentVnd={spentByItemId.get(item.id) ?? 0}
                            expenseCount={(expensesByItemId.get(item.id) ?? []).length}
                            attachmentCount={attachCountByItemId.get(item.id) ?? 0}
                        hasUploadingMedia={(galleryAttachmentsByItemId.get(item.id) ?? []).some(
                          (a) => Boolean(a.upload_status && a.upload_status !== "error")
                        )}
                            hourlyWeather={pickHourlyWeatherForTime(
                              dayWeather,
                              item.start_time
                            )}
                            canEdit={canEdit}
                            isEditMode={effectiveEditMode}
                            isLast={isLastDay && itemIdx === list.length - 1}
                            isFocused={item.id === focusedItemId}
                            onOpenDetail={() => setEditingItem({ ...item })}
                            onDeleteRequest={() =>
                              setConfirmState({
                                title: "Xác nhận xóa hoạt động?",
                                description: `Xóa "${item.title}" khỏi lịch trình?`,
                                confirmLabel: "Xóa hoạt động",
                                onConfirm: () => handleDeleteItem(item.id),
                              })
                            }
                            onAddExpense={() => onAddExpenseForItem(item)}
                            onOpenExpenses={() => openItemExpenses(item.id)}
                            onOpenGallery={() => openItemMosaic(item.id)}
                            onQuickUploadMedia={() => {
                              if (onEnqueueUpload) {
                                setUploadSheetItem(item);
                              } else {
                                quickMediaItemRef.current = item;
                                quickMediaInputRef.current?.click();
                              }
                            }}
                            onOpenMap={onOpenPlaceOnMap}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <p className="pt-1 text-center text-[11px] font-semibold text-bamboo-600">
                Bấm vào tên từng ngày phía trên để chuyển về xem chi tiết ngày đó.
              </p>
            </div>
          )
        ) : (
          <>
            {dayItems.length === 0 ? (
              <div className="pixel-panel p-8 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#e7decb] text-bamboo-800 shadow-[2px_2px_0_#241d18]">
                  <CalendarDays className="h-6 w-6" />
                </div>
                <p className="font-pixel text-2xl text-bamboo-950">
                  Ngày này chưa có hoạt động nào
                </p>
                <p className="text-xs text-bamboo-600">
                  Thêm điểm ăn uống, check-in hoặc chọn từ Kho địa điểm Google Maps!
                </p>
                {canEdit && activeDayId && (
                  <Button onClick={() => onOpenAddItem(activeDayId)} className="mx-auto">
                    <Plus className="h-4 w-4" />
                    Thêm hoạt động
                  </Button>
                )}
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={dayItems.map((i) => i.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="pt-0.5">
                    {dayItems.map((item, idx) => (
                      <SortableItineraryCard
                        key={item.id}
                        item={item}
                        place={item.place_id ? placeById.get(item.place_id) : undefined}
                        thumbnailUrl={getItemThumbnailUrl(item)}
                        actualSpentVnd={spentByItemId.get(item.id) ?? 0}
                        expenseCount={(expensesByItemId.get(item.id) ?? []).length}
                        attachmentCount={attachCountByItemId.get(item.id) ?? 0}
                        hasUploadingMedia={(galleryAttachmentsByItemId.get(item.id) ?? []).some(
                          (a) => Boolean(a.upload_status && a.upload_status !== "error")
                        )}
                        hourlyWeather={pickHourlyWeatherForTime(
                          activeDayWeather,
                          item.start_time
                        )}
                        canEdit={canEdit}
                        isEditMode={effectiveEditMode}
                        isLast={idx === dayItems.length - 1}
                        isFocused={item.id === focusedItemId}
                        onOpenDetail={() => setEditingItem({ ...item })}
                        onDeleteRequest={() =>
                          setConfirmState({
                            title: "Xác nhận xóa hoạt động?",
                            description: `Xóa "${item.title}" khỏi lịch trình?`,
                            confirmLabel: "Xóa hoạt động",
                            onConfirm: () => handleDeleteItem(item.id),
                          })
                        }
                        onAddExpense={() => onAddExpenseForItem(item)}
                        onOpenExpenses={() => openItemExpenses(item.id)}
                        onOpenGallery={() => openItemMosaic(item.id)}
                        onQuickUploadMedia={() => {
                          if (onEnqueueUpload) {
                            setUploadSheetItem(item);
                          } else {
                            quickMediaItemRef.current = item;
                            quickMediaInputRef.current?.click();
                          }
                        }}
                        onOpenMap={onOpenPlaceOnMap}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}

            {effectiveEditMode && dayItems.length > 0 && (
              <p className="pt-1 text-center text-[11px] font-semibold text-bamboo-600">
                Đang ở chế độ chỉnh sửa: giữ &quot;Kéo sắp xếp&quot; để đổi thứ tự, hoặc bấm &quot;Xong&quot; để khóa lại chế độ xem.
              </p>
            )}
          </>
        )}
      </div>

      {/* Bottom Sheet chi tiết / sửa hoạt động */}
      <BottomSheet
        open={Boolean(editingItem)}
        onOpenChange={(open) => !open && setEditingItem(null)}
        title={canEdit ? "Chi tiết & Sửa hoạt động" : editingItem?.title}
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit} className="space-y-3.5">
            {/* Nút hành động nhanh cho hoạt động */}
            <div className="grid grid-cols-2 gap-2">
              {canEdit && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const target = editingItem;
                    setEditingItem(null);
                    onAddExpenseForItem(target);
                  }}
                >
                  <Wallet className="h-4 w-4" />
                  Ghi chi phí & Bill
                </Button>
              )}
              {editingPlace && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const pid = editingPlace.id;
                    const orderedItems = orderedDays.flatMap(
                      (d) => itemsByDayId.get(d.id) ?? []
                    );
                    const curIdx = orderedItems.findIndex(
                      (i) => i.id === editingItem.id
                    );
                    let prevPlaceId: string | null = null;
                    if (curIdx > 0) {
                      for (let i = curIdx - 1; i >= 0; i -= 1) {
                        const candPid = orderedItems[i].place_id;
                        if (candPid && candPid !== pid) {
                          prevPlaceId = candPid;
                          break;
                        }
                      }
                    }
                    setEditingItem(null);
                    onDirectToPlaceOnMap(pid, prevPlaceId);
                  }}
                >
                  <Navigation className="h-4 w-4 text-sky-600" />
                  Chỉ đường
                </Button>
              )}
            </div>

            {spentByItemId.get(editingItem.id) ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                Tổng chi phí thực tế đã ghi:{" "}
                {formatVnd(spentByItemId.get(editingItem.id) ?? 0)}
              </div>
            ) : null}

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên hoạt động *
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={editingItem.title}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, title: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm outline-none focus:border-bamboo-600 disabled:bg-bamboo-100/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Ngày
                </label>
                <div className="mt-1">
                  <PixelSelect
                    ariaLabel="Chọn ngày"
                    disabled={!canEdit}
                    value={editingItem.day_id}
                    onValueChange={(val) =>
                      setEditingItem({ ...editingItem, day_id: val })
                    }
                    options={orderedDays.map((d) => ({
                      value: d.id,
                      label: d.label,
                    }))}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Giờ bắt đầu (24h)
                </label>
                <div className="mt-1">
                  <Time24Input
                    disabled={!canEdit}
                    value={editingItem.start_time ?? ""}
                    onValueChange={(val) =>
                      setEditingItem({ ...editingItem, start_time: val })
                    }
                    ariaLabel="Giờ bắt đầu (24h)"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Loại
                </label>
                <div className="mt-1">
                  <PixelSelect
                    ariaLabel="Loại hoạt động"
                    disabled={!canEdit}
                    value={editingItem.type}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        type: val as ActivityType,
                      })
                    }
                    options={(
                      [
                        "food",
                        "coffee",
                        "photo",
                        "travel",
                        "hotel",
                        "shop",
                        "night",
                        "sleep",
                        "other",
                      ] as ActivityType[]
                    ).map((t) => ({
                      value: t,
                      label: CATEGORY_META[t].label,
                    }))}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Chi phí dự kiến (VNĐ)
                </label>
                <div className="mt-1">
                  <VndInput
                    disabled={!canEdit}
                    value={editingItem.estimated_cost_vnd}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        estimated_cost_vnd: val,
                      })
                    }
                    className="py-3 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Gắn địa điểm đã lưu
              </label>
              <div className="mt-1">
                <PixelSelect
                  ariaLabel="Gắn địa điểm đã lưu"
                  disabled={!canEdit}
                  value={editingItem.place_id ?? ""}
                  onValueChange={(val) =>
                    setEditingItem({
                      ...editingItem,
                      place_id: val || null,
                    })
                  }
                  options={[
                    { value: "", label: "-- Không gắn địa điểm --" },
                    ...places.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${CATEGORY_META[p.category].label})`,
                    })),
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Phương tiện
              </label>
              <input
                type="text"
                disabled={!canEdit}
                placeholder="VD: Xe máy, Grab, Đi bộ..."
                value={editingItem.transport ?? ""}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, transport: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Ghi chú / Link review
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={editingItem.note ?? ""}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, note: e.target.value })
                }
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-2.5 text-sm"
              />
            </div>

            {canEdit && (
              <>
                <label className="flex items-center gap-2.5 rounded-2xl bg-bamboo-100/70 px-3.5 py-3 text-sm font-semibold text-bamboo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.pre_book}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        pre_book: e.target.checked,
                      })
                    }
                    className="h-5 w-5 accent-bamboo-800"
                  />
                  <AlertTriangle className="h-4 w-4 shrink-0 text-bamboo-800" />
                  <span>Cần đặt vé / đặt bàn trước</span>
                </label>

                <div className="flex gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() =>
                      setConfirmState({
                        title: "Xác nhận xóa hoạt động?",
                        description: `Xóa hoạt động "${editingItem.title}" khỏi lịch trình?\nThao tác này không thể hoàn tác.`,
                        confirmLabel: "Xóa hoạt động",
                        onConfirm: () => handleDeleteItem(editingItem.id),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                    Xóa
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    className="flex-1"
                    disabled={savingEdit}
                  >
                    {savingEdit ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      "Lưu thay đổi"
                    )}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </BottomSheet>

      {/* Bottom Sheet thêm ngày mới */}
      <BottomSheet
        open={openAddDay}
        onOpenChange={setOpenAddDay}
        title="Thêm ngày lịch trình"
        description="Có thể chèn vào đầu chuyến (VD: Ngày 0 tối lên xe) hoặc cuối chuyến."
      >
        <form onSubmit={handleAddDay} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Tên ngày *
            </label>
            <input
              type="text"
              required
              value={newDayLabel}
              onChange={(e) => setNewDayLabel(e.target.value)}
              placeholder="VD: Ngày 0 – Lên xe đi Đà Lạt"
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Ngày dương lịch (tùy chọn)
            </label>
            <div className="mt-1">
              <PixelDateInput
                ariaLabel="Ngày dương lịch"
                value={newDayDate}
                onChange={setNewDayDate}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-bamboo-600 block mb-1.5">
              Vị trí chèn ngày
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewDayPosition("start")}
                className={cn(
                  "rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition cursor-pointer min-h-[44px]",
                  newDayPosition === "start"
                    ? "border-[#241d18] bg-bamboo-800 text-white shadow-[2px_2px_0_#241d18]"
                    : "border-bamboo-200 bg-white text-bamboo-700 hover:bg-bamboo-100"
                )}
              >
                Đầu lịch trình (Ngày 0)
              </button>
              <button
                type="button"
                onClick={() => setNewDayPosition("end")}
                className={cn(
                  "rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition cursor-pointer min-h-[44px]",
                  newDayPosition === "end"
                    ? "border-[#241d18] bg-bamboo-800 text-white shadow-[2px_2px_0_#241d18]"
                    : "border-bamboo-200 bg-white text-bamboo-700 hover:bg-bamboo-100"
                )}
              >
                Cuối lịch trình
              </button>
            </div>
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={addingDay}>
            {addingDay ? <Loader2 className="h-5 w-5 animate-spin" /> : "Thêm ngày"}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet quản lý & sắp xếp vị trí tất cả các ngày */}
      <BottomSheet
        open={openManageDays}
        onOpenChange={setOpenManageDays}
        title="Sắp xếp & Quản lý ngày"
        description="Kéo thả biểu tượng ⋮⋮ hoặc bấm ↑ ↓ để đổi vị trí các ngày (VD: đưa Ngày 0 lên đầu)."
      >
        <div className="space-y-3">
          {daysWithDateCount >= 2 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={reorderingDays}
              onClick={handleSortDaysByDate}
            >
              <SortVertical className="h-4 w-4" />
              Sắp xếp tự động theo ngày dương lịch
            </Button>
          )}

          {orderedDays.length === 0 ? (
            <p className="py-6 text-center text-xs text-bamboo-600">
              Chưa có ngày nào trong lịch trình.
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDaysDragEnd}
            >
              <SortableContext
                items={orderedDays.map((d) => d.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {orderedDays.map((day, idx) => (
                    <SortableDayManageRow
                      key={day.id}
                      day={day}
                      index={idx}
                      total={orderedDays.length}
                      itemCount={items.filter((i) => i.day_id === day.id).length}
                      disabled={reorderingDays || deletingDayId === day.id}
                      onMove={handleMoveDay}
                      onEdit={() => {
                        setOpenManageDays(false);
                        openEditDaySheet(day);
                      }}
                      onDelete={() => handleDeleteDay(day)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </BottomSheet>

      {/* Bottom Sheet sửa / di chuyển / xóa một ngày cụ thể */}
      <BottomSheet
        open={Boolean(editingDay)}
        onOpenChange={(open) => !open && setEditingDay(null)}
        title="Sửa ngày lịch trình"
      >
        {editingDay && (
          <form onSubmit={handleSaveDayEdit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên ngày *
              </label>
              <input
                type="text"
                required
                value={editDayLabel}
                onChange={(e) => setEditDayLabel(e.target.value)}
                placeholder="VD: Ngày 0 – Lên xe đi Đà Lạt"
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Ngày dương lịch (tùy chọn)
              </label>
              <div className="mt-1">
                <PixelDateInput
                  ariaLabel="Ngày dương lịch"
                  value={editDayDate}
                  onChange={setEditDayDate}
                />
              </div>
            </div>

            {orderedDays.length > 1 && editingDayIndex >= 0 && (
              <div>
                <label className="text-xs font-semibold text-bamboo-600 block mb-1.5">
                  Vị trí hiện tại: #{editingDayIndex + 1} / {orderedDays.length}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={editingDayIndex <= 0 || reorderingDays}
                    onClick={() => handleMoveDay(editingDayIndex, 0)}
                  >
                    Lên đầu
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={editingDayIndex <= 0 || reorderingDays}
                    onClick={() =>
                      handleMoveDay(editingDayIndex, editingDayIndex - 1)
                    }
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Trước
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={
                      editingDayIndex >= orderedDays.length - 1 ||
                      reorderingDays
                    }
                    onClick={() =>
                      handleMoveDay(editingDayIndex, editingDayIndex + 1)
                    }
                  >
                    Sau
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                className="text-red-600 hover:bg-red-50"
                disabled={deletingDayId === editingDay.id}
                onClick={() => handleDeleteDay(editingDay)}
              >
                <Trash className="h-4 w-4" />
                Xóa ngày
              </Button>
              <Button
                type="submit"
                size="lg"
                className="flex-1"
                disabled={savingDay}
              >
                {savingDay ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  "Lưu thay đổi"
                )}
              </Button>
            </div>
          </form>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
      />

      {/* Popup danh sách & chi tiết các khoản chi phí đã ghi của hoạt động */}
      <BottomSheet
        open={Boolean(expensePopupItem)}
        onOpenChange={(open) => {
          if (!open) {
            setExpensePopupItemId(null);
            setSelectedPopupExpenseId(null);
            setExpensePopupPage(0);
          }
        }}
        title={
          activePopupExpense
            ? activePopupExpense.title
            : expensePopupItem
              ? `Chi phí · ${expensePopupItem.title}`
              : "Chi phí hoạt động"
        }
        description={
          activePopupExpense && expensePopupItem
            ? `${expensePopupItem.title} · ${formatVnd(activePopupExpense.amount_vnd)}`
            : expensePopupList.length > 0
              ? `${expensePopupList.length} khoản đã ghi · Tổng ${formatVnd(
                  expensePopupList.reduce((sum, e) => sum + e.amount_vnd, 0)
                )}`
              : undefined
        }
      >
        {activePopupExpense ? (
          (() => {
            const exp = activePopupExpense;
            const catMeta = CATEGORY_META[exp.category] ?? CATEGORY_META.other;
            const payerMember = memberById.get(exp.paid_by);
            const payerName =
              payerMember?.profile?.display_name ?? "Thành viên";
            const expReceipts = receiptsByExpenseId.get(exp.id) ?? [];
            const spentDate = exp.spent_at ? new Date(exp.spent_at) : null;
            const spentTimeText =
              spentDate && !Number.isNaN(spentDate.getTime())
                ? `${String(spentDate.getHours()).padStart(2, "0")}:${String(
                    spentDate.getMinutes()
                  ).padStart(2, "0")} · ${String(
                    spentDate.getDate()
                  ).padStart(2, "0")}/${String(
                    spentDate.getMonth() + 1
                  ).padStart(2, "0")}/${spentDate.getFullYear()}`
                : "";

            return (
              <div className="space-y-3.5">
                {/* Thanh điều hướng quay lại danh sách / chuyển qua lại giữa các khoản chi */}
                {expensePopupList.length > 1 && (
                  <div className="flex items-center justify-between gap-2 border-2 border-[#241d18] bg-[#efe7d6] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedPopupExpenseId(null)}
                      className="inline-flex h-8 items-center gap-1 border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Danh sách</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activePopupExpenseIdx <= 0}
                        onClick={() => {
                          if (activePopupExpenseIdx > 0) {
                            setSelectedPopupExpenseId(
                              expensePopupList[activePopupExpenseIdx - 1].id
                            );
                          }
                        }}
                        aria-label="Khoản chi trước"
                        className="flex h-8 w-8 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-950 hover:bg-[#e7decb] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="font-pixel text-base leading-none text-bamboo-950 tabular-nums px-1">
                        {activePopupExpenseIdx + 1}/{expensePopupList.length}
                      </span>
                      <button
                        type="button"
                        disabled={
                          activePopupExpenseIdx < 0 ||
                          activePopupExpenseIdx >= expensePopupList.length - 1
                        }
                        onClick={() => {
                          if (
                            activePopupExpenseIdx >= 0 &&
                            activePopupExpenseIdx < expensePopupList.length - 1
                          ) {
                            setSelectedPopupExpenseId(
                              expensePopupList[activePopupExpenseIdx + 1].id
                            );
                          }
                        }}
                        aria-label="Khoản chi tiếp theo"
                        className="flex h-8 w-8 items-center justify-center border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-950 hover:bg-[#e7decb] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Tóm tắt khoản chi */}
                <div className="pixel-panel-sm p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#efe7d6] text-[#6b442a]">
                        <CategoryIcon
                          category={exp.category}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-bamboo-950">
                          {catMeta.label}
                        </p>
                        {spentTimeText && (
                          <p className="text-[11px] font-semibold text-bamboo-600 tabular-nums">
                            {spentTimeText}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 font-pixel text-3xl leading-none text-[#2e5b45] tabular-nums">
                      {formatVnd(exp.amount_vnd)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-[#cfc2a8] pt-2 text-xs font-bold">
                    <span
                      className={cn(
                        "border border-[#241d18]/40 px-2 py-0.5",
                        exp.payment_source === "fund"
                          ? "bg-[#e7f1ea] text-[#2e5b45]"
                          : "bg-[#f5ebe0] text-[#6b442a]"
                      )}
                    >
                      {exp.payment_source === "fund"
                        ? "Quỹ chung"
                        : "Tiền cá nhân"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 border border-[#241d18]/25 bg-[#efe7d6] px-2 py-0.5 text-bamboo-900">
                      <UserDogAvatar
                        avatarUrl={payerMember?.profile?.avatar_url}
                        displayName={payerName}
                        size="xs"
                      />
                      <span>Trả bởi: {payerName}</span>
                    </span>
                  </div>

                  {exp.note && (
                    <p className="border-2 border-[#241d18]/20 bg-[#efe7d6] p-2 text-xs font-semibold text-bamboo-800">
                      {exp.note}
                    </p>
                  )}
                </div>

                {/* Phần chia cho từng thành viên */}
                {(exp.splits ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-extrabold text-bamboo-700">
                      Phần chia thành viên ({(exp.splits ?? []).length})
                    </p>
                    <div className="space-y-1.5">
                      {(exp.splits ?? []).map((s) => {
                        const m = memberById.get(s.user_id);
                        const name =
                          m?.profile?.display_name ?? "Thành viên";
                        return (
                          <div
                            key={s.user_id}
                            className="pixel-slot flex items-center justify-between gap-2 px-3 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <UserDogAvatar
                                avatarUrl={m?.profile?.avatar_url}
                                displayName={name}
                                size="sm"
                                className="h-6 w-6"
                              />
                              <span className="truncate text-xs font-extrabold text-bamboo-950">
                                {name}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 tabular-nums">
                              <span className="text-xs font-extrabold text-bamboo-900">
                                {formatVnd(s.share_vnd)}
                              </span>
                              <span
                                className={cn(
                                  "border px-1.5 py-0.5 text-[10px] font-extrabold",
                                  exp.payment_source === "fund"
                                    ? "border-[#2e5b45] bg-[#e7f1ea] text-[#233d32]"
                                    : s.is_settled
                                      ? "border-[#2e5b45] bg-[#e7f1ea] text-[#2e5b45]"
                                      : "border-[#b94e2a] bg-[#fdf5e6] text-[#8a3b1a]"
                                )}
                              >
                                {exp.payment_source === "fund"
                                  ? "Từ Quỹ"
                                  : s.is_settled
                                    ? "Đã trả"
                                    : "Chưa trả"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Hình ảnh hóa đơn / chuyển khoản */}
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-bamboo-700">
                    Ảnh hóa đơn / chuyển khoản ({expReceipts.length})
                  </p>
                  {expReceipts.length === 0 ? (
                    <p className="border-2 border-dashed border-[#cfc2a8] bg-[#f8f3e8] px-3 py-3 text-center text-xs font-semibold text-bamboo-600">
                      Chưa đính kèm ảnh hóa đơn / chuyển khoản cho khoản chi này.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {expReceipts.map((att) => {
                        const media = getAttachmentMediaUrls(att);
                        const previewSrc = media.previewUrl || media.thumbUrl;
                        if (!media.thumbUrl && !previewSrc) return null;
                        return (
                          <div
                            key={att.id}
                            className="group relative aspect-square overflow-hidden border-2 border-[#241d18] bg-[#161918] shadow-[2px_2px_0_#241d18] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0_#241d18] transition"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptPreview({
                                  id: att.id,
                                  url: previewSrc ?? media.thumbUrl ?? "",
                                  downloadUrl: media.downloadUrl,
                                  title:
                                    att.caption ||
                                    `Hóa đơn · ${exp.title}`,
                                })
                              }
                              className="h-full w-full cursor-pointer"
                            >
                              <img
                                src={media.thumbUrl ?? previewSrc ?? ""}
                                alt={att.caption || "Ảnh hóa đơn / chuyển khoản"}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                              <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white truncate">
                                {att.caption || "Bấm xem rõ"}
                              </span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                disabled={deletingReceiptId === att.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmState({
                                    title: "Xác nhận xóa ảnh hóa đơn?",
                                    description:
                                      "Xóa vĩnh viễn ảnh hóa đơn này khỏi khoản chi?",
                                    confirmLabel: "Xóa ảnh",
                                    onConfirm: () =>
                                      handleDeleteReceiptInPopup(att.id),
                                  });
                                }}
                                aria-label="Xóa ảnh hóa đơn"
                                title="Xóa ảnh hóa đơn"
                                className="absolute right-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[1px_1px_0_#241d18] hover:bg-[#993d35] cursor-pointer disabled:opacity-50"
                              >
                                <Trash className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {canEdit && expensePopupItem && (
                  <Button
                    type="button"
                    variant="campfire"
                    className="w-full"
                    onClick={() => {
                      const target = expensePopupItem;
                      setExpensePopupItemId(null);
                      setSelectedPopupExpenseId(null);
                      setExpensePopupPage(0);
                      onAddExpenseForItem(target);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Thêm khoản chi phí mới
                  </Button>
                )}
              </div>
            );
          })()
        ) : (
          <div className="space-y-3">
            {visiblePopupExpenses.map((exp) => {
              const catMeta =
                CATEGORY_META[exp.category] ?? CATEGORY_META.other;
              const payerName =
                memberById.get(exp.paid_by)?.profile?.display_name ??
                "Thành viên";
              const receiptCount = (receiptsByExpenseId.get(exp.id) ?? []).length;
              const spentDate = exp.spent_at ? new Date(exp.spent_at) : null;
              const spentTimeText =
                spentDate && !Number.isNaN(spentDate.getTime())
                  ? `${String(spentDate.getHours()).padStart(2, "0")}:${String(
                      spentDate.getMinutes()
                    ).padStart(2, "0")} · ${String(
                      spentDate.getDate()
                    ).padStart(2, "0")}/${String(
                      spentDate.getMonth() + 1
                    ).padStart(2, "0")}`
                  : "";

              return (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => setSelectedPopupExpenseId(exp.id)}
                  className="pixel-panel-sm block w-full p-3 text-left space-y-2 transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:bg-[#fffaf0] cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#241d18] bg-[#efe7d6] text-[#6b442a]">
                        <CategoryIcon
                          category={exp.category}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-bamboo-950">
                          {exp.title}
                        </p>
                        <p className="text-[11px] font-semibold text-bamboo-600">
                          {catMeta.label}
                          {spentTimeText ? ` · ${spentTimeText}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="font-pixel text-2xl leading-none text-[#2e5b45] tabular-nums">
                        {formatVnd(exp.amount_vnd)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-bamboo-500" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span
                      className={cn(
                        "border border-[#241d18]/40 px-1.5 py-0.5",
                        exp.payment_source === "fund"
                          ? "bg-[#e7f1ea] text-[#2e5b45]"
                          : "bg-[#f5ebe0] text-[#6b442a]"
                      )}
                    >
                      {exp.payment_source === "fund"
                        ? "Quỹ chung"
                        : "Tiền cá nhân"}
                    </span>
                    <span className="border border-[#241d18]/25 bg-[#efe7d6] px-1.5 py-0.5 text-bamboo-800">
                      Trả bởi: {payerName}
                    </span>
                    {receiptCount > 0 && (
                      <span className="inline-flex items-center gap-1 border border-[#2f5d73]/50 bg-[#e5f0f4] px-1.5 py-0.5 text-[#1e4354]">
                        <Receipt className="h-3 w-3 shrink-0" />
                        {receiptCount} bill
                      </span>
                    )}
                  </div>

                  {exp.note && (
                    <p className="border-t border-dashed border-[#cfc2a8] pt-1.5 text-xs font-medium text-bamboo-700 line-clamp-1">
                      {exp.note}
                    </p>
                  )}
                </button>
              );
            })}

            {/* Thanh điều hướng trang khi có nhiều hơn 2 khoản chi */}
            {expensePopupList.length > EXPENSES_PER_PAGE && (
              <div className="flex items-center justify-between gap-2 border-2 border-[#241d18] bg-[#efe7d6] px-2.5 py-1.5">
                <button
                  type="button"
                  disabled={safeExpensePopupPage <= 0}
                  onClick={() =>
                    setExpensePopupPage((p) => Math.max(0, p - 1))
                  }
                  className="inline-flex h-8 items-center gap-1 border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] disabled:opacity-40 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Trước</span>
                </button>

                <span className="font-pixel text-lg leading-none text-bamboo-950 tabular-nums">
                  {safeExpensePopupPage + 1} / {expensePopupTotalPages}
                </span>

                <button
                  type="button"
                  disabled={safeExpensePopupPage >= expensePopupTotalPages - 1}
                  onClick={() =>
                    setExpensePopupPage((p) =>
                      Math.min(expensePopupTotalPages - 1, p + 1)
                    )
                  }
                  className="inline-flex h-8 items-center gap-1 border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] disabled:opacity-40 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Tiếp</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {canEdit && expensePopupItem && (
              <Button
                type="button"
                variant="campfire"
                className="w-full"
                onClick={() => {
                  const target = expensePopupItem;
                  setExpensePopupItemId(null);
                  setSelectedPopupExpenseId(null);
                  setExpensePopupPage(0);
                  onAddExpenseForItem(target);
                }}
              >
                <Plus className="h-4 w-4" />
                Thêm khoản chi phí
              </Button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Xem phóng to ảnh hóa đơn / chuyển khoản trực tiếp từ popup chi phí (Portal z-[95] luôn nằm trên BottomSheet) */}
      {receiptPreview &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-top-layer-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={receiptPreview.title}
            onClick={() => setReceiptPreview(null)}
            className="pointer-events-auto fixed inset-0 z-[1100] flex flex-col bg-black/90 p-3 pb-safe"
          >
            <div
              style={{
                paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)",
              }}
              className="flex items-center justify-between gap-2 pb-2"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="truncate text-xs font-extrabold text-white">
                {receiptPreview.title}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                {canEdit && (
                  <button
                    type="button"
                    disabled={deletingReceiptId === receiptPreview.id}
                    onClick={() => {
                      const targetId = receiptPreview.id;
                      setReceiptPreview(null);
                      setConfirmState({
                        title: "Xác nhận xóa ảnh hóa đơn?",
                        description:
                          "Xóa vĩnh viễn ảnh hóa đơn này khỏi khoản chi?",
                        confirmLabel: "Xóa ảnh",
                        onConfirm: () => handleDeleteReceiptInPopup(targetId),
                      });
                    }}
                    title="Xóa ảnh hóa đơn"
                    aria-label="Xóa ảnh hóa đơn"
                    className="inline-flex h-9 items-center gap-1 border-2 border-white/40 bg-[#b44c43] px-2.5 text-xs font-extrabold text-white hover:bg-[#993d35] cursor-pointer disabled:opacity-50"
                  >
                    <Trash className="h-4 w-4" />
                    <span>Xóa ảnh</span>
                  </button>
                )}
                {receiptPreview.downloadUrl && (
                  <a
                    href={receiptPreview.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Tải ảnh hóa đơn"
                    aria-label="Tải ảnh hóa đơn"
                    className="flex h-9 w-9 items-center justify-center border-2 border-white/40 bg-black/50 text-white hover:bg-black/80"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setReceiptPreview(null)}
                  aria-label="Đóng ảnh hóa đơn"
                  className="flex h-9 w-9 items-center justify-center border-2 border-white/40 bg-black/50 text-white hover:bg-black/80 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <img
                src={receiptPreview.url}
                alt={receiptPreview.title}
                referrerPolicy="no-referrer"
                onClick={(e) => e.stopPropagation()}
                className="max-h-full max-w-full border-2 border-[#241d18] bg-[#161918] object-contain"
              />
            </div>
          </div>,
          document.body
        )}

      {/* Lớp danh sách ảnh/video dạng Mosaic của hoạt động vừa bấm */}
      <ActivityMosaicOverlay
        open={Boolean(mosaicItem)}
        title={mosaicItem?.title ?? ""}
        dayLabel={mosaicDay?.label ?? null}
        placeName={mosaicPlace?.name ?? null}
        attachments={mosaicAttachments}
        canEdit={canEdit}
        onSelectAttachment={(attId) => setLightboxActiveId(attId)}
        onOpenAddMedia={
          mosaicItem && onEnqueueUpload
            ? () => setUploadSheetItem(mosaicItem)
            : undefined
        }
        onClose={() => {
          setLightboxActiveId(null);
          setMosaicItemId(null);
        }}
      />

      {/* Form chụp ảnh / chọn ảnh cho hoạt động */}
      {onEnqueueUpload && (
        <MediaUploadSheet
          open={Boolean(uploadSheetItem)}
          onOpenChange={(open) => {
            if (!open) setUploadSheetItem(null);
          }}
          days={days}
          items={items}
          defaultDayId={uploadSheetItem?.day_id ?? ""}
          defaultItemId={uploadSheetItem?.id ?? ""}
          onEnqueueUpload={onEnqueueUpload}
        />
      )}

      {/* Trình xem ảnh / video phóng lớn (mở trên lớp Mosaic, đóng lại quay về Mosaic) */}
      <MediaLightbox
        tripId={tripId}
        attachments={mosaicAttachments}
        activeId={lightboxActiveId}
        onChangeActiveId={setLightboxActiveId}
        canEdit={canEdit}
        days={days}
        items={items}
        places={places}
        members={members}
        contextTitle={mosaicItem?.title ?? null}
        onQuickAddFiles={
          mosaicItem && onQuickUploadForItem
            ? (files) => onQuickUploadForItem(mosaicItem, files)
            : undefined
        }
        onRetryUpload={onRetryUpload}
        onCancelUpload={onCancelUpload}
        onRefresh={onRefresh}
      />
    </div>
  );
}
