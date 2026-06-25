import type { ChatStreamNewUserQuoteMdItem } from "../../api/v1";
import type { UserMessageSegment } from "./generationOptions";

/** 在 contentEditable 输入区内联插入附件 chip */
export type DesignAssistantFooterAttachment = {
  insertLoadingChip: (fileName: string) => HTMLElement | null;
  replaceWithUploadedImage: (
    chipEl: HTMLElement,
    viewPath: string,
    fileName: string,
    fileId?: string,
    mediaType?: "image" | "video",
  ) => void;
  removeChip: (chipEl: HTMLElement) => void;
};

export function truncateFileName(name: string, maxLength = 16): string {
  const trimmedName = name.trim();
  if (trimmedName.length <= maxLength) {
    return trimmedName;
  }
  return `${trimmedName.slice(0, Math.max(1, maxLength - 1))}…`;
}

export function snapshotComposerSegments(
  composer: HTMLElement,
): UserMessageSegment[] {
  const segments: UserMessageSegment[] = [];
  const pushText = (raw: string) => {
    const s = raw.replace(/\u200b/g, "").replace(/\s+\n/g, "\n");
    if (s.length === 0) {
      return;
    }
    const last = segments[segments.length - 1];
    if (last?.type === "text") {
      last.text += s;
    } else {
      segments.push({ type: "text", text: s });
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }
    const el = node as HTMLElement;
    if (el.classList.contains("design-assistant__composer-caret-tail")) {
      for (
        let childNode = el.firstChild;
        childNode;
        childNode = childNode.nextSibling
      ) {
        walk(childNode);
      }
      return;
    }
    if (el.classList.contains("design-assistant__inline-image-chip")) {
      if (
        el.classList.contains("design-assistant__inline-image-chip--loading") ||
        el.classList.contains("design-assistant__inline-image-chip--ghost")
      ) {
        return;
      }
      const viewPath =
        el.getAttribute("data-da-view-path")?.trim() ??
        el.dataset.daViewPath?.trim() ??
        "";
      const fileId =
        el.getAttribute("data-da-file-id")?.trim() ??
        el.dataset.daFileId?.trim() ??
        "";
      const canvasElementId =
        el.getAttribute("data-da-canvas-element-id")?.trim() ??
        el.dataset.daCanvasElementId?.trim() ??
        "";
      const mediaType =
        el.getAttribute("data-da-media-type")?.trim() ??
        el.dataset.daMediaType?.trim() ??
        "";
      const nameEl = el.querySelector(
        ".design-assistant__inline-image-chip__name",
      );
      const fileName =
        nameEl?.getAttribute("title")?.trim() ||
        nameEl?.textContent?.trim() ||
        "image";
      if (viewPath) {
        segments.push({
          type: "chip",
          viewPath,
          fileName,
          ...(canvasElementId ? { canvasElementId } : {}),
          ...(mediaType === "video" ? { mediaType: "video" } : {}),
          ...(fileId ? { fileId } : {}),
        });
      }
      return;
    }
    if (el.classList.contains("design-assistant__inline-md-chip")) {
      if (
        el.classList.contains("design-assistant__inline-md-chip--ghost")
      ) {
        return;
      }
      const mdName =
        el.getAttribute("data-da-md-name")?.trim() ??
        el.dataset.daMdName?.trim() ??
        "";
      const mdTxt =
        el.getAttribute("data-da-md-txt") ??
        el.dataset.daMdTxt ??
        "";
      const canvasElementId =
        el.getAttribute("data-da-canvas-element-id")?.trim() ??
        el.dataset.daCanvasElementId?.trim() ??
        "";
      if (mdName || mdTxt) {
        segments.push({
          type: "mdChip",
          mdName,
          mdTxt,
          ...(canvasElementId ? { canvasElementId } : {}),
        });
      }
      return;
    }
    for (
      let childNode = el.firstChild;
      childNode;
      childNode = childNode.nextSibling
    ) {
      walk(childNode);
    }
  };

  for (
    let childNode = composer.firstChild;
    childNode;
    childNode = childNode.nextSibling
  ) {
    walk(childNode);
  }

  return segments;
}

/** 输入区是否无有效文字（ghost/loading 胶囊不计入；已固化 chip 不影响判定） */
export function isComposerTextEmpty(composer: HTMLElement): boolean {
  const segments = snapshotComposerSegments(composer);
  if (segments.length === 0) {
    return true;
  }
  return segments.every((s) => s.type === "text" && !s.text.trim());
}

/** 是否显示占位提示（无文字且无内联胶囊，含虚化 ghost） */
export function shouldShowComposerPlaceholder(composer: HTMLElement): boolean {
  return (
    isComposerTextEmpty(composer) &&
    countComposerInlineImageChips(composer) === 0 &&
    countComposerInlineMdChips(composer) === 0
  );
}

/** 与 innerText 不同：忽略零宽符、空段落与 caret-tail 残留 */
export function getComposerDraftText(composer: HTMLElement): string {
  return snapshotComposerSegments(composer)
    .filter(
      (s): s is UserMessageSegment & { type: "text" } => s.type === "text",
    )
    .map((s) => s.text)
    .join("");
}

/** 输入区纯文字上限（附件 / MD 胶囊不计入） */
export const COMPOSER_MAX_TEXT_LENGTH = 1200;

/** 当前选区内纯文字长度（不含附件 / MD 胶囊） */
export function getComposerSelectedTextLength(composer: HTMLElement): number {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) {
    return 0;
  }
  const range = sel.getRangeAt(0);
  if (!composer.contains(range.commonAncestorContainer)) {
    return 0;
  }
  const container = document.createElement("div");
  container.appendChild(range.cloneContents());
  return getComposerDraftText(container).length;
}

/** 当前光标处还可输入的纯文字长度（替换选区时计入将被删去的文字） */
export function getComposerRemainingTextCapacity(
  composer: HTMLElement,
  maxLength: number = COMPOSER_MAX_TEXT_LENGTH,
): number {
  const currentLength = getComposerDraftText(composer).length;
  const selectedLength = getComposerSelectedTextLength(composer);
  return Math.max(0, maxLength - currentLength + selectedLength);
}

/** 将待插入文字截断至剩余容量 */
export function truncateTextToComposerRemainingCapacity(
  text: string,
  composer: HTMLElement,
  maxLength: number = COMPOSER_MAX_TEXT_LENGTH,
): string {
  return text.slice(0, getComposerRemainingTextCapacity(composer, maxLength));
}

/** 超出上限时保留附件 / MD 胶囊，截断纯文字并恢复 caret */
export function enforceComposerMaxTextLength(
  composer: HTMLElement,
  maxLength: number = COMPOSER_MAX_TEXT_LENGTH,
  savedRangeRef?: { current: Range | null },
): boolean {
  const draftText = getComposerDraftText(composer);
  if (draftText.length <= maxLength) {
    return false;
  }

  const hadFocus = document.activeElement === composer;
  const truncatedText = draftText.slice(0, maxLength);
  const imageChips = listComposerInlineImageChips(composer);
  const mdChips = listComposerInlineMdChips(composer);

  composer.replaceChildren();
  for (const chip of imageChips) {
    composer.appendChild(chip);
  }
  for (const chip of mdChips) {
    composer.appendChild(chip);
  }
  if (truncatedText) {
    composer.appendChild(document.createTextNode(truncatedText));
  }
  const tail = createComposerCaretTailElement();
  composer.appendChild(tail);

  if (hadFocus && savedRangeRef) {
    focusCaretInTail(tail, savedRangeRef);
  }

  return true;
}

