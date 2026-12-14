"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import type { UploadJobInput } from "@/components/trip/upload-queue";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Image as ImageIcon,
  Loader2,
  MapPin,
  PiggyBank,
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
  ExpensePaymentSource,
  FundContribution,
  ItineraryItem,
  SavedPlace,
  TripDay,
  TripMember,
} from "@/types/database";
import {
  CATEGORY_META,
  cn,
  formatNumberWithCommas,
  formatShortVnd,
  formatTime24,
  formatVnd,
} from "@/lib/utils";
import { computeFundSummary } from "@/lib/settlement";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PixelSelect } from "@/components/ui/pixel-select";
import { PixelDateInput } from "@/components/ui/pixel-date-input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VndInput } from "@/components/ui/vnd-input";
import { CategoryIcon } from "@/components/ui/app-icons";
import { UserDogAvatar } from "@/components/pixel/dog-avatars";
import { showAchievementToast } from "@/components/ui/minecraft-toaster";
import { ReceiptFilePicker } from "@/components/trip/receipt-file-picker";
import { PixelMediaImage } from "@/components/trip/pixel-media-image";
import { MediaDownloadButton } from "@/components/trip/media-download-button";

interface SignedAttachment extends Attachment {
  signed_url: string | null;
  download_url?: string | null;
}

interface ExpensesTabProps {
  tripId: string;
  budgetVnd: number;
  canEdit: boolean;
  members: TripMember[];
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  expenses: Expense[];
  fundContributions: FundContribution[];
  attachmentsCount?: number;
  pendingReceipts?: Attachment[];
  onRefresh: () => Promise<void>;
  onOpenAddExpense: () => void;
  onEnqueueUpload?: (jobs: UploadJobInput[]) => void;
  onRetryUpload?: (id: string) => void;
  onCancelUpload?: (id: string) => void;
}

const FUND_QUICK_AMOUNTS = [500_000, 1_000_000, 1_500_000, 2_000_000];

