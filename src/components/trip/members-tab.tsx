"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  Copy,
  Link2,
  Loader2,
  QrCode,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { Upload } from "pixelarticons/react";
import type {
  SystemRole,
  Trip,
  TripInvite,
  TripMember,
  TripRole,
} from "@/types/database";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PixelSelect } from "@/components/ui/pixel-select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VndInput } from "@/components/ui/vnd-input";
import { PixelDateInput } from "@/components/ui/pixel-date-input";
import { TRIP_ICON_CHOICES } from "@/components/ui/app-icons";
import {
  TripPixelThumbnail,
  TripThumbnailPicker,
  isCustomThumbnailUrl,
  resolveTripScene,
  setProjectBackdropScene,
} from "@/components/pixel/lakeside-camp-scene";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import { startNavigationLoading } from "@/components/ui/pixel-navigation-loader";
import { UserDogAvatar } from "@/components/pixel/dog-avatars";

interface MembersTabProps {
  trip: Trip;
  myRole: TripRole;
  mySystemRole: SystemRole;
  currentUserId: string;
  members: TripMember[];
  onRefresh: () => Promise<void>;
}

interface SystemUserOption {
  id: string;
  username: string;
  display_name: string;
  system_role: SystemRole;
  is_active: boolean;
}

export function MembersTab({
  trip,
  myRole,
  mySystemRole,
  currentUserId,
  members,
  onRefresh,
}: MembersTabProps) {
  const router = useRouter();
  const isOwner = myRole === "owner";
  const isAdmin = mySystemRole === "admin";
  const isMember = members.some((m) => m.user_id === currentUserId);

  const [invites, setInvites] = useState<TripInvite[]>([]);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);

  // Owner / Admin: gán nhanh tài khoản có sẵn trong hệ thống (bao gồm cả Admin khác) vào Project này
  const [availableUsers, setAvailableUsers] = useState<SystemUserOption[]>([]);
  const [pickUserId, setPickUserId] = useState("");
  const [pickRole, setPickRole] = useState<"editor" | "viewer">("editor");
  const [assigning, setAssigning] = useState(false);

  // Edit trip settings (tên, ngày đi/về, ngân sách, biểu tượng & thumbnail)
  const [editName, setEditName] = useState(trip.name);
  const [editStartDate, setEditStartDate] = useState(trip.start_date ?? "");
  const [editEndDate, setEditEndDate] = useState(trip.end_date ?? "");
  const [editBudget, setEditBudget] = useState(trip.budget_vnd);
  const [editEmoji, setEditEmoji] = useState(trip.emoji || "tent");
  const [editThumbnail, setEditThumbnail] = useState<string>(() =>
    isCustomThumbnailUrl(trip.thumbnail)
      ? trip.thumbnail!.trim()
      : resolveTripScene(trip.thumbnail, trip.emoji).id
  );
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    setEditName(trip.name);
    setEditStartDate(trip.start_date ?? "");
    setEditEndDate(trip.end_date ?? "");
    setEditBudget(trip.budget_vnd);
    setEditEmoji(trip.emoji || "tent");
    setEditThumbnail(
      isCustomThumbnailUrl(trip.thumbnail)
        ? trip.thumbnail!.trim()
        : resolveTripScene(trip.thumbnail, trip.emoji).id
    );
  }, [
    trip.name,
    trip.start_date,
    trip.end_date,
    trip.budget_vnd,
    trip.emoji,
    trip.thumbnail,
  ]);

  async function fetchInvites() {
    if (myRole === "viewer") return;
    const res = await fetch(`/api/trips/${trip.id}/invites`);
    if (!res.ok) return;
    const data = await res.json();
    setInvites(data.invites ?? []);
  }

  async function fetchAvailableUsers() {
    if (!isOwner) return;
    const res = await fetch(`/api/trips/${trip.id}/members`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data?.availableUsers)) {
      setAvailableUsers(data.availableUsers);
    }
  }

  useEffect(() => {
    void fetchInvites();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, myRole]);

  useEffect(() => {
    void fetchAvailableUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, isOwner, members.length]);

  const unassignedUsers = availableUsers.filter(
    (u) => u.is_active && !members.some((m) => m.user_id === u.id)
  );

  async function handleAssignExistingUser(e: React.FormEvent) {
    e.preventDefault();
    if (!pickUserId) return;
    try {
      setAssigning(true);
      const res = await fetch(`/api/trips/${trip.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: pickUserId, role: pickRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể gán tài khoản");
        return;
      }
      toast.success("Đã thêm tài khoản vào Dự án!");
      setPickUserId("");
      await onRefresh();
      await fetchAvailableUsers();
    } finally {
      setAssigning(false);
    }
  }

  async function handleCreateInvite() {
    try {
      setCreatingInvite(true);
      const res = await fetch(`/api/trips/${trip.id}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: inviteRole,
          expires_in_days: 7,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể tạo link mời");
        return;
      }
      setGeneratedUrl(data.inviteUrl);
      toast.success("Đã tạo link mời & mã QR!");
      await fetchInvites();
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    const res = await fetch(
      `/api/trips/${trip.id}/invites?inviteId=${encodeURIComponent(inviteId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Thu hồi link thất bại");
      return;
    }
    toast.success("Đã thu hồi link mời");
    await fetchInvites();
  }

  async function handleCopy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Đã sao chép link mời!");
    } catch {
      toast.error("Không thể sao chép tự động");
    }
  }

  async function handleShare(url: string) {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Mời tham gia ${trip.name} trên TravelDogs`,
          text: `Vào cùng lên lịch trình & chia chi phí cho Dự án "${trip.name}" nhé!`,
          url,
        });
        return;
      } catch {
        // User hủy share
      }
    }
    await handleCopy(url);
  }

  async function handleChangeRole(userId: string, role: TripRole) {
    const res = await fetch(`/api/trips/${trip.id}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, role }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      toast.error(data?.error ?? "Đổi quyền thất bại");
      return;
    }
    toast.success(
      role === "owner"
        ? "Đã chuyển quyền Chủ dự án!"
        : "Đã cập nhật quyền thành viên"
    );
    await onRefresh();
  }

  async function handleRemoveMember(userId: string, isSelf: boolean) {
    const res = await fetch(
      `/api/trips/${trip.id}/members?userId=${encodeURIComponent(userId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Thao tác thất bại");
      return;
    }
    toast.success(isSelf ? "Đã rời Dự án" : "Đã thu hồi quyền truy cập Dự án");
    if (isSelf) {
      startNavigationLoading("Đang về trang chủ...");
      router.replace("/");
      router.refresh();
    } else {
      await onRefresh();
    }
  }

  async function handleUploadThumbnail(file: File) {
    try {
      setUploadingThumbnail(true);
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/trips/${trip.id}/thumbnail`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.thumbnail) {
        toast.error(data?.error ?? "Không thể tải ảnh thumbnail lên");
        return;
      }
      setEditThumbnail(data.thumbnail);
      setProjectBackdropScene(data.thumbnail);
      showAchievementToast({
        heading: "Đã đạt thành tựu!",
        title: "Đã cập nhật ảnh bìa Dự án!",
        subtitle: editName.trim() || trip.name,
        thumbnailSrc: data.thumbnail,
        variant: "goal",
      });
      await onRefresh();
    } finally {
      setUploadingThumbnail(false);
    }
  }

  async function handleSaveTrip(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSavingTrip(true);
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          emoji: editEmoji,
          thumbnail: editThumbnail,
          start_date: editStartDate || null,
          end_date: editEndDate || null,
          budget_vnd: editBudget,
        }),
      });
      if (!res.ok) {
        toast.error("Không thể cập nhật thông tin Dự án");
        return;
      }
      setProjectBackdropScene(editThumbnail);
      const isCustom = isCustomThumbnailUrl(editThumbnail);
      const savedScene = resolveTripScene(editThumbnail, editEmoji);
      showAchievementToast({
        heading: "Đã đạt thành tựu!",
        title: "Cập nhật Dự án thành công",
        subtitle: isCustom
          ? `${editName.trim() || trip.name} · Ảnh bìa riêng`
          : `${editName.trim() || trip.name} · ${savedScene.label}`,
        thumbnailSrc: isCustom ? editThumbnail : savedScene.image,
      });
      await onRefresh();
    } finally {
      setSavingTrip(false);
    }
  }

  async function executeDeleteTrip() {
    try {
      setDeletingTrip(true);
      const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Không thể xóa Dự án");
        return;
      }
      toast.success("Đã xóa Dự án");
      startNavigationLoading("Đang về trang chủ...");
      router.replace("/");
      router.refresh();
    } finally {
      setDeletingTrip(false);
    }
  }

  function handleDeleteTrip() {
    setConfirmState({
      title: "Xác nhận xóa vĩnh viễn Dự án?",
      description: `Xóa vĩnh viễn Dự án "${trip.name}" cùng toàn bộ lịch trình, địa điểm, quỹ chi tiêu và hóa đơn?\nThao tác này không thể hoàn tác.`,
      confirmLabel: "Xóa vĩnh viễn",
      onConfirm: executeDeleteTrip,
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-3 pt-3 pb-28 lg:px-6 lg:py-6 lg:pb-12">
      <div className="space-y-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:space-y-0">
        {/* Cột phải trên Desktop: Phân quyền nhanh + Link mời/QR */}
        <div className="space-y-4 lg:col-span-5 lg:order-2">
          {isOwner && (
            <div className="pixel-panel bg-[#e7f1ea] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#2e5b45]" />
                  <h2 className="font-pixel text-2xl leading-none text-[#233d32]">
                    Thêm tài khoản có sẵn
                  </h2>
                </div>
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="text-xs font-bold text-[#233d32] hover:underline"
                  >
                    Quản trị →
                  </Link>
                )}
              </div>

              {unassignedUsers.length > 0 ? (
                <form
                  onSubmit={handleAssignExistingUser}
                  className="space-y-2.5"
                >
                  <PixelSelect
                    ariaLabel="Chọn tài khoản có sẵn"
                    placeholder="-- Chọn tài khoản trong hệ thống --"
                    value={pickUserId}
                    onValueChange={setPickUserId}
                    options={[
                      { value: "", label: "-- Chọn tài khoản trong hệ thống --" },
                      ...unassignedUsers.map((u) => ({
                        value: u.id,
                        label: `${u.display_name} (@${u.username})${
                          u.system_role === "admin" ? " · Normal Dog" : ""
                        }`,
                      })),
                    ]}
                  />
                  <div className="flex gap-2">
                    <div className="flex-1 min-w-0">
                      <PixelSelect
                        size="sm"
                        ariaLabel="Chọn quyền Dự án"
                        value={pickRole}
                        onValueChange={(val) =>
                          setPickRole(val as "editor" | "viewer")
                        }
                        options={[
                          { value: "editor", label: "Quyền: Cộng tác" },
                          { value: "viewer", label: "Quyền: Chỉ xem" },
                        ]}
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={assigning || !pickUserId}>
                      {assigning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Thêm vào nhóm"
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-amber-900">
                  Mọi tài khoản hiện có đều đã trong Dự án này.
                  {isAdmin && (
                    <>
                      {" "}
                      Vào{" "}
                      <Link href="/admin" className="font-extrabold underline">
                        Trang Quản trị
                      </Link>{" "}
                      để tạo thêm tài khoản mới.
                    </>
                  )}
                </p>
              )}
            </div>
          )}

          {isOwner && (
            <div className="pixel-panel p-4 space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-bamboo-800" />
                <h2 className="font-pixel text-2xl leading-none text-bamboo-950">
                  Mời bằng Link &amp; Mã QR
                </h2>
              </div>
              <p className="text-xs text-bamboo-600 leading-relaxed">
                Người nhận link tự tạo tên đăng nhập & mật khẩu cục bộ — và chỉ
                được quyền truy cập đúng Dự án này.
              </p>

              <div className="flex gap-2">
                <div className="flex-1 min-w-0">
                  <PixelSelect
                    ariaLabel="Quyền của link mời"
                    value={inviteRole}
                    onValueChange={(val) =>
                      setInviteRole(val as "editor" | "viewer")
                    }
                    options={[
                      { value: "editor", label: "Quyền: Cộng tác" },
                      { value: "viewer", label: "Quyền: Chỉ xem" },
                    ]}
                  />
                </div>
                <Button onClick={handleCreateInvite} disabled={creatingInvite}>
                  {creatingInvite ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <QrCode className="h-4 w-4" />
                  )}
                  Tạo link
                </Button>
              </div>

              {invites.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-bamboo-100">
                  <p className="text-[11px] font-extrabold text-bamboo-600 uppercase">
                    Link mời đang hoạt động ({invites.length})
                  </p>
                  {invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-xl bg-bamboo-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-bamboo-950">
                          {inv.role === "editor" ? "Cộng tác" : "Chỉ xem"}
                        </span>
                        <span className="text-bamboo-600 ml-2">
                          · Dùng {inv.uses_count} lần · Hạn{" "}
                          {new Date(inv.expires_at).toLocaleDateString("vi-VN")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: "Thu hồi link mời?",
                            description:
                              "Link mời và mã QR này sẽ hết hiệu lực ngay lập tức. Bạn bè chưa bấm link sẽ không tham gia được nữa.",
                            confirmLabel: "Thu hồi link",
                            onConfirm: () => handleRevokeInvite(inv.id),
                          })
                        }
                        className="rounded-lg px-2 py-1 font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        Thu hồi
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cột trái trên Desktop: Danh sách thành viên & Cài đặt Project */}
        <div className="space-y-4 lg:col-span-7 lg:order-1">
          {isAdmin && !isMember && (
            <div className="pixel-panel bg-[#e5f0f4] p-3.5 text-xs text-[#241d18]">
              <p className="font-bold text-[#2f5d73]">
                Chế độ xem toàn hệ thống (Normal Dog)
              </p>
              <p className="mt-0.5 text-bamboo-700 leading-relaxed">
                Bạn chưa tham gia Dự án này nên hiện đang xem ở chế độ{" "}
                <strong>Chỉ xem</strong>. Chủ dự án có thể thêm bạn vào nhóm nếu
                muốn bạn cùng chỉnh sửa.
              </p>
            </div>
          )}

          <div className="pixel-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-pixel text-2xl leading-none text-bamboo-950">
                Tài khoản được cấp quyền ({members.length})
              </h2>
              <Badge className="bg-bamboo-100 text-bamboo-800 border-[#241d18]">
                <Shield className="h-3 w-3" />
                Riêng tư từng Dự án
              </Badge>
            </div>

            <div className="space-y-2.5">
              {[...members]
                .sort((a, b) => {
                  if (a.role === "owner" && b.role !== "owner") return -1;
                  if (b.role === "owner" && a.role !== "owner") return 1;
                  return 0;
                })
                .map((m) => {
                const isMe = m.user_id === currentUserId;
                const isSystemAdmin = m.profile?.system_role === "admin";
                const isTripOwner = m.role === "owner";
                return (
                  <div
                    key={m.user_id}
                    className={`pixel-slot flex items-center gap-3 p-3 ${
                      isTripOwner
                        ? "bg-[#fbf1d6] border-[#6b442a] shadow-[inset_2px_2px_0_#fff9e8,2px_2px_0_#241d18]"
                        : ""
                    }`}
                  >
                    <UserDogAvatar
                      avatarUrl={m.profile?.avatar_url}
                      displayName={m.profile?.display_name ?? "?"}
                      size="md"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-extrabold text-bamboo-950">
                          {m.profile?.display_name ?? "Thành viên"}
                          {isMe && (
                            <span className="ml-1 text-xs font-semibold text-bamboo-600">
                              (Bạn)
                            </span>
                          )}
                        </p>
                        {isTripOwner && (
                          <Badge className="bg-[#f2c068] text-[#241d18] border-[#241d18] text-[10px] font-extrabold px-1.5 py-0">
                            ★ Chủ dự án
                          </Badge>
                        )}
                        {isSystemAdmin && (
                          <Badge className="bg-sand-soft text-[#2e5b45] border-[#241d18] text-[10px] px-1.5 py-0">
                            Normal Dog
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs font-mono text-bamboo-600">
                        @{m.profile?.username}
                      </p>
                    </div>

                    {isOwner && !isMe ? (
                      <div className="flex items-center gap-1.5">
                        <PixelSelect
                          size="sm"
                          align="right"
                          ariaLabel="Đổi quyền thành viên"
                          className="w-[140px]"
                          value={m.role}
                          onValueChange={(val) => {
                            const nextRole = val as TripRole;
                            if (nextRole === "owner") {
                              setConfirmState({
                                title: "Chuyển quyền Chủ dự án?",
                                description: `Mỗi Dự án chỉ có 1 Chủ dự án duy nhất.\nChuyển quyền Chủ dự án "${trip.name}" cho ${m.profile?.display_name ?? "thành viên"} (@${m.profile?.username ?? ""})?\nSau khi chuyển, bạn sẽ trở thành Cộng tác viên.`,
                                confirmLabel: "Chuyển quyền Chủ",
                                onConfirm: () =>
                                  handleChangeRole(m.user_id, "owner"),
                              });
                              return;
                            }
                            void handleChangeRole(m.user_id, nextRole);
                          }}
                          options={[
                            { value: "editor", label: "Cộng tác" },
                            { value: "viewer", label: "Chỉ xem" },
                            { value: "owner", label: "Chuyển làm Chủ" },
                          ]}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: "Gỡ thành viên khỏi Dự án?",
                              description: `Gỡ ${m.profile?.display_name ?? "thành viên"} (@${m.profile?.username ?? ""}) khỏi Dự án "${trip.name}"?`,
                              confirmLabel: "Gỡ khỏi nhóm",
                              onConfirm: () => handleRemoveMember(m.user_id, false),
                            })
                          }
                          aria-label="Gỡ khỏi nhóm"
                          className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-transparent text-red-600 hover:border-[#241d18] hover:bg-red-50 cursor-pointer"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {!isTripOwner && (
                          <Badge className="bg-bamboo-100 text-bamboo-600 border-bamboo-200">
                            {m.role === "editor" ? "Cộng tác" : "Chỉ xem"}
                          </Badge>
                        )}
                        {isMe && !isTripOwner && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: "Rời khỏi Dự án?",
                                description: `Bạn sẽ rời khỏi Dự án "${trip.name}" và cần được mời lại nếu muốn truy cập sau.`,
                                confirmLabel: "Rời Dự án",
                                onConfirm: () => handleRemoveMember(m.user_id, true),
                              })
                            }
                            className="rounded-none border-2 border-transparent px-2 py-1 text-xs font-bold text-red-600 hover:border-[#241d18] hover:bg-red-50 cursor-pointer"
                          >
                            Rời
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {myRole !== "viewer" && (
            <form
              onSubmit={handleSaveTrip}
              className="pixel-panel p-4 space-y-4"
            >
              <div>
                <h2 className="font-pixel text-2xl leading-none text-bamboo-950">
                  Cài đặt Dự án
                </h2>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-bamboo-600">
                    Thumbnail Dự án
                  </label>
                  <label
                    className={`inline-flex h-8 items-center gap-1.5 border-2 border-[#241d18] bg-[#b94e2a] px-2.5 text-xs font-extrabold text-[#fffdf7] shadow-[2px_2px_0_#241d18] transition ${
                      uploadingThumbnail
                        ? "opacity-60 cursor-wait"
                        : "hover:bg-[#9e3f20] active:translate-y-[1px] cursor-pointer"
                    }`}
                  >
                    {uploadingThumbnail ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingThumbnail ? "Đang tải..." : "Tải ảnh lên"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingThumbnail}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.currentTarget.files?.[0];
                        e.currentTarget.value = "";
                        if (file) void handleUploadThumbnail(file);
                      }}
                    />
                  </label>
                </div>

                {/* Khung xem trước Thumbnail hiện tại (ảnh upload riêng hoặc cảnh Pixel) */}
                <div className="overflow-hidden border-2 border-[#241d18] shadow-[2px_2px_0_#241d18]">
                  <TripPixelThumbnail
                    thumbnail={editThumbnail}
                    icon={editEmoji}
                    className="h-32 border-b-0"
                  />
                </div>

                <TripThumbnailPicker
                  value={isCustomThumbnailUrl(editThumbnail) ? null : editThumbnail}
                  onChange={(sceneId) => {
                    setEditThumbnail(sceneId);
                    setProjectBackdropScene(sceneId);
                  }}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-bamboo-600 block mb-1.5">
                  Biểu tượng Dự án
                </label>
                <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                  {TRIP_ICON_CHOICES.map((choice) => (
                    <button
                      key={choice.key}
                      type="button"
                      title={choice.label}
                      onClick={() => setEditEmoji(choice.key)}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-none border-2 transition cursor-pointer ${
                        editEmoji === choice.key
                          ? "border-[#241d18] bg-bamboo-800 text-white shadow-[2px_2px_0_#241d18]"
                          : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-600 hover:border-[#241d18] hover:text-bamboo-950"
                      }`}
                    >
                      <choice.Icon className="h-5 w-5" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Tên Dự án
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="text-xs font-semibold text-bamboo-600">
                    Ngày đi
                  </label>
                  <div className="mt-1">
                    <PixelDateInput
                      ariaLabel="Ngày đi"
                      value={editStartDate}
                      onChange={(val) => {
                        setEditStartDate(val);
                        if (val && editEndDate && editEndDate < val) {
                          setEditEndDate(val);
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="text-xs font-semibold text-bamboo-600">
                    Ngày về
                  </label>
                  <div className="mt-1">
                    <PixelDateInput
                      ariaLabel="Ngày về"
                      value={editEndDate}
                      min={editStartDate || undefined}
                      onChange={setEditEndDate}
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Ngân sách cả nhóm (VNĐ)
                </label>
                <div className="mt-1">
                  <VndInput
                    value={editBudget}
                    onValueChange={setEditBudget}
                    placeholder="VD: 12,000,000"
                    className="bg-white py-2.5 text-sm"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={savingTrip}>
                {savingTrip ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Lưu cài đặt"
                )}
              </Button>
            </form>
          )}

          {isOwner && (
            <Button
              variant="ghost"
              className="w-full text-red-600 hover:bg-red-50"
              onClick={handleDeleteTrip}
              disabled={deletingTrip}
            >
              <Trash2 className="h-4 w-4" />
              Xóa vĩnh viễn Dự án này
            </Button>
          )}
        </div>
      </div>

      {/* Bottom Sheet / Modal hiện QR & Link mời */}
      <BottomSheet
        open={Boolean(generatedUrl)}
        onOpenChange={(open) => !open && setGeneratedUrl(null)}
        title="Quét mã QR hoặc gửi link mời"
        description="Người dùng mở link sẽ tự tạo tài khoản cục bộ chỉ vào được Dự án này."
      >
        {generatedUrl && (
          <div className="space-y-4 text-center">
            <div className="pixel-panel mx-auto inline-flex p-5">
              <QRCodeSVG
                value={generatedUrl}
                size={210}
                fgColor="#241e1b"
                bgColor="#ffffff"
              />
            </div>

            <div className="pixel-slot flex items-center gap-2 px-3 py-2.5 text-left">
              <Link2 className="h-4 w-4 shrink-0 text-bamboo-600" />
              <span className="truncate text-xs font-mono text-bamboo-950 flex-1">
                {generatedUrl}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                onClick={() => handleCopy(generatedUrl)}
              >
                <Copy className="h-4 w-4" />
                Sao chép link
              </Button>
              <Button onClick={() => handleShare(generatedUrl)}>
                <Share2 className="h-4 w-4" />
                Gửi qua app
              </Button>
            </div>
          </div>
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
    </div>
  );
}