const COMPOSER_TEXT_INSERT_INPUT_TYPES = new Set([
  "insertText",
  "insertFromPaste",
  "insertFromDrop",
  "insertLineBreak",
  "insertParagraph",
  "insertReplacementText",
]);

/** beforeinput：阻止会导致纯文字超出上限的输入（删除 / 撤销 / IME 组字不计） */
export function shouldPreventComposerTextInput(
  composer: HTMLElement,
  event: InputEvent,
  maxLength: number = COMPOSER_MAX_TEXT_LENGTH,
): boolean {
  if (event.isComposing) {
    return false;
  }

  const inputType = event.inputType;
  if (
    inputType === "insertCompositionText" ||
    inputType.startsWith("delete") ||
    inputType === "historyUndo" ||
    inputType === "historyRedo"
  ) {
    return false;
  }

  if (!COMPOSER_TEXT_INSERT_INPUT_TYPES.has(inputType)) {
    return false;
  }

  const currentLength = getComposerDraftText(composer).length;
  const selectedLength = getComposerSelectedTextLength(composer);
  const incomingLength =
    inputType === "insertLineBreak" || inputType === "insertParagraph"
      ? 1
      : (event.data ?? "").length;

  if (inputType === "insertFromPaste" && incomingLength === 0) {
    return false;
  }

  return currentLength - selectedLength + incomingLength > maxLength;
}

export type ComposerDraftSyncResult = {
  draftText: string;
  showPlaceholder: boolean;
  inlineImageChipCount: number;
  videoFileChipCount: number;
};

/** 归一化 DOM、截断超长文字并刷新滚动；返回同步后的输入区状态 */
export function applyComposerDraftSync(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
): ComposerDraftSyncResult {
  normalizeComposerTextWhenEmpty(composer, savedRangeRef);
  normalizeComposerChipsBeforeText(composer, savedRangeRef);
  enforceComposerMaxTextLength(
    composer,
    COMPOSER_MAX_TEXT_LENGTH,
    savedRangeRef,
  );
  scrollComposerCaretIntoView(composer);
  return {
    draftText: getComposerDraftText(composer),
    showPlaceholder: shouldShowComposerPlaceholder(composer),
    inlineImageChipCount: countComposerInlineImageChips(composer),
    videoFileChipCount: countComposerVideoFileChips(composer),
  };
}

/** IME 组字过程中：仅跟随光标滚动，不改动 DOM / 字数 */
export function applyComposerDraftSyncImePreview(composer: HTMLElement): void {
  scrollComposerCaretIntoView(composer);
}

function ensureComposerCaretTail(composer: HTMLElement): HTMLElement {
  let tail = composer.querySelector<HTMLElement>(
    ".design-assistant__composer-caret-tail",
  );
  if (!tail) {
    tail = document.createElement("span");
    tail.className = "design-assistant__composer-caret-tail";
    tail.appendChild(document.createTextNode("\u200b"));
    composer.appendChild(tail);
  }
  return tail;
}

/**
 * 删光文字后清理 contentEditable 残留（br、caret-tail、空文本节点等），
 * 保留内联图胶囊；聚焦时恢复 caret-tail 供光标定位。
 */
export function normalizeComposerTextWhenEmpty(
  composer: HTMLElement,
  savedRangeRef?: { current: Range | null },
): boolean {
  if (!isComposerTextEmpty(composer)) {
    return false;
  }

  const hadFocus = document.activeElement === composer;
  const imageChips = Array.from(
    composer.querySelectorAll<HTMLElement>(INLINE_IMAGE_CHIP_SELECTOR),
  );
  const mdChips = Array.from(
    composer.querySelectorAll<HTMLElement>(INLINE_MD_CHIP_SELECTOR),
  );
  for (const chip of [...imageChips, ...mdChips]) {
    chip.remove();
  }
  composer.replaceChildren();
  for (const chip of imageChips) {
    composer.appendChild(chip);
  }
  for (const chip of mdChips) {
    composer.appendChild(chip);
  }

  if (hadFocus && savedRangeRef) {
    const tail = ensureComposerCaretTail(composer);
    focusCaretInTail(tail, savedRangeRef);
  }

  return true;
}

export function hasComposerSegmentsContent(
  segments: readonly UserMessageSegment[],
): boolean {
  return segments.some(
    (s) =>
      (s.type === "text" && s.text.trim().length > 0) ||
      s.type === "chip" ||
      s.type === "mdChip",
  );
}

/** 与编辑器 DOM 中已就绪参考图胶囊顺序一致 */
export function composerAttachmentImagePairFromDom(composer: HTMLElement): {
  image: string[];
  video: string[];
  user_upload_file_ids: string[];
  file_id_names: { file_id: string; file_name: string }[];
} {
  const image: string[] = [];
  const video: string[] = [];
  const user_upload_file_ids: string[] = [];
  const file_id_names: { file_id: string; file_name: string }[] = [];
  for (const seg of snapshotComposerSegments(composer)) {
    if (seg.type === "chip") {
      const fileId = seg.fileId?.trim() ?? "";
      if (seg.mediaType === "video") {
        video.push(seg.viewPath);
      } else {
        image.push(seg.viewPath);
      }
      user_upload_file_ids.push(fileId);
      file_id_names.push({
        file_id: fileId,
        file_name: seg.canvasElementId ? seg.fileName.trim() : "",
      });
    }
  }
  return { image, video, user_upload_file_ids, file_id_names };
}

/** 从输入区已固化 MD 胶囊组装 `user_quote_md`（最多一项） */
export function composerUserQuoteMdFromDom(
  composer: HTMLElement,
): ChatStreamNewUserQuoteMdItem[] {
  for (const chip of listComposerInlineMdChips(composer)) {
    if (chip.classList.contains("design-assistant__inline-md-chip--ghost")) {
      continue;
    }
    const md_name =
      chip.getAttribute("data-da-md-name")?.trim() ??
      chip.dataset.daMdName?.trim() ??
      "";
    const md_txt =
      chip.getAttribute("data-da-md-txt") ?? chip.dataset.daMdTxt ?? "";
    if (md_name || md_txt) {
      return [{ md_name, md_txt }];
    }
  }
  return [];
}

export function countComposerInlineMdChips(composer: HTMLElement): number {
  return composer.querySelectorAll(INLINE_MD_CHIP_SELECTOR).length;
}

export function countSolidComposerInlineMdChips(
  composer: HTMLElement,
): number {
  return listComposerInlineMdChips(composer).filter(
    (chip) => !chip.classList.contains("design-assistant__inline-md-chip--ghost"),
  ).length;
}

export function canInsertComposerMdChip(composer: HTMLElement): boolean {
  return countSolidComposerInlineMdChips(composer) < 1;
}

export function listComposerInlineMdChips(composer: HTMLElement): HTMLElement[] {
  return Array.from(
    composer.querySelectorAll<HTMLElement>(INLINE_MD_CHIP_SELECTOR),
  );
}

function isInlineMdChip(el: Element | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.classList.contains("design-assistant__inline-md-chip")
  );
}

function isComposerInlineChip(el: Element | null): el is HTMLElement {
  return isInlineImageChip(el) || isInlineMdChip(el);
}

