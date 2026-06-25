const onClearAppV1AuthTokenHooks = new Set<() => void>();

/** 清除 v1 token 时回调（独立模块，避免 appClientUtils ↔ v1Unauthorized 循环依赖） */
export function registerOnClearAppV1AuthTokenHook(
  hook: () => void,
): () => void {
  onClearAppV1AuthTokenHooks.add(hook);
  return () => {
    onClearAppV1AuthTokenHooks.delete(hook);
  };
}

export function runOnClearAppV1AuthTokenHooks(): void {
  onClearAppV1AuthTokenHooks.forEach((hook) => hook());
}
