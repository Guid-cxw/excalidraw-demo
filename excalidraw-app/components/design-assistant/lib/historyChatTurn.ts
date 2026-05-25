import { randomUuid } from "../../../utils/appClientUtils";
import { normalizeApiImageDataUrl } from "../../../utils/designAssistantCanvasImage";

import {
  formatDesignAssistantCnDate,
  modelTitleFromGenerationOptions,
} from "./chatFormat";
import {
  type AssistantViewState,
  type ChatSkillModel,
  type ChatTurn,
  generationMediaFailureMessage,
  mapChatMouseLogHistoryFilesToPayload,
  mediaTypeForSkillModel,
  parseQuestionWithImagePlaceholders,
} from "./generationOptions";

import type { ChatMouseLogHistoryDetailItem } from "../../../api/v1";

function formatHistoryRowDateLabel(raw: string): string {
  const parsedDate = new Date(raw.replace(" ", "T"));
  if (Number.isNaN(parsedDate.getTime())) {
    return formatDesignAssistantCnDate();
  }
  return formatDesignAssistantCnDate(parsedDate);
}

/** `generated_file.dataBase`：规范为可下载 / 拖画布的 Data URL */
function historyGeneratedFileApiDataUrl(
  dataBase: string | undefined,
): string | undefined {
  if (!dataBase?.trim()) {
    return undefined;
  }
  try {
    return normalizeApiImageDataUrl(dataBase);
  } catch {
    return undefined;
  }
}

/** 将 `/chat/mouse/log/history` 详情单条转为聊天区 `ChatTurn` */
export function chatTurnFromHistoryDetailItem(
  row: ChatMouseLogHistoryDetailItem,
): ChatTurn {
  const placeholderFiles = mapChatMouseLogHistoryFilesToPayload(
    row.user_upload_files,
  );
  const user = parseQuestionWithImagePlaceholders(
    row.question,
    placeholderFiles,
  );
  const { text01, text02, text03 } = row.writing ?? {
    text01: "",
    text02: "",
    text03: "",
  };
  const model = row.model as ChatSkillModel;
  const mediaType = mediaTypeForSkillModel(model);
  const modelLabel = modelTitleFromGenerationOptions(model);
  const dateLabel = formatHistoryRowDateLabel(row.create_time);
  const generated = row.generated_file;
  const viewPath = generated?.viewPath?.trim() ?? "";

  const assistant: AssistantViewState =
    !generated || !viewPath
      ? {
          phase: "error",
          error: generationMediaFailureMessage(mediaType),
          dateLabel,
          text01: text01 || undefined,
        }
      : {
          phase: "complete",
          dateLabel,
          text01,
          modelLabel,
          text02: text02 || undefined,
          imageUrl: viewPath,
          ...(mediaType === "image"
            ? {
                apiDataUrl: historyGeneratedFileApiDataUrl(generated.dataBase),
              }
            : {}),
          fileId: generated.fileId,
          text03,
        };

  return {
    id: row.id || randomUuid(),
    user,
    userPlaceholderFiles:
      placeholderFiles.length > 0 ? placeholderFiles : undefined,
    assistant,
    imageAspect: row.size,
    mediaType,
  };
}