const GHOST_CHIP_SELECTOR = ".design-assistant__inline-image-chip--ghost";
const INLINE_IMAGE_CHIP_SELECTOR = ".design-assistant__inline-image-chip";
const GHOST_MD_CHIP_SELECTOR = ".design-assistant__inline-md-chip--ghost";
const INLINE_MD_CHIP_SELECTOR = ".design-assistant__inline-md-chip";
export const COMPOSER_CARET_TAIL_CLASS = "design-assistant__composer-caret-tail";

export function countComposerInlineImageChips(composer: HTMLElement): number {
  return composer.querySelectorAll(INLINE_IMAGE_CHIP_SELECTOR).length;
}

/** 已就绪的视频附件胶囊数量（不含 loading / ghost） */
export function countComposerVideoFileChips(composer: HTMLElement): number {
  return listComposerInlineImageChips(composer).filter((chip) => {
    if (
      chip.classList.contains("design-assistant__inline-image-chip--loading") ||
      chip.classList.contains("design-assistant__inline-image-chip--ghost")
    ) {
      return false;
    }
    return readComposerChipMediaType(chip) === "video";
  }).length;
}

/** 不含虚化 ghost 占位胶囊，用于判断是否还能插入画布选中占位 */
export function countSolidComposerInlineImageChips(
  composer: HTMLElement,
): number {
  return listComposerInlineImageChips(composer).filter(
    (chip) => !chip.classList.contains("design-assistant__inline-image-chip--ghost"),
  ).length;
}

export function canInsertComposerGhostImageChip(
  composer: HTMLElement,
  maxChips: number,
): boolean {
  if (maxChips <= 0) {
    return false;
  }
  return countSolidComposerInlineImageChips(composer) < maxChips;
}

export function listComposerInlineImageChips(
  composer: HTMLElement,
): HTMLElement[] {
  return Array.from(
    composer.querySelectorAll<HTMLElement>(INLINE_IMAGE_CHIP_SELECTOR),
  );
}

export function canInsertComposerInlineImageChip(
  composer: HTMLElement,
  maxChips: number,
): boolean {
  return countComposerInlineImageChips(composer) < maxChips;
}

function isInlineImageChip(el: Element | null): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.classList.contains("design-assistant__inline-image-chip")
  );
}

function isComposerCaretTail(el: Element | null): boolean {
  return (
    el instanceof HTMLElement &&
    el.classList.contains("design-assistant__composer-caret-tail")
  );
}

/** Backspace：光标紧邻的前一个内联图胶囊（contentEditable=false 需手动删） */
export function findInlineImageChipBeforeCaret(
  composer: HTMLElement,
): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return null;
  }

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const textNode = startContainer as Text;
    if (startOffset > 0) {
      const parent = textNode.parentElement;
      if (
        isComposerCaretTail(parent) &&
        startOffset === 1 &&
        textNode.textContent === "\u200b"
      ) {
        return null;
      }
      return null;
    }

    const parent = textNode.parentElement;
    if (parent && isComposerCaretTail(parent)) {
      const prev = parent.previousElementSibling;
      if (isInlineImageChip(prev)) {
        return prev;
      }
    }

    let prev: Node | null = textNode.previousSibling;
    if (!prev && parent && parent !== composer) {
      prev = parent.previousSibling;
    }
    if (prev instanceof HTMLElement && isInlineImageChip(prev)) {
      return prev;
    }
    return null;
  }

  if (startContainer === composer) {
    const prev = composer.childNodes[startOffset - 1];
    if (prev instanceof HTMLElement && isInlineImageChip(prev)) {
      return prev;
    }
    if (prev instanceof HTMLElement && isComposerCaretTail(prev)) {
      const chip = prev.previousElementSibling;
      if (isInlineImageChip(chip)) {
        return chip;
      }
    }
  }

  return null;
}

function findInlineChipBeforeCaret(
  composer: HTMLElement,
  matcher: (el: Element | null) => el is HTMLElement,
): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return null;
  }

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const textNode = startContainer as Text;
    if (startOffset > 0) {
      const parent = textNode.parentElement;
      if (
        isComposerCaretTail(parent) &&
        startOffset === 1 &&
        textNode.textContent === "\u200b"
      ) {
        return null;
      }
      return null;
    }

    const parent = textNode.parentElement;
    if (parent && isComposerCaretTail(parent)) {
      const prev = parent.previousElementSibling;
      if (matcher(prev)) {
        return prev;
      }
    }

    let prev: Node | null = textNode.previousSibling;
    if (!prev && parent && parent !== composer) {
      prev = parent.previousSibling;
    }
    if (prev instanceof HTMLElement && matcher(prev)) {
      return prev;
    }
    return null;
  }

  if (startContainer === composer) {
    const prev = composer.childNodes[startOffset - 1];
    if (prev instanceof HTMLElement && matcher(prev)) {
      return prev;
    }
    if (prev instanceof HTMLElement && isComposerCaretTail(prev)) {
      const chip = prev.previousElementSibling;
      if (chip instanceof HTMLElement && matcher(chip)) {
        return chip;
      }
    }
  }

  return null;
}

/** Backspace：光标紧邻的前一个内联 MD 胶囊 */
export function findInlineMdChipBeforeCaret(
  composer: HTMLElement,
): HTMLElement | null {
  return findInlineChipBeforeCaret(composer, isInlineMdChip);
}

/** Delete：光标紧邻的后一个内联图胶囊 */
export function findInlineImageChipAfterCaret(
  composer: HTMLElement,
): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return null;
  }

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const textNode = startContainer as Text;
    const len = textNode.textContent?.length ?? 0;
    if (startOffset < len) {
      return null;
    }

    const parent = textNode.parentElement;
    if (parent && isComposerCaretTail(parent)) {
      const next = parent.nextElementSibling;
      if (isInlineImageChip(next)) {
        return next;
      }
    }

    let next: Node | null = textNode.nextSibling;
    if (!next && parent && parent !== composer) {
      next = parent.nextSibling;
    }
    if (next instanceof HTMLElement && isInlineImageChip(next)) {
      return next;
    }
    return null;
  }

  if (startContainer === composer) {
    const next = composer.childNodes[startOffset];
    if (next instanceof HTMLElement && isInlineImageChip(next)) {
      return next;
    }
  }

  return null;
}

function findInlineChipAfterCaret(
  composer: HTMLElement,
  matcher: (el: Element | null) => el is HTMLElement,
): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return null;
  }

  const { startContainer, startOffset } = range;

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const textNode = startContainer as Text;
    const len = textNode.textContent?.length ?? 0;
    if (startOffset < len) {
      return null;
    }

    const parent = textNode.parentElement;
    if (parent && isComposerCaretTail(parent)) {
      const next = parent.nextElementSibling;
      if (matcher(next)) {
        return next;
      }
    }

    let next: Node | null = textNode.nextSibling;
    if (!next && parent && parent !== composer) {
      next = parent.nextSibling;
    }
    if (next instanceof HTMLElement && matcher(next)) {
      return next;
    }
    return null;
  }

  if (startContainer === composer) {
    const next = composer.childNodes[startOffset];
    if (next instanceof HTMLElement && matcher(next)) {
      return next;
    }
  }

  return null;
}

/** Delete：光标紧邻的后一个内联 MD 胶囊 */
export function findInlineMdChipAfterCaret(
  composer: HTMLElement,
): HTMLElement | null {
  return findInlineChipAfterCaret(composer, isInlineMdChip);
}

