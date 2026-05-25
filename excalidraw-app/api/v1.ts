import { readAppV1ApiKeyFromLocalStorage } from "../utils/appClientUtils";

import type {
  ChatSkillModel,
  ModelPreferenceTab,
} from "../components/design-assistant/lib/generationOptions";

const API_V1_BASE = import.meta.env.VITE_APP_API_V1_BASE ?? "";

/** v1 接口地址（后续新增接口在此追加） */
export const API_V1 = {
  CHAT_STREAM_WBFH: `${API_V1_BASE}/api/v1/chat/stream/wbfh`,
  CHAT_STREAM_NEW: `${API_V1_BASE}/api/v1/chat/stream/new`,
  CHAT_STREAM_KJGN: `${API_V1_BASE}/api/v1/chat/stream/kjgn`,
  CHAT_MOUSE_LOG_WRITING: `${API_V1_BASE}/api/v1/chat/mouse/log/writing`,
  CHAT_MOUSE_LOG_HISTORY_LIST: `${API_V1_BASE}/api/v1/chat/mouse/log/history/list`,
  CHAT_MOUSE_LOG_HISTORY: `${API_V1_BASE}/api/v1/chat/mouse/log/history`,
  CHAT_MOUSE_LOG_HISTORY_DELETE: `${API_V1_BASE}/api/v1/chat/mouse/log/history/delete`,
  UPLOAD_SIMPLE: `${API_V1_BASE}/api/v1/upload/simple`,
} as const;

/** 仅鉴权头；multipart 等请求勿手动设 `Content-Type` 时与此合并使用 */
export function buildV1AuthHeaders(): Record<string, string> {
  const key = readAppV1ApiKeyFromLocalStorage().trim();
  if (!key) {
    return {};
  }
  return { k_key: key };
}

/** `application/json` + 鉴权头，供 v1 JSON POST 使用 */
export function v1JsonRequestHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...buildV1AuthHeaders(),
  };
}

