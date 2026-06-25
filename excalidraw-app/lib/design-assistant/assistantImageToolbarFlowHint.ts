import { atom } from "../../app-jotai";

import { isDesignAssistantGeneratingPlaceholder } from "../app";

type AssistantImageToolbarFlowHintKind =
  | "edit-text"
  | "hd-upscale"
  | "expand"
  | "image-adjust";

const FLOW_HINT_MESSAGES: Record<AssistantImageToolbarFlowHintKind, string> = {
  "edit-text": "编辑文字",
  "hd-upscale": "选择放大倍数",
  expand: "选择扩展倍数",
  "image-adjust": "调整图片",
};

const formatFlowHint = (kind: AssistantImageToolbarFlowHintKind): string =>
  `${FLOW_HINT_MESSAGES[kind]}，按<kbd>Esc</kbd>退出`;

export const assistantImageToolbarFlowHintAtom = atom<string | null>(null);

export type ResolveAssistantImageToolbarFlowHintInput = {
  layout: { elementId: string } | null;
  editingTitle: boolean;
  editTextPanel: { elementId: string } | null;
  hdUpscaleForElementId: string | null;
  expandImageForElementId: string | null;
  imageAdjustForElementId: string | null;
};

export const resolveAssistantImageToolbarFlowHint = ({
  layout,
  editingTitle,
  editTextPanel,
  hdUpscaleForElementId,
  expandImageForElementId,
  imageAdjustForElementId,
}: ResolveAssistantImageToolbarFlowHintInput): string | null => {
  if (
    layout == null ||
    isDesignAssistantGeneratingPlaceholder(layout.elementId)
  ) {
    return null;
  }
  if (editingTitle) {
    return null;
  }
  if (editTextPanel != null && layout.elementId === editTextPanel.elementId) {
    return formatFlowHint("edit-text");
  }
  if (hdUpscaleForElementId === layout.elementId) {
    return formatFlowHint("hd-upscale");
  }
  if (expandImageForElementId === layout.elementId) {
    return formatFlowHint("expand");
  }
  if (imageAdjustForElementId === layout.elementId) {
    return formatFlowHint("image-adjust");
  }
  return null;
};