export function findInlineMdChipsIntersectingSelection(
  composer: HTMLElement,
): HTMLElement[] {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return [];
  }
  const range = sel.getRangeAt(0);
  if (range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return [];
  }
  return listComposerInlineMdChips(composer).filter((chip) => {
    try {
      return range.intersectsNode(chip);
    } catch {
      return false;
    }
  });
}

export function findInlineImageChipsIntersectingSelection(
  composer: HTMLElement,
): HTMLElement[] {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return [];
  }
  const range = sel.getRangeAt(0);
  if (range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return [];
  }
  return Array.from(
    composer.querySelectorAll<HTMLElement>(INLINE_IMAGE_CHIP_SELECTOR),
  ).filter((chip) => {
    try {
      return range.intersectsNode(chip);
    } catch {
      return false;
    }
  });
}

/** 删除当前选区内的文字（不含 contentEditable=false 的胶囊，需另行移除） */
export function deleteTextInComposerSelection(composer: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel?.rangeCount) {
    return false;
  }
  const range = sel.getRangeAt(0);
  if (range.collapsed || !composer.contains(range.commonAncestorContainer)) {
    return false;
  }
  try {
    range.deleteContents();
    return true;
  } catch {
    return false;
  }
}

export function focusCaretAfterRemovingComposerChip(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
  insertAfter: Node | null,
) {
  let tail: HTMLElement | null = null;
  if (insertAfter instanceof HTMLElement && !isComposerCaretTail(insertAfter)) {
    const maybeTail = insertAfter.nextElementSibling;
    if (maybeTail instanceof HTMLElement && isComposerCaretTail(maybeTail)) {
      tail = maybeTail;
    } else {
      tail = document.createElement("span");
      tail.className = "design-assistant__composer-caret-tail";
      tail.appendChild(document.createTextNode("\u200b"));
      insertAfter.after(tail);
    }
  } else {
    tail = composer.querySelector<HTMLElement>(
      ".design-assistant__composer-caret-tail",
    );
    if (!tail) {
      tail = document.createElement("span");
      tail.className = "design-assistant__composer-caret-tail";
      tail.appendChild(document.createTextNode("\u200b"));
      composer.appendChild(tail);
    }
  }

  if (!tail) {
    return;
  }
  composer.focus({ preventScroll: true });
  focusCaretInTail(tail, savedRangeRef);
}

export function findComposerGhostImageChip(
  composer: HTMLElement,
  elementId?: string,
): HTMLElement | null {
  const nodes = composer.querySelectorAll<HTMLElement>(GHOST_CHIP_SELECTOR);
  if (nodes.length === 0) {
    return null;
  }
  if (elementId) {
    for (const node of nodes) {
      const id =
        node.getAttribute("data-da-canvas-element-id")?.trim() ??
        node.dataset.daCanvasElementId?.trim() ??
        "";
      if (id === elementId) {
        return node;
      }
    }
    return null;
  }
  return nodes[0] ?? null;
}

export function removeComposerGhostImageChips(composer: HTMLElement): void {
  composer.querySelectorAll(GHOST_CHIP_SELECTOR).forEach((node) => {
    node.remove();
  });
}

/** 是否存在文字段落在某个内联胶囊之前（含 caret-tail 内的文字） */
export function composerHasTextBeforeInlineImageChip(
  composer: HTMLElement,
): boolean {
  let seenText = false;
  for (const child of composer.childNodes) {
    if (child instanceof HTMLElement && isComposerInlineChip(child)) {
      if (seenText) {
        return true;
      }
      continue;
    }
    if (child instanceof HTMLElement && isComposerCaretTail(child)) {
      const text = (child.textContent ?? "").replace(/\u200b/g, "");
      if (text.length > 0) {
        seenText = true;
      }
      continue;
    }
    const text = (child.textContent ?? "").replace(/\u200b/g, "");
    if (text.length > 0) {
      seenText = true;
    }
  }
  return false;
}

/** 将所有附件 chip 移到最前（保持添加顺序），文字与 caret-tail 置于其后 */
export function normalizeComposerChipsBeforeText(
  composer: HTMLElement,
  savedRangeRef?: { current: Range | null },
): boolean {
  if (!composerHasTextBeforeInlineImageChip(composer)) {
    return false;
  }

  const hadFocus = document.activeElement === composer;
  const imageChips = listComposerInlineImageChips(composer);
  const mdChips = listComposerInlineMdChips(composer);
  const draftText = getComposerDraftText(composer);

  composer.replaceChildren();
  for (const chip of imageChips) {
    composer.appendChild(chip);
  }
  for (const chip of mdChips) {
    composer.appendChild(chip);
  }
  if (draftText) {
    composer.appendChild(document.createTextNode(draftText));
  }
  const tail = createComposerCaretTailElement();
  composer.appendChild(tail);

  if (hadFocus && savedRangeRef) {
    focusCaretInTail(tail, savedRangeRef);
  }

  return true;
}

function findComposerAttachmentChipInsertBefore(
  composer: HTMLElement,
): ChildNode | null {
  for (const child of composer.childNodes) {
    if (child instanceof HTMLElement && isComposerInlineChip(child)) {
      continue;
    }
    return child;
  }
  return null;
}

/**
 * 在输入区最前（已有附件之后）插入附件 chip；新附件按添加顺序排在已有附件之后、文字之前。
 */
export function insertComposerAttachmentChip(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
  chip: ChildNode,
  options?: { focusComposer?: boolean },
): HTMLElement | null {
  const existingChips = listComposerInlineImageChips(composer);
  const lastChip = existingChips[existingChips.length - 1] ?? null;
  if (lastChip) {
    lastChip.after(chip);
  } else {
    const insertBefore = findComposerAttachmentChipInsertBefore(composer);
    if (insertBefore) {
      composer.insertBefore(chip, insertBefore);
    } else {
      composer.appendChild(chip);
    }
  }

  normalizeComposerChipsBeforeText(composer, savedRangeRef);

  composer
    .querySelectorAll<HTMLElement>(`.${COMPOSER_CARET_TAIL_CLASS}`)
    .forEach((tail, index, tails) => {
      if (index < tails.length - 1) {
        tail.remove();
      }
    });

  const tail = ensureComposerCaretTail(composer);

  if (options?.focusComposer !== false) {
    composer.focus({ preventScroll: true });
    focusCaretInTail(tail, savedRangeRef);
  }

  return tail;
}

export function insertComposerNodeAtSavedRange(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
  node: ChildNode,
  options?: { deleteRangeContents?: boolean; focusComposer?: boolean },
): HTMLElement | null {
  let range: Range;
  const saved = savedRangeRef.current;
  if (saved && composer.contains(saved.commonAncestorContainer)) {
    range = saved.cloneRange();
  } else {
    range = document.createRange();
    range.selectNodeContents(composer);
    range.collapse(false);
  }

  if (!range.collapsed) {
    range.collapse(true);
  }

  if (options?.deleteRangeContents !== false) {
    try {
      range.deleteContents();
    } catch {
      // Range 可能因并发 DOM 变化失效
    }
  }

  try {
    range.insertNode(node);
  } catch {
    return null;
  }

  const tail = document.createElement("span");
  tail.className = "design-assistant__composer-caret-tail";
  tail.appendChild(document.createTextNode("\u200b"));
  try {
    node.after(tail);
  } catch {
    node.remove();
    return null;
  }

  if (options?.focusComposer !== false) {
    composer.focus({ preventScroll: true });
    focusCaretInTail(tail, savedRangeRef);
  }
  return tail;
}

