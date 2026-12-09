"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, MapPin, RefreshCw, WifiOff } from "lucide-react";
import type { ItineraryItem, SavedPlace, Trip, TripDay } from "@/types/database";
import { Button } from "@/components/ui/button";
import { CategoryIcon, TripIcon } from "@/components/ui/app-icons";

interface CachedTripSnapshot {
  cachedAt: number;
  trip: Trip;
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
}

export default function OfflinePage() {
  const [snapshots, setSnapshots] = useState<CachedTripSnapshot[]>([]);

  useEffect(() => {
    try {
      const list: CachedTripSnapshot[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith("traveldogs:trip-cache:")) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as CachedTripSnapshot;
        if (parsed?.trip?.id) list.push(parsed);
      }
      list.sort((a, b) => (b.cachedAt ?? 0) - (a.cachedAt ?? 0));
      setSnapshots(list);
    } catch {
      // ignore storage errors
    }
  }, []);

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-4 py-8 pt-safe pb-safe space-y-5">
      <div className="rounded-[28px] border border-bamboo-200/80 bg-white p-6 shadow-md space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-amber-100 text-amber-800">
          <WifiOff className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-bold text-bamboo-950">
            Đang ngoại tuyến
          </h1>
          <p className="text-xs text-bamboo-700 leading-relaxed">
            Không có kết nối mạng. Bạn vẫn xem được lịch trình đã mở gần đây bên
            dưới, hoặc bấm thử lại khi có sóng 4G/Wi-Fi.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="h-4 w-4" />
            Kết nối lại
          </Button>
          <Link
            href="/"
            className="flex min-h-[44px] items-center justify-center rounded-2xl border border-bamboo-200 bg-white px-4 text-sm font-semibold text-bamboo-950 hover:bg-bamboo-100"
          >
            Trang chủ
          </Link>
        </div>
      </div>

      {snapshots.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-bamboo-600 px-1">
            Lịch trình đã lưu ngoại tuyến ({snapshots.length})
          </h2>

          {snapshots.map((snap) => {
            const placeMap = new Map(snap.places.map((p) => [p.id, p]));
            return (
              <div
                key={snap.trip.id}
                className="rounded-[24px] border border-bamboo-200 bg-white p-4 space-y-3 shadow-xs"
              >
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-bamboo-950">
                    <TripIcon icon={snap.trip.emoji} className="h-4.5 w-4.5 text-bamboo-800 shrink-0" />
                    <span>{snap.trip.name}</span>
                  </h3>
                  <p className="text-[11px] text-bamboo-600">
                    Lưu lúc{" "}
                    {new Date(snap.cachedAt).toLocaleString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      day: "2-digit",
                      month: "2-digit",
                    })}
                  </p>
                </div>

                <div className="space-y-3">
                  {snap.days.map((day) => {
                    const dayItems = snap.items
                      .filter((it) => it.day_id === day.id)
                      .sort((a, b) => a.sort_order - b.sort_order);
                    if (dayItems.length === 0) return null;
                    return (
                      <div key={day.id} className="space-y-1.5">
                        <p className="text-xs font-bold text-bamboo-800">
                          {day.label}
                        </p>
                        <div className="space-y-1.5">
                          {dayItems.map((it) => {
                            const place = it.place_id
                              ? placeMap.get(it.place_id)
                              : undefined;
                            return (
                              <div
                                key={it.id}
                                className="rounded-xl bg-bamboo-50 px-3 py-2 text-xs space-y-0.5"
                              >
                                <div className="flex items-center gap-1.5 font-extrabold text-bamboo-950">
                                  {it.start_time && (
                                    <span className="inline-flex items-center gap-0.5 text-bamboo-700">
                                      <Clock className="h-3 w-3" />
                                      {it.start_time}
                                    </span>
                                  )}
                                  <CategoryIcon category={it.type} className="h-3.5 w-3.5 text-bamboo-600 shrink-0" />
                                  <span>{it.title}</span>
                                </div>
                                {place && (
                                  <p className="flex items-center gap-1 text-[11px] text-bamboo-600">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{place.name}</span>
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
