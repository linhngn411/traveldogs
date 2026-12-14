import test from "node:test";
import assert from "node:assert/strict";
import {
  extractDriveFileId,
  formatFileSize,
  getAttachmentMediaUrls,
  inferMimeTypeFromFile,
  makeDriveStoragePath,
} from "../src/lib/media-url.ts";

test("extractDriveFileId & makeDriveStoragePath handle gdrive prefix", () => {
  const path = makeDriveStoragePath("1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(path, "gdrive:1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(extractDriveFileId(path), "1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(extractDriveFileId("trip1/file.webp"), null);
  assert.equal(extractDriveFileId("https://abc.blob.vercel-storage.com/x.webp"), null);
});

test("getAttachmentMediaUrls resolves Drive image via lh3 and video via /preview", () => {
  const imgUrls = getAttachmentMediaUrls({
    id: "att-1",
    trip_id: "trip-1",
    storage_path: "gdrive:FILE_IMG_123",
    external_url: null,
    mime_type: "image/jpeg",
  });
  assert.equal(imgUrls.isDrive, true);
  assert.equal(imgUrls.isImage, true);
  assert.equal(imgUrls.isVideo, false);
  assert.equal(imgUrls.thumbUrl, "https://lh3.googleusercontent.com/d/FILE_IMG_123=w600");
  assert.equal(imgUrls.previewUrl, "https://lh3.googleusercontent.com/d/FILE_IMG_123=w1600");
  assert.equal(
    imgUrls.downloadUrl,
    "https://drive.google.com/uc?export=download&id=FILE_IMG_123"
  );

  const vidUrls = getAttachmentMediaUrls({
    id: "att-2",
    trip_id: "trip-1",
    storage_path: "gdrive:FILE_VID_456",
    external_url: null,
    mime_type: "video/mp4",
  });
  assert.equal(vidUrls.isDrive, true);
  assert.equal(vidUrls.isVideo, true);
  assert.equal(vidUrls.thumbUrl, "https://lh3.googleusercontent.com/d/FILE_VID_456=w600");
  assert.equal(vidUrls.embedUrl, "https://drive.google.com/file/d/FILE_VID_456/preview");
  assert.equal(vidUrls.previewUrl, "https://drive.google.com/file/d/FILE_VID_456/preview");
});

test("getAttachmentMediaUrls keeps backward compatibility for legacy blob & local files", () => {
  const legacy = getAttachmentMediaUrls({
    id: "att-3",
    trip_id: "trip-1",
    storage_path: "https://example.private.blob.vercel-storage.com/old.webp",
    external_url: null,
    mime_type: "image/webp",
  });
  assert.equal(legacy.isDrive, false);
  assert.equal(legacy.previewUrl, "/api/trips/trip-1/attachments/att-3");
  assert.equal(legacy.thumbUrl, "/api/trips/trip-1/attachments/att-3");
});

test("inferMimeTypeFromFile handles missing browser MIME for HEIC & MOV", () => {
  assert.equal(inferMimeTypeFromFile({ type: "", name: "IMG_1234.HEIC" }), "image/heic");
  assert.equal(inferMimeTypeFromFile({ type: "", name: "clip.mov" }), "video/quicktime");
  assert.equal(inferMimeTypeFromFile({ type: "image/jpg", name: "a.jpg" }), "image/jpeg");
});

test("formatFileSize formats bytes cleanly", () => {
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(1536), "1.5 KB");
  assert.equal(formatFileSize(10 * 1024 * 1024), "10.0 MB");
});
