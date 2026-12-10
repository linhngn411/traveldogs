"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ChevronLeft,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from "lucide-react";
import type { TripRole } from "@/types/database";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PixelSelect } from "@/components/ui/pixel-select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TripIcon } from "@/components/ui/app-icons";
import {
  DogAvatarPicker,
  DogAvatarPickerSheet,
  UserDogAvatar,
} from "@/components/pixel/dog-avatars";
import { findDogAvatarByUrl } from "@/lib/dog-avatars";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import { cn } from "@/lib/utils";

export interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  system_role: "admin" | "user";
  is_active: boolean;
  created_at: string;
  projects: Array<{
    trip_id: string;
    role: TripRole;
    trip_name: string;
    trip_emoji: string;
  }>;
}

export interface AdminTripSummary {
  id: string;
  name: string;
  emoji: string;
  start_date: string | null;
  end_date: string | null;
}

export function AdminUsersClient({
  currentUserId,
  initialUsers,
  initialTrips,
}: {
  currentUserId: string;
  initialUsers: AdminUserRow[];
  initialTrips: AdminTripSummary[];
}) {
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [trips, setTrips] = useState<AdminTripSummary[]>(initialTrips);

  // Create user state
  const [openCreate, setOpenCreate] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newSystemRole, setNewSystemRole] = useState<"user" | "admin">("user");
  const [newAvatarUrl, setNewAvatarUrl] = useState<string | null>(null);
  const [newAssignments, setNewAssignments] = useState<Record<string, TripRole>>(
    {}
  );
  const [creating, setCreating] = useState(false);

  // Edit user & permissions state
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editSystemRole, setEditSystemRole] = useState<"user" | "admin">("user");
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [editAssignments, setEditAssignments] = useState<
    Record<string, TripRole>
  >({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Quick change avatar sheet cho bất kỳ user nào
  const [avatarTargetUser, setAvatarTargetUser] = useState<AdminUserRow | null>(
    null
  );
  const [confirmDeleteUser, setConfirmDeleteUser] =
    useState<AdminUserRow | null>(null);

  // Credentials popup sau khi tạo tài khoản mới để Admin copy gửi bạn
  const [createdCreds, setCreatedCreds] = useState<{
    username: string;
    password: string;
    displayName: string;
    systemRole: "admin" | "user";
  } | null>(null);

  async function refreshData() {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setUsers(data.users ?? []);
    setTrips(data.trips ?? []);
  }

  function toggleAssignment(
    map: Record<string, TripRole>,
    setter: (v: Record<string, TripRole>) => void,
    tripId: string
  ) {
    const next = { ...map };
    if (next[tripId]) {
      delete next[tripId];
    } else {
      next[tripId] = "editor";
    }
    setter(next);
  }

  function setAssignmentRole(
    map: Record<string, TripRole>,
    setter: (v: Record<string, TripRole>) => void,
    tripId: string,
    role: TripRole
  ) {
    setter({ ...map, [tripId]: role });
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      setCreating(true);
      const projects = Object.entries(newAssignments).map(([trip_id, role]) => ({
        trip_id,
        role,
      }));
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          display_name: newDisplayName.trim(),
          password: newPassword,
          system_role: newSystemRole,
          avatar_url: newAvatarUrl,
          projects,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể tạo tài khoản");
        return;
      }

      setCreatedCreds({
        username: newUsername.trim().toLowerCase(),
        password: newPassword,
        displayName: newDisplayName.trim(),
        systemRole: newSystemRole,
      });
      setOpenCreate(false);
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      setNewSystemRole("user");
      setNewAvatarUrl(null);
      setNewAssignments({});
      toast.success(
        newSystemRole === "admin"
          ? "Đã tạo tài khoản Admin mới!"
          : "Đã tạo tài khoản & cấp quyền Project!"
      );
      await refreshData();
    } finally {
      setCreating(false);
    }
  }

  function openEditSheet(u: AdminUserRow) {
    setEditingUser(u);
    setEditDisplayName(u.display_name);
    setEditPassword("");
    setEditSystemRole(u.system_role);
    setEditAvatarUrl(u.avatar_url ?? null);
    const map: Record<string, TripRole> = {};
    for (const p of u.projects) {
      map[p.trip_id] = p.role;
    }
    setEditAssignments(map);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    try {
      setSavingEdit(true);
      const avatarChanged = (editingUser.avatar_url ?? null) !== editAvatarUrl;
      const isSelf = editingUser.id === currentUserId;
      const payload: Record<string, unknown> = {
        display_name: editDisplayName.trim(),
        avatar_url: editAvatarUrl,
      };
      if (editPassword.trim().length > 0) {
        payload.password = editPassword;
      }
      if (!isSelf && editSystemRole !== editingUser.system_role) {
        payload.system_role = editSystemRole;
      }
      payload.projects = Object.entries(editAssignments).map(
        ([trip_id, role]) => ({ trip_id, role })
      );

      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Lưu thay đổi thất bại");
        return;
      }

      if (avatarChanged) {
        const dog = findDogAvatarByUrl(editAvatarUrl);
        showAchievementToast({
          heading: "Đã đạt thành tựu!",
          title: `Cập nhật Avatar cho ${editDisplayName.trim()}`,
          subtitle: dog ? dog.label : "Dùng chữ cái mặc định",
          thumbnailSrc: dog?.url,
          variant: "goal",
        });
      } else {
        toast.success("Đã cập nhật tài khoản & quyền Project!");
      }
      setEditingUser(null);
      await refreshData();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(u: AdminUserRow) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Thao tác thất bại");
      return;
    }
    toast.success(u.is_active ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản");
    await refreshData();
  }

  async function executeDeleteUser(u: AdminUserRow) {
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Không thể xóa tài khoản");
      return;
    }
    toast.success("Đã xóa tài khoản");
    await refreshData();
  }

  async function copyCreds() {
    if (!createdCreds) return;
    const roleLabel =
      createdCreds.systemRole === "admin"
        ? "Quản trị viên (Admin)"
        : "Thành viên / Cộng tác";
    const text = `Tài khoản TravelDogs của ${createdCreds.displayName}:\n- Vai trò: ${roleLabel}\n- Tên đăng nhập: ${createdCreds.username}\n- Mật khẩu: ${createdCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Đã sao chép thông tin đăng nhập!");
    } catch {
      toast.error("Không thể sao chép tự động");
    }
  }

  const adminUsersCount = users.filter((u) => u.system_role === "admin").length;
  const normalUsersCount = users.filter((u) => u.system_role !== "admin").length;

  return (
    <div className="min-h-[100dvh] w-full bg-transparent pb-24 lg:pb-12">
      <header className="sticky top-0 z-30 border-b-[3px] border-[#162920] bg-[#233d32] text-[#f6f1e3] pt-safe">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2.5 px-3 py-2.5 sm:h-16 sm:gap-3 sm:px-6 sm:py-0 lg:px-8">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <Link
              href="/"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-none border-2 border-[#162920] bg-[#182d24] text-[#f6f1e3] shadow-[2px_2px_0_#162920] hover:bg-[#2c4d3f] transition"
              aria-label="Về trang chủ"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-start sm:items-center gap-1.5">
                <ShieldCheck className="mt-0.5 sm:mt-0 h-4 w-4 sm:h-4.5 sm:w-4.5 text-[#f2c068] shrink-0" />
                <h1 className="break-words font-pixel text-[21px] leading-[1.1] text-[#f6f1e3] sm:text-2xl sm:leading-none lg:text-3xl">
                  Quản trị Tài khoản &amp; Phân quyền
                </h1>
              </div>
              <p className="text-[11px] leading-snug text-[#b7cfc2] mt-0.5">
                Mỗi tài khoản chỉ truy cập đúng Project du lịch được cấp phép
              </p>
            </div>
          </div>

          <Button
            size="sm"
            variant="campfire"
            onClick={() => setOpenCreate(true)}
            aria-label="Tạo tài khoản"
            className="shrink-0 h-10 w-10 px-0 sm:h-9 sm:w-auto sm:px-3"
          >
            <UserPlus className="h-4 w-4" />
            <span className="hidden sm:inline">Tạo tài khoản</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 pt-4 space-y-5 sm:px-6 sm:pt-5 lg:px-8">
        {/* Thống kê nhanh */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="pixel-panel-sm flex flex-col justify-between p-2.5 sm:p-3.5">
            <p className="text-[11px] font-bold leading-tight text-bamboo-600">
              Quản trị (Admin)
            </p>
            <p className="font-pixel text-3xl leading-none text-[#2e5b45] mt-1.5 tabular-nums">
              {adminUsersCount}
            </p>
          </div>
          <div className="pixel-panel-sm flex flex-col justify-between p-2.5 sm:p-3.5">
            <p className="text-[11px] font-bold leading-tight text-bamboo-600">
              Thành viên
            </p>
            <p className="font-pixel text-3xl leading-none text-bamboo-950 mt-1.5 tabular-nums">
              {normalUsersCount}
            </p>
          </div>
          <div className="pixel-panel-sm flex flex-col justify-between p-2.5 sm:p-3.5">
            <p className="text-[11px] font-bold leading-tight text-bamboo-600">
              Project du lịch
            </p>
            <p className="font-pixel text-3xl leading-none text-bamboo-950 mt-1.5 tabular-nums">
              {trips.length}
            </p>
          </div>
        </div>

        {/* Danh sách tài khoản & Project được cấp */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-pixel text-2xl text-bamboo-950">
              <Users className="h-4 w-4 text-bamboo-700" />
              Danh sách tài khoản ({users.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {users.map((u) => {
              const isAdmin = u.system_role === "admin";
              const isSelf = u.id === currentUserId;
              return (
                <div
                  key={u.id}
                  className={cn(
                    "pixel-panel-sm p-4 space-y-3",
                    !u.is_active && "bg-[#fdf1f0] opacity-85"
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between lg:flex-col xl:flex-row xl:items-start xl:justify-between">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setAvatarTargetUser(u)}
                        title={`Đổi Avatar Chó cho ${u.display_name}`}
                        className="shrink-0 cursor-pointer transition hover:-translate-y-[1px]"
                      >
                        <UserDogAvatar
                          avatarUrl={u.avatar_url}
                          displayName={u.display_name}
                          size="md"
                          fallbackClassName={
                            isAdmin
                              ? "bg-bamboo-800 text-[#f2c068]"
                              : "bg-brand-soft text-bamboo-800"
                          }
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="break-words text-sm font-bold leading-snug text-bamboo-950">
                            {u.display_name}
                          </p>
                          {isAdmin && (
                            <Badge className="bg-sand-soft text-[#2e5b45] border-[#241d18]">
                              Admin
                            </Badge>
                          )}
                          {isSelf && (
                            <Badge className="bg-[#f2c068] text-[#241d18] border-[#241d18]">
                              Bạn
                            </Badge>
                          )}
                          {!u.is_active && (
                            <Badge className="bg-[#fdf1f0] text-[#b44c43] border-[#b44c43]">
                              Đã khóa
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 break-all text-xs font-mono text-bamboo-600">
                          @{u.username}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-dashed border-bamboo-200 pt-2.5 sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0 lg:justify-start lg:border-t lg:pt-2.5 xl:justify-end xl:border-t-0 xl:pt-0">
                      <button
                        type="button"
                        onClick={() => setAvatarTargetUser(u)}
                        className="h-9 rounded-none border-2 border-[#241d18] bg-[#fffdf7] px-2.5 text-xs font-extrabold text-bamboo-950 shadow-[2px_2px_0_#241d18] hover:bg-[#e7decb] active:translate-y-[1px] transition cursor-pointer"
                      >
                        Avatar
                      </button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditSheet(u)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {isAdmin ? "Sửa" : "Phân quyền"}
                      </Button>
                      {!isSelf && (
                        <div className="ml-auto flex items-center gap-1 sm:ml-0 lg:ml-auto xl:ml-0">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            title={u.is_active ? "Khóa tài khoản" : "Mở khóa"}
                            aria-label={u.is_active ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                            className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-[#cfc2a8] bg-[#fffdf7] text-bamboo-700 hover:border-[#241d18] hover:bg-bamboo-100 sm:border-transparent sm:bg-transparent lg:border-[#cfc2a8] lg:bg-[#fffdf7] xl:border-transparent xl:bg-transparent cursor-pointer"
                          >
                            {u.is_active ? (
                              <Lock className="h-4 w-4" />
                            ) : (
                              <Unlock className="h-4 w-4 text-emerald-700" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUser(u)}
                            title="Xóa tài khoản"
                            aria-label="Xóa tài khoản"
                            className="flex h-9 w-9 items-center justify-center rounded-none border-2 border-[#e4b9b5] bg-[#fffdf7] text-red-600 hover:border-[#241d18] hover:bg-red-50 sm:border-transparent sm:bg-transparent lg:border-[#e4b9b5] lg:bg-[#fffdf7] xl:border-transparent xl:bg-transparent cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quyền truy cập Project */}
                  <div className="border-t border-bamboo-100 pt-2.5 space-y-1.5">
                    {isAdmin && (
                      <p className="text-[11px] font-semibold text-[#2e5b45]">
                        Quản trị tài khoản &amp; có thể xem tất cả{" "}
                        <strong>{trips.length}</strong> Project trong hệ thống.
                      </p>
                    )}
                    {u.projects.length === 0 ? (
                      !isAdmin && (
                        <p className="text-xs italic text-amber-800">
                          Chưa tham gia Project nào (có thể tự tạo Project mới hoặc chờ Chủ Project mời).
                        </p>
                      )
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {u.projects.map((p) => (
                          <Badge
                            key={p.trip_id}
                            className="max-w-full whitespace-normal break-words bg-bamboo-100 text-bamboo-600 border-bamboo-200"
                          >
                            <TripIcon icon={p.trip_emoji} className="h-3 w-3 shrink-0 text-bamboo-600" />
                            <span>{p.trip_name}</span>
                            <span className="text-bamboo-600">
                              ·{" "}
                              {p.role === "owner"
                                ? "Chủ"
                                : p.role === "editor"
                                  ? "Cộng tác"
                                  : "Chỉ xem"}
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Bottom Sheet / Modal tạo tài khoản mới */}
      <BottomSheet
        open={openCreate}
        onOpenChange={setOpenCreate}
        title="Tạo tài khoản & Cấp quyền Project"
        description="Không cần email/Google — chỉ cần tên đăng nhập & mật khẩu."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên đăng nhập *
              </label>
              <input
                type="text"
                required
                placeholder="VD: minh.nguyen"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên hiển thị *
              </label>
              <input
                type="text"
                required
                placeholder="VD: Minh Nguyễn"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-bamboo-600">
              Mật khẩu ban đầu (tối thiểu 6 ký tự) *
            </label>
            <input
              type="text"
              required
              minLength={6}
              placeholder="VD: dalat2026"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-bamboo-600">
              Loại tài khoản *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewSystemRole("user")}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-none border-2 p-3 text-left transition cursor-pointer",
                  newSystemRole === "user"
                    ? "border-[#241d18] bg-[#e7decb] shadow-[2px_2px_0_#241d18]"
                    : "border-[#cfc2a8] bg-[#fffdf7] hover:border-[#241d18]"
                )}
              >
                <span className="text-xs font-extrabold text-bamboo-950">
                  Tài khoản thường (User)
                </span>
                <span className="text-[11px] text-bamboo-600 leading-snug">
                  Tự tạo &amp; làm chủ Project; chỉ xem Project đã tham gia
                </span>
              </button>

              <button
                type="button"
                onClick={() => setNewSystemRole("admin")}
                className={cn(
                  "flex flex-col items-start gap-0.5 rounded-none border-2 p-3 text-left transition cursor-pointer",
                  newSystemRole === "admin"
                    ? "border-[#241d18] bg-[#e7f1ea] shadow-[2px_2px_0_#241d18]"
                    : "border-[#cfc2a8] bg-[#fffdf7] hover:border-[#241d18]"
                )}
              >
                <span className="flex items-center gap-1 text-xs font-extrabold text-[#2e5b45]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Quản trị viên (Admin)
                </span>
                <span className="text-[11px] text-bamboo-600 leading-snug">
                  Quản lý tài khoản &amp; xem được tất cả Project
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-bamboo-600">
              Chọn Avatar Chó cho tài khoản (tùy chọn)
            </label>
            <DogAvatarPicker
              value={newAvatarUrl}
              displayName={newDisplayName || newUsername || "?"}
              onChange={setNewAvatarUrl}
            />
          </div>

          {newSystemRole === "admin" && (
            <div className="border-2 border-[#241d18] bg-[#e7f1ea] p-3 text-xs text-[#233d32] shadow-[2px_2px_0_#241d18]">
              <p className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#2e5b45] shrink-0" />
                Quyền của Admin hệ thống
              </p>
              <p className="mt-1 text-bamboo-700 leading-relaxed">
                Được quản lý tài khoản và <strong>xem</strong> tất cả{" "}
                <strong>{trips.length}</strong> Project. Quyền chỉnh sửa / làm chủ
                trong từng Project vẫn do Chủ Project quyết định (hoặc chọn sẵn bên dưới).
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-semibold text-bamboo-600">
              Tham gia sẵn các Project du lịch (tùy chọn):
            </label>
            {trips.length === 0 ? (
              <p className="text-xs text-bamboo-600">
                Chưa có Project nào. Tài khoản vẫn có thể tự tạo Project mới sau khi đăng nhập.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {trips.map((t) => {
                  const assignedRole = newAssignments[t.id];
                  const checked = Boolean(assignedRole);
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-none border-2 p-3 transition",
                        checked
                          ? "border-[#241d18] bg-bamboo-100/70"
                          : "border-bamboo-200 bg-white"
                      )}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleAssignment(
                              newAssignments,
                              setNewAssignments,
                              t.id
                            )
                          }
                          className="h-5 w-5 accent-bamboo-800"
                        />
                        <span className="flex items-center gap-1.5 truncate text-sm font-bold text-bamboo-950">
                          <TripIcon icon={t.emoji} className="h-4 w-4 shrink-0 text-bamboo-600" />
                          <span className="truncate">{t.name}</span>
                        </span>
                      </label>

                      {checked && (
                        <PixelSelect
                          size="sm"
                          align="right"
                          ariaLabel={`Quyền cho ${t.name}`}
                          className="w-[126px] shrink-0"
                          value={assignedRole}
                          onValueChange={(val) =>
                            setAssignmentRole(
                              newAssignments,
                              setNewAssignments,
                              t.id,
                              val as TripRole
                            )
                          }
                          options={[
                            { value: "editor", label: "Cộng tác" },
                            { value: "viewer", label: "Chỉ xem" },
                            { value: "owner", label: "Chủ Project" },
                          ]}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={creating}>
            {creating ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : newSystemRole === "admin" ? (
              "Tạo tài khoản Admin"
            ) : (
              "Tạo tài khoản"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet / Modal sửa tài khoản & phân quyền Project */}
      <BottomSheet
        open={Boolean(editingUser)}
        onOpenChange={(open) => !open && setEditingUser(null)}
        title={
          editingUser
            ? `Phân quyền: ${editingUser.display_name} (@${editingUser.username})`
            : undefined
        }
      >
        {editingUser && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Tên hiển thị
              </label>
              <input
                type="text"
                required
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-bamboo-600">
                Đặt lại mật khẩu mới (để trống nếu giữ nguyên)
              </label>
              <input
                type="text"
                minLength={6}
                placeholder="Nhập mật khẩu mới nếu muốn reset..."
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-bamboo-600">
                Loại tài khoản hệ thống
              </label>
              {editingUser.id === currentUserId ? (
                <div className="border-2 border-[#241d18] bg-[#e7f1ea] px-3 py-2 text-xs text-[#233d32]">
                  <strong>Quản trị viên (Admin)</strong> — bạn không thể tự hạ quyền tài khoản đang đăng nhập.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditSystemRole("user")}
                    className={cn(
                      "rounded-none border-2 p-2.5 text-left text-xs font-extrabold transition cursor-pointer",
                      editSystemRole === "user"
                        ? "border-[#241d18] bg-[#e7decb] text-bamboo-950 shadow-[2px_2px_0_#241d18]"
                        : "border-[#cfc2a8] bg-[#fffdf7] text-bamboo-600 hover:border-[#241d18]"
                    )}
                  >
                    Thành viên / Cộng tác
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditSystemRole("admin")}
                    className={cn(
                      "flex items-center gap-1.5 rounded-none border-2 p-2.5 text-left text-xs font-extrabold transition cursor-pointer",
                      editSystemRole === "admin"
                        ? "border-[#241d18] bg-[#e7f1ea] text-[#2e5b45] shadow-[2px_2px_0_#241d18]"
                        : "border-[#cfc2a8] bg-[#fffdf7] text-bamboo-600 hover:border-[#241d18]"
                    )}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    Quản trị viên (Admin)
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-bamboo-600">
                Avatar Chó của tài khoản
              </label>
              <DogAvatarPicker
                value={editAvatarUrl}
                displayName={editDisplayName || editingUser.display_name}
                onChange={setEditAvatarUrl}
              />
            </div>

            {editSystemRole === "admin" && (
              <div className="border-2 border-[#241d18] bg-[#e7f1ea] p-3 text-xs text-[#233d32]">
                Admin luôn có thể <strong>xem</strong> mọi Project. Tích chọn bên dưới nếu muốn tài khoản này tham gia trực tiếp (chỉnh sửa / chia tiền / làm chủ) trong Project cụ thể.
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-bamboo-600">
                Vai trò tham gia theo từng Project du lịch:
              </label>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {trips.map((t) => {
                  const assignedRole = editAssignments[t.id];
                  const checked = Boolean(assignedRole);
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-none border-2 p-3 transition",
                        checked
                          ? "border-[#241d18] bg-bamboo-100/70"
                          : "border-bamboo-200 bg-white"
                      )}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleAssignment(
                              editAssignments,
                              setEditAssignments,
                              t.id
                            )
                          }
                          className="h-5 w-5 accent-bamboo-800"
                        />
                        <span className="flex items-center gap-1.5 truncate text-sm font-bold text-bamboo-950">
                          <TripIcon icon={t.emoji} className="h-4 w-4 shrink-0 text-bamboo-600" />
                          <span className="truncate">{t.name}</span>
                        </span>
                      </label>

                      {checked && (
                        <PixelSelect
                          size="sm"
                          align="right"
                          ariaLabel={`Quyền cho ${t.name}`}
                          className="w-[126px] shrink-0"
                          value={assignedRole}
                          onValueChange={(val) =>
                            setAssignmentRole(
                              editAssignments,
                              setEditAssignments,
                              t.id,
                              val as TripRole
                            )
                          }
                          options={[
                            { value: "editor", label: "Cộng tác" },
                            { value: "viewer", label: "Chỉ xem" },
                            { value: "owner", label: "Chủ Project" },
                          ]}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={savingEdit}
            >
              {savingEdit ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                "Lưu phân quyền"
              )}
            </Button>
          </form>
        )}
      </BottomSheet>

      {/* Thông báo thông tin đăng nhập sau khi tạo để gửi bạn bè */}
      <BottomSheet
        open={Boolean(createdCreds)}
        onOpenChange={(open) => !open && setCreatedCreds(null)}
        title="Đã tạo tài khoản thành công!"
        description="Gửi thông tin đăng nhập này cho bạn của bạn (họ có thể tự đổi mật khẩu sau)."
      >
        {createdCreds && (
          <div className="space-y-4">
            <div className="rounded-none border-2 border-[#241d18] bg-white p-4 space-y-2 text-sm shadow-[2px_2px_0_#241d18]">
              <p>
                <span className="text-bamboo-600">Loại tài khoản:</span>{" "}
                <strong className={createdCreds.systemRole === "admin" ? "text-[#2e5b45]" : ""}>
                  {createdCreds.systemRole === "admin"
                    ? "Quản trị viên (Admin)"
                    : "Thành viên / Cộng tác"}
                </strong>
              </p>
              <p>
                <span className="text-bamboo-600">Tên hiển thị:</span>{" "}
                <strong>{createdCreds.displayName}</strong>
              </p>
              <p>
                <span className="text-bamboo-600">Tên đăng nhập:</span>{" "}
                <strong className="font-mono">{createdCreds.username}</strong>
              </p>
              <p>
                <span className="text-bamboo-600">Mật khẩu:</span>{" "}
                <strong className="font-mono">{createdCreds.password}</strong>
              </p>
            </div>
            <Button size="lg" className="w-full" onClick={copyCreds}>
              <Copy className="h-4 w-4" />
              Sao chép gửi cho bạn
            </Button>
          </div>
        )}
      </BottomSheet>

      {/* Bottom Sheet đổi nhanh Avatar Chó cho bất kỳ tài khoản nào */}
      {avatarTargetUser && (
        <DogAvatarPickerSheet
          open={Boolean(avatarTargetUser)}
          onOpenChange={(open) => !open && setAvatarTargetUser(null)}
          currentAvatarUrl={avatarTargetUser.avatar_url ?? null}
          displayName={avatarTargetUser.display_name}
          username={avatarTargetUser.username}
          endpoint={`/api/admin/users/${avatarTargetUser.id}`}
          title={`Chọn Avatar Chó: ${avatarTargetUser.display_name}`}
          onSaved={async () => {
            await refreshData();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteUser)}
        onOpenChange={(open) => !open && setConfirmDeleteUser(null)}
        title="Xác nhận xóa tài khoản?"
        description={
          confirmDeleteUser
            ? `Xóa tài khoản @${confirmDeleteUser.username} (${confirmDeleteUser.display_name})?\nTài khoản sẽ mất quyền truy cập mọi Project và không thể hoàn tác.`
            : ""
        }
        confirmLabel="Xóa tài khoản"
        onConfirm={async () => {
          if (confirmDeleteUser) {
            await executeDeleteUser(confirmDeleteUser);
          }
        }}
      />
    </div>
  );
}
