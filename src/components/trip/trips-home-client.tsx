"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpRight, Loader2 } from "lucide-react";
import {
  Calendar,
  Key,
  Logout,
  Plus,
  Shield,
  Wallet,
} from "pixelarticons/react";
import type { Profile, Trip, TripRole } from "@/types/database";
import { formatDateRange, formatVnd } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VndInput } from "@/components/ui/vnd-input";
import { TRIP_ICON_CHOICES, TripIcon } from "@/components/ui/app-icons";
import {
  LakesideCampBanner,
  TripPixelThumbnail,
  TripThumbnailPicker,
  resolveTripScene,
  type CampSceneId,
} from "@/components/pixel/lakeside-camp-scene";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";

interface TripMembershipRow {
  role: TripRole;
  joined_at: string;
  trip: Trip;
}

const BUDGET_PRESETS = [3_000_000, 5_000_000, 10_000_000, 15_000_000];

export function TripsHomeClient({
  profile,
  initialTrips,
}: {
  profile: Profile;
  initialTrips: TripMembershipRow[];
}) {
  const router = useRouter();
  const isAdmin = profile.system_role === "admin";

  const [openCreate, setOpenCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("tent");
  const [thumbnail, setThumbnail] = useState<CampSceneId>("lakeside-camp");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState(5_000_000);

  const [openPassword, setOpenPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nhập tên Project du lịch nhé!");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          emoji,
          thumbnail,
          description: description.trim() || null,
          start_date: startDate || null,
          end_date: endDate || null,
          budget_vnd: budget,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể tạo Project");
        setSubmitting(false);
        return;
      }

      const chosenScene = resolveTripScene(thumbnail, emoji);
      showAchievementToast({
        heading: "Chuyến đi mới mở khóa!",
        title: name.trim(),
        subtitle: `Nền ${chosenScene.label}`,
        thumbnailSrc: chosenScene.image,
        variant: "goal",
      });
      setOpenCreate(false);
      router.push(`/trips/${data.id}`);
      router.refresh();
    } catch {
      toast.error("Lỗi kết nối khi tạo Project");
      setSubmitting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      setChangingPass(true);
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Đổi mật khẩu thất bại");
        return;
      }
      toast.success("Đã cập nhật mật khẩu mới!");
      setOpenPassword(false);
      setCurrentPassword("");
      setNewPassword("");
    } finally {
      setChangingPass(false);
    }
  }

  const totalBudgetAll = initialTrips.reduce(
    (sum, item) => sum + (item.trip.budget_vnd || 0),
    0
  );

  return (
    <div className="min-h-[100dvh] w-full bg-transparent pb-28 md:pb-14">
      {/* Top Nav Bar — Rừng Thông Ven Hồ (#233D32) phong cách Pixel Art với Logo 4 chú chó gốc */}
      <header className="sticky top-0 z-30 border-b-[3px] border-[#162920] bg-[#233d32] text-[#f6f1e3] pt-safe">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon-mark.png"
              alt="TravelDogs"
              className="h-10 w-10 rounded-lg border-2 border-[#162920] bg-[#f4eddb] object-cover shadow-[2px_2px_0_#162920]"
            />
            <div className="leading-none">
              <span className="font-pixel text-2xl tracking-wide text-[#f6f1e3]">
                TravelDogs
              </span>
              <span className="hidden sm:inline-block ml-2 rounded border border-[#3a6150] bg-[#182d24] px-1.5 py-0.5 text-[10px] font-semibold text-[#f2c068] align-middle">
                CAMP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <>
                <Link
                  href="/admin"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border-2 border-[#162920] bg-[#182d24] px-3 text-xs font-semibold text-[#f2c068] hover:bg-[#2c4d3f] transition"
                >
                  <Shield className="h-4 w-4" />
                  <span className="hidden sm:inline">Phân quyền</span>
                </Link>

                <Button
                  size="sm"
                  variant="campfire"
                  onClick={() => setOpenCreate(true)}
                  className="hidden md:inline-flex"
                >
                  <Plus className="h-4 w-4" />
                  Project mới
                </Button>
              </>
            )}

            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[#3a6150] bg-[#182d24] px-2.5 py-1.5">
              <div className="flex h-6 w-6 items-center justify-center rounded bg-[#b94e2a] text-[11px] font-bold text-[#fffdf7]">
                {profile.display_name.slice(0, 1).toUpperCase()}
              </div>
              <span className="text-xs font-semibold text-[#f6f1e3]">
                @{profile.username}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setOpenPassword(true)}
              title="Đổi mật khẩu"
              aria-label="Đổi mật khẩu"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#b7cfc2] hover:border-[#3a6150] hover:bg-[#182d24] hover:text-[#f6f1e3] active:scale-95 transition cursor-pointer"
            >
              <Key className="h-4 w-4" />
            </button>

            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#b7cfc2] hover:border-[#3a6150] hover:bg-[#182d24] hover:text-[#f6f1e3] active:scale-95 transition cursor-pointer"
              >
                <Logout className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Banner Pixel Art Cắm trại bên hồ + Thống kê nhật ký */}
        <section className="pt-5 pb-6 space-y-4">
          <div className="relative overflow-hidden rounded-2xl border-2 border-[#241d18] shadow-[4px_4px_0_#241d18]">
            <LakesideCampBanner className="border-0 h-40 sm:h-48" />
            <div className="flex flex-col justify-between gap-3 border-t-2 border-[#241d18] bg-[#fffdf7] px-5 py-4 md:flex-row md:items-center">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2f5d73]">
                  {isAdmin ? "Trại trưởng · Quản trị chuyến đi" : "Nhật ký chuyến đi của bạn"}
                </p>
                <h1 className="font-pixel text-3xl leading-none text-bamboo-950 mt-0.5 sm:text-4xl">
                  {isAdmin ? "Tất cả Project cắm trại & du lịch" : "Chuyến đi được cấp quyền"}
                </h1>
              </div>

              {initialTrips.length > 0 && (
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg border-2 border-bamboo-200 bg-bamboo-50 px-3.5 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-bamboo-500">
                      Số Project
                    </p>
                    <p className="text-sm font-bold tabular-nums text-bamboo-950">
                      {initialTrips.length} chuyến
                    </p>
                  </div>
                  {totalBudgetAll > 0 && (
                    <div className="rounded-lg border-2 border-bamboo-200 bg-bamboo-50 px-3.5 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-bamboo-500">
                        Tổng quỹ
                      </p>
                      <p className="text-sm font-bold tabular-nums text-bamboo-950">
                        {formatVnd(totalBudgetAll)}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Lưới Project kiểu Thẻ Nhật Ký Pixel */}
        <section>
          {initialTrips.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-bamboo-300 bg-[#fffdf7] p-12 text-center space-y-4 shadow-[3px_3px_0_#cfc2a8]">
              <img
                src="/icons/icon-192.png?v=2"
                alt="TravelDogs"
                className="mx-auto h-16 w-16 rounded-2xl border-2 border-[#241d18] bg-[#f4eddb] object-cover"
              />
              <div className="space-y-1.5">
                <p className="font-pixel text-2xl text-bamboo-950">
                  {isAdmin
                    ? "Chưa có Project du lịch nào"
                    : "Chưa được cấp quyền Project nào"}
                </p>
                <p className="text-xs text-bamboo-600 max-w-sm mx-auto leading-relaxed">
                  {isAdmin
                    ? "Tạo Project du lịch đầu tiên rồi vào mục Phân quyền để cấp quyền truy cập cho từng tài khoản."
                    : "Tài khoản của bạn chỉ xem được các Project được Admin cấp phép. Hãy nhắn Admin cấp quyền hoặc gửi link mời nhé."}
                </p>
              </div>
              {isAdmin && (
                <Button
                  variant="campfire"
                  onClick={() => setOpenCreate(true)}
                  className="mx-auto"
                >
                  <Plus className="h-4 w-4" />
                  Tạo Project đầu tiên
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              {initialTrips.map(({ trip, role }, idx) => {
                const tileStyle =
                  idx % 3 === 0
                    ? "bg-sand-soft border-[#233d32] text-[#233d32]"
                    : idx % 3 === 1
                      ? "bg-[#e5f0f4] border-[#2f5d73] text-[#2f5d73]"
                      : "bg-brand-soft border-[#6b442a] text-bamboo-800";
                return (
                  <Link
                    key={trip.id}
                    href={`/trips/${trip.id}`}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] shadow-[3px_3px_0_#241d18] transition hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#241d18]"
                  >
                    {/* Thumbnail Pixel Art theo cài đặt của từng chuyến đi */}
                    <div className="relative">
                      <TripPixelThumbnail
                        thumbnail={trip.thumbnail}
                        icon={trip.emoji}
                        index={idx}
                      />
                      <div className="absolute top-2.5 right-2.5">
                        <Badge className="border-[#162920] bg-[#233d32]/90 text-[#f6f1e3]">
                          {role === "owner"
                            ? "Chủ Project"
                            : role === "editor"
                              ? "Cộng tác"
                              : "Chỉ xem"}
                        </Badge>
                      </div>
                      <span
                        className={`absolute -bottom-5 left-4 flex h-11 w-11 items-center justify-center rounded-xl border-2 shadow-[2px_2px_0_#241d18] ${tileStyle}`}
                      >
                        <TripIcon icon={trip.emoji} className="h-5 w-5" />
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4 pt-7">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate font-pixel text-2xl leading-tight text-bamboo-950 group-hover:text-bamboo-800 transition">
                            {trip.name}
                          </h2>
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-bamboo-400 group-hover:border-bamboo-200 group-hover:bg-brand-soft group-hover:text-bamboo-800 transition">
                            <ArrowUpRight className="h-4 w-4" />
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-bamboo-600 leading-relaxed min-h-[2.25rem]">
                          {trip.description ||
                            "Lịch trình, địa điểm Google Maps, chi phí và hóa đơn nhóm."}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t-2 border-dashed border-bamboo-200 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-bamboo-600 font-medium">
                          <Calendar className="h-3.5 w-3.5 text-[#2f5d73]" />
                          {formatDateRange(trip.start_date, trip.end_date)}
                        </span>
                        {trip.budget_vnd > 0 && (
                          <span className="inline-flex items-center gap-1 font-bold text-bamboo-800">
                            <Wallet className="h-3.5 w-3.5" />
                            {formatVnd(trip.budget_vnd)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Nút tạo Project nổi — chỉ hiện cho Admin trên mobile */}
      {isAdmin && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-2xl px-4 pb-safe pointer-events-none md:hidden">
          <div className="flex justify-end pb-3">
            <Button
              size="lg"
              variant="campfire"
              onClick={() => setOpenCreate(true)}
              className="pointer-events-auto rounded-xl px-5 shadow-[3px_3px_0_#241d18]"
            >
              <Plus className="h-5 w-5" />
              Project mới
            </Button>
          </div>
        </div>
      )}

      {/* Bottom Sheet / Modal tạo Project du lịch (Admin) */}
      <BottomSheet
        open={openCreate}
        onOpenChange={setOpenCreate}
        title="Tạo Project du lịch mới"
        description="Sau khi tạo, bạn có thể cấp quyền cho từng tài khoản trong trang Phân quyền."
      >
        <form onSubmit={handleCreateTrip} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Biểu tượng
            </label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
              {TRIP_ICON_CHOICES.map((choice) => (
                <button
                  key={choice.key}
                  type="button"
                  title={choice.label}
                  onClick={() => setEmoji(choice.key)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
                    emoji === choice.key
                      ? "bg-bamboo-800 text-white ring-2 ring-bamboo-800/30"
                      : "bg-bamboo-100 text-bamboo-600 hover:bg-bamboo-200/70 hover:text-bamboo-950"
                  }`}
                >
                  <choice.Icon className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-bamboo-600">
              Chọn Thumbnail động cho Project
            </label>
            <TripThumbnailPicker value={thumbnail} onChange={setThumbnail} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Tên Project du lịch *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Chó đi Đà Lạt 2026"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-bamboo-950 outline-none focus:border-bamboo-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-bamboo-950">
                Ngày đi
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-bamboo-200 bg-white px-3 py-3 text-bamboo-950 outline-none focus:border-bamboo-800"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-bamboo-950">
                Ngày về
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-bamboo-200 bg-white px-3 py-3 text-bamboo-950 outline-none focus:border-bamboo-800"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Ngân sách dự kiến cả nhóm (VNĐ)
            </label>
            <VndInput
              value={budget}
              onValueChange={setBudget}
              placeholder="VD: 5,000,000"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {BUDGET_PRESETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setBudget(val)}
                  className="rounded-full bg-bamboo-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-bamboo-950 hover:bg-brand-soft hover:text-bamboo-800 active:scale-95 transition cursor-pointer"
                >
                  {formatVnd(val)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Ghi chú ngắn
            </label>
            <textarea
              rows={2}
              placeholder="VD: Team 4 đứa, đi xe khách từ Cần Thơ..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-bamboo-200 bg-white px-4 py-2.5 text-bamboo-950 outline-none focus:border-bamboo-800"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Tạo Project"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet / Modal đổi mật khẩu cá nhân */}
      <BottomSheet
        open={openPassword}
        onOpenChange={setOpenPassword}
        title="Đổi mật khẩu tài khoản"
        description={`Tài khoản: @${profile.username}`}
      >
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Mật khẩu hiện tại *
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Mật khẩu mới (ít nhất 6 ký tự) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-4 py-3 text-sm"
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={changingPass}
          >
            {changingPass ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Lưu mật khẩu mới"
            )}
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
