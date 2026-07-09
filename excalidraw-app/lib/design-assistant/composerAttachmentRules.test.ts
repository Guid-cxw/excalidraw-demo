import {
  attachmentFileMatchesExts,
  isAllowedAttachmentFile,
} from "./composerAttachmentRules";

describe("composerAttachmentRules", () => {
  it("matches clipboard image files by MIME when Edge omits a filename extension", () => {
    const file = new File([""], "", { type: "image/png" });

    expect(attachmentFileMatchesExts(file, ["png"])).toBe(true);
    expect(isAllowedAttachmentFile(file, "image", ["png"])).toBe(true);
  });

  it("matches common extension aliases by MIME", () => {
    expect(
      attachmentFileMatchesExts(
        new File([""], "clipboard-image", { type: "image/jpeg" }),
        ["jpg"],
      ),
    ).toBe(true);
    expect(
      attachmentFileMatchesExts(
        new File([""], "clipboard-image", { type: "image/svg+xml" }),
        ["svg"],
      ),
    ).toBe(true);
  });

  it("does not match unrelated MIME types", () => {
    expect(
      attachmentFileMatchesExts(
        new File([""], "clipboard-image", { type: "image/gif" }),
        ["png"],
      ),
    ).toBe(false);
  });
});
