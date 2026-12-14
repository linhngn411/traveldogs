"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Search, Shuffle, X } from "lucide-react";
import { Check } from "pixelarticons/react";
import { toast } from "sonner";
import {
  DOG_AVATARS,
  DOG_AVATAR_GROUPS,
  findDogAvatarByUrl,
  type DogAvatarGroup,
} from "@/lib/dog-avatars";
import { cn } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";

interface UserDogAvatarProps {
  avatarUrl?: string | null;
  displayName: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  fallbackClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserDogAvatarProps["size"]>, string> = {
  xs: "h-4 w-4 text-[11px] border",
  sm: "h-7 w-7 text-base border-2",
  md: "h-10 w-10 text-xl border-2 shadow-[2px_2px_0_#241d18]",
  lg: "h-14 w-14 text-2xl border-2 shadow-[3px_3px_0_#241d18]",
};

export function UserDogAvatar({
  avatarUrl,
  displayName,
  size = "md",
  className,
  fallbackClassName,
}: UserDogAvatarProps) {
  const initial = (displayName || "?").trim().slice(0, 1).toUpperCase() || "?";

  if (avatarUrl) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-none border-[#241d18] bg-[#f4eddb]",
          SIZE_CLASSES[size],
          className
        )}
      >
        <img
          src={avatarUrl}
          alt={`Avatar của ${displayName}`}
          className="h-full w-full object-cover pixelated"
          decoding="async"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-none border-[#241d18] bg-brand-soft font-pixel leading-none text-bamboo-950",
        SIZE_CLASSES[size],
        fallbackClassName,
        className
      )}
    >
      {initial}
    </span>
  );
}

interface DogAvatarPickerProps {
  value: string | null;
  displayName: string;
  onChange: (nextUrl: string | null) => void;
}

