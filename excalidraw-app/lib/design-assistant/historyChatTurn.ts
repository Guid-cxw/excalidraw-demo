import { randomUuid } from "../app/appClientUtils";
import { normalizeApiImageDataUrl } from "../app/designAssistantCanvasImage";

import { mediaTypeForSkillModel } from "../app/hbTemplateDictionaries";

import {
  formatDesignAssistantCnDate,
  resolveAssistantHistoryModelLabel,
} from "./designAssistantFormat";
import {
  type AssistantViewState,
  type ChatTurn,
  GENERATION_FAILURE_MESSAGE,
  buildUserMessageSegmentsFromHistoryQuestion,
} from "./generationOptions";
import type { ChatTurnModelMeta } from "./chatTurnModelMeta";

import type { ChatMouseLogHistoryDetailItem } from "../../api/v1";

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

function isHistoryMarkdownTextRow(row: ChatMouseLogHistoryDetailItem): boolean {
  return row.type?.trim().toLowerCase() === "text";
}

/** 将 `/chat/mouse/log/history` 详情单条转为聊天区 `ChatTurn` */
export function chatTurnFromHistoryDetailItem(
  row: ChatMouseLogHistoryDetailItem,
): ChatTurn {
  const user = buildUserMessageSegmentsFromHistoryQuestion(
    row.question,
    row.user_upload_files,
    row.user_quote_md,
  );
  const { text01, text02, text03 } = row.writing ?? {
    text01: "",
    text02: "",
    text03: "",
  };
  const model = row.model;
  const mediaType = mediaTypeForSkillModel(model);
  const modelLabel = resolveAssistantHistoryModelLabel(model, {
    skillsName: row.skillsName,
    skillsType: row.skillsType,
  });
  const dateLabel = formatHistoryRowDateLabel(row.create_time);
  const generated = row.generated_file;
  const viewPath = generated?.viewPath?.trim() ?? "";
  const modelMeta: ChatTurnModelMeta = {
    mediaType,
    skillsType: row.skillsType,
    size: row.size?.trim(),
    resolution: row.resolution?.trim(),
    durationSeconds: row.time,
  };

  const assistant: AssistantViewState = isHistoryMarkdownTextRow(row)
    ? {
        phase: "complete",
        dateLabel,
        text01,
        modelLabel,
        text02: text02 || undefined,
        imageUrl: row.markdown_text ?? "",
        outputType: "markdown",
        text03,
      }
    : !generated || !viewPath
    ? {
        phase: "error",
        error: GENERATION_FAILURE_MESSAGE,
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
        outputType: mediaType,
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
    assistant,
    imageAspect: row.size?.trim(),
    mediaType,
    modelMeta,
  };
}
