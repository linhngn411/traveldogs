"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import imageCompression from "browser-image-compression";
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  Receipt,
  Scale,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  Attachment,
  Expense,
  SavedPlace,
  TripMember,
} from "@/types/database";
import { CATEGORY_META, cn, formatShortVnd, formatVnd } from "@/lib/utils";
import { computeSettlements } from "@/lib/settlement";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/app-icons";

interface SignedAttachment extends Attachment {
  signed_url: string | null;
}

interface ExpensesTabProps {
  tripId: string;
  budgetVnd: number;
  canEdit: boolean;
  members: TripMember[];
  places: SavedPlace[];
  expenses: Expense[];
  onRefresh: () => Promise<void>;
  onOpenAddExpense: () => void;
}

export function ExpensesTab({
  tripId,
  budgetVnd,
  canEdit,
  members,
  places,
  expenses,
  onRefresh,
  onOpenAddExpense,
}: ExpensesTabProps) {
  const [subTab, setSubTab] = useState<"list" | "split" | "receipts">("list");
  const [placeFilter, setPlaceFilter] = useState<string>("all");
  const [signedAttachments, setSignedAttachments] = useState<SignedAttachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);

  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const memberById = useMemo(() => {
    const map = new Map<string, TripMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const placeById = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  async function fetchSignedAttachments() {
    try {
      setLoadingAttachments(true);
      const res = await fetch(`/api/trips/${tripId}/attachments`);
      if (!res.ok) return;
      const data = await res.json();
      setSignedAttachments(data.attachments ?? []);
    } finally {
      setLoadingAttachments(false);
    }
  }

  useEffect(() => {
    void fetchSignedAttachments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, expenses.length]);

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount_vnd, 0),
    [expenses]
  );

  const budgetPercent =
    budgetVnd > 0 ? Math.min(100, Math.round((totalSpent / budgetVnd) * 100)) : 0;

  const filteredExpenses = useMemo(() => {
    if (placeFilter === "all") return expenses;
    if (placeFilter === "none") return expenses.filter((e) => !e.place_id);
    return expenses.filter((e) => e.place_id === placeFilter);
  }, [expenses, placeFilter]);

  const placesWithExpenses = useMemo(() => {
    const sums = new Map<string, number>();
    for (const e of expenses) {
      if (!e.place_id) continue;
      sums.set(e.place_id, (sums.get(e.place_id) ?? 0) + e.amount_vnd);
    }
    return places
      .filter((p) => sums.has(p.id))
      .map((p) => ({ place: p, total: sums.get(p.id) ?? 0 }))
      .sort((a, b) => b.total - a.total);
  }, [expenses, places]);

  const attachmentsByExpenseId = useMemo(() => {
    const map = new Map<string, SignedAttachment[]>();
    for (const a of signedAttachments) {
      if (!a.expense_id) continue;
      const list = map.get(a.expense_id) ?? [];
      list.push(a);
      map.set(a.expense_id, list);
    }
    return map;
  }, [signedAttachments]);

  const settlement = useMemo(() => {
    return computeSettlements(
      members.map((m) => m.user_id),
      expenses.map((e) => ({
        amount_vnd: e.amount_vnd,
        paid_by: e.paid_by,
        splits: e.splits ?? [],
      }))
    );
  }, [members, expenses]);

  function getName(userId: string) {
    return memberById.get(userId)?.profile?.display_name ?? "Thành viên";
  }

  async function handleToggleSettled(
    expenseId: string,
    userId: string,
    currentVal: boolean
  ) {
    const res = await fetch(`/api/trips/${tripId}/expenses`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expense_id: expenseId,
        user_id: userId,
        is_settled: !currentVal,
      }),
    });
    if (!res.ok) {
      toast.error("Cập nhật trạng thái thanh toán thất bại");
      return;
    }
    toast.success(!currentVal ? "Đã đánh dấu đã trả!" : "Đã bỏ đánh dấu");
    await onRefresh();
  }

  async function handleUploadReceiptForExpense(
    file: File,
    expenseId: string | null,
    kind: "receipt" | "photo" = "receipt"
  ) {
    try {
      setUploadingReceipt(true);
      let fileToUpload: File = file;

      if (file.type.startsWith("image/")) {
        toast.info("Đang nén ảnh hóa đơn để tiết kiệm dung lượng...");
        const compressed = await imageCompression(file, {
          maxSizeMB: 0.35,
          maxWidthOrHeight: 1600,
          useWebWorker: true,
          fileType: "image/webp",
        });
        fileToUpload = new File([compressed], "receipt.webp", {
          type: "image/webp",
        });
      }

      const formData = new FormData();
      formData.append("file", fileToUpload);
      if (expenseId) formData.append("expense_id", expenseId);
      formData.append("kind", kind);

      const res = await fetch(`/api/trips/${tripId}/attachments`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Tải ảnh hóa đơn thất bại");
        return;
      }

      toast.success("Đã lưu hóa đơn bảo mật!");
      await Promise.all([fetchSignedAttachments(), onRefresh()]);
    } catch {
      toast.error("Không thể xử lý ảnh này");
    } finally {
      setUploadingReceipt(false);
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/expenses?expenseId=${encodeURIComponent(expenseId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa khoản chi");
      return;
    }
    toast.success("Đã xóa khoản chi");
    setSelectedExpense(null);
    await Promise.all([fetchSignedAttachments(), onRefresh()]);
  }

  async function handleDeleteAttachment(attachmentId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa tệp");
      return;
    }
    toast.success("Đã xóa ảnh hóa đơn");
    await Promise.all([fetchSignedAttachments(), onRefresh()]);
  }

  const selectedExpenseLive = selectedExpense
    ? expenses.find((e) => e.id === selectedExpense.id) ?? selectedExpense
    : null;

  return (
    <div className="mx-auto max-w-6xl px-3 pt-3 pb-28 space-y-4 lg:px-6 lg:py-6 lg:pb-12">
      {/* Thẻ tổng quan ngân sách kiểu Sổ tay Cắm trại Pixel */}
      <div className="rounded-2xl border-2 border-[#241d18] bg-[#fffdf7] p-5 shadow-[3px_3px_0_#241d18] space-y-5 lg:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-bamboo-500">
              Tổng đã chi cả nhóm
            </p>
            <p className="text-3xl font-bold tracking-[-0.03em] tabular-nums text-bamboo-950 mt-1 lg:text-4xl">
              {formatVnd(totalSpent)}
            </p>
          </div>
          {canEdit && (
            <Button onClick={onOpenAddExpense} className="w-fit">
              <Plus className="h-4 w-4" />
              Ghi chi phí
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs lg:grid-cols-3 lg:gap-3">
          <div className="rounded-xl border border-bamboo-200/80 bg-bamboo-50 px-3.5 py-2.5">
            <span className="text-bamboo-500 block text-[11px]">
              Trung bình / người
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-bamboo-950 text-sm">
              {formatVnd(
                members.length > 0 ? Math.round(totalSpent / members.length) : 0
              )}
            </span>
          </div>
          <div className="rounded-xl border border-bamboo-200/80 bg-bamboo-50 px-3.5 py-2.5">
            <span className="text-bamboo-500 block text-[11px]">
              Ngân sách dự kiến
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-bamboo-950 text-sm">
              {budgetVnd > 0 ? formatVnd(budgetVnd) : "Chưa đặt"}
            </span>
          </div>
          <div className="hidden lg:block rounded-xl border border-bamboo-200/80 bg-bamboo-50 px-3.5 py-2.5">
            <span className="text-bamboo-500 block text-[11px]">
              Hóa đơn &amp; Khoản chi
            </span>
            <span className="mt-0.5 block font-bold tabular-nums text-bamboo-950 text-sm">
              {expenses.length} khoản · {signedAttachments.length} bill
            </span>
          </div>
        </div>

        {budgetVnd > 0 && (
          <div className="space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-bamboo-100">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  totalSpent > budgetVnd ? "bg-[#b44c43]" : "bg-[#4f6f5b]"
                )}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
            <p className="text-xs font-medium text-bamboo-600 tabular-nums">
              {totalSpent > budgetVnd
                ? `Vượt ngân sách ${formatVnd(totalSpent - budgetVnd)}`
                : `Còn lại ${formatVnd(budgetVnd - totalSpent)} (${budgetPercent}%)`}
            </p>
          </div>
        )}
      </div>

      {/* Sub-tabs chuẩn mobile (trên desktop Chia tiền luôn hiển thị ở cột phải) */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-bamboo-100 p-1 lg:inline-grid lg:grid-cols-2 lg:w-auto">
        <button
          type="button"
          onClick={() => setSubTab("list")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition cursor-pointer",
            subTab === "list" || subTab === "split"
              ? "lg:bg-white lg:text-bamboo-950 lg:shadow-xs"
              : "",
            subTab === "list"
              ? "bg-white text-bamboo-950 shadow-xs"
              : "text-bamboo-700"
          )}
        >
          <Receipt className="h-3.5 w-3.5" />
          Chi tiêu ({expenses.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("split")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition cursor-pointer lg:hidden",
            subTab === "split"
              ? "bg-white text-bamboo-950 shadow-xs"
              : "text-bamboo-700"
          )}
        >
          <Scale className="h-3.5 w-3.5" />
          Chia tiền
        </button>
        <button
          type="button"
          onClick={() => setSubTab("receipts")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition cursor-pointer",
            subTab === "receipts"
              ? "bg-white text-bamboo-950 shadow-xs"
              : "text-bamboo-700"
          )}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          Hóa đơn ({signedAttachments.length})
        </button>
      </div>

      {/* Desktop 2 cột: Trái = Chi tiêu / Kho hóa đơn; Phải = Chia tiền nhóm luôn hiển thị */}
      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="lg:col-span-7">
      {/* TAB 1: DANH SÁCH CHI TIÊU & CHI PHÍ THEO ĐỊA ĐIỂM */}
      {(subTab === "list" || subTab === "split") && (
        <div className={cn("space-y-3", subTab === "split" && "hidden lg:block")}>
          {/* Lọc nhanh theo địa điểm đã ghi chi phí */}
          {placesWithExpenses.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setPlaceFilter("all")}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer",
                  placeFilter === "all"
                    ? "bg-bamboo-800 text-white"
                    : "bg-white border border-bamboo-200 text-bamboo-600 hover:text-bamboo-950"
                )}
              >
                Tất cả địa điểm
              </button>
              {placesWithExpenses.map(({ place, total }) => (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => setPlaceFilter(place.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer",
                    placeFilter === place.id
                      ? "bg-bamboo-800 text-white"
                      : "bg-white border border-bamboo-200 text-bamboo-600 hover:text-bamboo-950"
                  )}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {place.name} ({formatShortVnd(total)})
                  </span>
                </button>
              ))}
            </div>
          )}

          {filteredExpenses.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-bamboo-300 bg-[#fffdf7] p-8 text-center space-y-3 shadow-[3px_3px_0_#cfc2a8]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border-2 border-bamboo-200 bg-bamboo-100 text-bamboo-600">
                <Wallet className="h-6 w-6" />
              </div>
              <p className="font-pixel text-2xl text-bamboo-950">
                Chưa có khoản chi nào
              </p>
              <p className="text-xs text-bamboo-600">
                Ghi lại hóa đơn ăn uống, vé xe, khách sạn kèm ảnh chụp bill để cuối
                chuyến chia tiền siêu nhanh!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredExpenses.map((exp) => {
                const meta = CATEGORY_META[exp.category] ?? CATEGORY_META.other;
                const place = exp.place_id ? placeById.get(exp.place_id) : undefined;
                const receipts = attachmentsByExpenseId.get(exp.id) ?? [];
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => setSelectedExpense(exp)}
                    className="flex w-full items-start gap-3.5 rounded-2xl border border-bamboo-200/80 bg-white p-4 text-left shadow-[var(--shadow-soft)] hover:border-bamboo-300 active:scale-[0.99] transition cursor-pointer"
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                        meta.badgeClass
                      )}
                    >
                      <CategoryIcon category={exp.category} className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-bold text-bamboo-950">
                          {exp.title}
                        </p>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-bamboo-950">
                          {formatVnd(exp.amount_vnd)}
                        </span>
                      </div>
                      <p className="text-xs text-bamboo-600">
                        <strong className="font-semibold text-bamboo-950">
                          {getName(exp.paid_by)}
                        </strong>{" "}
                        đã trả · chia {exp.splits?.length ?? 1} người
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {place && (
                          <Badge className="bg-bamboo-100 text-bamboo-600 border-bamboo-200">
                            <MapPin className="h-3 w-3" />
                            {place.name}
                          </Badge>
                        )}
                        {receipts.length > 0 && (
                          <Badge className="bg-brand-soft text-[#5c4033] border-[#e2d4c8]">
                            <Receipt className="h-3 w-3" />
                            {receipts.length} bill
                          </Badge>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KHO HÓA ĐƠN & HÌNH ẢNH BẢO MẬT */}
      {subTab === "receipts" && (
        <div className="space-y-3">
          {canEdit && (
            <label className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-bamboo-300 bg-bamboo-100/60 px-4 text-sm font-semibold text-bamboo-950 hover:bg-bamboo-100 active:scale-[0.99] transition cursor-pointer">
              {uploadingReceipt ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
              <span>
                {uploadingReceipt
                  ? "Đang nén & tải lên..."
                  : "Chụp / Tải thêm hóa đơn hoặc ảnh chuyến đi"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                disabled={uploadingReceipt}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadReceiptForExpense(f, null, "receipt");
                  e.target.value = "";
                }}
              />
            </label>
          )}

          {loadingAttachments && signedAttachments.length === 0 ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-bamboo-600" />
            </div>
          ) : signedAttachments.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-bamboo-300 bg-white p-8 text-center text-xs text-bamboo-600">
              Chưa có hóa đơn hay hình ảnh nào. Mọi tệp đều lưu trong kho riêng tư
              (Private Bucket), chỉ thành viên chuyến đi mới xem được.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {signedAttachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative overflow-hidden rounded-2xl border border-bamboo-200 bg-white shadow-xs"
                >
                  {att.signed_url && att.mime_type?.startsWith("image/") ? (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(att.signed_url)}
                      className="block aspect-square w-full overflow-hidden cursor-pointer"
                    >
                      <img
                        src={att.signed_url}
                        alt={att.caption ?? "Hóa đơn"}
                        className="h-full w-full object-cover group-hover:scale-105 transition"
                      />
                    </button>
                  ) : (
                    <a
                      href={att.signed_url ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex aspect-square w-full flex-col items-center justify-center gap-2 bg-bamboo-50 text-xs font-semibold text-bamboo-600"
                    >
                      <Receipt className="h-8 w-8 text-bamboo-600" />
                      <span>Mở PDF / Tệp</span>
                    </a>
                  )}
                  <div className="flex items-center justify-between gap-1 px-2.5 py-2">
                    <span className="truncate text-[11px] font-semibold text-bamboo-600">
                      {att.caption ||
                        (att.kind === "receipt" ? "Hóa đơn" : "Hình ảnh")}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(att.id)}
                        aria-label="Xóa ảnh"
                        className="rounded-lg p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
        </div>

        {/* Cột phải trên Desktop (luôn hiện); trên Mobile hiện khi chọn tab Chia tiền */}
        <div className={cn("lg:col-span-5 lg:block", subTab !== "split" && "hidden")}>
          <div className="space-y-4">
            <div className="rounded-[24px] border border-bamboo-200/80 bg-white p-4 space-y-3 shadow-xs">
              <h3 className="text-sm font-extrabold text-bamboo-950">
                Gợi ý chuyển khoản tối giản
              </h3>
              {settlement.transfers.length === 0 ? (
                <p className="flex items-center gap-2 rounded-2xl border border-[#d3e2d7] bg-sand-soft p-3.5 text-xs font-semibold text-[#3a5544]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4f6f5b]" />
                  <span>Cả nhóm đã sòng phẳng, không còn khoản nợ nào!</span>
                </p>
              ) : (
                <div className="space-y-2">
                  {settlement.transfers.map((t, idx) => (
                    <div
                      key={`${t.fromUserId}-${t.toUserId}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-bamboo-50 border border-bamboo-200/70 px-3.5 py-3"
                    >
                      <div className="flex items-center gap-2 min-w-0 text-xs font-extrabold text-bamboo-950">
                        <span className="truncate">{getName(t.fromUserId)}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-bamboo-600" />
                        <span className="truncate text-emerald-800">
                          {getName(t.toUserId)}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-xl bg-bamboo-950 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                        {formatVnd(t.amountVnd)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-[24px] border border-bamboo-200/80 bg-white p-4 space-y-2.5 shadow-xs">
              <h3 className="text-sm font-extrabold text-bamboo-950">
                Số dư ròng từng thành viên
              </h3>
              {settlement.balances.map((b) => (
                <div
                  key={b.userId}
                  className="flex items-center justify-between rounded-2xl bg-bamboo-50/70 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-extrabold text-bamboo-950">
                      {getName(b.userId)}
                    </p>
                    <p className="text-[11px] text-bamboo-600">
                      Ứng {formatShortVnd(b.paidVnd)} · Phần của mình{" "}
                      {formatShortVnd(b.owedVnd)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "text-sm font-bold tabular-nums",
                      b.netVnd > 0
                        ? "text-[#3a5544]"
                        : b.netVnd < 0
                          ? "text-[#b44c43]"
                          : "text-bamboo-600"
                    )}
                  >
                    {b.netVnd > 0 ? "+" : ""}
                    {formatVnd(b.netVnd)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sheet chi tiết 1 khoản chi */}
      <BottomSheet
        open={Boolean(selectedExpenseLive)}
        onOpenChange={(open) => !open && setSelectedExpense(null)}
        title={selectedExpenseLive?.title}
        description={
          selectedExpenseLive
            ? `${getName(selectedExpenseLive.paid_by)} đã trả ${formatVnd(selectedExpenseLive.amount_vnd)}`
            : undefined
        }
      >
        {selectedExpenseLive && (
          <div className="space-y-4">
            {selectedExpenseLive.note && (
              <p className="rounded-2xl bg-bamboo-100/70 p-3 text-sm text-bamboo-950">
                {selectedExpenseLive.note}
              </p>
            )}

            {/* Chi tiết chia tiền & đánh dấu đã trả */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-bamboo-600">
                Chi tiết chia tiền (bấm để đánh dấu đã trả)
              </p>
              {(selectedExpenseLive.splits ?? []).map((s) => (
                <div
                  key={s.user_id}
                  className="flex items-center justify-between rounded-2xl border border-bamboo-200 bg-white px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-extrabold text-bamboo-950">
                      {getName(s.user_id)}
                    </p>
                    <p className="text-xs text-bamboo-600">
                      {formatVnd(s.share_vnd)}
                    </p>
                  </div>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleSettled(
                          selectedExpenseLive.id,
                          s.user_id,
                          s.is_settled
                        )
                      }
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold transition cursor-pointer",
                        s.is_settled
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      )}
                    >
                      {s.is_settled && <Check className="h-3.5 w-3.5" />}
                      {s.is_settled ? "Đã tất toán" : "Chưa trả"}
                    </button>
                  ) : (
                    <Badge
                      className={
                        s.is_settled
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-900 border-amber-200"
                      }
                    >
                      {s.is_settled ? "Đã tất toán" : "Chưa trả"}
                    </Badge>
                  )}
                </div>
              ))}
            </div>

            {/* Bằng chứng hóa đơn của khoản chi này */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-bamboo-600">
                Bằng chứng hóa đơn / giao dịch
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(attachmentsByExpenseId.get(selectedExpenseLive.id) ?? []).map(
                  (att) =>
                    att.signed_url && (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setLightboxUrl(att.signed_url)}
                        className="overflow-hidden rounded-2xl border border-bamboo-200 aspect-square cursor-pointer"
                      >
                        <img
                          src={att.signed_url}
                          alt="Hóa đơn"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )
                )}
              </div>

              {canEdit && (
                <label className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-bamboo-300 bg-bamboo-100/60 text-xs font-semibold text-bamboo-950 hover:bg-bamboo-100 cursor-pointer">
                  {uploadingReceipt ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  <span>Chụp / Thêm ảnh bill cho khoản chi này</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    capture="environment"
                    className="hidden"
                    disabled={uploadingReceipt}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        void handleUploadReceiptForExpense(
                          f,
                          selectedExpenseLive.id,
                          "receipt"
                        );
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            {canEdit && (
              <Button
                variant="ghost"
                className="w-full text-red-600 hover:bg-red-50"
                onClick={() => handleDeleteExpense(selectedExpenseLive.id)}
              >
                <Trash2 className="h-4 w-4" />
                Xóa khoản chi này
              </Button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Lightbox xem ảnh hóa đơn toàn màn hình */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Đóng ảnh"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Xem hóa đơn"
            className="max-h-[88dvh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