/** wbfh `data` / 历史详情 `writing` */
export type ChatMouseLogHistoryWriting = {
  text01: string;
  text02: string;
  text03: string;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/wbfh`
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatStreamWbfhRequestBody = {
  question: string;
};

/** JSON 响应 */
export type ChatStreamWbfhApiResponse = {
  success: boolean;
  message: string;
  data: ChatMouseLogHistoryWriting | null;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/new`
// ---------------------------------------------------------------------------

/** 请求体中的出图参数（字段名与后端 JSON 一致） */
export type ChatPanelGenerationOptions = {
  model: ChatSkillModel;
  size: string;
  quality: string;
  resolution: string;
  /** 生成类型：图像模型为 `image`，视频模型为 `video`（与 {@link ModelPreferenceTab} 一致） */
  type: ModelPreferenceTab;
  /** 出视频时长（秒），与接口 `time` 字段对应 */
  time: number;
  conversationId: string;
  /** 参考图地址列表；由 `/api/v1/upload/simple` 响应 `data.viewPath` 写入 */
  image: string[];
  /** 与 `image` 同序：上传接口 `data.fileId`；无则空串以对齐下标 */
  user_upload_file_ids: string[];
};

/** 请求体 */
export type ChatStreamNewRequestBody = {
  question: string;
} & ChatPanelGenerationOptions;

/** JSON 响应 */
export type ChatStreamNewApiResponse = {
  success: boolean;
  message: string;
  data: ChatStreamNewApiData | null;
};

/** 响应 `data` */
export type ChatStreamNewApiData = {
  /** 外链图地址；设计助手对话框内 `<img>` 展示用 */
  url: string;
  /** 画布占位替换 / 拖入画布；空串表示无法插入画布 */
  dataUrl: string;
  conversationId: string;
  newConversation?: boolean;
  mouseLogId?: string;
  fileId?: string;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/kjgn`
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatStreamKjgnRequestBody = {
  question: string;
  image: string;
  id: string;
  /** 高清放大档位，如 `2k` / `4k`（与后端约定）；扩图（`id:5`）时为画幅如 `4:3` */
  size?: string;
};

/** JSON 响应 */
export type ChatStreamKjgnApiResponse =
  | { success: true; message: string; data: ChatStreamKjgnApiData }
  | { success: false; message: string; data: null };

/** 响应 `data` */
export type ChatStreamKjgnApiData = {
  Group1?: string | null;
  Group1DataUrl?: string | null;
  Group2?: KjgnGroup2ApiItem[] | null;
};

/** 响应 `data.Group2` 单条 */
export type KjgnGroup2ApiItem = {
  position: string;
  text: string;
};

/** 画布编辑浮层条目：在 {@link KjgnGroup2ApiItem} 上增加 `editTxt`（初始等于 `text`） */
export type KjgnEditTextEntry = KjgnGroup2ApiItem & {
  editTxt: string;
};

export async function postChatStreamKjgnJson(
  body: ChatStreamKjgnRequestBody,
): Promise<Extract<ChatStreamKjgnApiResponse, { success: true }>> {
  const res = await fetch(API_V1.CHAT_STREAM_KJGN, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as ChatStreamKjgnApiResponse;
  if (!res.ok || json.success !== true) {
    throw new Error(json.message ?? `请求失败 (${res.status})`);
  }
  return json;
}

/** 出图类 kjgn（非「编辑文字」）；`success === false` 时抛错。 */
export async function postChatStreamKjgn(
  body: ChatStreamKjgnRequestBody,
): Promise<ChatStreamKjgnApiData> {
  const json = await postChatStreamKjgnJson(body);
  return json.data;
}

/** 「编辑文字」：仅解析 `Group2`，不要求 `Group1` / `Group1DataUrl`。 */
export async function postChatStreamKjgnEditText(
  body: ChatStreamKjgnRequestBody,
): Promise<{ entries: KjgnEditTextEntry[] }> {
  const json = await postChatStreamKjgnJson(body);
  return { entries: normalizeKjgnGroup2ToEditEntries(json.data.Group2) };
}

/** 将接口 `Group2` 转为带 `editTxt` 的列表；`null` 与 `[]` 均视为无文案 */
export function normalizeKjgnGroup2ToEditEntries(
  group2: KjgnGroup2ApiItem[] | null | undefined,
): KjgnEditTextEntry[] {
  if (group2 == null || group2.length === 0) {
    return [];
  }
  return group2.map((item) => ({
    position: item.position,
    text: item.text,
    editTxt: item.text,
  }));
}
// ---------------------------------------------------------------------------
// POST `/api/v1/upload/simple`
// ---------------------------------------------------------------------------

/** JSON 响应 */
export type UploadSimpleResponse =
  | { success: true; message: string; data: UploadSimpleData }
  | { success: false; message: string; data: null };

/** 响应 `data` */
export type UploadSimpleData = {
  uuid: string;
  viewPath: string;
  dataBase: string;
  fileId: string;
};

/** 单文件上传（multipart，字段名 `file`），成功返回 `data` */
export async function uploadSimpleImage(file: File): Promise<UploadSimpleData> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(API_V1.UPLOAD_SIMPLE, {
    method: "POST",
    headers: buildV1AuthHeaders(),
    body,
  });
  const json = (await res.json()) as UploadSimpleResponse;
  if (!res.ok || json.success === false) {
    throw new Error(json.message ?? `上传失败 (${res.status})`);
  }
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history/list`
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatMouseLogHistoryListRequestBody = {
  page: number;
  page_size: number;
};

/** JSON 响应 */
export type ChatMouseLogHistoryListApiResponse = {
  success?: boolean;
  message?: string;
  data?: ChatMouseLogHistoryListData;
};

/** 响应 `data` */
export type ChatMouseLogHistoryListData = {
  items: ChatMouseLogHistoryItem[];
  total: number;
  page: number;
  page_size: number;
};

/** 响应 `data.items` 单条 */
export type ChatMouseLogHistoryItem = {
  id: string;
  question: string;
  size: string;
  quality: string;
  resolution: string;
  model: string;
  conversation_id: string;
  user_upload_file_ids: string;
  generated_file_id: string;
  mouse_id: string;
  create_time: string;
  create_man: string;
  update_time: string;
  update_man: string;
  writing: string;
  session_start_time: string;
  session_log_count: number;
};

export async function fetchChatMouseLogHistoryList(
  body: ChatMouseLogHistoryListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<ChatMouseLogHistoryListApiResponse> {
  const res = await fetch(API_V1.CHAT_MOUSE_LOG_HISTORY_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = (await res.json()) as ChatMouseLogHistoryListApiResponse;
  if (!res.ok || json.success === false) {
    throw new Error(json.message);
  }
  return json;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history`
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatMouseLogHistoryDetailRequestBody = {
  conversation_id: string;
  page: number;
  page_size: number;
};

/** JSON 响应 */
export type ChatMouseLogHistoryDetailApiResponse = {
  success?: boolean;
  message?: string;
  data?: ChatMouseLogHistoryDetailData;
};

/** 响应 `data` */
export type ChatMouseLogHistoryDetailData = {
  conversation_id?: string;
  items: ChatMouseLogHistoryDetailItem[];
  total: number;
  page: number;
  page_size: number;
};

/** 响应 `data.items` 中的文件（`user_upload_files` / `generated_file`） */
export type ChatMouseLogHistoryFile = {
  fileId: string;
  uuid: string;
  filePath: string;
  shareQiniuKey: string | null;
  /** 外链；设计助手对话框内 `<img>` 展示用 */
  viewPath: string;
  width: number;
  height: number;
  mimeType: string;
  originalFilename: string;
  fileSize: number;
  description: string | null;
  /** 成图 `generated_file`：拖入画布的 base64 / data URL；参考图项无此字段 */
  dataBase?: string;
};

/** 响应 `data.items` 单条（与 {@link ChatMouseLogHistoryItem} 共有字段一致） */
export type ChatMouseLogHistoryDetailItem = Omit<
  ChatMouseLogHistoryItem,
  "writing" | "session_start_time" | "session_log_count"
> & {
  writing: ChatMouseLogHistoryWriting | null;
  user_upload_files: ChatMouseLogHistoryFile[];
  /** 成图失败时可为 `null` */
  generated_file: ChatMouseLogHistoryFile | null;
};

export async function fetchChatMouseLogHistoryDetail(
  body: ChatMouseLogHistoryDetailRequestBody,
  init?: { signal?: AbortSignal },
): Promise<ChatMouseLogHistoryDetailApiResponse> {
  const res = await fetch(API_V1.CHAT_MOUSE_LOG_HISTORY, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = (await res.json()) as ChatMouseLogHistoryDetailApiResponse;
  if (!res.ok || json.success === false) {
    throw new Error(json.message ?? `对话历史详情请求失败 (${res.status})`);
  }
  return json;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history/delete`
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatMouseLogHistoryDeleteRequestBody = {
  conversation_id: string;
};

/** JSON 响应 */
export type ChatMouseLogHistoryDeleteApiResponse = {
  success?: boolean;
  message?: string;
};

export async function deleteChatMouseLogHistory(
  body: ChatMouseLogHistoryDeleteRequestBody,
): Promise<ChatMouseLogHistoryDeleteApiResponse> {
  const res = await fetch(API_V1.CHAT_MOUSE_LOG_HISTORY_DELETE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as ChatMouseLogHistoryDeleteApiResponse;
  if (!res.ok || json.success === false) {
    throw new Error(json.message ?? `删除历史对话失败 (${res.status})`);
  }
  return json;
}
