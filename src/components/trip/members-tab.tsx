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
import type {
  SystemRole,
  Trip,
  TripInvite,
  TripMember,
  TripRole,
} from "@/types/database";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VndInput } from "@/components/ui/vnd-input";
import { TRIP_ICON_CHOICES } from "@/components/ui/app-icons";
import {
  TripThumbnailPicker,
  resolveTripScene,
  setProjectBackdropScene,
  type CampSceneId,
} from "@/components/pixel/lakeside-camp-scene";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";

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
  const isOwner = myRole === "owner" || mySystemRole === "admin";
  const isAdmin = mySystemRole === "admin";

  const [invites, setInvites] = useState<TripInvite[]>([]);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);

  // Admin: gán nhanh tài khoản có sẵn vào Project này
  const [allUsers, setAllUsers] = useState<SystemUserOption[]>([]);
  const [pickUserId, setPickUserId] = useState("");
  const [pickRole, setPickRole] = useState<TripRole>("editor");
  const [assigning, setAssigning] = useState(false);

  // Edit trip settings (tên, ngân sách, biểu tượng & thumbnail nền)
  const [editName, setEditName] = useState(trip.name);
  const [editBudget, setEditBudget] = useState(trip.budget_vnd);
  const [editEmoji, setEditEmoji] = useState(trip.emoji || "tent");
  const [editThumbnail, setEditThumbnail] = useState<CampSceneId>(
    resolveTripScene(trip.thumbnail, trip.emoji).id
  );
  const [savingTrip, setSavingTrip] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);

  useEffect(() => {
    setEditName(trip.name);
    setEditBudget(trip.budget_vnd);
    setEditEmoji(trip.emoji || "tent");
    setEditThumbnail(resolveTripScene(trip.thumbnail, trip.emoji).id);
  }, [trip.name, trip.budget_vnd, trip.emoji, trip.thumbnail]);

  async function fetchInvites() {
    if (myRole === "viewer") return;
    const res = await fetch(`/api/trips/${trip.id}/invites`);
    if (!res.ok) return;
    const data = await res.json();
    setInvites(data.invites ?? []);
  }

  useEffect(() => {
    void fetchInvites();
    if (isAdmin) {
      fetch("/api/admin/users")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.users) setAllUsers(data.users);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, isAdmin]);

  const unassignedUsers = allUsers.filter(
    (u) =>
      u.system_role !== "admin" &&
      u.is_active &&
      !members.some((m) => m.user_id === u.id)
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
      toast.success("Đã cấp quyền Project cho tài khoản!");
      setPickUserId("");
      await onRefresh();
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
          text: `Vào cùng lên lịch trình & chia chi phí cho Project "${trip.name}" nhé!`,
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
    if (!res.ok) {
      toast.error("Đổi quyền thất bại");
      return;
    }
    toast.success("Đã cập nhật quyền thành viên");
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
    toast.success(isSelf ? "Đã rời Project" : "Đã thu hồi quyền truy cập Project");
    if (isSelf) {
      router.replace("/");
      router.refresh();
    } else {
      await onRefresh();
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
          budget_vnd: editBudget,
        }),
      });
      if (!res.ok) {
        toast.error("Không thể cập nhật thông tin Project");
        return;
      }
      setProjectBackdropScene(editThumbnail);
      const savedScene = resolveTripScene(editThumbnail, editEmoji);
      showAchievementToast({
        heading: "Đã đạt thành tựu!",
        title: "Cập nhật Project thành công",
        subtitle: `${editName.trim() || trip.name} · Nền ${savedScene.label}`,
        thumbnailSrc: savedScene.image,
      });
      await onRefresh();
    } finally {
      setSavingTrip(false);
    }
  }

  async function handleDeleteTrip() {
    if (!window.confirm(`Xóa vĩnh viễn Project "${trip.name}" và toàn bộ hóa đơn?`)) {
      return;
    }
    try {
      setDeletingTrip(true);
      const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Không thể xóa Project");
        return;
      }
      toast.success("Đã xóa Project");
      router.replace("/");
      router.refresh();
    } finally {
      setDeletingTrip(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-3 pt-3 pb-28 lg:px-6 lg:py-6 lg:pb-12">
      <div className="space-y-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:space-y-0">
        {/* Cột phải trên Desktop: Phân quyền nhanh + Link mời/QR */}
        <div className="space-y-4 lg:col-span-5 lg:order-2">
          {isAdmin && (
            <div className="rounded-2xl border border-[#d3e2d7] bg-sand-soft p-4 space-y-3 shadow-[var(--shadow-soft)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#4f6f5b]" />
                  <h2 className="text-sm font-bold text-[#3a5544]">
                    Cấp quyền tài khoản (Admin)
                  </h2>
                </div>
                <Link
                  href="/admin"
                  className="text-xs font-semibold text-[#3a5544] hover:underline"
                >
                  Quản trị →
                </Link>
              </div>

              {unassignedUsers.length > 0 ? (
                <form
                  onSubmit={handleAssignExistingUser}
                  className="space-y-2.5"
                >
                  <select
                    required
                    value={pickUserId}
                    onChange={(e) => setPickUserId(e.target.value)}
                    className="w-full rounded-2xl border border-amber-300 bg-white px-3 py-2.5 text-sm font-bold text-bamboo-950"
                  >
                    <option value="">-- Chọn tài khoản có sẵn --</option>
                    {unassignedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.display_name} (@{u.username})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={pickRole}
                      onChange={(e) => setPickRole(e.target.value as TripRole)}
                      className="flex-1 rounded-2xl border border-amber-300 bg-white px-3 py-2.5 text-xs font-bold"
                    >
                      <option value="editor">Quyền: Cộng tác</option>
                      <option value="viewer">Quyền: Chỉ xem</option>
                      <option value="owner">Quyền: Chủ Project</option>
                    </select>
                    <Button type="submit" size="sm" disabled={assigning}>
                      {assigning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Cấp quyền"
                      )}
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-amber-900">
                  Mọi tài khoản hiện có đều đã trong Project này. Vào{" "}
                  <Link href="/admin" className="font-extrabold underline">
                    Trang Quản trị
                  </Link>{" "}
                  để tạo thêm tài khoản mới.
                </p>
              )}
            </div>
          )}

          {isOwner && (
            <div className="rounded-[24px] border border-bamboo-200/80 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-bamboo-700" />
                <h2 className="text-sm font-extrabold text-bamboo-950">
                  Mời bằng Link & Mã QR
                </h2>
              </div>
              <p className="text-xs text-bamboo-600 leading-relaxed">
                Người nhận link tự tạo tên đăng nhập & mật khẩu cục bộ — và chỉ
                được quyền truy cập đúng Project này.
              </p>

              <div className="flex gap-2">
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as "editor" | "viewer")
                  }
                  className="flex-1 rounded-2xl border border-bamboo-200 bg-white px-3 py-2.5 text-sm font-medium text-bamboo-950"
                >
                  <option value="editor">Quyền: Cộng tác</option>
                  <option value="viewer">Quyền: Chỉ xem</option>
                </select>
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
                        onClick={() => handleRevokeInvite(inv.id)}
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
          <div className="rounded-[24px] border border-bamboo-200/80 bg-white p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-bamboo-950">
                Tài khoản được cấp quyền ({members.length})
              </h2>
              <Badge className="bg-bamboo-100 text-bamboo-600 border-bamboo-200">
                <Shield className="h-3 w-3" />
                Project Isolation
              </Badge>
            </div>

            <div className="space-y-2.5">
              {members.map((m) => {
                const isMe = m.user_id === currentUserId;
                const isSystemAdmin = m.profile?.system_role === "admin";
                return (
                  <div
                    key={m.user_id}
                    className="flex items-center gap-3 rounded-xl bg-bamboo-50 p-3 border border-bamboo-100"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-sm font-bold text-bamboo-800">
                      {(m.profile?.display_name ?? "?").slice(0, 1).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-bamboo-950">
                        {m.profile?.display_name ?? "Thành viên"}
                        {isMe && (
                          <span className="ml-1 text-xs font-semibold text-bamboo-600">
                            (Bạn)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs font-mono text-bamboo-600">
                        @{m.profile?.username}
                      </p>
                    </div>

                    {isSystemAdmin ? (
                      <Badge className="bg-amber-100 text-amber-900 border-amber-200">
                        Admin
                      </Badge>
                    ) : isOwner && !isMe ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={m.role}
                          onChange={(e) =>
                            handleChangeRole(
                              m.user_id,
                              e.target.value as TripRole
                            )
                          }
                          className="rounded-xl border border-bamboo-200 bg-white px-2 py-1.5 text-xs font-bold"
                        >
                          <option value="editor">Cộng tác</option>
                          <option value="viewer">Chỉ xem</option>
                          <option value="owner">Chủ Project</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.user_id, false)}
                          aria-label="Thu hồi quyền"
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <Badge className="bg-bamboo-100 text-bamboo-600 border-bamboo-200">
                          {m.role === "owner"
                            ? "Chủ Project"
                            : m.role === "editor"
                              ? "Cộng tác"
                              : "Chỉ xem"}
                        </Badge>
                        {isMe && m.role !== "owner" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.user_id, true)}
                            className="rounded-xl px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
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
              className="rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] p-4 space-y-4 shadow-[3px_3px_0_#241d18]"
            >
              <div>
                <h2 className="font-pixel text-2xl leading-none text-bamboo-950">
                  Cài đặt Project
                </h2>
                <p className="text-[11px] text-bamboo-600 mt-1">
                  Thumbnail được chọn cũng sẽ làm hình nền mờ khi mở Project này.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-bamboo-600 block mb-1.5">
                  Thumbnail &amp; Hình nền Project
                </label>
                <TripThumbnailPicker
                  value={editThumbnail}
                  onChange={(sceneId) => {
                    setEditThumbnail(sceneId);
                    // Xem trước trực tiếp ngay trên nền trang khi bấm chọn
                    setProjectBackdropScene(sceneId);
                  }}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-bamboo-600 block mb-1.5">
                  Biểu tượng Project
                </label>
                <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                  {TRIP_ICON_CHOICES.map((choice) => (
                    <button
                      key={choice.key}
                      type="button"
                      title={choice.label}
                      onClick={() => setEditEmoji(choice.key)}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
                        editEmoji === choice.key
                          ? "bg-bamboo-800 text-white ring-2 ring-bamboo-800/30"
                          : "bg-bamboo-100 text-bamboo-600 hover:bg-bamboo-200/70 hover:text-bamboo-950"
                      }`}
                    >
                      <choice.Icon className="h-5 w-5" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-bamboo-600">
                  Tên Project
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm text-bamboo-950"
                />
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
              Xóa vĩnh viễn Project này
            </Button>
          )}
        </div>
      </div>

      {/* Bottom Sheet / Modal hiện QR & Link mời */}
      <BottomSheet
        open={Boolean(generatedUrl)}
        onOpenChange={(open) => !open && setGeneratedUrl(null)}
        title="Quét mã QR hoặc gửi link mời"
        description="Người dùng mở link sẽ tự tạo tài khoản cục bộ chỉ vào được Project này."
      >
        {generatedUrl && (
          <div className="space-y-4 text-center">
            <div className="mx-auto inline-flex rounded-3xl border border-bamboo-200 bg-white p-5 shadow-sm">
              <QRCodeSVG
                value={generatedUrl}
                size={210}
                fgColor="#241e1b"
                bgColor="#ffffff"
              />
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-bamboo-200 bg-white px-3 py-2.5 text-left">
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
    </div>
  );
}