function appendInlineChipThumbContent(
  thumbWrap: HTMLElement,
  options: { mediaType?: "image" | "video"; previewSrc?: string },
) {
  if (options.mediaType === "video") {
    const videoBadge = document.createElement("span");
    videoBadge.className = "design-assistant__inline-image-chip__video-badge";
    videoBadge.setAttribute("aria-hidden", "true");
    videoBadge.textContent = "▶";
    thumbWrap.appendChild(videoBadge);
    return;
  }

  const img = document.createElement("img");
  img.className = "design-assistant__inline-image-chip__thumb";
  img.alt = "";
  img.draggable = false;
  img.src = options.previewSrc?.trim() ?? "";
  thumbWrap.appendChild(img);
}

export function readComposerChipMediaType(
  chip: HTMLElement,
): "image" | "video" {
  return chip.getAttribute("data-da-media-type")?.trim() === "video" ||
    chip.dataset.daMediaType?.trim() === "video"
    ? "video"
    : "image";
}

export function buildGhostCanvasImageChip(params: {
  elementId: string;
  previewSrc?: string;
  fileName: string;
  viewPath?: string;
  fileId?: string;
  mediaType?: "image" | "video";
}): HTMLElement {
  const mediaType = params.mediaType ?? "image";
  const chip = document.createElement("span");
  chip.className =
    "design-assistant__inline-image-chip design-assistant__inline-image-chip--ghost";
  chip.contentEditable = "false";
  chip.setAttribute("data-da-inline-image", "1");
  chip.setAttribute("data-da-canvas-element-id", params.elementId);
  if (mediaType === "video") {
    chip.setAttribute("data-da-media-type", "video");
  }
  if (params.viewPath?.trim()) {
    chip.setAttribute("data-da-view-path", params.viewPath.trim());
  }
  if (params.fileId?.trim()) {
    chip.setAttribute("data-da-file-id", params.fileId.trim());
  }

  const thumbWrap = document.createElement("span");
  thumbWrap.className = "design-assistant__inline-image-chip__thumb-wrap";
  appendInlineChipThumbContent(thumbWrap, {
    mediaType,
    previewSrc: params.previewSrc,
  });

  const nameEl = document.createElement("span");
  nameEl.className = "design-assistant__inline-image-chip__name";
  nameEl.textContent = truncateFileName(params.fileName);
  nameEl.title = params.fileName;

  chip.append(thumbWrap, nameEl);
  return chip;
}

function appendInlineMdChipGlyph(thumbWrap: HTMLElement) {
  const glyph = document.createElement("span");
  glyph.className = "design-assistant__inline-md-chip__glyph";
  glyph.setAttribute("aria-hidden", "true");
  glyph.textContent = "MD";
  thumbWrap.appendChild(glyph);
}

export function buildGhostCanvasMdChip(params: {
  elementId: string;
  mdName: string;
  mdTxt?: string;
}): HTMLElement {
  const chip = document.createElement("span");
  chip.className =
    "design-assistant__inline-md-chip design-assistant__inline-md-chip--ghost";
  chip.contentEditable = "false";
  chip.setAttribute("data-da-inline-md", "1");
  chip.setAttribute("data-da-canvas-element-id", params.elementId);
  chip.setAttribute("data-da-md-name", params.mdName);
  if (params.mdTxt != null) {
    chip.setAttribute("data-da-md-txt", params.mdTxt);
  }

  const thumbWrap = document.createElement("span");
  thumbWrap.className = "design-assistant__inline-md-chip__thumb-wrap";
  appendInlineMdChipGlyph(thumbWrap);

  const nameEl = document.createElement("span");
  nameEl.className = "design-assistant__inline-md-chip__name";
  nameEl.textContent = truncateFileName(params.mdName);
  nameEl.title = params.mdName;

  chip.append(thumbWrap, nameEl);
  return chip;
}

export function buildSolidCanvasMdChip(params: {
  elementId: string;
  mdName: string;
  mdTxt: string;
}): HTMLElement {
  const chip = document.createElement("span");
  chip.className =
    "design-assistant__inline-md-chip design-assistant__inline-md-chip--ready";
  chip.contentEditable = "false";
  chip.setAttribute("data-da-inline-md", "1");
  chip.setAttribute("data-da-canvas-element-id", params.elementId);
  chip.setAttribute("data-da-md-name", params.mdName);
  chip.setAttribute("data-da-md-txt", params.mdTxt);

  const thumbWrap = document.createElement("span");
  thumbWrap.className = "design-assistant__inline-md-chip__thumb-wrap";
  appendInlineMdChipGlyph(thumbWrap);

  const nameEl = document.createElement("span");
  nameEl.className = "design-assistant__inline-md-chip__name";
  nameEl.textContent = truncateFileName(params.mdName);
  nameEl.title = params.mdName;

  chip.append(thumbWrap, nameEl);
  return chip;
}

export function findComposerGhostMdChip(
  composer: HTMLElement,
  elementId?: string,
): HTMLElement | null {
  const nodes = composer.querySelectorAll<HTMLElement>(GHOST_MD_CHIP_SELECTOR);
  if (nodes.length === 0) {
    return null;
  }
  if (elementId) {
    for (const node of nodes) {
      const id =
        node.getAttribute("data-da-canvas-element-id")?.trim() ??
        node.dataset.daCanvasElementId?.trim() ??
        "";
      if (id === elementId) {
        return node;
      }
    }
    return null;
  }
  return nodes[0] ?? null;
}

export function removeComposerGhostMdChips(composer: HTMLElement): void {
  composer.querySelectorAll(GHOST_MD_CHIP_SELECTOR).forEach((node) => {
    node.remove();
  });
}

/**
 * 在附件胶囊之后、文字之前插入 MD 胶囊；输入区最多一个 MD 胶囊。
 */
export function insertComposerMdChip(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
  chip: ChildNode,
  options?: { focusComposer?: boolean },
): HTMLElement | null {
  const existingMdChips = listComposerInlineMdChips(composer);
  for (const existing of existingMdChips) {
    existing.remove();
  }

  const imageChips = listComposerInlineImageChips(composer);
  const lastImageChip = imageChips[imageChips.length - 1] ?? null;
  if (lastImageChip) {
    lastImageChip.after(chip);
  } else {
    const insertBefore = findComposerAttachmentChipInsertBefore(composer);
    if (insertBefore) {
      composer.insertBefore(chip, insertBefore);
    } else {
      composer.appendChild(chip);
    }
  }

  normalizeComposerChipsBeforeText(composer, savedRangeRef);

  composer
    .querySelectorAll<HTMLElement>(`.${COMPOSER_CARET_TAIL_CLASS}`)
    .forEach((tail, index, tails) => {
      if (index < tails.length - 1) {
        tail.remove();
      }
    });

  const tail = ensureComposerCaretTail(composer);

  if (options?.focusComposer !== false) {
    composer.focus({ preventScroll: true });
    focusCaretInTail(tail, savedRangeRef);
  }

  return tail;
}

export const INLINE_MD_CHIP_CLEAR_CLASS =
  "design-assistant__inline-md-chip__clear";

const mdChipClearButtonCleanup = new WeakMap<HTMLElement, () => void>();

