import { useMemo } from "react";

import {
  computeComposerGenerationCreditCost,
  type ComposerGenerationCreditInput,
} from "../../lib";

/** 首页 / 设计助手 composer 发送钮：积分与无障碍文案 */
export function useComposerSendCreditCost(
  input: ComposerGenerationCreditInput,
  overrideSendCreditCost?: number | null,
) {
  const baseSendCreditCost = useMemo(
    () => computeComposerGenerationCreditCost(input),
    [input.mediaType, input.model, input.quality, input.resolution, input.time],
  );

  const sendCreditCost = overrideSendCreditCost ?? baseSendCreditCost;
  const sendAriaLabel =
    sendCreditCost != null ? `发送，消耗 ${sendCreditCost} 积分` : "发送";

  return { sendCreditCost, sendAriaLabel };
}