function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatContributionDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const datePart = raw.slice(0, 10);
  const d = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatExpenseDateTime(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

export function ExpensesTab({
  tripId,
  budgetVnd,
  canEdit,
  members,
  days,
  items,
  places,
  expenses,
  fundContributions,
  attachmentsCount = 0,
  pendingReceipts = [],
  onRefresh,
  onOpenAddExpense,
  onEnqueueUpload,
  onRetryUpload,
  onCancelUpload,
}: ExpensesTabProps) {
  const [subTab, setSubTab] = useState<"list" | "fund" | "receipts">("list");
  const [signedAttachments, setSignedAttachments] = useState<SignedAttachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);

  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [updatingSource, setUpdatingSource] = useState(false);
  const [lightboxReceipt, setLightboxReceipt] = useState<{
    id: string;
    url: string;
    downloadUrl?: string | null;
    mimeType?: string | null;
    fileSize?: number | null;
    caption: string;
    canDelete?: boolean;
  } | null>(null);
  const [deletingReceiptId, setDeletingReceiptId] = useState<string | null>(
    null
  );
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Modal Góp Quỹ Chung (từng người + ngày tháng góp)
  const [openAddFund, setOpenAddFund] = useState(false);
  const [fundAmount, setFundAmount] = useState(1_000_000);
  const [fundUserId, setFundUserId] = useState(members[0]?.user_id ?? "");
  const [fundDate, setFundDate] = useState(getTodayIsoDate);
  const [fundNote, setFundNote] = useState("");
  const [submittingFund, setSubmittingFund] = useState(false);

  const memberById = useMemo(() => {
    const map = new Map<string, TripMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const placeById = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  const dayById = useMemo(
    () => new Map(days.map((d) => [d.id, d])),
    [days]
  );

  const itemById = useMemo(
    () => new Map(items.map((it) => [it.id, it])),
    [items]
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

  const prevPendingCountRef = useRef(pendingReceipts.length);

  useEffect(() => {
    void fetchSignedAttachments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, expenses.length, attachmentsCount]);

  useEffect(() => {
    const prev = prevPendingCountRef.current;
    prevPendingCountRef.current = pendingReceipts.length;
    if (pendingReceipts.length < prev) {
      void fetchSignedAttachments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingReceipts.length]);

  const receiptAttachments = useMemo<SignedAttachment[]>(() => {
    const pendingMapped: SignedAttachment[] = pendingReceipts.map((att) => ({
      ...att,
      signed_url: att.local_preview_url ?? null,
    }));
    const saved = signedAttachments.filter((a) => a.kind === "receipt");
    return [...pendingMapped, ...saved];
  }, [pendingReceipts, signedAttachments]);

  const fundSummary = useMemo(
    () =>
      computeFundSummary(
        members.map((m) => m.user_id),
        fundContributions,
        expenses.map((e) => ({
          amount_vnd: e.amount_vnd,
          payment_source: e.payment_source,
          paid_by: e.paid_by,
          splits: e.splits ?? [],
        }))
      ),
    [members, fundContributions, expenses]
  );

  const fundUsedPercent =
    fundSummary.totalContributedVnd > 0
      ? Math.round(
          (fundSummary.totalFundSpentVnd / fundSummary.totalContributedVnd) * 100
        )
      : budgetVnd > 0
        ? Math.round((fundSummary.totalSpentVnd / budgetVnd) * 100)
        : 0;

  const attachmentsByExpenseId = useMemo(() => {
    const map = new Map<string, SignedAttachment[]>();
    for (const att of pendingReceipts) {
      if (!att.expense_id) continue;
      const arr = map.get(att.expense_id) ?? [];
      arr.push({
        ...att,
        signed_url: att.local_preview_url ?? null,
      });
      map.set(att.expense_id, arr);
    }
    for (const att of signedAttachments) {
      if (!att.expense_id) continue;
      const arr = map.get(att.expense_id) ?? [];
      arr.push(att);
      map.set(att.expense_id, arr);
    }
    return map;
  }, [pendingReceipts, signedAttachments]);

  function getName(userId: string) {
    return memberById.get(userId)?.profile?.display_name ?? "Thành viên";
  }

  function openFundModal() {
    setFundAmount(1_000_000);
    setFundUserId(members[0]?.user_id ?? "");
    setFundDate(getTodayIsoDate());
    setFundNote("");
    setOpenAddFund(true);
  }

  async function handleSubmitFund(e: React.FormEvent) {
    e.preventDefault();
    if (!fundAmount || fundAmount <= 0) {
      toast.error("Nhập số tiền góp quỹ hợp lệ nhé!");
      return;
    }

    if (!fundUserId) {
      toast.error("Chọn thành viên góp quỹ!");
      return;
    }

    try {
      setSubmittingFund(true);
      const res = await fetch(`/api/trips/${tripId}/fund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contributions: [
            {
              user_id: fundUserId,
              amount_vnd: fundAmount,
              contributed_at: fundDate || getTodayIsoDate(),
              note: fundNote.trim() || null,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Không thể lưu lượt góp quỹ");
        return;
      }

      const memberProfile = memberById.get(fundUserId)?.profile;
      showAchievementToast({
        heading: "Đã nạp Quỹ chung!",
        title: `${getName(fundUserId)} góp +${formatVnd(fundAmount)}`,
        subtitle: `Ngày ${formatContributionDate(fundDate || getTodayIsoDate())}`,
        thumbnailSrc: memberProfile?.avatar_url ?? undefined,
        variant: "goal",
      });
      setOpenAddFund(false);
      await onRefresh();
    } finally {
      setSubmittingFund(false);
    }
  }

  async function handleDeleteContribution(contributionId: string) {
    const res = await fetch(
      `/api/trips/${tripId}/fund?contributionId=${encodeURIComponent(contributionId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Không thể xóa lượt góp quỹ");
      return;
    }
    toast.success("Đã xóa lượt góp quỹ");
    await onRefresh();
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

  async function handleChangePaymentSource(
    expenseId: string,
    paymentSource: ExpensePaymentSource,
    paidBy?: string
  ) {
    try {
      setUpdatingSource(true);
      const res = await fetch(`/api/trips/${tripId}/expenses`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expense_id: expenseId,
          payment_source: paymentSource,
          paid_by: paidBy,
        }),
      });
      if (!res.ok) {
        toast.error("Không thể đổi nguồn tiền");
        return;
      }
      toast.success(
        paymentSource === "fund"
          ? "Đã chuyển sang rút từ Quỹ chung"
          : "Đã chuyển sang Tiền túi cá nhân ứng"
      );
      await onRefresh();
    } finally {
      setUpdatingSource(false);
    }
  }

  async function handleUploadReceiptsForExpense(
    files: File[],
    expenseId: string | null,
    kind: "receipt" | "photo" = "receipt"
  ) {
    if (files.length === 0) return;

    // Ưu tiên đẩy vào hàng đợi tải nền (không nén ảnh, lưu bản gốc lên Google Drive)
    if (onEnqueueUpload) {
      const targetExpense = expenseId
        ? expenses.find((e) => e.id === expenseId)
        : null;
      onEnqueueUpload(
        files.map((file) => ({
          file,
          kind,
          expenseId,
          caption: targetExpense?.title ?? null,
          targetLabel: targetExpense ? `Hóa đơn: ${targetExpense.title}` : "Kho hóa đơn",
        }))
      );
      toast.info(
        files.length > 1
          ? `Đang tải ${files.length} ảnh hóa đơn lên...`
          : "Đang tải ảnh hóa đơn lên..."
      );
      return;
    }

    try {
      setUploadingReceipt(true);
      let uploadedCount = 0;
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        if (expenseId) formData.append("expense_id", expenseId);
        formData.append("kind", kind);

        const res = await fetch(`/api/trips/${tripId}/attachments`, {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Tải ảnh hóa đơn thất bại");
          continue;
        }
        uploadedCount += 1;
      }

      if (uploadedCount > 0) {
        toast.success(
          uploadedCount > 1
            ? `Đã lưu ${uploadedCount} hóa đơn gốc!`
            : "Đã lưu hóa đơn gốc!"
        );
        await Promise.all([fetchSignedAttachments(), onRefresh()]);
      }
    } catch {
      toast.error("Không thể xử lý tệp này");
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

  const activePendingReceipts = useMemo(
    () =>
      pendingReceipts.filter(
        (p) => Boolean(p.upload_status && p.upload_status !== "error")
      ),
    [pendingReceipts]
  );

  const selectedExpensePending = useMemo(
    () =>
      selectedExpenseLive
        ? activePendingReceipts.filter(
            (p) => p.expense_id === selectedExpenseLive.id
          )
        : [],
    [activePendingReceipts, selectedExpenseLive]
  );

  const isUploadingAnyReceipt =
    uploadingReceipt || activePendingReceipts.length > 0;
  const isUploadingSelectedExpense =
    uploadingReceipt || selectedExpensePending.length > 0;

  function formatUploadLabel(pendingList: Attachment[]): string {
    const first = pendingList[0];
    if (!first) return "Đang tải lên...";
    if (first.upload_status === "finalizing") return "Đang lưu hóa đơn...";
    if (first.upload_status === "queued") return "Đang chuẩn bị...";
    return `Đang tải ${first.upload_progress ?? 0}%...`;
  }

  const hasFundPool = fundSummary.totalContributedVnd > 0;
  const isFundDeficit = fundSummary.fundRemainingVnd < 0;

  return (
    <div className="mx-auto max-w-6xl px-3 pt-3 pb-28 space-y-4 lg:px-6 lg:py-6 lg:pb-12">
      {/* Thẻ tổng quan Quỹ Chung Nhóm kiểu Kho Quỹ Game Pixel 16-bit */}
      <div className="pixel-panel p-5 space-y-5 lg:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-pixel text-base uppercase tracking-wider text-[#2f5d73]">
              {hasFundPool
                ? "★ Số dư Quỹ chung hiện còn"
                : "★ Kho Quỹ chung nhóm"}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <p
                className={cn(
                  "font-pixel text-4xl leading-none tabular-nums lg:text-5xl",
                  !hasFundPool
                    ? "text-bamboo-950"
                    : isFundDeficit
                      ? "text-[#b44c43]"
                      : "text-[#2e5b45]"
                )}
              >
                {hasFundPool
                  ? `${fundSummary.fundRemainingVnd > 0 ? "+" : ""}${formatVnd(fundSummary.fundRemainingVnd)}`
                  : formatVnd(fundSummary.totalSpentVnd)}
              </p>
              {hasFundPool && isFundDeficit && (
                <Badge className="bg-[#fdf1f0] text-[#b44c43] border-[#b44c43]">
                  Âm quỹ · Cần góp thêm!
                </Badge>
              )}
              {!hasFundPool && (
                <span className="text-xs font-semibold text-bamboo-600">
                  (Chưa thu quỹ · Bấm &ldquo;Góp quỹ&rdquo; để bắt đầu)
                </span>
              )}
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                onClick={openFundModal}
                className="w-fit"
              >
                <PiggyBank className="h-4 w-4" />
                Góp quỹ
              </Button>
              <Button
                variant="campfire"
                onClick={onOpenAddExpense}
                className="w-fit"
              >
                <Plus className="h-4 w-4" />
                Ghi chi phí
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs lg:grid-cols-4 lg:gap-3">
          <div className="pixel-slot px-3.5 py-2.5">
            <span className="text-bamboo-600 block text-[11px] font-bold">
              Tổng đã góp quỹ
            </span>
            <span className="mt-0.5 block font-pixel text-2xl leading-none tabular-nums text-[#2e5b45]">
              {formatVnd(fundSummary.totalContributedVnd)}
            </span>
          </div>
          <div className="pixel-slot px-3.5 py-2.5">
            <span className="text-bamboo-600 block text-[11px] font-bold">
              Đã chi từ quỹ
            </span>
            <span className="mt-0.5 block font-pixel text-2xl leading-none tabular-nums text-bamboo-950">
              {formatVnd(fundSummary.totalFundSpentVnd)}
            </span>
          </div>
          <div className="pixel-slot px-3.5 py-2.5">
            <span className="text-bamboo-600 block text-[11px] font-bold">
              Tổng chi thực tế
            </span>
            <span className="mt-0.5 block font-pixel text-2xl leading-none tabular-nums text-bamboo-950">
              {formatVnd(fundSummary.totalSpentVnd)}
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold text-bamboo-600 tabular-nums">
              TB{" "}
              {formatShortVnd(
                members.length > 0
                  ? Math.round(fundSummary.totalSpentVnd / members.length)
                  : 0
              )}
              /người
              {fundSummary.totalPersonalSpentVnd > 0 &&
                ` · Ứng túi ${formatShortVnd(fundSummary.totalPersonalSpentVnd)}`}
            </span>
          </div>
          <div className="pixel-slot px-3.5 py-2.5">
            <span className="text-bamboo-600 block text-[11px] font-bold">
              Hóa đơn &amp; Dự kiến
            </span>
            <span className="mt-0.5 block font-pixel text-2xl leading-none tabular-nums text-bamboo-950">
              {expenses.length} khoản · {signedAttachments.length} bill
            </span>
            {budgetVnd > 0 && (
              <span className="mt-0.5 block text-[10px] font-semibold text-bamboo-600 tabular-nums">
                Dự kiến: {formatVnd(budgetVnd)}
              </span>
            )}
          </div>
        </div>

        {/* Thanh HP/Gold Bar Quỹ chung (ưu tiên theo Tổng quỹ đã góp, fallback Ngân sách dự kiến) */}
        {(hasFundPool || budgetVnd > 0) && (
          <div className="space-y-1.5">
            <div className="h-4 w-full overflow-hidden rounded-none border-2 border-[#241d18] bg-[#e7decb] shadow-[inset_2px_2px_0_#cfc2a8]">
              <div
                className={cn(
                  "h-full transition-all border-r-2 border-[#241d18]",
                  fundUsedPercent > 100
                    ? "bg-[#b44c43] shadow-[inset_0_2px_0_#d97870]"
                    : fundUsedPercent >= 80
                      ? "bg-[#c97a26] shadow-[inset_0_2px_0_#e8a85a]"
                      : "bg-[#2e5b45] shadow-[inset_0_2px_0_#5b9475]"
                )}
                style={{ width: `${Math.min(100, Math.max(0, fundUsedPercent))}%` }}
              />
            </div>
            <p className="text-xs font-bold text-bamboo-700 tabular-nums">
              {hasFundPool
                ? isFundDeficit
                  ? `Đã chi vượt quỹ ${formatVnd(-fundSummary.fundRemainingVnd)} (${fundUsedPercent}% tổng quỹ đã góp)`
                  : `Đã dùng ${fundUsedPercent}% quỹ đã góp · Còn lại ${formatVnd(fundSummary.fundRemainingVnd)} trong quỹ`
                : fundSummary.totalSpentVnd > budgetVnd
                  ? `Vượt ngân sách dự kiến ${formatVnd(fundSummary.totalSpentVnd - budgetVnd)}`
                  : `Đã chi ${fundUsedPercent}% ngân sách dự kiến · Còn ${formatVnd(budgetVnd - fundSummary.totalSpentVnd)}`}
            </p>
          </div>
        )}
      </div>

      {/* Sub-tabs chuẩn pixel */}
      <div className="grid grid-cols-3 gap-1.5 rounded-none border-2 border-[#241d18] bg-[#e7decb] p-1 shadow-[3px_3px_0_#241d18] lg:inline-grid lg:grid-cols-2 lg:w-auto">
        <button
          type="button"
          onClick={() => setSubTab("list")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-none px-4 text-xs font-extrabold transition cursor-pointer border-2",
            subTab === "list" || subTab === "fund"
              ? "lg:border-[#241d18] lg:bg-[#fffdf7] lg:text-bamboo-950 lg:shadow-[2px_2px_0_#241d18]"
              : "",
            subTab === "list"
              ? "border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[2px_2px_0_#241d18]"
              : "border-transparent text-bamboo-700"
          )}
        >
          <Receipt className="h-3.5 w-3.5" />
          Chi tiêu ({expenses.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("fund")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-none px-4 text-xs font-extrabold transition cursor-pointer border-2 lg:hidden",
            subTab === "fund"
              ? "border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[2px_2px_0_#241d18]"
              : "border-transparent text-bamboo-700"
          )}
        >
          <Scale className="h-3.5 w-3.5" />
          Quỹ &amp; Chốt sổ
        </button>
        <button
          type="button"
          onClick={() => setSubTab("receipts")}
          className={cn(
            "flex min-h-[40px] items-center justify-center gap-1.5 rounded-none px-4 text-xs font-extrabold transition cursor-pointer border-2",
            subTab === "receipts"
              ? "border-[#241d18] bg-[#fffdf7] text-bamboo-950 shadow-[2px_2px_0_#241d18]"
              : "border-transparent text-bamboo-700"
          )}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          Hóa đơn ({signedAttachments.length})
        </button>
      </div>

      {/* Desktop 2 cột: Trái = Chi tiêu / Kho hóa đơn; Phải = Sổ Quỹ & Chốt sổ luôn hiển thị */}
      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="lg:col-span-7">
          {/* TAB 1: DANH SÁCH CHI TIÊU */}
          {(subTab === "list" || subTab === "fund") && (
            <div className={cn("space-y-3", subTab === "fund" && "hidden lg:block")}>
              {expenses.length === 0 ? (
                <div className="pixel-panel p-8 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-none border-2 border-[#241d18] bg-[#e7decb] text-bamboo-800 shadow-[2px_2px_0_#241d18]">
                    <Wallet className="h-6 w-6" />
                  </div>
                  <p className="font-pixel text-2xl text-bamboo-950">
                    Chưa có khoản chi nào
                  </p>
                  <p className="text-xs text-bamboo-600 max-w-sm mx-auto">
                    Góp quỹ nhóm rồi ghi lại các khoản ăn uống, vé xe, homestay để tự
                    động trừ dần vào Quỹ chung và chốt sổ cuối chuyến.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {expenses.map((exp) => {
                    const meta = CATEGORY_META[exp.category] ?? CATEGORY_META.other;
                    const linkedItem = exp.itinerary_item_id
                      ? itemById.get(exp.itinerary_item_id)
                      : undefined;
                    const linkedDay = linkedItem
                      ? dayById.get(linkedItem.day_id)
                      : undefined;
                    const place = exp.place_id ? placeById.get(exp.place_id) : undefined;
                    const receipts = attachmentsByExpenseId.get(exp.id) ?? [];
                    const isFromFund = exp.payment_source !== "personal";
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => setSelectedExpense(exp)}
                        className="pixel-panel-sm flex w-full items-start gap-3.5 p-4 text-left hover:-translate-x-[1px] hover:-translate-y-[1px] transition cursor-pointer"
                      >
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-none border-2 shadow-[2px_2px_0_#241d18]",
                            meta.badgeClass
                          )}
                        >
                          <CategoryIcon category={exp.category} className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              {isFromFund ? (
                                <Badge className="bg-[#e7f1ea] text-[#233d32] border-[#2e5b45]">
                                  <PiggyBank className="h-3 w-3" />
                                  Quỹ chung
                                </Badge>
                              ) : (
                                <Badge className="bg-[#f9ece3] text-[#8a3b1a] border-[#b94e2a]">
                                  <Coins className="h-3 w-3" />
                                  {getName(exp.paid_by)} ứng túi
                                </Badge>
                              )}
                              <p className="truncate text-sm font-bold text-bamboo-950">
                                {exp.title}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-bold tabular-nums text-bamboo-950">
                              -{formatVnd(exp.amount_vnd)}
                            </span>
                          </div>
                          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-bamboo-600 tabular-nums">
                            {exp.spent_at && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 shrink-0 text-[#2f5d73]" />
                                <span>{formatExpenseDateTime(exp.spent_at)}</span>
                              </span>
                            )}
                            {exp.spent_at && <span>·</span>}
                            <span>Chia {exp.splits?.length ?? 1} người</span>
                          </p>
                          {(linkedItem || place || receipts.length > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {linkedItem ? (
                                <Badge className="bg-[#e5f0f4] text-[#1f3f50] border-[#2f5d73]">
                                  <Calendar className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[200px]">
                                    {linkedDay ? `${linkedDay.label} · ` : ""}
                                    {linkedItem.title}
                                  </span>
                                </Badge>
                              ) : place ? (
                                <Badge className="bg-bamboo-100 text-bamboo-600 border-bamboo-200">
                                  <MapPin className="h-3 w-3" />
                                  {place.name}
                                </Badge>
                              ) : null}
                              {receipts.length > 0 && (
                                <Badge className="bg-brand-soft text-[#5c4033] border-[#e2d4c8]">
                                  <Receipt className="h-3 w-3" />
                                  {receipts.length} bill
                                </Badge>
                              )}
                            </div>
                          )}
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
                <div className="space-y-2">
                  <ReceiptFilePicker
                    multiple
                    disabled={isUploadingAnyReceipt}
                    loading={isUploadingAnyReceipt}
                    loadingLabel={formatUploadLabel(activePendingReceipts)}
                    onSelectFiles={(files) =>
                      void handleUploadReceiptsForExpense(files, null)
                    }
                  />
                  {isUploadingAnyReceipt && (
                    <div
                      role="status"
                      className="pixel-slot flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-bamboo-950"
                    >
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#b94e2a]" />
                        <span>{formatUploadLabel(activePendingReceipts)}</span>
                      </span>
                      {activePendingReceipts[0] && (
                        <span className="font-pixel text-base leading-none tabular-nums text-[#2f5d73]">
                          {activePendingReceipts[0].upload_status === "finalizing"
                            ? "99%"
                            : `${activePendingReceipts[0].upload_progress ?? 0}%`}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {loadingAttachments && receiptAttachments.length === 0 ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-bamboo-600" />
                </div>
              ) : receiptAttachments.length === 0 ? (
                <div className="pixel-panel p-8 text-center text-xs text-bamboo-600">
                  Chưa có hóa đơn nào. Hóa đơn gốc sẽ được tải ngầm và lưu trữ an toàn trên Google Drive của Dự án.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {receiptAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="pixel-panel-sm group relative overflow-hidden"
                    >
                      {(att.signed_url && att.mime_type?.startsWith("image/")) ||
                      att.upload_status ? (
                        <div className="relative aspect-square w-full overflow-hidden">
                          <PixelMediaImage
                            src={att.signed_url}
                            alt={att.caption ?? "Hóa đơn"}
                            uploadStatus={att.upload_status}
                            uploadProgress={att.upload_progress}
                            uploadError={att.upload_error}
                            onRetryUpload={
                              onRetryUpload ? () => onRetryUpload(att.id) : undefined
                            }
                            onCancelUpload={
                              onCancelUpload ? () => onCancelUpload(att.id) : undefined
                            }
                            imgClassName="group-hover:scale-105"
                            fallback={
                              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#e7decb] text-bamboo-700">
                                <Receipt className="h-7 w-7" />
                                <span className="max-w-full truncate px-2 text-center text-[11px] font-bold">
                                  {att.caption || "Hóa đơn"}
                                </span>
                              </div>
                            }
                          />
                          {att.upload_status !== "error" && att.signed_url && (
                            <button
                              type="button"
                              aria-label={`Xem ${att.caption || "hóa đơn"}`}
                              onClick={() =>
                                setLightboxReceipt({
                                  id: att.id,
                                  url: att.signed_url!,
                                  downloadUrl: att.download_url ?? att.signed_url,
                                  mimeType: att.mime_type,
                                  fileSize: att.file_size,
                                  caption:
                                    att.caption ||
                                    (att.kind === "receipt" ? "Hóa đơn" : "Hình ảnh"),
                                  canDelete: !att.upload_status,
                                })
                              }
                              className="absolute inset-0 z-10 cursor-pointer"
                            />
                          )}
                        </div>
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
                        {canEdit && !att.upload_status && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: "Xác nhận xóa ảnh / hóa đơn?",
                                description: `Xóa vĩnh viễn tệp "${att.caption || (att.kind === "receipt" ? "Hóa đơn" : "Hình ảnh")}"?\nThao tác này không thể hoàn tác.`,
                                confirmLabel: "Xóa ảnh",
                                onConfirm: () => handleDeleteAttachment(att.id),
                              })
                            }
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

        {/* Cột phải trên Desktop (luôn hiện); trên Mobile hiện khi chọn tab Quỹ & Chốt sổ */}
        <div className={cn("lg:col-span-5 lg:block", subTab !== "fund" && "hidden")}>
          <div className="space-y-4">
            {/* 1. Lịch sử các đợt góp quỹ */}
            <div className="pixel-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-pixel text-2xl leading-none text-bamboo-950">
                  Lịch sử góp quỹ ({fundContributions.length})
                </h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={openFundModal}
                    className="inline-flex h-8 items-center gap-1 rounded-none border-2 border-[#241d18] bg-[#233d32] px-2.5 text-[11px] font-extrabold text-[#f2c068] shadow-[2px_2px_0_#162920] hover:bg-[#2e5b45] active:translate-y-[1px] transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Góp quỹ
                  </button>
                )}
              </div>

              {fundContributions.length === 0 ? (
                <div className="pixel-slot p-3.5 text-center space-y-2.5">
                  <p className="text-xs font-medium text-bamboo-700">
                    Chưa có lượt góp quỹ nào. Ghi lại từng lượt thành viên góp tiền để
                    theo dõi số dư Quỹ chung nhé!
                  </p>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={openFundModal}
                      className="mx-auto"
                    >
                      <PiggyBank className="h-4 w-4" />
                      Ghi lượt góp quỹ
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                  {fundContributions.map((c) => (
                    <div
                      key={c.id}
                      className="pixel-slot flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserDogAvatar
                          avatarUrl={memberById.get(c.user_id)?.profile?.avatar_url}
                          displayName={getName(c.user_id)}
                          size="sm"
                          className="h-7 w-7"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-bamboo-950">
                            {getName(c.user_id)}
                          </p>
                          <p className="flex items-center gap-1 truncate text-[11px] text-bamboo-600 tabular-nums">
                            <Calendar className="h-3 w-3 shrink-0 text-[#2f5d73]" />
                            <span>{formatContributionDate(c.contributed_at)}</span>
                            {c.note && (
                              <span className="truncate">· {c.note}</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="border-2 border-[#162920] bg-[#e7f1ea] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#2e5b45]">
                          +{formatVnd(c.amount_vnd)}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: "Xác nhận xóa lượt góp quỹ?",
                                description: `Xóa lượt góp ${formatVnd(c.amount_vnd)} của ${getName(c.user_id)} (${formatContributionDate(c.contributed_at)})?\nSố dư Quỹ chung sẽ được tính lại.`,
                                confirmLabel: "Xóa lượt góp",
                                onConfirm: () => handleDeleteContribution(c.id),
                              })
                            }
                            title="Xóa lượt góp này"
                            aria-label="Xóa lượt góp này"
                            className="flex h-7 w-7 items-center justify-center text-bamboo-600 hover:bg-red-50 hover:text-[#b44c43] cursor-pointer"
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

            {/* 2. Chốt sổ Quỹ cuối chuyến */}
            <div className="pixel-panel p-4 space-y-3">
              <h3 className="font-pixel text-2xl leading-none text-bamboo-950">
                {fundSummary.usesFundPool
                  ? "Chốt sổ Quỹ cuối chuyến"
                  : "Gợi ý chuyển khoản tối giản"}
              </h3>

              {fundSummary.usesFundPool ? (
                fundSummary.topUps.length === 0 && fundSummary.refunds.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-none border-2 border-[#2e5b45] bg-[#e7f1ea] p-3 text-xs font-bold text-[#2e5b45]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2e5b45]" />
                    <span>Quỹ đã cân bằng 0đ, cả nhóm hoàn toàn sòng phẳng!</span>
                  </p>
                ) : (
                  <div className="space-y-3">
                    {fundSummary.topUps.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#b44c43]">
                          Cần góp bù thêm vào Quỹ:
                        </p>
                        {fundSummary.topUps.map((item) => (
                          <div
                            key={`topup-${item.userId}`}
                            className="pixel-slot flex items-center justify-between gap-2 px-3 py-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 text-xs font-extrabold text-bamboo-950">
                              <UserDogAvatar
                                avatarUrl={
                                  memberById.get(item.userId)?.profile?.avatar_url
                                }
                                displayName={getName(item.userId)}
                                size="xs"
                                className="h-5 w-5"
                              />
                              <span className="truncate">{getName(item.userId)}</span>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#b44c43]" />
                              <span className="shrink-0 text-[#233d32]">Quỹ</span>
                            </div>
                            <span className="shrink-0 border-2 border-[#241d18] bg-[#b44c43] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                              {formatVnd(item.amountVnd)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {fundSummary.refunds.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2e5b45]">
                          Quỹ hoàn tiền dư cho từng người:
                        </p>
                        {fundSummary.refunds.map((item) => (
                          <div
                            key={`refund-${item.userId}`}
                            className="pixel-slot flex items-center justify-between gap-2 px-3 py-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 text-xs font-extrabold text-bamboo-950">
                              <span className="shrink-0 text-[#233d32]">Quỹ</span>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#2e5b45]" />
                              <UserDogAvatar
                                avatarUrl={
                                  memberById.get(item.userId)?.profile?.avatar_url
                                }
                                displayName={getName(item.userId)}
                                size="xs"
                                className="h-5 w-5"
                              />
                              <span className="truncate text-[#2e5b45]">
                                {getName(item.userId)}
                              </span>
                            </div>
                            <span className="shrink-0 border-2 border-[#162920] bg-[#233d32] px-2 py-0.5 text-xs font-bold tabular-nums text-[#f2c068]">
                              {formatVnd(item.amountVnd)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              ) : fundSummary.directTransfers.length === 0 ? (
                <p className="flex items-center gap-2 rounded-none border-2 border-[#2e5b45] bg-[#e7f1ea] p-3 text-xs font-bold text-[#2e5b45]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2e5b45]" />
                  <span>Cả nhóm đã sòng phẳng, không còn khoản nợ nào!</span>
                </p>
              ) : (
                <div className="space-y-2">
                  {fundSummary.directTransfers.map((t, idx) => (
                    <div
                      key={`${t.fromUserId}-${t.toUserId}-${idx}`}
                      className="pixel-slot flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0 text-xs font-extrabold text-bamboo-950">
                        <UserDogAvatar
                          avatarUrl={memberById.get(t.fromUserId)?.profile?.avatar_url}
                          displayName={getName(t.fromUserId)}
                          size="xs"
                          className="h-5 w-5"
                        />
                        <span className="truncate">{getName(t.fromUserId)}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#b94e2a]" />
                        <UserDogAvatar
                          avatarUrl={memberById.get(t.toUserId)?.profile?.avatar_url}
                          displayName={getName(t.toUserId)}
                          size="xs"
                          className="h-5 w-5"
                        />
                        <span className="truncate text-[#2e5b45]">
                          {getName(t.toUserId)}
                        </span>
                      </div>
                      <span className="shrink-0 border-2 border-[#162920] bg-[#233d32] px-2.5 py-1 text-xs font-bold tabular-nums text-[#f2c068]">
                        {formatVnd(t.amountVnd)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Bảng chi tiết từng thành viên */}
            <div className="pixel-panel p-4 space-y-2.5">
              <h3 className="font-pixel text-2xl leading-none text-bamboo-950">
                Sổ từng thành viên
              </h3>
              {fundSummary.memberSummaries.map((b) => (
                <div
                  key={b.userId}
                  className="pixel-slot flex items-center justify-between gap-2.5 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserDogAvatar
                      avatarUrl={memberById.get(b.userId)?.profile?.avatar_url}
                      displayName={getName(b.userId)}
                      size="sm"
                      className="h-8 w-8"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-bamboo-950">
                        {getName(b.userId)}
                      </p>
                      <p className="text-[11px] text-bamboo-600 tabular-nums">
                        Góp {formatShortVnd(b.contributedVnd)}
                        {b.personalPaidVnd > 0 &&
                          ` + Ứng ${formatShortVnd(b.personalPaidVnd)}`}{" "}
                        · Xài {formatShortVnd(b.owedVnd)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={cn(
                        "block text-sm font-extrabold tabular-nums",
                        b.netVnd > 0
                          ? "text-[#2e5b45]"
                          : b.netVnd < 0
                            ? "text-[#b44c43]"
                            : "text-bamboo-600"
                      )}
                    >
                      {b.netVnd > 0 ? "+" : ""}
                      {formatVnd(b.netVnd)}
                    </span>
                    <span className="block text-[10px] font-bold text-bamboo-600">
                      {b.netVnd > 0
                        ? "Dư / Nhận lại"
                        : b.netVnd < 0
                          ? "Cần góp thêm"
                          : "Sòng phẳng"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sheet: Ghi lượt góp quỹ từng người kèm ngày tháng */}
      <BottomSheet
        open={openAddFund}
        onOpenChange={setOpenAddFund}
        title="Ghi lượt góp quỹ"
        description="Ghi nhận từng thành viên đóng tiền vào Quỹ chung kèm ngày tháng góp."
      >
        <form onSubmit={handleSubmitFund} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-bamboo-950">
              Thành viên góp quỹ *
            </label>
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => {
                const active = fundUserId === m.user_id;
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => setFundUserId(m.user_id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 border-2 px-2.5 py-1.5 text-xs font-bold transition cursor-pointer",
                      active
                        ? "border-[#241d18] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                        : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700 hover:border-[#241d18]"
                    )}
                  >
                    <UserDogAvatar
                      avatarUrl={m.profile?.avatar_url}
                      displayName={m.profile?.display_name ?? "?"}
                      size="xs"
                      className="h-5 w-5"
                    />
                    <span>{m.profile?.display_name ?? "Thành viên"}</span>
                    {active && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Số tiền góp (VNĐ) *
            </label>
            <div className="mt-1">
              <VndInput
                required
                value={fundAmount}
                onValueChange={setFundAmount}
                placeholder="VD: 1,000,000"
                className="text-base font-extrabold"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {FUND_QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFundAmount(val)}
                  className={cn(
                    "border-2 px-2.5 py-1 text-xs font-bold tabular-nums transition cursor-pointer",
                    fundAmount === val
                      ? "border-[#241d18] bg-[#6b442a] text-white shadow-[2px_2px_0_#241d18]"
                      : "border-[#241d18] bg-[#fffdf7] text-bamboo-950 hover:bg-[#e7decb]"
                  )}
                >
                  {formatNumberWithCommas(val)}đ
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Ngày góp quỹ *
            </label>
            <div className="mt-1">
              <PixelDateInput
                ariaLabel="Ngày góp quỹ"
                value={fundDate}
                onChange={setFundDate}
                allowClear={false}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-bamboo-950">
              Ghi chú (tùy chọn)
            </label>
            <input
              type="text"
              placeholder="VD: Góp quỹ đợt 1, CK MB Bank..."
              value={fundNote}
              onChange={(e) => setFundNote(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            variant="campfire"
            className="w-full"
            disabled={submittingFund}
          >
            {submittingFund ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Lưu lượt góp quỹ"
            )}
          </Button>
        </form>
      </BottomSheet>

      {/* Bottom Sheet chi tiết 1 khoản chi */}
      <BottomSheet
        open={Boolean(selectedExpenseLive)}
        onOpenChange={(open) => !open && setSelectedExpense(null)}
        title={selectedExpenseLive?.title}
        description={
          selectedExpenseLive
            ? `${
                selectedExpenseLive.payment_source === "personal"
                  ? `${getName(selectedExpenseLive.paid_by)} ứng tiền túi ${formatVnd(selectedExpenseLive.amount_vnd)}`
                  : `Trừ Quỹ chung ${formatVnd(selectedExpenseLive.amount_vnd)}`
              }${selectedExpenseLive.spent_at ? ` · ${formatExpenseDateTime(selectedExpenseLive.spent_at)}` : ""}`
            : undefined
        }
      >
        {selectedExpenseLive && (
          <div className="space-y-4">
            {(() => {
              const linkedItem = selectedExpenseLive.itinerary_item_id
                ? itemById.get(selectedExpenseLive.itinerary_item_id)
                : undefined;
              const linkedDay = linkedItem
                ? dayById.get(linkedItem.day_id)
                : undefined;
              if (!linkedItem) return null;
              return (
                <div className="flex items-center gap-2 border-2 border-[#2f5d73] bg-[#e5f0f4] px-3 py-2 text-xs font-bold text-[#1f3f50]">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 truncate">
                    Hoạt động: {linkedDay ? `${linkedDay.label}` : ""}
                    {linkedItem.start_time
                      ? ` · ${formatTime24(linkedItem.start_time, linkedItem.start_time)}`
                      : ""}{" "}
                    —{" "}
                    {linkedItem.title}
                  </span>
                </div>
              );
            })()}

            {selectedExpenseLive.note && (
              <p className="pixel-slot p-3 text-sm text-bamboo-950">
                {selectedExpenseLive.note}
              </p>
            )}

            {/* Cho phép đổi nhanh nguồn tiền (Quỹ chung <-> Tiền túi ứng) */}
            {canEdit && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-bamboo-700">Nguồn tiền chi trả</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={updatingSource}
                    onClick={() =>
                      handleChangePaymentSource(selectedExpenseLive.id, "fund")
                    }
                    className={cn(
                      "min-h-[40px] border-2 px-3 text-xs font-extrabold transition cursor-pointer",
                      selectedExpenseLive.payment_source !== "personal"
                        ? "border-[#241d18] bg-[#233d32] text-[#f2c068] shadow-[2px_2px_0_#162920]"
                        : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700"
                    )}
                  >
                    Rút Quỹ chung
                  </button>
                  <button
                    type="button"
                    disabled={updatingSource}
                    onClick={() =>
                      handleChangePaymentSource(
                        selectedExpenseLive.id,
                        "personal",
                        selectedExpenseLive.paid_by
                      )
                    }
                    className={cn(
                      "min-h-[40px] border-2 px-3 text-xs font-extrabold transition cursor-pointer",
                      selectedExpenseLive.payment_source === "personal"
                        ? "border-[#241d18] bg-[#b94e2a] text-white shadow-[2px_2px_0_#241d18]"
                        : "border-[#241d18]/40 bg-[#fffdf7] text-bamboo-700"
                    )}
                  >
                    Tiền túi ứng
                  </button>
                </div>
                {selectedExpenseLive.payment_source === "personal" && (
                  <PixelSelect
                    size="sm"
                    ariaLabel="Chọn người ứng tiền túi"
                    value={selectedExpenseLive.paid_by}
                    disabled={updatingSource}
                    onValueChange={(val) =>
                      handleChangePaymentSource(
                        selectedExpenseLive.id,
                        "personal",
                        val
                      )
                    }
                    options={members.map((m) => ({
                      value: m.user_id,
                      label: `Người ứng: ${m.profile?.display_name ?? "Thành viên"}`,
                    }))}
                  />
                )}
              </div>
            )}

            {/* Chi tiết phần chi phí của từng thành viên */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-bamboo-700">
                {selectedExpenseLive.payment_source === "personal"
                  ? "Phần chia cho từng thành viên (bấm để đánh dấu đã trả riêng)"
                  : "Thành viên tham gia khoản chi này (đã trừ trực tiếp vào Quỹ chung)"}
              </p>
              {(selectedExpenseLive.splits ?? []).map((s) => (
                <div
                  key={s.user_id}
                  className="pixel-slot flex items-center justify-between px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <UserDogAvatar
                      avatarUrl={memberById.get(s.user_id)?.profile?.avatar_url}
                      displayName={getName(s.user_id)}
                      size="sm"
                      className="h-7 w-7"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-bamboo-950">
                        {getName(s.user_id)}
                      </p>
                      <p className="text-xs text-bamboo-600 tabular-nums">
                        {formatVnd(s.share_vnd)}
                      </p>
                    </div>
                  </div>
                  {selectedExpenseLive.payment_source === "personal" ? (
                    canEdit ? (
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
                          "inline-flex items-center gap-1 border-2 border-[#241d18] px-2.5 py-1 text-xs font-extrabold transition cursor-pointer",
                          s.is_settled
                            ? "bg-[#e7f1ea] text-[#2e5b45]"
                            : "bg-[#fdf5e6] text-[#8a3b1a]"
                        )}
                      >
                        {s.is_settled && <Check className="h-3.5 w-3.5" />}
                        {s.is_settled ? "Đã tất toán" : "Chưa trả"}
                      </button>
                    ) : (
                      <Badge
                        className={
                          s.is_settled
                            ? "bg-[#e7f1ea] text-[#2e5b45] border-[#2e5b45]"
                            : "bg-[#fdf5e6] text-[#8a3b1a] border-[#b94e2a]"
                        }
                      >
                        {s.is_settled ? "Đã tất toán" : "Chưa trả"}
                      </Badge>
                    )
                  ) : (
                    <Badge className="bg-[#e7f1ea] text-[#233d32] border-[#2e5b45]">
                      Từ Quỹ
                    </Badge>
                  )}
                </div>
              ))}
            </div>

            {/* Bằng chứng hóa đơn của khoản chi này */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-bamboo-700">
                Bằng chứng hóa đơn / giao dịch
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(attachmentsByExpenseId.get(selectedExpenseLive.id) ?? []).map(
                  (att) =>
                    (att.signed_url || att.upload_status) && (
                      <div
                        key={att.id}
                        className="group relative aspect-square overflow-hidden border-2 border-[#241d18] bg-[#161918]"
                      >
                        <PixelMediaImage
                          src={att.signed_url}
                          alt="Hóa đơn"
                          uploadStatus={att.upload_status}
                          uploadProgress={att.upload_progress}
                          uploadError={att.upload_error}
                          onRetryUpload={
                            onRetryUpload ? () => onRetryUpload(att.id) : undefined
                          }
                          onCancelUpload={
                            onCancelUpload ? () => onCancelUpload(att.id) : undefined
                          }
                          imgClassName="group-hover:scale-[1.03]"
                          fallback={
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#e7decb] text-bamboo-700">
                              <Receipt className="h-7 w-7" />
                              <span className="max-w-full truncate px-2 text-center text-[11px] font-bold">
                                {att.caption || "Hóa đơn"}
                              </span>
                            </div>
                          }
                        />

                        {att.upload_status !== "error" && att.signed_url && (
                          <button
                            type="button"
                            aria-label={`Xem hóa đơn ${selectedExpenseLive.title}`}
                            onClick={() =>
                              setLightboxReceipt({
                                id: att.id,
                                url: att.signed_url!,
                                downloadUrl: att.download_url ?? att.signed_url,
                                mimeType: att.mime_type,
                                fileSize: att.file_size,
                                caption:
                                  att.caption ||
                                  `Hóa đơn · ${selectedExpenseLive.title}`,
                                canDelete: !att.upload_status,
                              })
                            }
                            className="absolute inset-0 z-10 cursor-pointer"
                          />
                        )}

                        {canEdit && !att.upload_status && (
                          <button
                            type="button"
                            disabled={deletingReceiptId === att.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmState({
                                title: "Xác nhận xóa ảnh hóa đơn?",
                                description:
                                  "Xóa vĩnh viễn ảnh hóa đơn này khỏi khoản chi?",
                                confirmLabel: "Xóa ảnh",
                                onConfirm: async () => {
                                  setDeletingReceiptId(att.id);
                                  try {
                                    await handleDeleteAttachment(att.id);
                                  } finally {
                                    setDeletingReceiptId(null);
                                  }
                                },
                              });
                            }}
                            aria-label="Xóa ảnh hóa đơn"
                            title="Xóa ảnh hóa đơn"
                            className="absolute right-1.5 top-1.5 z-20 flex h-7 w-7 items-center justify-center border-2 border-[#241d18] bg-[#b44c43] text-white shadow-[1px_1px_0_#241d18] hover:bg-[#993d35] cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )
                )}
              </div>

              {canEdit && (
                <div className="space-y-2">
                  <ReceiptFilePicker
                    multiple
                    disabled={isUploadingSelectedExpense}
                    loading={isUploadingSelectedExpense}
                    loadingLabel={formatUploadLabel(selectedExpensePending)}
                    onSelectFiles={(files) =>
                      void handleUploadReceiptsForExpense(files, selectedExpenseLive.id)
                    }
                  />
                  {isUploadingSelectedExpense && (
                    <div
                      role="status"
                      className="pixel-slot space-y-1.5 px-3 py-2 text-xs font-bold text-bamboo-950"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#b94e2a]" />
                          <span>{formatUploadLabel(selectedExpensePending)}</span>
                        </span>
                        {selectedExpensePending[0] && (
                          <span className="font-pixel text-base leading-none tabular-nums text-[#2f5d73]">
                            {selectedExpensePending[0].upload_status === "finalizing"
                              ? "99%"
                              : `${selectedExpensePending[0].upload_progress ?? 0}%`}
                          </span>
                        )}
                      </div>
                      <div className="h-2 w-full border-2 border-[#241d18] bg-[#e7decb]">
                        <div
                          className="h-full bg-[#2e5b45] transition-all duration-150"
                          style={{
                            width: `${Math.max(
                              10,
                              selectedExpensePending[0]?.upload_status === "finalizing"
                                ? 98
                                : (selectedExpensePending[0]?.upload_progress ?? 15)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {canEdit && (
              <Button
                variant="ghost"
                className="w-full text-red-600 hover:bg-red-50"
                onClick={() =>
                  setConfirmState({
                    title: "Xác nhận xóa khoản chi?",
                    description: `Xóa vĩnh viễn khoản chi "${selectedExpenseLive.title}" (${formatVnd(selectedExpenseLive.amount_vnd)}) cùng ảnh hóa đơn đi kèm?`,
                    confirmLabel: "Xóa khoản chi",
                    onConfirm: () => handleDeleteExpense(selectedExpenseLive.id),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
                Xóa khoản chi này
              </Button>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Lightbox xem ảnh hóa đơn toàn màn hình (Portal z-[95] luôn nằm trên BottomSheet chi tiết) */}
      {lightboxReceipt &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-top-layer-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={lightboxReceipt.caption}
            className="pointer-events-auto fixed inset-0 z-[1100] flex flex-col bg-black/90 p-3 pb-safe"
            onClick={() => setLightboxReceipt(null)}
          >
            <div
              style={{
                paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)",
              }}
              className="flex items-center justify-between gap-2 pb-2"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="truncate text-xs font-extrabold text-white">
                {lightboxReceipt.caption}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <MediaDownloadButton
                  proxyUrl={
                    lightboxReceipt.canDelete !== false
                      ? `/api/trips/${encodeURIComponent(tripId)}/attachments/${encodeURIComponent(lightboxReceipt.id)}?download=1`
                      : null
                  }
                  previewUrl={lightboxReceipt.url}
                  fallbackUrl={lightboxReceipt.downloadUrl ?? lightboxReceipt.url}
                  fileName={lightboxReceipt.caption}
                  mimeType={lightboxReceipt.mimeType}
                  fileSize={lightboxReceipt.fileSize}
                  label="Tải ảnh"
                  title="Lưu ảnh hóa đơn về máy"
                  ariaLabel="Tải ảnh hóa đơn"
                  className="h-10 border-2 border-[#fffdf7] bg-[#233d32] px-3 text-xs font-extrabold text-[#f2c068] hover:bg-[#2e5b45]"
                />
                {canEdit && lightboxReceipt.canDelete !== false && (
                  <button
                    type="button"
                    disabled={deletingReceiptId === lightboxReceipt.id}
                    onClick={() => {
                      const target = lightboxReceipt;
                      setLightboxReceipt(null);
                      setConfirmState({
                        title: "Xác nhận xóa ảnh hóa đơn?",
                        description:
                          "Xóa vĩnh viễn ảnh hóa đơn này khỏi khoản chi?",
                        confirmLabel: "Xóa ảnh",
                        onConfirm: async () => {
                          setDeletingReceiptId(target.id);
                          try {
                            await handleDeleteAttachment(target.id);
                          } finally {
                            setDeletingReceiptId(null);
                          }
                        },
                      });
                    }}
                    aria-label="Xóa ảnh hóa đơn"
                    title="Xóa ảnh hóa đơn"
                    className="inline-flex h-10 items-center gap-1.5 border-2 border-[#fffdf7] bg-[#b44c43] px-3 text-xs font-extrabold text-white hover:bg-[#993d35] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Xóa ảnh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxReceipt(null)}
                  aria-label="Đóng ảnh"
                  className="flex h-10 w-10 items-center justify-center border-2 border-[#fffdf7] bg-[#241d18] text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <img
                src={lightboxReceipt.url}
                alt="Hóa đơn phóng lớn"
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>,
          document.body
        )}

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