export function attachInlineMdChipClearButton(
  chipEl: HTMLElement,
  onRemove: (chipEl: HTMLElement) => void,
): void {
  if (chipEl.classList.contains("design-assistant__inline-md-chip--ghost")) {
    return;
  }

  mdChipClearButtonCleanup.get(chipEl)?.();
  mdChipClearButtonCleanup.delete(chipEl);

  let btn = chipEl.querySelector<HTMLButtonElement>(
    `.${INLINE_MD_CHIP_CLEAR_CLASS}`,
  );
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = INLINE_MD_CHIP_CLEAR_CLASS;
    btn.setAttribute("aria-label", "移除 MD 引用");
    btn.textContent = "×";
    chipEl.appendChild(btn);
  }

  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onRemove(chipEl);
  };
  btn.addEventListener("click", onClick);
  mdChipClearButtonCleanup.set(chipEl, () => {
    btn.removeEventListener("click", onClick);
  });
}

export function detachInlineMdChipClearButton(chipEl: HTMLElement): void {
  mdChipClearButtonCleanup.get(chipEl)?.();
  mdChipClearButtonCleanup.delete(chipEl);
  chipEl.querySelector(`.${INLINE_MD_CHIP_CLEAR_CLASS}`)?.remove();
}

/** 输入区出现纵向滚动时，将当前光标滚入可视区域 */
export function scrollComposerCaretIntoView(composer: HTMLElement): void {
  if (composer.scrollHeight <= composer.clientHeight) {
    return;
  }

  const scrollCaret = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount) {
      return;
    }
    const range = sel.getRangeAt(0);
    if (!composer.contains(range.commonAncestorContainer)) {
      return;
    }

    const composerRect = composer.getBoundingClientRect();
    const padding = 6;
    let caretTop: number;
    let caretBottom: number;

    const clientRects = Array.from(range.getClientRects());
    if (clientRects.length > 0) {
      caretTop = Math.min(...clientRects.map((rect) => rect.top));
      caretBottom = Math.max(...clientRects.map((rect) => rect.bottom));
    } else {
      const fallbackRect = range.getBoundingClientRect();
      if (fallbackRect.width === 0 && fallbackRect.height === 0) {
        const marker = document.createElement("span");
        marker.textContent = "\u200b";
        const markerRange = range.cloneRange();
        markerRange.collapse(true);
        try {
          markerRange.insertNode(marker);
          const markerRect = marker.getBoundingClientRect();
          caretTop = markerRect.top;
          caretBottom = markerRect.bottom;
        } finally {
          marker.remove();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else {
        caretTop = fallbackRect.top;
        caretBottom = fallbackRect.bottom;
      }
    }

    if (caretBottom > composerRect.bottom - padding) {
      composer.scrollTop += caretBottom - composerRect.bottom + padding;
    } else if (caretTop < composerRect.top + padding) {
      composer.scrollTop -= composerRect.top - caretTop + padding;
    }
  };

  requestAnimationFrame(scrollCaret);
}

export function focusCaretInTail(
  tail: HTMLElement,
  savedRangeRef: { current: Range | null },
) {
  const textNode = tail.firstChild;
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) {
    return;
  }
  const sel = window.getSelection();
  if (!sel) {
    return;
  }
  const nr = document.createRange();
  nr.setStart(textNode, textNode.textContent?.length ?? 0);
  nr.collapse(true);
  sel.removeAllRanges();
  sel.addRange(nr);
  savedRangeRef.current = nr.cloneRange();
  const composer = tail.closest<HTMLElement>(".design-assistant__editable");
  if (composer) {
    scrollComposerCaretIntoView(composer);
  }
}

const chipInlinePreviewCleanup = new WeakMap<HTMLElement, () => void>();
const chipClearButtonCleanup = new WeakMap<HTMLElement, () => void>();

export const INLINE_IMAGE_CHIP_CLEAR_CLASS =
  "design-assistant__inline-image-chip__clear";

/** hover 时在胶囊上显示清除按钮（ghost 占位胶囊除外） */
export function attachInlineImageChipClearButton(
  chipEl: HTMLElement,
  onRemove: (chipEl: HTMLElement) => void,
): void {
  if (
    chipEl.classList.contains("design-assistant__inline-image-chip--ghost")
  ) {
    return;
  }

  chipClearButtonCleanup.get(chipEl)?.();
  chipClearButtonCleanup.delete(chipEl);

  let btn = chipEl.querySelector<HTMLButtonElement>(
    `.${INLINE_IMAGE_CHIP_CLEAR_CLASS}`,
  );
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = INLINE_IMAGE_CHIP_CLEAR_CLASS;
    btn.setAttribute("aria-label", "移除附件");
    btn.textContent = "×";
    chipEl.appendChild(btn);
  }

  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    removeInlineImagePreview();
    onRemove(chipEl);
  };
  btn.addEventListener("click", onClick);
  chipClearButtonCleanup.set(chipEl, () => {
    btn.removeEventListener("click", onClick);
  });
}

export function detachInlineImageChipClearButton(chipEl: HTMLElement): void {
  chipClearButtonCleanup.get(chipEl)?.();
  chipClearButtonCleanup.delete(chipEl);
  chipEl.querySelector(`.${INLINE_IMAGE_CHIP_CLEAR_CLASS}`)?.remove();
}

/** 为输入区内所有非 ghost 胶囊绑定清除按钮（粘贴/恢复等批量插入后调用） */
export function wireComposerInlineImageChipRemoveControls(
  composer: HTMLElement,
  onRemove: (chipEl: HTMLElement) => void,
): void {
  for (const chip of listComposerInlineImageChips(composer)) {
    if (
      !chip.classList.contains("design-assistant__inline-image-chip--ghost")
    ) {
      attachInlineImageChipClearButton(chip, onRemove);
    }
  }
}

type InlineImagePreviewLayer = {
  root: HTMLElement;
  anchor: HTMLElement;
  hideTimer: number | null;
};

let inlineImagePreviewLayer: InlineImagePreviewLayer | null = null;

export function removeInlineImagePreview() {
  if (inlineImagePreviewLayer?.hideTimer) {
    clearTimeout(inlineImagePreviewLayer.hideTimer);
  }
  inlineImagePreviewLayer?.root.remove();
  inlineImagePreviewLayer = null;
}

function scheduleRemoveInlineImagePreview(delayMs = 80) {
  if (!inlineImagePreviewLayer) {
    return;
  }
  if (inlineImagePreviewLayer.hideTimer) {
    clearTimeout(inlineImagePreviewLayer.hideTimer);
  }
  inlineImagePreviewLayer.hideTimer = window.setTimeout(() => {
    removeInlineImagePreview();
  }, delayMs);
}

function positionInlineImagePreview(root: HTMLElement, anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 10;
  root.style.visibility = "hidden";
  root.style.left = "0";
  root.style.top = "0";
  const rw = root.offsetWidth;
  const rh = root.offsetHeight;
  let left = rect.left + rect.width / 2 - rw / 2;
  left = Math.max(margin, Math.min(left, vw - rw - margin));
  let top = rect.bottom + margin;
  if (top + rh > vh - margin) {
    top = Math.max(margin, rect.top - margin - rh);
  }
  root.style.left = `${left}px`;
  root.style.top = `${top}px`;
  root.style.visibility = "visible";
}

