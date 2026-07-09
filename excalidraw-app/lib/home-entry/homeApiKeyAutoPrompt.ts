const HOME_API_KEY_AUTO_PROMPT_DISMISSED_KEY =
  "excalidraw-app-home-api-key-auto-prompt-dismissed";

/** 用户在本会话内关闭了首页 API Key 自动弹窗（未保存） */
export const wasHomeApiKeyAutoPromptDismissedThisSession = (): boolean => {
  try {
    return (
      sessionStorage.getItem(HOME_API_KEY_AUTO_PROMPT_DISMISSED_KEY) === "1"
    );
  } catch {
    return false;
  }
};

export const markHomeApiKeyAutoPromptDismissedThisSession = (): void => {
  try {
    sessionStorage.setItem(HOME_API_KEY_AUTO_PROMPT_DISMISSED_KEY, "1");
  } catch {
    // ignore private mode / quota
  }
};
