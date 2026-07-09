import { describe, expect, it } from "vitest";

import {
  resolveAssistantHistoryModelLabel,
  resolveAssistantReplyModelLabel,
} from "./designAssistantFormat";

describe("resolveAssistantHistoryModelLabel", () => {
  it("shows skill name when history row has skillsType", () => {
    expect(
      resolveAssistantHistoryModelLabel("model-a", {
        skillsName: "图片技能",
        skillsType: 1,
      }),
    ).toBe("图片技能");
  });

  it("shows skill name only for script skills in history", () => {
    expect(
      resolveAssistantHistoryModelLabel("model-a", {
        skillsName: "脚本技能",
        skillsType: 3,
      }),
    ).toBe("脚本技能");
  });

  it("shows model name when history row has no skillsType", () => {
    expect(resolveAssistantHistoryModelLabel("model-a")).toBe("model-a");
  });
});

describe("resolveAssistantReplyModelLabel", () => {
  it("shows skill name for script skills", () => {
    expect(
      resolveAssistantReplyModelLabel("model-a", {
        skillsName: "脚本技能",
        skillsType: 3,
      }),
    ).toBe("脚本技能");
  });

  it("shows skill name for non-script skills", () => {
    expect(
      resolveAssistantReplyModelLabel("model-a", {
        skillsName: "图片技能",
        skillsType: 1,
      }),
    ).toBe("图片技能");
  });

  it("shows model name when no skill is selected", () => {
    expect(resolveAssistantReplyModelLabel("model-a")).toBe("model-a");
  });
});
