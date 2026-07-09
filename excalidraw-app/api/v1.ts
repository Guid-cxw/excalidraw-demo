import { buildV1AuthorizationHeaderValue } from "../lib/app/appClientUtils";
import {
  isAppUserLoggedIn,
  normalizeAppV1UserBalance,
  updateAppV1UserBalanceFromApi,
} from "../lib/app/appUser";
import {
  isV1UnauthorizedRedirectError,
  v1Fetch,
} from "../lib/app/v1Unauthorized";
import { encryptHbApiKeyForBind } from "../lib/app/hbApiKeyEncryption";
import { redirectToHomeEntry } from "../lib/home-entry/homeEntryNav";

import { API_V1 } from "./v1Endpoints";

import type { ModelPreferenceTab } from "../lib/app/hbTemplateDictionaries";

/** v1 请求头：Bearer 鉴权；默认带 `Content-Type: application/json`（multipart / GET 传 `{ json: false }`） */
export function v1JsonRequestHeaders(options?: {
  json?: boolean;
}): Record<string, string> {
  const authorization = buildV1AuthorizationHeaderValue();
  const headers: Record<string, string> = authorization
    ? { Authorization: authorization }
    : {};
  if (options?.json !== false) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

/** 将 fetch / JSON 解析等技术错误转为用户可读文案 */
export function formatV1RequestError(
  error: unknown,
  fallback = "请求失败，请稍后重试",
): string {
  if (isV1UnauthorizedRedirectError(error)) {
    return "";
  }
  if (error instanceof TypeError) {
    return "无法连接服务器，请检查网络或接口配置";
  }
  if (!(error instanceof Error)) {
    return fallback;
  }
  const msg = error.message.trim();
  if (!msg) {
    return fallback;
  }
  if (
    /unexpected end of json input/i.test(msg) ||
    /failed to execute 'json'/i.test(msg) ||
    /服务器返回空响应|服务器返回格式异常/.test(msg)
  ) {
    return "服务器返回异常，请稍后重试";
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return "无法连接服务器，请检查网络或接口配置";
  }
  return msg;
}

async function readV1JsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text.trim()) {
    throw new Error(res.ok ? "服务器返回空响应" : `请求失败 (${res.status})`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(res.ok ? "服务器返回格式异常" : `请求失败 (${res.status})`);
  }
}

type V1ApiJsonBody = {
  success?: boolean;
  message?: string;
};

/** HTTP 非 2xx 或 `success !== true` 时抛错（统一 v1 JSON 接口成功判定） */
export function assertV1ApiSuccess(
  res: Response,
  json: V1ApiJsonBody,
  fallbackMessage: string,
): asserts json is V1ApiJsonBody & { success: true } {
  if (!res.ok || json.success !== true) {
    throw new Error(
      json.message?.trim() || `${fallbackMessage} (${res.status})`,
    );
  }
}

