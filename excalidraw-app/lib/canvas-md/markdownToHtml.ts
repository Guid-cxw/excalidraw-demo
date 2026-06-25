const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const inlineMarkdown = (text: string): string =>
  text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const renderInline = (text: string): string => inlineMarkdown(escapeHtml(text));

/** 将 JSON/API 粘贴内容里的字面量 \\n 还原为换行（可与真实换行混用） */
export const normalizeMarkdownInput = (markdown: string): string => {
  if (!markdown.includes("\\n")) {
    return markdown;
  }
  return markdown.replace(/\\n/g, "\n");
};

const isTableRow = (line: string): boolean => {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.includes("|", 1);
};

const parseTableCells = (line: string): string[] => {
  const trimmed = line.trim();
  const inner =
    trimmed.startsWith("|") && trimmed.endsWith("|")
      ? trimmed.slice(1, -1)
      : trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return inner.split("|").map((cell) => cell.trim());
};

const isTableSeparatorRow = (line: string): boolean => {
  if (!isTableRow(line)) {
    return false;
  }
  const cells = parseTableCells(line);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")))
  );
};

const renderTableCell = (cell: string, tag: "th" | "td"): string =>
  `<${tag}>${renderInline(cell)}</${tag}>`;

const normalizeRowCells = (cells: string[], columnCount: number): string[] => {
  if (columnCount <= 0 || cells.length === columnCount) {
    return cells;
  }
  if (cells.length < columnCount) {
    return [...cells, ...Array(columnCount - cells.length).fill("")];
  }
  return [
    ...cells.slice(0, columnCount - 1),
    cells.slice(columnCount - 1).join(" | "),
  ];
};

const collectTableRows = (
  lines: string[],
  startIndex: number,
): { rows: string[]; nextIndex: number } => {
  const tableRows: string[] = [];
  let index = startIndex;

  while (index < lines.length) {
    const trimmed = lines[index].trim();

    if (!trimmed) {
      let nextIndex = index + 1;
      while (nextIndex < lines.length && !lines[nextIndex].trim()) {
        nextIndex++;
      }
      if (nextIndex < lines.length && isTableRow(lines[nextIndex])) {
        index = nextIndex;
        continue;
      }
      break;
    }

    if (!isTableRow(trimmed)) {
      break;
    }

    tableRows.push(trimmed);
    index++;
  }

  return { rows: tableRows, nextIndex: index };
};

const splitTableHeaderAndBody = (
  rows: string[],
): { headerCells: string[] | null; bodyRows: string[] } => {
  if (rows.length === 0) {
    return { headerCells: null, bodyRows: [] };
  }

  if (rows.length >= 2 && isTableSeparatorRow(rows[1])) {
    return {
      headerCells: parseTableCells(rows[0]),
      bodyRows: rows.slice(2),
    };
  }

  if (!isTableSeparatorRow(rows[0])) {
    return {
      headerCells: parseTableCells(rows[0]),
      bodyRows: rows.slice(1),
    };
  }

  return { headerCells: null, bodyRows: rows };
};

const renderTable = (rows: string[]): string => {
  if (rows.length === 0) {
    return "";
  }

  const { headerCells, bodyRows } = splitTableHeaderAndBody(rows);
  const columnCount = headerCells?.length ?? 0;

  const chunks: string[] = [
    '<div class="canvas-md-block__table-wrap"><table class="canvas-md-block__table">',
  ];

  if (headerCells?.length) {
    chunks.push(
      `<thead><tr>${headerCells
        .map((cell) => renderTableCell(cell, "th"))
        .join("")}</tr></thead>`,
    );
  }

  const dataRows = bodyRows.filter((row) => !isTableSeparatorRow(row));
  if (dataRows.length > 0) {
    chunks.push(
      "<tbody>",
      ...dataRows.map((row) => {
        const cells = normalizeRowCells(parseTableCells(row), columnCount);
        return `<tr>${cells
          .map((cell) => renderTableCell(cell, "td"))
          .join("")}</tr>`;
      }),
      "</tbody>",
    );
  }

  chunks.push("</table></div>");
  return chunks.join("");
};

/** 轻量 Markdown → HTML（支持标题、加粗、无序列表、GFM 表格） */
export const markdownToHtml = (markdown: string): string => {
  const lines = normalizeMarkdownInput(markdown).split(/\r?\n/);
  const chunks: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      chunks.push("</ul>");
      inList = false;
    }
  };

  for (let index = 0; index < lines.length; index++) {
    const trimmed = lines[index].trim();

    if (!trimmed) {
      closeList();
      chunks.push("<br />");
      continue;
    }

    if (isTableRow(trimmed)) {
      closeList();
      const { rows, nextIndex } = collectTableRows(lines, index);
      index = nextIndex - 1;
      chunks.push(renderTable(rows));
      continue;
    }

    const bulletMatch = trimmed.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (!inList) {
        chunks.push('<ul class="canvas-md-block__list">');
        inList = true;
      }
      chunks.push(`<li>${renderInline(bulletMatch[1])}</li>`);
      continue;
    }

    closeList();

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      chunks.push(
        `<h${level} class="canvas-md-block__heading">${renderInline(
          headingMatch[2],
        )}</h${level}>`,
      );
      continue;
    }

    chunks.push(
      `<p class="canvas-md-block__paragraph">${renderInline(trimmed)}</p>`,
    );
  }

  closeList();
  return chunks.join("");
};
