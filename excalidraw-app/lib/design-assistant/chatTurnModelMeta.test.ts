import { describe, expect, it } from "vitest";

import {
  formatChatTurnModelMetaParts,
  shouldShowChatTurnModelMeta,
} from "./chatTurnModelMeta";

describe("chatTurnModelMeta", () => {
  it("formats image model params with size and resolution", () => {
    expect(
      formatChatTurnModelMetaParts({
        mediaType: "image",
        size: "3:4",
        resolution: "2K",
      }),
    ).toEqual(["2K", "3:4"]);
  });

  it("formats video model params with duration", () => {
    expect(
      formatChatTurnModelMetaParts({
        mediaType: "video",
        size: "16:9",
        resolution: "1080p",
        durationSeconds: 5,
      }),
    ).toEqual(["1080p", "16:9", "5秒"]);
  });

  it("hides params for script skills", () => {
    expect(
      shouldShowChatTurnModelMeta({
        mediaType: "image",
        skillsType: 3,
        size: "1:1",
        resolution: "2K",
      }),
    ).toBe(false);
  });
});