/** wbfh `data` / 历史详情 `writing` */
export type ChatMouseLogHistoryWriting = {
  text01: string;
  text02: string;
  text03: string;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/wbfh` — 设计助手文案接口，返回 text01/02/03 等展示文案
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatStreamWbfhRequestBody = {
  question: string;
  /** 当前画布 HB 项目 id（`excalidraw-active-project-id`） */
  hbProjectId: string;
};

/** JSON 响应 */
export type ChatStreamWbfhApiResponse = {
  success: boolean;
  message: string;
  data: ChatMouseLogHistoryWriting | null;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/new` — 设计助手主出图/出视频接口，返回成图 url 与画布 dataUrl
// ---------------------------------------------------------------------------

/** 请求体中的出图参数（字段名与后端 JSON 一致；`size` 仅在 {@link ChatStreamNewRequestBody} 提交时按 `type` 取值） */
export type ChatPanelGenerationOptions = {
  model: string;
  /** 图片模型画幅（tpcc） */
  imageSize: string;
  /** 视频模型画幅（spcc） */
  videoSize: string;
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
  /** 当前画布 HB 项目 id（`excalidraw-active-project-id`） */
  hbProjectId: string;
};

/** `stream/new` 对话来源：1 设计助手对话框，2 画布生成器；省略或 null 等同 1 */
export type ChatStreamNewChatType = 1 | 2;

/** 引用画布 MD 文档项（`user_quote_md`） */
export type ChatStreamNewUserQuoteMdItem = {
  md_name: string;
  md_txt: string;
};

/** 请求体 */
export type ChatStreamNewRequestBody = {
  question: string;
  /** 对话来源：1 对话框，2 生成器；省略或 null 等同 1 */
  chat_type?: ChatStreamNewChatType | null;
  /** 选中的 skills 配置 id；未选择时为空串 */
  skillsConfigId: string;
  /** 视频类 skills 上传的视频附件地址列表 */
  video: string[];
  /** 与所有附件同序：附件上传文件名称为空串，画布图片为图片名称 */
  file_id_names: {
    file_id: string;
    file_name: string;
  }[];
  /** 引用画布 MD 文档；输入区最多一个 MD 胶囊 */
  user_quote_md?: ChatStreamNewUserQuoteMdItem[];
  /** 提交画幅：图像取 `imageSize`，视频取 `videoSize` */
  size: string;
} & Omit<ChatPanelGenerationOptions, "imageSize" | "videoSize">;

/** JSON 响应 */
export type ChatStreamNewApiResponse = {
  success: boolean;
  message: string;
  data: ChatStreamNewApiData | null;
};

/** `stream/new` 生成结果类型：1 图片，2 视频，3 Markdown */
export type ChatStreamNewApiDataType = 1 | 2 | 3;

/** 响应 `data` */
export type ChatStreamNewApiData = {
  url: string;
  dataUrl: string;
  type: ChatStreamNewApiDataType;
  skillsType?: number | null;
  balance?: number;
  balance_points?: number;
  conversationId: string;
  newConversation?: boolean;
  mouseLogId?: string;
  fileId?: string;
  /** 选中 skills 时的展示名；实时对话气泡优先于模型名 */
  skillsName?: string | null;
};

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/stream/kjgn` — 画布快捷功能（高清放大、扩图、编辑文字等）
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatStreamKjgnRequestBody = {
  question: string;
  image: string;
  id: string;
  /** 当前画布 HB 项目 id（`excalidraw-active-project-id`） */
  hbProjectId: string;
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
  /** 出图文件 id，写入 IndexedDB `files-db` 时作为 `BinaryFileData.id` */
  fileId?: string | null;
  balance?: number;
  balance_points?: number;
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
  const res = await v1Fetch(API_V1.CHAT_STREAM_KJGN, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = await readV1JsonResponse<ChatStreamKjgnApiResponse>(res);
  assertV1ApiSuccess(res, json, "请求失败");
  updateAppV1UserBalanceFromApi({
    balance: json.data.balance,
    balance_points: json.data.balance_points,
  });
  return json;
}

/** 有外链 `Group1` 时必须带 `fileId`，否则无法写入 IndexedDB。 */
function assertKjgnImageFileId(data: ChatStreamKjgnApiData): void {
  const group1 = data.Group1?.trim();
  if (group1 && !data.fileId?.trim()) {
    throw new Error("接口未返回 fileId，无法保存图片");
  }
}

/** 出图类 kjgn（非「编辑文字」）；`success === false` 时抛错。 */
export async function postChatStreamKjgn(
  body: ChatStreamKjgnRequestBody,
): Promise<ChatStreamKjgnApiData> {
  const json = await postChatStreamKjgnJson(body);
  assertKjgnImageFileId(json.data);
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
// POST `/api/v1/upload/simple` — 单文件上传，返回 viewPath / fileId 等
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
  const res = await v1Fetch(API_V1.UPLOAD_SIMPLE, {
    method: "POST",
    headers: v1JsonRequestHeaders({ json: false }),
    body,
  });
  const json = await readV1JsonResponse<UploadSimpleResponse>(res);
  assertV1ApiSuccess(res, json, "上传失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history/list` — 分页拉取项目下的对话历史列表
// ---------------------------------------------------------------------------

/** 请求体 */
export type ChatMouseLogHistoryListRequestBody = {
  page: number;
  page_size: number;
  hbProjectId: string;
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
  time?: number | null;
  skillsType?: number | null;
  model: string;
  /** 技能书名称；历史渲染时优先于 `model` 展示名 */
  skillsName?: string | null;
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

/** `history/list` 非 200 并已触发回首页时抛出，调用方勿结束全屏加载态 */
export class ChatMouseLogHistoryListRedirectError extends Error {
  constructor(message?: string) {
    super(message ?? "history list redirect");
    this.name = "ChatMouseLogHistoryListRedirectError";
  }
}

export const isChatMouseLogHistoryListRedirectError = (
  error: unknown,
): error is ChatMouseLogHistoryListRedirectError =>
  error instanceof ChatMouseLogHistoryListRedirectError;

const throwHistoryListRedirectError = (
  res: Response,
  message?: string,
): never => {
  redirectToHomeEntry({ force: true });
  throw new ChatMouseLogHistoryListRedirectError(
    message ?? `请求失败 (${res.status})`,
  );
};

const parseChatMouseLogHistoryListBody = (
  res: Response,
  text: string,
): ChatMouseLogHistoryListApiResponse => {
  if (!text.trim()) {
    if (!res.ok) {
      throwHistoryListRedirectError(res);
    }
    throw new Error("服务器返回空响应");
  }
  let json: ChatMouseLogHistoryListApiResponse;
  try {
    json = JSON.parse(text) as ChatMouseLogHistoryListApiResponse;
  } catch {
    if (!res.ok) {
      throwHistoryListRedirectError(res);
    }
    throw new Error("服务器返回格式异常");
  }
  if (!res.ok) {
    throwHistoryListRedirectError(
      res,
      json.message ?? `请求失败 (${res.status})`,
    );
  }
  return json;
};

export async function fetchChatMouseLogHistoryList(
  body: ChatMouseLogHistoryListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<ChatMouseLogHistoryListApiResponse> {
  const res = await v1Fetch(API_V1.CHAT_MOUSE_LOG_HISTORY_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = parseChatMouseLogHistoryListBody(res, await res.text());
  if (json.success !== true) {
    throw new Error(json.message?.trim() || "对话历史列表请求失败");
  }
  return json;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history` — 按 conversation_id 拉取单条对话详情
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
  /** 历史输出类型；`text` 时使用 `markdown_text` 渲染为 Markdown */
  type?: string;
  /** `type=text` 的历史 Markdown 文本 */
  markdown_text?: string | null;
  writing: ChatMouseLogHistoryWriting | null;
  user_upload_files: ChatMouseLogHistoryFile[];
  /** 引用画布 MD 文档；与 `stream/new` 的 `user_quote_md` 一致 */
  user_quote_md?: ChatStreamNewUserQuoteMdItem[];
  /** 成图失败时可为 `null` */
  generated_file: ChatMouseLogHistoryFile | null;
};

export async function fetchChatMouseLogHistoryDetail(
  body: ChatMouseLogHistoryDetailRequestBody,
  init?: { signal?: AbortSignal },
): Promise<ChatMouseLogHistoryDetailApiResponse> {
  const res = await v1Fetch(API_V1.CHAT_MOUSE_LOG_HISTORY, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<ChatMouseLogHistoryDetailApiResponse>(
    res,
  );
  assertV1ApiSuccess(res, json, "对话历史详情请求失败");
  return json;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/chat/mouse/log/history/delete` — 删除指定 conversation 的对话历史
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
  const res = await v1Fetch(API_V1.CHAT_MOUSE_LOG_HISTORY_DELETE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = await readV1JsonResponse<ChatMouseLogHistoryDeleteApiResponse>(
    res,
  );
  assertV1ApiSuccess(res, json, "删除历史对话失败");
  return json;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/template/list_by_type` — 按类型拉取配置字典（画幅、清晰度、模型等）
// ---------------------------------------------------------------------------

/** 请求体 `type` 允许的模型字典编码 */
export const HB_TEMPLATE_MODEL_DICT_TYPES = ["tpmx", "spmx"] as const;

export type HbTemplateModelDictType =
  typeof HB_TEMPLATE_MODEL_DICT_TYPES[number];

/** 模型项内关联的子字典编码（画幅 / 清晰度 / 时长） */
export type HbTemplateEmbeddedDictType =
  | "tpcc"
  | "qxd"
  | "spcc"
  | "spqxd"
  | "sc";

/** 请求体：`type` 仅支持模型字典编码（`tpmx` / `spmx`） */
export type HbTemplateListByTypeRequestBody = {
  type: HbTemplateModelDictType;
};

/** 模型项内关联的子字典条目（画幅 / 清晰度 / 时长） */
export type HbTemplateModelDictOptionItem = {
  id: string;
  title: string;
  type: HbTemplateEmbeddedDictType;
};

/**
 * 响应 `data.list` 单条。
 * - 仅返回模型字典：`title` 为 `model` 字段值，`copywriting` 为展示名，`file_id` 为图标 URL
 * - 画幅 / 清晰度 / 时长从模型项内 `mx_*` 与 `mx_*_list` 派生
 */
export type HbTemplateItem = {
  id: string;
  create_man: string;
  create_time: string;
  update_man: string;
  update_time: string;
  title: string;
  copywriting: string;
  type: HbTemplateModelDictType;
  file_id: string | null;
  px?: number | null;
  file_upload_count: number | null;
  file_types?: string | null;
  file_exts: string | null;
  mx_tpcc?: string | null;
  mx_qxd?: string | null;
  mx_spcc?: string | null;
  mx_spqxd?: string | null;
  mx_sc?: string | null;
  mx_tpcc_list?: HbTemplateModelDictOptionItem[] | null;
  mx_qxd_list?: HbTemplateModelDictOptionItem[] | null;
  mx_spcc_list?: HbTemplateModelDictOptionItem[] | null;
  mx_spqxd_list?: HbTemplateModelDictOptionItem[] | null;
  mx_sc_list?: HbTemplateModelDictOptionItem[] | null;
};

/** JSON 响应（字典接口约定 `data` 必有） */
export type HbTemplateListByTypeApiResponse = {
  success: boolean;
  message: string;
  data: HbTemplateListByTypeData;
};

/** 响应 `data` */
export type HbTemplateListByTypeData = {
  list: HbTemplateItem[];
  total: number;
};

/** 按分类拉取配置字典列表 */
export async function fetchHbTemplateListByType(
  body: HbTemplateListByTypeRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbTemplateListByTypeData> {
  const res = await v1Fetch(API_V1.HB_TEMPLATE_LIST_BY_TYPE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbTemplateListByTypeApiResponse>(res);
  assertV1ApiSuccess(res, json, "配置字典请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/skills/list` — 技能书列表
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbSkillsListRequestBody = {
  page: number;
  pageSize: number;
};

/** 响应 `data.list` 单条（技能书） */
export type HbSkillBookItem = {
  id: string;
  skill_type: number;
  name: string;
  intro: string;
  px?: number;
  text_framework: string;
  file_id: string | null;
  default_model_id: string | null;
  create_man?: string;
  create_time?: string;
  update_man?: string;
  update_time?: string;
  skill_type_name?: string;
  file_id_url?: string | null;
  default_model_title?: string | null;
  default_model_copywriting?: string | null;
  file_upload_count: number | null;
  file_exts: string | null;
};

/** JSON 响应 */
export type HbSkillsListApiResponse = {
  success: boolean;
  message: string;
  data: HbSkillsListData;
};

/** 响应 `data` */
export type HbSkillsListData = {
  list: HbSkillBookItem[];
  total: number;
  page: number;
  page_size: number;
};

/** 拉取技能书列表 */
export async function fetchHbSkillsList(
  body: HbSkillsListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbSkillsListData> {
  const res = await v1Fetch(API_V1.HB_SKILLS_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbSkillsListApiResponse>(res);
  assertV1ApiSuccess(res, json, "技能书列表请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/label/list` — 首页灵感发现分类标签列表
// ---------------------------------------------------------------------------

/** 响应 `data.list` 单条（灵感发现分类标签） */
export type HbLabelItem = {
  id: string;
  code: string;
  name: string;
  px?: number;
  state?: number;
};

/** JSON 响应 */
export type HbLabelListApiResponse = {
  success: boolean;
  message: string;
  data: HbLabelListData;
};

/** 响应 `data` */
export type HbLabelListData = {
  list: HbLabelItem[];
  total: number;
};

/** 拉取首页灵感发现分类标签（无请求体） */
export async function fetchHbLabelList(init?: {
  signal?: AbortSignal;
}): Promise<HbLabelListData> {
  const res = await v1Fetch(API_V1.HB_LABEL_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify({}),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbLabelListApiResponse>(res);
  assertV1ApiSuccess(res, json, "标签列表请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/config/list` — 首页灵感发现模版卡片列表
// ---------------------------------------------------------------------------

/** 请求体（`label_code` 为空表示「全部」） */
export type HbConfigListRequestBody = {
  label_code: string;
  page: number;
  pageSize: number;
};

/** 响应 `data.list` 单条（首页灵感发现卡片） */
export type HbConfigListItem = {
  id: string;
  create_time?: string;
  update_time?: string;
  create_man?: string;
  update_man?: string;
  image_video_type?: number;
  tpmx?: string | null;
  spmx?: string | null;
  qxd?: string | null;
  spqxd?: string | null;
  cc?: string | null;
  sc?: string | null;
  fmtd?: string | null;
  fmtx?: string | null;
  tsc?: string | null;
  mbmc?: string | null;
  ckt?: string | null;
  label_code?: string | null;
  conversation_id?: string | null;
  click_count?: number;
  is_favorited?: boolean;
};

/** JSON 响应 */
export type HbConfigListApiResponse = {
  success: boolean;
  message: string;
  data: HbConfigListData;
};

/** 响应 `data` */
export type HbConfigListData = {
  list: HbConfigListItem[];
  total: number;
};

/** 拉取首页灵感发现列表 */
export async function fetchHbConfigList(
  body: HbConfigListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbConfigListData> {
  const res = await v1Fetch(API_V1.HB_CONFIG_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbConfigListApiResponse>(res);
  assertV1ApiSuccess(res, json, "灵感列表请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/config/click` — 上报灵感模版浏览点击
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbConfigClickRequestBody = {
  hb_config_id: string;
};

/** JSON 响应 */
export type HbConfigClickApiResponse = {
  success: boolean;
  message: string;
  data: unknown;
};

/** 上报灵感模版浏览点击 */
export async function postHbConfigClick(
  body: HbConfigClickRequestBody,
): Promise<void> {
  const res = await v1Fetch(API_V1.HB_CONFIG_CLICK, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = await readV1JsonResponse<HbConfigClickApiResponse>(res);
  assertV1ApiSuccess(res, json, "浏览上报失败");
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/config/detail` — 灵感模版详情
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbConfigDetailRequestBody = {
  id: string;
};

/** 响应 `data.session_messages`（`items` 与历史详情 {@link ChatMouseLogHistoryDetailItem} 一致，含 `user_quote_md`） */
export type HbConfigSessionMessages = {
  conversation_id?: string;
  items: ChatMouseLogHistoryDetailItem[];
  total?: number;
};

/** 响应 `data`（在列表项字段基础上含对话产物） */
export type HbConfigDetailData = HbConfigListItem & {
  px?: number;
  /** 模版关联会话轮次；每条 `items[]` 含 `user_quote_md` */
  session_messages?: HbConfigSessionMessages;
};

/** JSON 响应 */
export type HbConfigDetailApiResponse = {
  success: boolean;
  message: string;
  data: HbConfigDetailData;
};

/** 拉取灵感模版详情 */
export async function fetchHbConfigDetail(
  body: HbConfigDetailRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbConfigDetailData> {
  const res = await v1Fetch(API_V1.HB_CONFIG_DETAIL, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbConfigDetailApiResponse>(res);
  assertV1ApiSuccess(res, json, "灵感详情请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/config/favorite` — 灵感模版收藏 / 取消收藏
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbConfigFavoriteRequestBody = {
  hbConfigId: string;
  isFavorited: boolean;
};

/** JSON 响应 */
export type HbConfigFavoriteApiResponse = {
  success: boolean;
  message: string;
  data: unknown;
};

/** 设置灵感模版收藏状态 */
export async function postHbConfigFavorite(
  body: HbConfigFavoriteRequestBody,
): Promise<void> {
  const res = await v1Fetch(API_V1.HB_CONFIG_FAVORITE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
  });
  const json = await readV1JsonResponse<HbConfigFavoriteApiResponse>(res);
  assertV1ApiSuccess(res, json, "收藏操作失败");
}

// ---------------------------------------------------------------------------
// POST `/api/v1/copy/hb/project/from-template` — 从灵感模版复制 HB 项目
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbProjectCopyFromTemplateRequestBody = {
  hbConfigId: string;
  title: string;
};

/** 响应 `data` */
export type HbProjectCopyFromTemplateData = {
  projectId: string;
  elementCount?: number;
  mouseLogCount?: number;
};

/** JSON 响应 */
export type HbProjectCopyFromTemplateApiResponse = {
  success: boolean;
  message: string;
  data: HbProjectCopyFromTemplateData;
};

/** 从灵感模版复制 HB 项目 */
export async function copyHbProjectFromTemplate(
  body: HbProjectCopyFromTemplateRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbProjectCopyFromTemplateData> {
  const res = await v1Fetch(API_V1.HB_PROJECT_COPY_FROM_TEMPLATE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectCopyFromTemplateApiResponse>(
    res,
  );
  assertV1ApiSuccess(res, json, "复制项目失败");
  const projectId = json.data?.projectId?.trim();
  if (!projectId) {
    throw new Error(json.message?.trim() || "复制项目失败：未返回项目 id");
  }
  return { ...json.data, projectId };
}

// ---------------------------------------------------------------------------
// POST `/api/v1/insert/hb/project` — 新建 HB 画布项目
// ---------------------------------------------------------------------------

/** 请求体（`appState` 为画布持久化用的 appState 快照） */
export type HbProjectInsertRequestBody = {
  title: string;
  appState: Record<string, unknown>;
};

/** JSON 响应 */
export type HbProjectInsertApiResponse = {
  success: boolean;
  message: string;
  data: string | null;
};

/** 新建 HB 项目，返回项目 id（以响应体 `success === true` 为成功） */
export async function insertHbProject(
  body: HbProjectInsertRequestBody,
  init?: { signal?: AbortSignal },
): Promise<string> {
  const res = await v1Fetch(API_V1.HB_PROJECT_INSERT, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectInsertApiResponse>(res);
  assertV1ApiSuccess(res, json, "新建项目失败");
  const projectId = json.data?.trim();
  if (!projectId) {
    const message = json.message?.trim();
    throw new Error(message || "新建项目失败：未返回项目 id");
  }
  return projectId;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/list/hb/project` — 分页拉取 HB 项目列表（首页最近项目）
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbProjectListRequestBody = {
  page: number;
  pageSize: number;
};

/** 列表单条 */
export type HbProjectListItem = {
  id: string;
  title: string;
  thumbnailDataUrl: string | null;
  createTime: string;
  updateTime: string;
};

/** 响应 `data` */
export type HbProjectListData = {
  items: HbProjectListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** JSON 响应 */
export type HbProjectListApiResponse = {
  success: boolean;
  message: string;
  data: HbProjectListData;
};

/** 拉取 HB 项目列表（首页「最近项目」） */
export async function fetchHbProjectList(
  body: HbProjectListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbProjectListData> {
  if (!isAppUserLoggedIn()) {
    return {
      items: [],
      total: 0,
      page: body.page,
      pageSize: body.pageSize,
    };
  }

  const res = await v1Fetch(API_V1.HB_PROJECT_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectListApiResponse>(res);
  assertV1ApiSuccess(res, json, "项目列表请求失败");
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/delete/hb/project` — 删除 HB 项目及其关联数据
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbProjectDeleteRequestBody = {
  projectId: string;
};

/** 响应 `data` */
export type HbProjectDeleteData = {
  projectId: string;
  elementCount: number;
  mouseLogCount: number;
};

/** JSON 响应 */
export type HbProjectDeleteApiResponse = {
  success: boolean;
  message: string;
  data: HbProjectDeleteData | null;
};

/** 删除 HB 项目（服务端） */
export async function deleteHbProject(
  body: HbProjectDeleteRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbProjectDeleteData> {
  const res = await v1Fetch(API_V1.HB_PROJECT_DELETE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectDeleteApiResponse>(res);
  assertV1ApiSuccess(res, json, "删除项目失败");
  if (!json.data?.projectId) {
    throw new Error(json.message ?? "删除项目失败：未返回项目 id");
  }
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/update/hb/project` — 更新 HB 项目标题
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbProjectUpdateRequestBody = {
  id: string;
  title: string;
};

/** JSON 响应 */
export type HbProjectUpdateApiResponse = {
  success: boolean;
  message: string;
  data: unknown;
};

/** 更新 HB 项目标题 */
export async function updateHbProject(
  body: HbProjectUpdateRequestBody,
  init?: { signal?: AbortSignal },
): Promise<void> {
  const res = await v1Fetch(API_V1.HB_PROJECT_UPDATE, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectUpdateApiResponse>(res);
  assertV1ApiSuccess(res, json, "更新项目失败");
}

// ---------------------------------------------------------------------------
// POST `/api/v1/get/hb/project/detail` — 拉取 HB 项目详情（elements、appState、文件等）
// ---------------------------------------------------------------------------

/** 请求体 */
export type HbProjectDetailRequestBody = {
  projectId: string;
};

/** 详情中的文件（与 IndexedDB `BinaryFileData` / `files-db` 对齐） */
export type HbProjectDetailFile = {
  id: string;
  mimeType?: string;
  dataURL?: string;
};

/** 响应 `data` */
export type HbProjectDetailData = {
  id: string;
  title: string;
  appState: Record<string, unknown>;
  createTime: string;
  updateTime: string;
  elements: Record<string, unknown>[];
  fileList: HbProjectDetailFile[];
};

/** JSON 响应 */
export type HbProjectDetailApiResponse = {
  success: boolean;
  message: string;
  data: HbProjectDetailData | null;
};

/** 拉取 HB 项目详情（画布进入时 hydrate IndexedDB） */
export async function fetchHbProjectDetail(
  body: HbProjectDetailRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbProjectDetailData> {
  const res = await v1Fetch(API_V1.HB_PROJECT_DETAIL, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbProjectDetailApiResponse>(res);
  assertV1ApiSuccess(res, json, "项目详情请求失败");
  if (!json.data?.id) {
    throw new Error(json.message ?? "项目详情请求失败：未返回数据");
  }
  return json.data;
}

// ---------------------------------------------------------------------------
// POST `/api/v1/save/hb/element` — 保存画布 elements 与 appState
// ---------------------------------------------------------------------------

/** 请求体（与画布 IndexedDB 持久化结构一致） */
export type HbProjectSaveElementsRequestBody = {
  hbProjectId: string;
  elements: readonly Record<string, unknown>[];
  appState: Record<string, unknown>;
};

/** JSON 响应 */
export type HbProjectSaveElementsApiResponse = {
  success: boolean;
  message: string;
  data: unknown;
};

/** 保存 HB 项目画布 elements + appState */
export async function saveHbProjectElements(
  body: HbProjectSaveElementsRequestBody,
  init?: { signal?: AbortSignal; keepalive?: boolean },
): Promise<void> {
  const res = await v1Fetch(API_V1.HB_PROJECT_SAVE_ELEMENTS, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify({
      hbProjectId: body.hbProjectId,
      elements: body.elements,
      appState: body.appState,
    }),
    signal: init?.signal,
    keepalive: init?.keepalive,
  });
  if (res.status >= 500) {
    throw new Error("画布保存请求失败");
  }
  const json = await readV1JsonResponse<HbProjectSaveElementsApiResponse>(res);
  assertV1ApiSuccess(res, json, "画布保存请求失败");
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/user/send-login-code` — 发送手机登录短信验证码
// ---------------------------------------------------------------------------

export type UserSmsSendCodeRequestBody = {
  phone: string;
};

export type UserSmsSendCodeApiResponse = {
  success: boolean;
  message: string;
  data: unknown;
};

/** 发送手机登录验证码 */
export async function sendUserSmsCode(
  body: UserSmsSendCodeRequestBody,
  init?: { signal?: AbortSignal },
): Promise<void> {
  const res = await v1Fetch(API_V1.HB_USER_SEND_LOGIN_CODE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: body.phone.trim() }),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<UserSmsSendCodeApiResponse>(res);
  assertV1ApiSuccess(res, json, "验证码发送失败");
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/user/login`
// ---------------------------------------------------------------------------

export type HbUserLoginRequestBody = {
  phone: string;
  code: string;
};

type HbUserLoginProfile = {
  phone: string;
  apiKey: string | null;
};

export type HbUserLoginData = Partial<HbUserLoginProfile> & {
  access_token: string;
  refresh_token: string;
  token_type?: string;
};

export type HbUserLoginResult = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
} & HbUserLoginProfile;

export type HbUserLoginApiResponse = {
  success: boolean;
  message: string;
  data: HbUserLoginData | null;
};

/** 手机号 + 验证码登录，返回 access/refresh token（以响应体 `success === true` 为成功） */
export async function loginWithSmsCode(
  body: HbUserLoginRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbUserLoginResult> {
  const res = await v1Fetch(API_V1.HB_USER_LOGIN, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      phone: body.phone.trim(),
      code: body.code.trim(),
    }),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbUserLoginApiResponse>(res);
  assertV1ApiSuccess(res, json, "登录失败");
  const accessToken = json.data?.access_token?.trim();
  const refreshToken = json.data?.refresh_token?.trim();
  if (!accessToken || !refreshToken) {
    throw new Error(json.message?.trim() || "登录失败：未返回 token");
  }

  return {
    accessToken,
    refreshToken,
    tokenType: json.data?.token_type?.trim() || "Bearer",
    phone: json.data?.phone?.trim() || body.phone.trim(),
    apiKey: json.data?.apiKey?.trim() || null,
  };
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/user/bind-api-key` — 绑定 API Key（需 Bearer 登录态；body 为 JSEncrypt 加密的 encryptedApiKey）
// ---------------------------------------------------------------------------

/** 实际发往服务端的 JSON body */
type HbUserBindApiKeyWireBody = {
  encryptedApiKey: string;
};

export type HbUserBindApiKeyData = {
  balance?: number;
  balance_points?: number;
};

export type HbUserBindApiKeyApiResponse = {
  success: boolean;
  message: string;
  data: HbUserBindApiKeyData | null;
};

export type HbUserBindApiKeyResult = {
  success: true;
  balanceAmount: number | null;
  balancePoints: number | null;
};

/** 绑定 API Key；`balance` 仅用于当前会话展示，不落 localStorage */
export async function bindHbUserApiKey(
  apiKey: string,
  init?: { signal?: AbortSignal },
): Promise<HbUserBindApiKeyResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error("API Key 不能为空");
  }
  if (!isAppUserLoggedIn()) {
    throw new Error("请先登录后再绑定 API Key");
  }

  const wireBody: HbUserBindApiKeyWireBody = {
    encryptedApiKey: encryptHbApiKeyForBind(trimmed),
  };

  const res = await v1Fetch(API_V1.HB_USER_BIND_API_KEY, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(wireBody),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbUserBindApiKeyApiResponse>(res);
  assertV1ApiSuccess(res, json, "绑定失败");

  return {
    success: true,
    balanceAmount: normalizeAppV1UserBalance(json.data?.balance),
    balancePoints: normalizeAppV1UserBalance(json.data?.balance_points),
  };
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/user/sso/qingfeng` — 获取清风控制台 SSO 跳转地址
// ---------------------------------------------------------------------------

export type HbUserSsoQingfengTarget = "api_key" | "account";

export type HbUserSsoQingfengRequestBody = {
  target: HbUserSsoQingfengTarget;
};

export type HbUserSsoQingfengData = {
  redirectUrl?: string;
  expiresIn?: number;
  userCreated?: boolean;
};

export type HbUserSsoQingfengApiResponse = {
  success: boolean;
  message: string;
  data: HbUserSsoQingfengData | null;
};

export type HbUserSsoQingfengResult = {
  redirectUrl: string;
  expiresIn?: number;
  userCreated?: boolean;
};

export async function getHbUserQingfengSsoRedirect(
  target: HbUserSsoQingfengTarget,
  init?: { signal?: AbortSignal },
): Promise<HbUserSsoQingfengResult> {
  const body: HbUserSsoQingfengRequestBody = { target };
  const res = await v1Fetch(API_V1.HB_USER_SSO_QINGFENG, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbUserSsoQingfengApiResponse>(res);
  assertV1ApiSuccess(res, json, "获取跳转地址失败");

  const redirectUrl = json.data?.redirectUrl?.trim();
  if (!redirectUrl) {
    throw new Error(json.message?.trim() || "获取跳转地址失败");
  }

  return {
    redirectUrl,
    expiresIn: json.data?.expiresIn,
    userCreated: json.data?.userCreated,
  };
}

// ---------------------------------------------------------------------------
// GET `/api/v1/hb/user/api-key/balance/query` — 查询当前积分余额
// ---------------------------------------------------------------------------

export type HbUserApiKeyBalanceQueryData = {
  balance?: number;
  balance_points?: number;
};

export type HbUserApiKeyBalanceQueryApiResponse = {
  success: boolean;
  message: string;
  data: HbUserApiKeyBalanceQueryData | null;
};

/** 查询积分与余额；无效或缺失字段为 `null` */
export async function fetchHbUserApiKeyBalance(init?: {
  signal?: AbortSignal;
}): Promise<{
  balanceAmount: number | null;
  balancePoints: number | null;
}> {
  const res = await v1Fetch(API_V1.HB_USER_API_KEY_BALANCE_QUERY, {
    method: "GET",
    headers: v1JsonRequestHeaders({ json: false }),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbUserApiKeyBalanceQueryApiResponse>(
    res,
  );
  assertV1ApiSuccess(res, json, "积分查询失败");
  return {
    balanceAmount: normalizeAppV1UserBalance(json.data?.balance),
    balancePoints: normalizeAppV1UserBalance(json.data?.balance_points),
  };
}

// ---------------------------------------------------------------------------
// POST `/api/v1/hb/user/billing-info/list` — 分页拉取积分明细
// ---------------------------------------------------------------------------

export type HbUserBillingInfoListRequestBody = {
  page: number;
  pageSize: number;
  /** 全部传 `null`；1=已获取；2=消耗 */
  change_type: number | null;
};

/** 响应 `data.list` 单条 */
export type HbUserBillingInfoItem = {
  id: string;
  hbProjectId?: string;
  text: string;
  mouseLogId?: string;
  inputCount?: number;
  outputCount?: number;
  tokenCount?: number;
  billingId?: string;
  /** 1=获取，2=消耗（与 `changeTypeName` 对应） */
  changeType: number;
  changeTypeName: string;
  /** 1=成功，0=失败 */
  status?: number | null;
  changeAmount: number;
  accountBalance?: number;
  changeAmountPoints: number;
  accountBalancePoints?: number;
  createTime: string;
  updateTime?: string;
};

export type HbUserBillingInfoListData = {
  list: HbUserBillingInfoItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type HbUserBillingInfoListApiResponse = {
  success: boolean;
  message: string;
  data: HbUserBillingInfoListData;
};

/** 分页拉取积分明细 */
export async function fetchHbUserBillingInfoList(
  body: HbUserBillingInfoListRequestBody,
  init?: { signal?: AbortSignal },
): Promise<HbUserBillingInfoListData> {
  const res = await v1Fetch(API_V1.HB_USER_BILLING_INFO_LIST, {
    method: "POST",
    headers: v1JsonRequestHeaders(),
    body: JSON.stringify(body),
    signal: init?.signal,
  });
  const json = await readV1JsonResponse<HbUserBillingInfoListApiResponse>(res);
  assertV1ApiSuccess(res, json, "积分明细请求失败");
  return json.data;
}
