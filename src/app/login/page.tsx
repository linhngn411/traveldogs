import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/auth/login-form";
import { Map, Receipt, Shield } from "pixelarticons/react";
import { LakesideCampBanner } from "@/components/pixel/lakeside-camp-scene";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/") ? params.next : "/";

  const user = await getCurrentUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-center px-4 py-8 pt-safe pb-safe lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-10">
      {/* Cột trái: Tranh Pixel Art Cắm trại bên hồ + Logo 4 chú chó gốc */}
      <section className="space-y-4 lg:col-span-6">
        <div className="inline-flex items-center gap-3.5 rounded-2xl border-2 border-[#241d18] bg-[#fffdf7]/95 px-4 py-3 shadow-[3px_3px_0_#241d18]">
          <img
            src="/icons/icon-mark.png"
            alt="TravelDogs"
            className="h-14 w-14 rounded-xl border-2 border-[#241d18] bg-[#f4eddb] object-cover"
          />
          <div>
            <p className="font-pixel text-3xl leading-none text-bamboo-950">
              TravelDogs
            </p>
            <p className="text-xs font-medium text-bamboo-600 mt-0.5">
              Nhật ký cắm trại &amp; du lịch nhóm
            </p>
          </div>
        </div>

        <LakesideCampBanner className="rounded-2xl shadow-[4px_4px_0_#241d18]" />

        <div className="rounded-2xl border-2 border-[#241d18] bg-[#fffdf7]/92 p-5 shadow-[3px_3px_0_#241d18] space-y-4">
          <div className="space-y-1.5">
            <h1 className="font-pixel text-3xl leading-[1.05] text-bamboo-950 lg:text-4xl">
              Dựng trại bên hồ, lên lịch trình cùng hội bạn.
            </h1>
            <p className="text-sm leading-relaxed text-bamboo-600">
              Ghim địa điểm Google Maps trực tiếp, sắp lịch đi chơi, lưu hóa đơn
              và chia tiền công bằng theo từng Project riêng biệt.
            </p>
          </div>

          <div className="hidden lg:space-y-2.5 lg:block pt-1">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#241d18] bg-[#e5f0f4] text-[#2f5d73]">
                <Map className="h-4.5 w-4.5" />
              </span>
              <p className="text-sm text-bamboo-600">
                <strong className="font-semibold text-bamboo-950">
                  Google Maps trực tiếp
                </strong>{" "}
                — tìm điểm cắm trại, quán ăn và chỉ đường ngay trong trang.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#241d18] bg-sand-soft text-[#233d32]">
                <Receipt className="h-4.5 w-4.5" />
              </span>
              <p className="text-sm text-bamboo-600">
                <strong className="font-semibold text-bamboo-950">
                  Chi phí &amp; hóa đơn rõ ràng
                </strong>{" "}
                — chụp bill tại chỗ, tự tính số lần chuyển khoản ít nhất.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#241d18] bg-brand-soft text-bamboo-800">
                <Shield className="h-4.5 w-4.5" />
              </span>
              <p className="text-sm text-bamboo-600">
                <strong className="font-semibold text-bamboo-950">
                  Phân quyền từng Project
                </strong>{" "}
                — mỗi tài khoản chỉ vào đúng chuyến đi được cấp phép.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Cột phải: Thẻ đăng nhập kiểu Sổ tay Cắm trại Pixel */}
      <section className="mt-7 lg:col-span-6 lg:mt-0">
        <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] shadow-[4px_4px_0_#241d18]">
          <div className="border-b-2 border-[#162920] bg-[#233d32] px-6 py-4">
            <h2 className="font-pixel text-2xl leading-none text-[#f6f1e3]">
              Vào trại TravelDogs
            </h2>
            <p className="text-xs text-[#b7cfc2] mt-1">
              Đăng nhập bằng tài khoản nội bộ do Admin cấp.
            </p>
          </div>

          <div className="p-6 space-y-5 lg:p-7">
            <LoginForm nextPath={nextPath} />

            {process.env.NODE_ENV !== "production" && (
              <div className="rounded-xl border border-bamboo-200 bg-bamboo-50 px-3.5 py-2.5 text-xs text-bamboo-600">
                <span className="font-semibold text-bamboo-950">
                  Admin local:{" "}
                </span>
                <code className="font-mono font-bold text-bamboo-800">
                  {process.env.ADMIN_USERNAME || "admin"}
                </code>{" "}
                /{" "}
                <code className="font-mono font-bold text-bamboo-800">
                  {process.env.ADMIN_PASSWORD || "admin123"}
                </code>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
