const API_V1_BASE = import.meta.env.VITE_APP_API_V1_BASE ?? "";

/** v1 接口地址（后续新增接口在此追加） */
export const API_V1 = {
  CHAT_STREAM_WBFH: `${API_V1_BASE}/api/v1/chat/stream/wbfh`, // 设计助手文案接口，返回 text01/02/03 等展示文案
  CHAT_STREAM_NEW: `${API_V1_BASE}/api/v1/chat/stream/new`, // 设计助手主出图/出视频接口，返回成图 url 与画布 dataUrl
  CHAT_STREAM_KJGN: `${API_V1_BASE}/api/v1/chat/stream/kjgn`, // 画布快捷功能（高清放大、扩图、编辑文字等）
  CHAT_MOUSE_LOG_WRITING: `${API_V1_BASE}/api/v1/chat/mouse/log/writing`, // 将 wbfh 文案写入对话 mouse log
  CHAT_MOUSE_LOG_HISTORY_LIST: `${API_V1_BASE}/api/v1/chat/mouse/log/history/list`, // 分页拉取项目下的对话历史列表
  CHAT_MOUSE_LOG_HISTORY: `${API_V1_BASE}/api/v1/chat/mouse/log/history`, // 按 conversation_id 拉取单条对话详情
  CHAT_MOUSE_LOG_HISTORY_DELETE: `${API_V1_BASE}/api/v1/chat/mouse/log/history/delete`, // 删除指定 conversation 的对话历史
  UPLOAD_SIMPLE: `${API_V1_BASE}/api/v1/upload/simple`, // 单文件上传，返回 viewPath / fileId 等
  HB_TEMPLATE_LIST_BY_TYPE: `${API_V1_BASE}/api/v1/hb/template/list_by_type`, // 按类型拉取配置字典（画幅、清晰度、模型等）
  HB_SKILLS_LIST: `${API_V1_BASE}/api/v1/hb/skills/list`, // 技能书列表
  HB_LABEL_LIST: `${API_V1_BASE}/api/v1/hb/label/list`, // 首页灵感发现分类标签列表
  HB_CONFIG_LIST: `${API_V1_BASE}/api/v1/hb/config/list`, // 首页灵感发现模版卡片列表
  HB_CONFIG_CLICK: `${API_V1_BASE}/api/v1/hb/config/click`, // 上报灵感模版浏览点击
  HB_CONFIG_DETAIL: `${API_V1_BASE}/api/v1/hb/config/detail`, // 灵感模版详情（含 session_messages）
  HB_CONFIG_FAVORITE: `${API_V1_BASE}/api/v1/hb/config/favorite`, // 灵感模版收藏 / 取消收藏
  HB_PROJECT_COPY_FROM_TEMPLATE: `${API_V1_BASE}/api/v1/copy/hb/project/from-template`, // 从灵感模版复制 HB 项目
  HB_PROJECT_INSERT: `${API_V1_BASE}/api/v1/insert/hb/project`, // 新建 HB 画布项目
  HB_PROJECT_LIST: `${API_V1_BASE}/api/v1/list/hb/project`, // 分页拉取 HB 项目列表（首页最近项目）
  HB_PROJECT_DELETE: `${API_V1_BASE}/api/v1/delete/hb/project`, // 删除 HB 项目及其关联数据
  HB_PROJECT_UPDATE: `${API_V1_BASE}/api/v1/update/hb/project`, // 更新 HB 项目标题
  HB_PROJECT_DETAIL: `${API_V1_BASE}/api/v1/get/hb/project/detail`, // 拉取 HB 项目详情（elements、appState、文件等）
  HB_PROJECT_SAVE_ELEMENTS: `${API_V1_BASE}/api/v1/save/hb/element`, // 保存画布 elements 与 appState
  HB_USER_SEND_LOGIN_CODE: `${API_V1_BASE}/api/v1/hb/user/send-login-code`, // 发送手机登录短信验证码
  HB_USER_LOGIN: `${API_V1_BASE}/api/v1/hb/user/login`, // 手机号 + 验证码登录，返回 access/refresh token
  HB_USER_REFRESH_TOKEN: `${API_V1_BASE}/api/v1/hb/user/refresh-token`, // 使用 refresh_token 刷新 access_token
  HB_USER_BIND_API_KEY: `${API_V1_BASE}/api/v1/hb/user/bind-api-key`, // 绑定 API Key，返回当前积分余额
  HB_USER_SSO_QINGFENG: `${API_V1_BASE}/api/v1/hb/user/sso/qingfeng`, // 获取清风控制台 SSO 跳转地址
  HB_USER_API_KEY_BALANCE_QUERY: `${API_V1_BASE}/api/v1/hb/user/api-key/balance/query`, // 查询当前积分余额
  HB_USER_BILLING_INFO_LIST: `${API_V1_BASE}/api/v1/hb/user/billing-info/list`, // 分页拉取积分明细
} as const;