function showInlineImagePreview(anchorEl: HTMLElement, imageSrc: string) {
  if (inlineImagePreviewLayer?.hideTimer) {
    clearTimeout(inlineImagePreviewLayer.hideTimer);
    inlineImagePreviewLayer.hideTimer = null;
  }
  if (inlineImagePreviewLayer && inlineImagePreviewLayer.anchor !== anchorEl) {
    inlineImagePreviewLayer.root.remove();
    inlineImagePreviewLayer = null;
  }
  if (inlineImagePreviewLayer?.anchor === anchorEl) {
    return;
  }

  const root = document.createElement("div");
  root.className = "design-assistant__inline-image-preview";
  if (document.querySelector(".excalidraw.theme--dark")) {
    root.classList.add("design-assistant__inline-image-preview--dark");
  }
  root.setAttribute("role", "presentation");

  const inner = document.createElement("div");
  inner.className = "design-assistant__inline-image-preview__inner";

  const img = document.createElement("img");
  img.className = "design-assistant__inline-image-preview__img";
  img.src = imageSrc;
  img.alt = "";

  inner.appendChild(img);
  root.appendChild(inner);
  document.body.appendChild(root);

  inlineImagePreviewLayer = {
    root,
    anchor: anchorEl,
    hideTimer: null,
  };

  const place = () => positionInlineImagePreview(root, anchorEl);
  img.addEventListener("load", place, { once: true });
  requestAnimationFrame(place);
}

export function attachInlineImageChipHoverPreview(
  chipEl: HTMLElement,
  imageSrc: string,
) {
  chipEl.classList.add("design-assistant__inline-image-chip--ready");

  const onEnter = () => {
    showInlineImagePreview(chipEl, imageSrc);
  };
  const onLeave = () => {
    scheduleRemoveInlineImagePreview(70);
  };

  chipEl.addEventListener("mouseenter", onEnter);
  chipEl.addEventListener("mouseleave", onLeave);

  chipInlinePreviewCleanup.set(chipEl, () => {
    chipEl.removeEventListener("mouseenter", onEnter);
    chipEl.removeEventListener("mouseleave", onLeave);
    if (inlineImagePreviewLayer?.anchor === chipEl) {
      removeInlineImagePreview();
    }
  });
}

export function detachInlineImageChipHoverPreview(chipEl: HTMLElement) {
  chipInlinePreviewCleanup.get(chipEl)?.();
  chipInlinePreviewCleanup.delete(chipEl);
}

/** 历史消息复制 / 输入框粘贴：携带完整片段（含参考图 viewPath） */
export const DA_COMPOSER_CLIPBOARD_MIME =
  "application/x-excalidraw-design-assistant-composer+json";

const DA_COMPOSER_CLIPBOARD_PAYLOAD_ATTR = "data-da-composer-payload";
const DA_COMPOSER_CLIPBOARD_PAYLOAD_VERSION = 1 as const;

type ComposerClipboardPayload = {
  v: typeof DA_COMPOSER_CLIPBOARD_PAYLOAD_VERSION;
  segments: UserMessageSegment[];
};

function isUserMessageSegmentArray(value: unknown): value is UserMessageSegment[] {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every((seg) => {
    if (!seg || typeof seg !== "object") {
      return false;
    }
    if (seg.type === "text") {
      return typeof seg.text === "string";
    }
    if (seg.type === "chip") {
      return (
        typeof seg.viewPath === "string" &&
        seg.viewPath.trim().length > 0 &&
        typeof seg.fileName === "string"
      );
    }
    if (seg.type === "mdChip") {
      return (
        typeof seg.mdName === "string" &&
        typeof seg.mdTxt === "string" &&
        (seg.mdName.trim().length > 0 || seg.mdTxt.trim().length > 0)
      );
    }
    return false;
  });
}

function parseComposerClipboardPayload(raw: string): UserMessageSegment[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed as ComposerClipboardPayload).v !==
        DA_COMPOSER_CLIPBOARD_PAYLOAD_VERSION
    ) {
      return null;
    }
    const segments = (parsed as ComposerClipboardPayload).segments;
    return isUserMessageSegmentArray(segments) ? segments : null;
  } catch {
    return null;
  }
}

function serializeComposerClipboardPayload(
  segments: readonly UserMessageSegment[],
): string {
  const payload: ComposerClipboardPayload = {
    v: DA_COMPOSER_CLIPBOARD_PAYLOAD_VERSION,
    segments: [...segments],
  };
  return encodeURIComponent(JSON.stringify(payload));
}

/** 仅文本段 + 胶囊文件名，供外部应用粘贴 */
export function userMessageSegmentsToPlainCopyText(
  segments: readonly UserMessageSegment[],
): string {
  const parts: string[] = [];
  for (const seg of segments) {
    if (seg.type === "text") {
      parts.push(seg.text);
    } else if (seg.type === "mdChip") {
      parts.push(seg.mdName);
    } else {
      parts.push(seg.fileName);
    }
  }
  return parts.join("");
}

function segmentsToComposerClipboardHtml(
  segments: readonly UserMessageSegment[],
): string {
  const payload = serializeComposerClipboardPayload(segments);
  return `<div ${DA_COMPOSER_CLIPBOARD_PAYLOAD_ATTR}="${payload}"></div>`;
}

export function buildReadyInlineImageChipEl(params: {
  viewPath: string;
  fileName: string;
  fileId?: string;
  canvasElementId?: string;
  mediaType?: "image" | "video";
  onRemove?: (chipEl: HTMLElement) => void;
}): HTMLElement {
  const viewPath = params.viewPath.trim();
  const fileName = params.fileName.trim() || "image";

  const chip = document.createElement("span");
  chip.className = "design-assistant__inline-image-chip";
  chip.contentEditable = "false";
  chip.setAttribute("data-da-inline-image", "1");
  chip.setAttribute("data-da-view-path", viewPath);
  if (params.canvasElementId?.trim()) {
    chip.setAttribute(
      "data-da-canvas-element-id",
      params.canvasElementId.trim(),
    );
  }
  if (params.fileId?.trim()) {
    chip.setAttribute("data-da-file-id", params.fileId.trim());
  }
  if (params.mediaType === "video") {
    chip.setAttribute("data-da-media-type", "video");
  }

  const thumbWrap = document.createElement("span");
  thumbWrap.className = "design-assistant__inline-image-chip__thumb-wrap";
  appendInlineChipThumbContent(thumbWrap, {
    mediaType: params.mediaType,
    previewSrc: viewPath,
  });

  const nameEl = document.createElement("span");
  nameEl.className = "design-assistant__inline-image-chip__name";
  nameEl.textContent = truncateFileName(fileName);
  nameEl.title = fileName;

  chip.append(thumbWrap, nameEl);
  if (params.mediaType !== "video") {
    attachInlineImageChipHoverPreview(chip, viewPath);
  }
  if (params.onRemove) {
    attachInlineImageChipClearButton(chip, params.onRemove);
  }
  return chip;
}

