export type ToastVariant = "success" | "warning" | "error" | "info";

/** 未显式指定 variant 时，根据文案推断展示样式 */
export function inferToastVariant(message: string): ToastVariant {
  if (
    /失败|错误|无法|不能|无效|解密|unable|failed|error|invalid|decrypt/i.test(
      message,
    )
  ) {
    return "error";
  }
  if (/不超过|请勿|警告|warning|limit|exceed/i.test(message)) {
    return "warning";
  }
  if (/成功|已保存|已复制|完成|saved|copied|added/i.test(message)) {
    return "success";
  }
  return "success";
}

export function toastMessageToText(message: unknown): string {
  if (typeof message === "string") {
    return message;
  }
  if (message == null) {
    return "";
  }
  if (typeof message === "number" || typeof message === "boolean") {
    return String(message);
  }
  return "";
}
