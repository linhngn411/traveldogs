/**
 * Google Drive API v3 client sử dụng OAuth 2.0 Refresh Token (tài khoản cá nhân 2TB Google One).
 *
 * Biến môi trường cần thiết:
 * - GOOGLE_DRIVE_CLIENT_ID
 * - GOOGLE_DRIVE_CLIENT_SECRET
 * - GOOGLE_DRIVE_REFRESH_TOKEN
 * - GOOGLE_DRIVE_ROOT_FOLDER_ID (tùy chọn — nếu bỏ trống sẽ tự tạo thư mục "TravelDogs" trên Drive)
 */

export type DriveUploadFolder = "gallery" | "billing";

export function resolveUploadFolder(
  kind?: "receipt" | "photo" | string | null
): DriveUploadFolder {
  return kind === "receipt" ? "billing" : "gallery";
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __tdDriveToken?: CachedToken;
  __tdDriveRootFolderId?: string;
  __tdDriveTripFolders?: Map<string, string>;
  __tdDriveTripSubfolders?: Map<string, string>;
};

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
  );
}

async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (g.__tdDriveToken && g.__tdDriveToken.expiresAt > now + 60_000) {
    return g.__tdDriveToken.accessToken;
  }

  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Chưa cấu hình Google Drive OAuth (thiếu GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET hoặc GOOGLE_DRIVE_REFRESH_TOKEN)."
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Không thể làm mới Google Drive Access Token (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };

  g.__tdDriveToken = {
    accessToken: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500) * 1000,
  };

  return data.access_token;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const safeName = folderName.trim().slice(0, 80) || "TravelDogs";
  const parentClause = parentId
    ? ` and '${escapeDriveQuery(parentId)}' in parents`
    : " and 'root' in parents";
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQuery(safeName)}' and trashed=false${parentClause}`;

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (searchRes.ok) {
    const searchJson = (await searchRes.json()) as {
      files?: Array<{ id: string; name: string }>;
    };
    if (searchJson.files && searchJson.files.length > 0) {
      return searchJson.files[0].id;
    }
  }

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: safeName,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
    cache: "no-store",
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(`Không thể tạo thư mục "${safeName}" trên Google Drive (${createRes.status}): ${errText.slice(0, 200)}`);
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function ensureRootFolderId(accessToken: string): Promise<string> {
  const configured = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim();
  if (configured) return configured;

  if (g.__tdDriveRootFolderId) return g.__tdDriveRootFolderId;
  const id = await findOrCreateFolder(accessToken, "TravelDogs");
  g.__tdDriveRootFolderId = id;
  return id;
}

export async function ensureTripDriveFolder(
  tripId: string,
  tripName?: string | null,
  folder?: DriveUploadFolder
): Promise<string> {
  if (!g.__tdDriveTripFolders) {
    g.__tdDriveTripFolders = new Map();
  }
  if (!g.__tdDriveTripSubfolders) {
    g.__tdDriveTripSubfolders = new Map();
  }

  if (folder) {
    const subKey = `${tripId}:${folder}`;
    const cachedSub = g.__tdDriveTripSubfolders.get(subKey);
    if (cachedSub) return cachedSub;
  }

  const accessToken = await getAccessToken();
  let tripFolderId = g.__tdDriveTripFolders.get(tripId);
  if (!tripFolderId) {
    const rootId = await ensureRootFolderId(accessToken);

    const cleanTripName = (tripName || "Du-an")
      .replace(/[/\\:*?"<>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 50);
    const shortId = tripId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
    const folderName = `${cleanTripName} [${shortId}]`;

    tripFolderId = await findOrCreateFolder(accessToken, folderName, rootId);
    g.__tdDriveTripFolders.set(tripId, tripFolderId);
  }

  if (!folder) return tripFolderId;

  const subKey = `${tripId}:${folder}`;
  const subFolderId = await findOrCreateFolder(accessToken, folder, tripFolderId);
  g.__tdDriveTripSubfolders.set(subKey, subFolderId);
  return subFolderId;
}

/**
 * Tạo Google Drive Resumable Upload Session URI để trình duyệt upload file gốc TRỰC TIẾP lên Drive
 * (vượt giới hạn 4.5MB của Vercel Serverless, không lộ OAuth token ra client).
 */
export async function createDriveResumableSession(params: {
  tripId: string;
  tripName?: string | null;
  folder?: DriveUploadFolder;
  fileName: string;
  mimeType: string;
  fileSize?: number;
  origin?: string | null;
}): Promise<{ uploadUrl: string }> {
  const accessToken = await getAccessToken();
  const folderId = await ensureTripDriveFolder(
    params.tripId,
    params.tripName,
    params.folder ?? "gallery"
  );

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": params.mimeType,
  };
  if (params.fileSize && params.fileSize > 0) {
    headers["X-Upload-Content-Length"] = String(Math.round(params.fileSize));
  }
  // Rất quan trọng: gửi kèm Origin của trình duyệt để Google Drive trả CORS headers cho đúng domain khi client PUT trực tiếp
  if (params.origin) {
    headers["Origin"] = params.origin;
  }

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: params.fileName.slice(0, 180) || "media",
        mimeType: params.mimeType,
        parents: [folderId],
      }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Không thể khởi tạo phiên tải lên Google Drive (${res.status}): ${errText.slice(0, 200)}`
    );
  }

  const uploadUrl = res.headers.get("location");
  if (!uploadUrl) {
    throw new Error("Google Drive không trả về địa chỉ upload (Location header)");
  }

  return { uploadUrl };
}

/**
 * Upload buffer trực tiếp từ server lên Google Drive (dùng cho file nhỏ / fallback).
 */
export async function uploadBufferToDrive(params: {
  tripId: string;
  tripName?: string | null;
  folder?: DriveUploadFolder;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ id: string }> {
  const accessToken = await getAccessToken();
  const folderId = await ensureTripDriveFolder(
    params.tripId,
    params.tripName,
    params.folder ?? "gallery"
  );

  const boundary = `td_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadataPart = JSON.stringify({
    name: params.fileName.slice(0, 180) || "file",
    mimeType: params.mimeType,
    parents: [folderId],
  });

  const prefix = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
    "utf-8"
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`, "utf-8");
  const multipartBody = Buffer.concat([prefix, params.buffer, suffix]);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(multipartBody.length),
      },
      body: new Uint8Array(multipartBody),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Tải tệp lên Google Drive thất bại (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { id: string };
  await makeDriveFilePublicReadable(data.id);
  return data;
}

/**
 * Cấp quyền "Anyone with the link can view" để `lh3.googleusercontent.com/d/<fileId>` và `/preview` tải nhanh trực tiếp.
 */
export async function makeDriveFilePublicReadable(fileId: string): Promise<void> {
  const accessToken = await getAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        role: "reader",
        type: "anyone",
      }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Không thể cấp quyền hiển thị cho tệp Drive (${res.status}): ${errText.slice(0, 200)}`);
  }
}

export async function readDriveFileBuffer(fileId: string): Promise<Buffer | null> {
  if (!isGoogleDriveConfigured()) return null;
  try {
    const accessToken = await getAccessToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  if (!isGoogleDriveConfigured()) return;
  try {
    const accessToken = await getAccessToken();
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );
  } catch {
    // Bỏ qua nếu file đã bị xóa trước đó trên Drive
  }
}