/** 在输入区光标处插入历史消息的文本与参考图胶囊 */
export function insertComposerSegmentsAtSavedRange(
  composer: HTMLElement,
  segments: readonly UserMessageSegment[],
  savedRangeRef: { current: Range | null },
  options: {
    maxChips: number;
    ignoreChipLimit?: boolean;
  },
): boolean {
  if (segments.length === 0) {
    return false;
  }

  let inserted = false;
  for (const seg of segments) {
    if (seg.type === "text") {
      if (!seg.text) {
        continue;
      }
      const tail = insertComposerNodeAtSavedRange(
        composer,
        savedRangeRef,
        document.createTextNode(seg.text),
      );
      if (!tail) {
        return inserted;
      }
      inserted = true;
      continue;
    }

    if (seg.type === "mdChip") {
      if (!canInsertComposerMdChip(composer)) {
        continue;
      }
      const chip = buildSolidCanvasMdChip({
        elementId: seg.canvasElementId?.trim() ?? "",
        mdName: seg.mdName,
        mdTxt: seg.mdTxt,
      });
      const tail = insertComposerMdChip(composer, savedRangeRef, chip, {
        focusComposer: false,
      });
      if (!tail) {
        return inserted;
      }
      inserted = true;
      continue;
    }

    if (
      !options.ignoreChipLimit &&
      !canInsertComposerInlineImageChip(composer, options.maxChips)
    ) {
      continue;
    }

    const chip = buildReadyInlineImageChipEl(seg);
    const tail = insertComposerAttachmentChip(
      composer,
      savedRangeRef,
      chip,
      { focusComposer: false },
    );
    if (!tail) {
      return inserted;
    }
    inserted = true;
  }

  if (inserted) {
    normalizeComposerChipsBeforeText(composer, savedRangeRef);
  }

  return inserted;
}

export function createComposerCaretTailElement(): HTMLSpanElement {
  const tail = document.createElement("span");
  tail.className = COMPOSER_CARET_TAIL_CLASS;
  tail.appendChild(document.createTextNode("\u200b"));
  return tail;
}

/** 清空输入区并插入 caret tail，光标落在 tail 内 */
export function resetComposerWithCaretTail(
  composer: HTMLElement,
  savedRangeRef: { current: Range | null },
): HTMLSpanElement {
  composer.replaceChildren();
  const tail = createComposerCaretTailElement();
  composer.appendChild(tail);
  const range = document.createRange();
  range.selectNodeContents(tail);
  range.collapse(true);
  savedRangeRef.current = range;
  return tail;
}

/** 在空输入区按 segment 顺序插入首页带入的图文 */
export function insertComposerSegmentsIntoEmptyComposer(
  composer: HTMLElement,
  segments: readonly UserMessageSegment[],
  savedRangeRef: { current: Range | null },
  options: {
    maxChips: number;
    ignoreChipLimit?: boolean;
  },
): boolean {
  if (segments.length === 0) {
    return false;
  }
  resetComposerWithCaretTail(composer, savedRangeRef);
  return insertComposerSegmentsAtSavedRange(
    composer,
    segments,
    savedRangeRef,
    options,
  );
}

export function parseComposerSegmentsFromClipboardData(
  dt: DataTransfer,
): UserMessageSegment[] | null {
  if (dt.types.includes(DA_COMPOSER_CLIPBOARD_MIME)) {
    const fromMime = parseComposerClipboardPayload(
      dt.getData(DA_COMPOSER_CLIPBOARD_MIME),
    );
    if (fromMime) {
      return fromMime;
    }
  }

  const html = dt.getData("text/html");
  if (html) {
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const marker = doc.querySelector(`[${DA_COMPOSER_CLIPBOARD_PAYLOAD_ATTR}]`);
      const encoded = marker?.getAttribute(DA_COMPOSER_CLIPBOARD_PAYLOAD_ATTR);
      if (encoded) {
        const fromAttr = parseComposerClipboardPayload(
          decodeURIComponent(encoded),
        );
        if (fromAttr) {
          return fromAttr;
        }
      }

      const fromDom = snapshotComposerSegmentsFromHtmlRoot(doc.body);
      if (fromDom.length > 0) {
        return fromDom;
      }
    } catch {
      // fall through
    }
  }

  return null;
}

function snapshotComposerSegmentsFromHtmlRoot(
  root: ParentNode,
): UserMessageSegment[] {
  const segments: UserMessageSegment[] = [];
  const pushText = (raw: string) => {
    const s = raw.replace(/\u200b/g, "").replace(/\s+\n/g, "\n");
    if (s.length === 0) {
      return;
    }
    const last = segments[segments.length - 1];
    if (last?.type === "text") {
      last.text += s;
    } else {
      segments.push({ type: "text", text: s });
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }
    const el = node as HTMLElement;
    if (el.classList.contains("design-assistant__inline-image-chip")) {
      const viewPath =
        el.getAttribute("data-da-view-path")?.trim() ??
        el.dataset.daViewPath?.trim() ??
        "";
      if (!viewPath) {
        return;
      }
      const fileId =
        el.getAttribute("data-da-file-id")?.trim() ??
        el.dataset.daFileId?.trim() ??
        "";
      const canvasElementId =
        el.getAttribute("data-da-canvas-element-id")?.trim() ??
        el.dataset.daCanvasElementId?.trim() ??
        "";
      const mediaType =
        el.getAttribute("data-da-media-type")?.trim() ??
        el.dataset.daMediaType?.trim() ??
        "";
      const nameEl = el.querySelector(
        ".design-assistant__inline-image-chip__name",
      );
      const fileName =
        nameEl?.getAttribute("title")?.trim() ||
        nameEl?.textContent?.trim() ||
        "image";
      segments.push({
        type: "chip",
        viewPath,
        fileName,
        ...(canvasElementId ? { canvasElementId } : {}),
        ...(mediaType === "video" ? { mediaType: "video" } : {}),
        ...(fileId ? { fileId } : {}),
      });
      return;
    }
    if (el.classList.contains("design-assistant__inline-md-chip")) {
      const mdName =
        el.getAttribute("data-da-md-name")?.trim() ??
        el.dataset.daMdName?.trim() ??
        "";
      const mdTxt =
        el.getAttribute("data-da-md-txt") ?? el.dataset.daMdTxt ?? "";
      const canvasElementId =
        el.getAttribute("data-da-canvas-element-id")?.trim() ??
        el.dataset.daCanvasElementId?.trim() ??
        "";
      if (mdName || mdTxt) {
        segments.push({
          type: "mdChip",
          mdName,
          mdTxt,
          ...(canvasElementId ? { canvasElementId } : {}),
        });
      }
      return;
    }
    for (let child = el.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
  };

  for (let child = root.firstChild; child; child = child.nextSibling) {
    walk(child);
  }

  return segments;
}

export async function writeUserMessageSegmentsToClipboard(
  segments: readonly UserMessageSegment[],
): Promise<void> {
  const plain = userMessageSegmentsToPlainCopyText(segments);
  const html = segmentsToComposerClipboardHtml(segments);
  const json = JSON.stringify({
    v: DA_COMPOSER_CLIPBOARD_PAYLOAD_VERSION,
    segments: [...segments],
  } satisfies ComposerClipboardPayload);

  const items: Record<string, Blob> = {
    "text/plain": new Blob([plain], { type: "text/plain" }),
    "text/html": new Blob([html], { type: "text/html" }),
    [DA_COMPOSER_CLIPBOARD_MIME]: new Blob([json], {
      type: DA_COMPOSER_CLIPBOARD_MIME,
    }),
  };

  try {
    await navigator.clipboard.write([new ClipboardItem(items)]);
    return;
  } catch {
    // 部分浏览器拒绝自定义 MIME，退化为 html + plain
  }

  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": items["text/plain"],
        "text/html": items["text/html"],
      }),
    ]);
    return;
  } catch {
    await navigator.clipboard.writeText(plain);
  }
}
