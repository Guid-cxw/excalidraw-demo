/** 切换历史会话时覆盖在聊天区上的毛玻璃遮罩 */
export const DesignAssistantHistoryLoading = () => (
  <div
    className="design-assistant__history-loading"
    role="status"
    aria-live="polite"
    aria-label="正在加载对话"
  >
    <span className="design-assistant__history-loading-spinner" aria-hidden />
  </div>
);
