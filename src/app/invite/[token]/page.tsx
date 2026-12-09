import { getCurrentUser } from "@/lib/auth";
import { JoinInviteCard } from "@/components/trip/join-invite-card";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getCurrentUser();

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col items-center justify-center px-5 py-10">
      <div className="w-full rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] p-6 shadow-[4px_4px_0_#241d18] space-y-5 text-center">
        <img
          src="/icons/icon-192.png?v=2"
          alt="TravelDogs"
          className="mx-auto h-24 w-24 rounded-2xl border-2 border-[#241d18] bg-[#f4eddb] object-cover shadow-[2px_2px_0_#241d18]"
        />

        <div className="space-y-1.5">
          <h1 className="font-pixel text-3xl leading-none text-bamboo-950">
            Lời mời tham gia Project
          </h1>
          <p className="text-xs text-bamboo-600 leading-relaxed">
            Tài khoản của bạn sẽ chỉ được cấp quyền truy cập đúng Project du
            lịch trong lời mời này.
          </p>
        </div>

        <JoinInviteCard
          token={token}
          isLoggedIn={Boolean(user)}
          currentUsername={user?.username}
        />
      </div>
    </main>
  );
}
