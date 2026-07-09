import {
  parseComposerSegmentsFromClipboardData,
  truncateFileName,
} from "./composerDom";

const dataTransferWithHtml = (html: string): DataTransfer =>
  ({
    types: ["text/html"],
    getData: (type: string) => (type === "text/html" ? html : ""),
  } as unknown as DataTransfer);

const dataTransferWithUriList = (uriList: string): DataTransfer =>
  ({
    types: ["text/uri-list"],
    getData: (type: string) => (type === "text/uri-list" ? uriList : ""),
  } as unknown as DataTransfer);

describe("composerDom", () => {
  describe("truncateFileName", () => {
    it("hides file extensions before truncating", () => {
      expect(truncateFileName("photo.png")).toBe("photo");
      expect(truncateFileName("cover.final.jpg")).toBe("cover.final");
      expect(truncateFileName("archive.tar.gz")).toBe("archive.tar");
    });

    it("keeps extensionless names unchanged except for truncation", () => {
      expect(truncateFileName("reference-image")).toBe("reference-image");
      expect(truncateFileName("very-long-reference-image", 8)).toBe(
        "very-lo…",
      );
    });
  });

  describe("parseComposerSegmentsFromClipboardData", () => {
    it("parses ordinary image HTML copied by Windows browsers", () => {
      const segments = parseComposerSegmentsFromClipboardData(
        dataTransferWithHtml(
          '<div><img src="https://example.com/uploads/generated.png" alt="生成图" /></div>',
        ),
      );

      expect(segments).toEqual([
        {
          type: "chip",
          viewPath: "https://example.com/uploads/generated.png",
          fileName: "生成图",
        },
      ]);
    });

    it("infers a filename from ordinary image URLs", () => {
      const segments = parseComposerSegmentsFromClipboardData(
        dataTransferWithHtml(
          '<img src="https://example.com/files/generated-image.webp?token=1" />',
        ),
      );

      expect(segments).toEqual([
        {
          type: "chip",
          viewPath: "https://example.com/files/generated-image.webp?token=1",
          fileName: "generated-image.webp",
        },
      ]);
    });

    it("ignores whitespace around copied image HTML", () => {
      const segments = parseComposerSegmentsFromClipboardData(
        dataTransferWithHtml(`
          <html>
            <body>
              <img src="https://example.com/uploads/generated.png" />
            </body>
          </html>
        `),
      );

      expect(segments).toEqual([
        {
          type: "chip",
          viewPath: "https://example.com/uploads/generated.png",
          fileName: "generated.png",
        },
      ]);
    });

    it("parses image URI lists from browser image copy", () => {
      const segments = parseComposerSegmentsFromClipboardData(
        dataTransferWithUriList(
          "# copied image\nhttps://example.com/files/copied.png",
        ),
      );

      expect(segments).toEqual([
        {
          type: "chip",
          viewPath: "https://example.com/files/copied.png",
          fileName: "copied.png",
        },
      ]);
    });
  });
});