export function DogAvatarPicker({
  value,
  displayName,
  onChange,
}: DogAvatarPickerProps) {
  const [group, setGroup] = useState<"all" | DogAvatarGroup>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOG_AVATARS.filter((item) => {
      if (group !== "all" && item.group !== group) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  const activeDog = findDogAvatarByUrl(value);

  function handleRandom() {
    const pool = DOG_AVATARS.filter((item) => item.url !== value);
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? DOG_AVATARS[0];
    if (chosen) {
      onChange(chosen.url);
    }
  }

  return (
    <div className="space-y-3">
      {/* Khung xem trước avatar đang chọn */}
      <div className="pixel-slot flex items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-3 min-w-0">
          <UserDogAvatar
            avatarUrl={value}
            displayName={displayName}
            size="lg"
          />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-bamboo-600">
              Đang chọn
            </p>
            <p className="truncate font-pixel text-2xl leading-none text-bamboo-950 mt-0.5">
              {activeDog ? activeDog.label : "Chữ cái mặc định"}
            </p>
            {activeDog?.animated && (
              <span className="mt-1 inline-block border border-[#241d18] bg-[#233d32] px-1.5 py-0.5 font-pixel text-xs leading-none text-[#f2c068]">
                GIF ĐỘNG
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRandom}
            title="Chọn ngẫu nhiên 1 chú cún"
            className="inline-flex h-9 items-center gap-1 rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-bold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 text-[#b94e2a]" />
            <span>Ngẫu nhiên</span>
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              title="Dùng chữ cái mặc định"
              aria-label="Xóa avatar cún"
              className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#fffdf7] text-bamboo-700 shadow-[2px_2px_0_#241d18] hover:bg-[#fdf1f0] hover:text-[#b44c43] active:translate-y-[1px] transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Bộ lọc nhóm avatar cún */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {DOG_AVATAR_GROUPS.map((g) => {
          const count =
            g.id === "all"
              ? DOG_AVATARS.length
              : DOG_AVATARS.filter((item) => item.group === g.id).length;
          const isActive = group === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              className={cn(
                "shrink-0 rounded-none border-2 px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer",
                isActive
                  ? "border-[#241d18] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                  : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700 hover:border-[#241d18] hover:text-bamboo-950"
              )}
            >
              {g.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Ô tìm nhanh theo giống chó (corgi, shiba, pug, lạp xưởng, sói...) */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-bamboo-600" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm nhanh: shiba, corgi, pug, husky, golden, samurai, ninja, hiệp sĩ..."
          className="w-full py-2 pl-8 pr-8 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Xóa từ khóa tìm kiếm"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-bamboo-600 hover:text-bamboo-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Lưới chọn Avatar Cún Pixel */}
      <div className="grid max-h-[320px] grid-cols-4 gap-2 overflow-y-auto border-2 border-[#241d18] bg-[#efe7d6] p-2 shadow-[inset_2px_2px_0_#d5c8b0] sm:grid-cols-5">
        {filtered.length === 0 ? (
          <p className="col-span-full py-8 text-center text-xs font-bold text-bamboo-600">
            Không tìm thấy chú cún nào khớp &ldquo;{query}&rdquo;
          </p>
        ) : (
          filtered.map((dog) => {
            const selected = value === dog.url;
            return (
              <button
                key={dog.id}
                type="button"
                title={dog.label}
                onClick={() => onChange(dog.url)}
                className={cn(
                  "group relative flex flex-col items-center rounded-none border-2 bg-[#fffdf7] p-1 text-left transition cursor-pointer",
                  selected
                    ? "border-[#b94e2a] bg-[#fff3ea] shadow-[3px_3px_0_#241d18] -translate-x-[1px] -translate-y-[1px]"
                    : "border-[#241d18] hover:bg-[#f6efe2] hover:-translate-y-[1px] shadow-[2px_2px_0_#241d18]"
                )}
              >
                <div className="relative aspect-square w-full overflow-hidden border border-[#241d18]/30 bg-[#f4eddb]">
                  <img
                    src={dog.url}
                    alt={dog.label}
                    className="h-full w-full object-cover pixelated"
                    loading="lazy"
                  />
                  {dog.animated && (
                    <span className="absolute bottom-0.5 left-0.5 border border-[#162920] bg-[#233d32]/90 px-1 py-[1px] font-pixel text-[10px] leading-none text-[#f2c068]">
                      GIF
                    </span>
                  )}
                  {selected && (
                    <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center border border-[#241d18] bg-[#b94e2a] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <span className="mt-1 w-full truncate text-center text-[10px] font-bold leading-tight text-bamboo-950">
                  {dog.label}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

interface DogAvatarPickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAvatarUrl: string | null;
  displayName: string;
  username: string;
  endpoint?: string;
  title?: string;
  onSaved: (nextAvatarUrl: string | null) => Promise<void> | void;
}

export function DogAvatarPickerSheet({
  open,
  onOpenChange,
  currentAvatarUrl,
  displayName,
  username,
  endpoint = "/api/auth/avatar",
  title,
  onSaved,
}: DogAvatarPickerSheetProps) {
  const [draftUrl, setDraftUrl] = useState<string | null>(currentAvatarUrl);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftUrl(currentAvatarUrl);
    }
  }, [open, currentAvatarUrl]);

  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
  }

  async function handleSave() {
    try {
      setSaving(true);
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: draftUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể lưu avatar");
        return;
      }

      const chosenDog = findDogAvatarByUrl(draftUrl);
      showAchievementToast({
        heading: "Đã đạt thành tựu!",
        title: chosenDog ? "Cập nhật Avatar Cún!" : "Đã gỡ Avatar Cún",
        subtitle: chosenDog
          ? `${displayName} · ${chosenDog.label}`
          : `${displayName} dùng chữ cái mặc định`,
        thumbnailSrc: chosenDog?.url,
        variant: "goal",
      });

      await onSaved(draftUrl);
      onOpenChange(false);
    } catch {
      toast.error("Lỗi kết nối khi lưu avatar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={handleOpenChange}
      title={title ?? "Chọn Avatar Chó của bạn"}
      description={`Tài khoản @${username} · ${DOG_AVATARS.length} avatar chó pixel (4 Linh vật, 100 Cún GIF & 87 Chó RPG)`}
    >
      <div className="space-y-4">
        <DogAvatarPicker
          value={draftUrl}
          displayName={displayName}
          onChange={setDraftUrl}
        />

        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="campfire"
            className="flex-[2]"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Lưu Avatar"
            )}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
