import type { Metadata, Viewport } from "next";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { PixelCampBackdrop } from "@/components/pixel/lakeside-camp-scene";
import { MinecraftToaster } from "@/components/ui/minecraft-toaster";
import { PixelNavigationLoader } from "@/components/ui/pixel-navigation-loader";
import "./globals.css";

export const metadata: Metadata = {
  title: "TravelDogs — Chó đi du lịch",
  description:
    "Lên lịch trình cộng tác, lưu địa điểm bản đồ, quản lý chi phí & hóa đơn du lịch chuẩn mobile & desktop.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TravelDogs",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#233d32",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="font-sans antialiased bg-bamboo-50 text-bamboo-950 min-h-[100dvh] relative">
        <PixelCampBackdrop />
        <PixelNavigationLoader />
        <div className="relative z-10 min-h-[100dvh]">{children}</div>
        <PwaProvider />
        <MinecraftToaster />
      </body>
    </html>
  );
}
