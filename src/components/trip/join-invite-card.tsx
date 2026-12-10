"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startNavigationLoading } from "@/components/ui/pixel-navigation-loader";
import { Loader2, PartyPopper, UserPlus } from "lucide-react";

export function JoinInviteCard({
  token,
  isLoggedIn,
  currentUsername,
}: {
  token: string;
  isLoggedIn: boolean;
  currentUsername?: string;
}) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  async function handleJoinLoggedIn() {
    try {
      setJoining(true);
      const res = await fetch("/api/invites/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể tham gia Project");
        setJoining(false);
        return;
      }

      toast.success(
        data.already_member
          ? `Bạn đã có quyền trong "${data.trip_name}" rồi!`
          : `Đã tham gia Project "${data.trip_name}"!`
      );
      startNavigationLoading("Đang mở chuyến đi...");
      router.replace(`/trips/${data.trip_id}`);
      router.refresh();
    } catch {
      toast.error("Có lỗi kết nối, vui lòng thử lại");
      setJoining(false);
    }
  }

  async function handleRegisterViaInvite(e: React.FormEvent) {
    e.preventDefault();
    try {
      setJoining(true);
      const res = await fetch("/api/invites/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          username: username.trim().toLowerCase(),
          display_name: displayName.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Đăng ký tham gia thất bại");
        setJoining(false);
        return;
      }

      toast.success(`Chào mừng bạn tham gia "${data.trip_name}"!`);
      startNavigationLoading("Đang mở chuyến đi...");
      router.replace(`/trips/${data.trip_id}`);
      router.refresh();
    } catch {
      toast.error("Có lỗi kết nối, vui lòng thử lại");
      setJoining(false);
    }
  }

  if (isLoggedIn) {
    return (
      <div className="space-y-4">
        <p className="rounded-xl bg-bamboo-100/70 px-3 py-2 text-xs text-bamboo-600">
          Đang đăng nhập: <strong className="font-mono">@{currentUsername}</strong>
        </p>
        <Button
          size="lg"
          className="w-full"
          onClick={handleJoinLoggedIn}
          disabled={joining}
        >
          {joining ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <PartyPopper className="h-5 w-5" />
          )}
          <span>{joining ? "Đang tham gia..." : "Xác nhận tham gia Project"}</span>
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => {
            startNavigationLoading("Đang về trại chính...");
            router.push("/");
          }}
          disabled={joining}
        >
          Về trang chủ
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left">
      <form onSubmit={handleRegisterViaInvite} className="space-y-3">
        <div>
          <label className="text-xs font-semibold text-bamboo-600">
            Tên hiển thị *
          </label>
          <input
            type="text"
            required
            placeholder="VD: Thảo Vy"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-bamboo-50/40 px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-bamboo-600">
            Tên đăng nhập (không dấu) *
          </label>
          <input
            type="text"
            required
            autoCapitalize="none"
            placeholder="VD: thaovy"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-bamboo-50/40 px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-bamboo-600">
            Mật khẩu (tối thiểu 6 ký tự) *
          </label>
          <input
            type="password"
            required
            minLength={6}
            placeholder="Tạo mật khẩu..."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-bamboo-200 bg-bamboo-50/40 px-3.5 py-2.5 text-sm outline-none focus:border-bamboo-600"
          />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={joining}>
          {joining ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <UserPlus className="h-5 w-5" />
          )}
          <span>Tạo tài khoản & Vào Project</span>
        </Button>
      </form>

      <div className="border-t border-bamboo-100 pt-3 text-center">
        <Link
          href={`/login?next=/invite/${token}`}
          className="text-xs font-extrabold text-bamboo-700 hover:underline"
        >
          Đã có tài khoản do Admin cấp? Đăng nhập tại đây
        </Link>
      </div>
    </div>
  );
}
