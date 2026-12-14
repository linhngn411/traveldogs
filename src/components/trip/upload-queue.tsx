"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { Attachment } from "@/types/database";
import { inferMimeTypeFromFile } from "@/lib/media-url";

export interface UploadJobInput {
  file: File;
  kind: "receipt" | "photo";
  expenseId?: string | null;
  itineraryItemId?: string | null;
  caption?: string | null;
  targetLabel?: string | null;
}

export interface UploadJobItem {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  mimeType: string;
  kind: "receipt" | "photo";
  expenseId: string | null;
  itineraryItemId: string | null;
  caption: string | null;
  localPreviewUrl: string | null;
  createdAt: string;
  status: "queued" | "uploading" | "finalizing" | "error";
  progress: number;
  error?: string;
}

const MAX_CONCURRENT_UPLOADS = 2;

function putFileDirectToDrive(
  uploadUrl: string,
  file: File,
  mimeType: string,
  onProgress: (pct: number) => void
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", mimeType);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 95)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { id?: string };
          if (!parsed.id) {
            reject(new Error("Google Drive không trả về mã tệp"));
            return;
          }
          resolve({ id: parsed.id });
        } catch {
          reject(new Error("Phản hồi từ Google Drive không hợp lệ"));
        }
      } else {
        reject(new Error(`Tải lên Google Drive thất bại (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Mất kết nối mạng khi tải tệp lên Google Drive"));
    };

    xhr.send(file);
  });
}

function postFileToLocalApi(
  tripId: string,
  job: UploadJobItem,
  onProgress: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", job.file);
    fd.append("kind", job.kind);
    if (job.expenseId) fd.append("expense_id", job.expenseId);
    if (job.itineraryItemId) fd.append("itinerary_item_id", job.itineraryItemId);
    if (job.caption) fd.append("caption", job.caption);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/trips/${tripId}/attachments`, true);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 95)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(parsed.error || `Tải tệp thất bại (${xhr.status})`));
        } catch {
          reject(new Error(`Tải tệp thất bại (${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error("Mất kết nối mạng khi tải tệp lên máy chủ"));
    };

    xhr.send(fd);
  });
}

export function useBackgroundUploader(
  tripId: string,
  currentUserId: string,
  onFileUploaded: () => Promise<void> | void
) {
  const [jobs, setJobs] = useState<UploadJobItem[]>([]);
  const jobsRef = useRef<UploadJobItem[]>([]);
  const activeIdsRef = useRef<Set<string>>(new Set());
  const onFileUploadedRef = useRef(onFileUploaded);

  useEffect(() => {
    onFileUploadedRef.current = onFileUploaded;
  }, [onFileUploaded]);

  // Giải phóng object URL khi rời workspace
  useEffect(() => {
    return () => {
      for (const j of jobsRef.current) {
        if (j.localPreviewUrl) URL.revokeObjectURL(j.localPreviewUrl);
      }
    };
  }, []);

  const updateJob = useCallback(
    (id: string, patch: Partial<UploadJobItem>) => {
      setJobs((prev) => {
        const next = prev.map((j) => (j.id === id ? { ...j, ...patch } : j));
        jobsRef.current = next;
        return next;
      });
    },
    []
  );

  const removeJob = useCallback((id: string) => {
    setJobs((prev) => {
      const target = prev.find((j) => j.id === id);
      if (target?.localPreviewUrl) {
        URL.revokeObjectURL(target.localPreviewUrl);
      }
      const next = prev.filter((j) => j.id !== id);
      jobsRef.current = next;
      return next;
    });
  }, []);

  const pumpQueueRef = useRef<() => void>(() => {});

  const runSingleJob = useCallback(
    async (job: UploadJobItem) => {
      updateJob(job.id, { status: "uploading", progress: 2, error: undefined });

      try {
        const sessionRes = await fetch(
          `/api/trips/${tripId}/attachments/upload-session`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fileName: job.fileName,
              mimeType: job.mimeType,
              fileSize: job.fileSize,
              kind: job.kind,
            }),
          }
        );

        const sessionData = (await sessionRes.json().catch(() => ({}))) as {
          mode?: "drive" | "local";
          uploadUrl?: string;
          mimeType?: string;
          error?: string;
        };

        if (!sessionRes.ok) {
          throw new Error(
            sessionData.error || "Không thể khởi tạo phiên tải tệp"
          );
        }

        const effectiveMime = sessionData.mimeType || job.mimeType;

        if (sessionData.mode === "drive" && sessionData.uploadUrl) {
          const { id: driveFileId } = await putFileDirectToDrive(
            sessionData.uploadUrl,
            job.file,
            effectiveMime,
            (pct) => updateJob(job.id, { progress: pct })
          );

          updateJob(job.id, { status: "finalizing", progress: 98 });

          const completeRes = await fetch(
            `/api/trips/${tripId}/attachments/complete`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                driveFileId,
                mimeType: effectiveMime,
                fileSize: job.fileSize,
                kind: job.kind,
                expenseId: job.expenseId,
                itineraryItemId: job.itineraryItemId,
                caption: job.caption,
              }),
            }
          );

          if (!completeRes.ok) {
            const errJson = (await completeRes.json().catch(() => ({}))) as {
              error?: string;
            };
            throw new Error(
              errJson.error || "Không thể lưu thông tin tệp sau khi tải lên"
            );
          }
        } else {
          await postFileToLocalApi(tripId, job, (pct) =>
            updateJob(job.id, { progress: pct })
          );
        }

        // Chờ workspace tải xong bản ghi thật từ DB trước khi gỡ object tạm để chuyển mượt không nháy
        await onFileUploadedRef.current();
        removeJob(job.id);
        if (job.kind === "receipt") {
          toast.success(
            job.caption
              ? `Đã lưu ảnh hóa đơn "${job.caption}"!`
              : "Đã lưu ảnh hóa đơn!"
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Tải lên thất bại";
        updateJob(job.id, { status: "error", error: msg });
        toast.error(msg);
      } finally {
        activeIdsRef.current.delete(job.id);
        pumpQueueRef.current();
      }
    },
    [tripId, updateJob, removeJob]
  );

  const pumpQueue = useCallback(() => {
    while (activeIdsRef.current.size < MAX_CONCURRENT_UPLOADS) {
      const next = jobsRef.current.find(
        (j) => j.status === "queued" && !activeIdsRef.current.has(j.id)
      );
      if (!next) break;
      activeIdsRef.current.add(next.id);
      void runSingleJob(next);
    }
  }, [runSingleJob]);

  useEffect(() => {
    pumpQueueRef.current = pumpQueue;
  }, [pumpQueue]);

  const enqueueFiles = useCallback((inputs: UploadJobInput[]) => {
    if (inputs.length === 0) return;

    const nowIso = new Date().toISOString();
    const created: UploadJobItem[] = inputs.map((inp) => {
      const mimeType = inferMimeTypeFromFile(inp.file);
      const canPreview =
        typeof URL !== "undefined" &&
        (mimeType.startsWith("image/") || mimeType.startsWith("video/"));
      return {
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? `pending_${crypto.randomUUID()}`
            : `pending_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        file: inp.file,
        fileName: inp.file.name || "media",
        fileSize: inp.file.size,
        mimeType,
        kind: inp.kind,
        expenseId: inp.expenseId ?? null,
        itineraryItemId: inp.itineraryItemId ?? null,
        caption: inp.caption?.trim() || null,
        localPreviewUrl: canPreview ? URL.createObjectURL(inp.file) : null,
        createdAt: nowIso,
        status: "queued",
        progress: 0,
      };
    });

    setJobs((prev) => {
      const next = [...created, ...prev];
      jobsRef.current = next;
      return next;
    });

    queueMicrotask(() => {
      pumpQueueRef.current();
    });
  }, []);

  const retryJob = useCallback(
    (id: string) => {
      updateJob(id, { status: "queued", progress: 0, error: undefined });
      queueMicrotask(() => {
        pumpQueueRef.current();
      });
    },
    [updateJob]
  );

  // Chuyển từng job đang upload thành Attachment object để hiển thị trực tiếp trên Gallery / Hoạt động / Lightbox
  const pendingAttachments = useMemo<Attachment[]>(
    () =>
      jobs.map((job) => ({
        id: job.id,
        trip_id: tripId,
        expense_id: job.expenseId,
        itinerary_item_id: job.itineraryItemId,
        kind: job.kind,
        storage_path: null,
        external_url: null,
        mime_type: job.mimeType,
        file_size: job.fileSize,
        caption: job.caption || job.fileName,
        uploaded_by: currentUserId,
        created_at: job.createdAt,
        local_preview_url: job.localPreviewUrl,
        upload_status: job.status,
        upload_progress: job.progress,
        upload_error: job.error,
      })),
    [jobs, tripId, currentUserId]
  );

  const activeCount = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.status === "queued" ||
          j.status === "uploading" ||
          j.status === "finalizing"
      ).length,
    [jobs]
  );

  return {
    jobs,
    pendingAttachments,
    activeCount,
    enqueueFiles,
    retryJob,
    removeJob,
  };
}
