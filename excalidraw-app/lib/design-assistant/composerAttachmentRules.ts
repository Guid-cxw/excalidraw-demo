import { isSupportedCanvasVideoUploadFile } from "../app/canvasUploadVideoInsert";

import type { UserMessageSegment } from "./generationOptions";

export type ComposerAttachmentKind = "image" | "video";

export const COMPOSER_IMAGE_FILE_INPUT_ACCEPT = "image/*";

const IMAGE_FILE_EXTENSIONS = new Set([
  "apng",
  "avif",
  "bmp",
  "gif",
  "jpeg",
  "jpg",
  "png",
  "svg",
  "webp",
]);

const VIDEO_FILE_EXTENSIONS = new Set(["m4v", "mov", "mp4", "webm"]);

export function normalizeAttachmentFileExts(
  fileExts: string | null | undefined,
) {
  return (fileExts ?? "")
    .split(/[,，;；\s]+/)
    .map((ext) => ext.trim().toLowerCase())
    .filter(Boolean)
    .map((ext) => (ext.includes("/") ? ext : ext.replace(/^\.+/, "")))
    .filter(Boolean);
}

export function attachmentAcceptFromFileExts(fileExts: readonly string[]) {
  if (fileExts.length === 0) {
    return COMPOSER_IMAGE_FILE_INPUT_ACCEPT;
  }
  return fileExts
    .map((ext) => (ext.includes("/") ? ext : `.${ext}`))
    .join(",");
}

export function attachmentFileMatchesExts(
  file: File,
  fileExts: readonly string[],
) {
  if (fileExts.length === 0) {
    return true;
  }
  const fileExt = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = file.type.toLowerCase();
  return fileExts.some((ext) => {
    if (ext.endsWith("/*")) {
      return mime.startsWith(ext.slice(0, -1));
    }
    if (ext.includes("/")) {
      return mime === ext;
    }
    return fileExt === ext;
  });
}

export function isSupportedImageAttachmentFile(file: File) {
  if (file.type.startsWith("image/")) {
    return true;
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_FILE_EXTENSIONS.has(ext);
}

export function fileExtsAllowImage(fileExts: readonly string[]) {
  return (
    fileExts.length === 0 ||
    fileExts.some((ext) => {
      if (ext === "image/*" || ext.startsWith("image/")) {
        return true;
      }
      return IMAGE_FILE_EXTENSIONS.has(ext);
    })
  );
}

export function fileExtsAllowVideo(fileExts: readonly string[]) {
  return (
    fileExts.length > 0 &&
    fileExts.some((ext) => {
      if (ext === "video/*" || ext.startsWith("video/")) {
        return true;
      }
      return VIDEO_FILE_EXTENSIONS.has(ext);
    })
  );
}

export function attachmentKindFromFileExts(
  fileExts: readonly string[],
): ComposerAttachmentKind {
  const allowsImage = fileExtsAllowImage(fileExts);
  const allowsVideo = fileExtsAllowVideo(fileExts);
  if (allowsVideo && !allowsImage) {
    return "video";
  }
  return "image";
}

export function resolveAttachmentUploadCount(
  count: number | null | undefined,
) {
  const n = typeof count === "number" ? count : Number(count);
  if (!Number.isFinite(n)) {
    return 0;
  }
  return Math.max(0, Math.floor(n));
}

export function isAllowedAttachmentFile(
  file: File,
  kind: ComposerAttachmentKind,
  fileExts: readonly string[],
) {
  const kindSupported =
    kind === "video"
      ? isSupportedCanvasVideoUploadFile(file)
      : isSupportedImageAttachmentFile(file);
  return kindSupported && attachmentFileMatchesExts(file, fileExts);
}

export function inferComposerChipMediaType(seg: {
  fileName: string;
  mediaType?: "image" | "video";
}): "image" | "video" {
  if (seg.mediaType === "video") {
    return "video";
  }
  const ext = seg.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (VIDEO_FILE_EXTENSIONS.has(ext)) {
    return "video";
  }
  return "image";
}

/** 历史消息复制粘贴：参考图/视频胶囊是否匹配当前附件规则 */
export function isAllowedComposerChipSegment(
  seg: { fileName: string; mediaType?: "image" | "video" },
  kind: ComposerAttachmentKind,
  fileExts: readonly string[],
) {
  const chipMedia = inferComposerChipMediaType(seg);
  if (kind === "video") {
    if (chipMedia !== "video") {
      return false;
    }
    return fileExts.length === 0 || fileExtsAllowVideo(fileExts);
  }
  if (chipMedia !== "image") {
    return false;
  }
  return fileExts.length === 0 || fileExtsAllowImage(fileExts);
}

export function filterComposerSegmentsForAttachmentRules(
  segments: readonly UserMessageSegment[],
  kind: ComposerAttachmentKind,
  fileExts: readonly string[],
  options?: { maxChips?: number },
): UserMessageSegment[] {
  const chipsAllowed = (options?.maxChips ?? 1) > 0;
  return segments.filter((seg) => {
    if (seg.type === "text" || seg.type === "mdChip") {
      return true;
    }
    if (!chipsAllowed) {
      return false;
    }
    return isAllowedComposerChipSegment(seg, kind, fileExts);
  });
}
