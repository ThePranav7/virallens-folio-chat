import type { DocumentPayload, Passage } from "@/lib/types";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const TARGET_CHUNK_CHARS = 1_100;
const CHUNK_OVERLAP_CHARS = 160;

export async function readDocument(file: File): Promise<DocumentPayload> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Files must be smaller than 20 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  let pages: Array<{ page: number | null; text: string }>;

  if (extension === "pdf" || file.type === "application/pdf") {
    pages = await extractPdf(file);
  } else if (extension === "docx") {
    pages = [{ page: null, text: await extractDocx(file) }];
  } else if (["txt", "md", "csv"].includes(extension) || file.type.startsWith("text/")) {
    pages = [{ page: null, text: await file.text() }];
  } else {
    throw new Error("Choose a PDF, DOCX, TXT, MD, or CSV document.");
  }

  const passages = pages.flatMap(({ page, text }, pageIndex) =>
    splitIntoPassages(text, page, pageIndex + 1, file.name),
  );
  if (!passages.length) {
    throw new Error("This file has no selectable text. Scanned PDFs need OCR before they can be searched.");
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    mimeType: file.type || extensionMimeType(extension),
    size: file.size,
    pageCount: extension === "pdf" ? pages.length : null,
    uploadedAt: new Date().toISOString(),
    version: 1,
    passages,
  };
}

async function extractPdf(file: File): Promise<Array<{ page: number; text: string }>> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;
  const output: Array<{ page: number; text: string }> = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const rows: Array<{ y: number; items: Array<{ x: number; width: number; text: string }> }> = [];

    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      let row = rows.find((candidate) => Math.abs(candidate.y - y) < 2.5);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, width: item.width, text: item.str });
    }

    const text = rows
      .sort((a, b) => b.y - a.y)
      .map((row) => {
        const items = row.items.sort((a, b) => a.x - b.x);
        let line = "";
        let previousEnd = 0;
        items.forEach((item, index) => {
          const gap = index === 0 ? 0 : item.x - previousEnd;
          line += index === 0 ? "" : gap > 20 ? "\t" : gap > 3.5 ? " " : "";
          line += item.text;
          previousEnd = item.x + item.width;
        });
        return line.trimEnd();
      })
      .filter(Boolean)
      .join("\n");
    output.push({ page: pageNumber, text });
  }
  await loadingTask.destroy();
  return output;
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const { value } = await mammoth.convertToHtml({ arrayBuffer });
  const parsed = new DOMParser().parseFromString(value, "text/html");
  const tableRows = Array.from(parsed.querySelectorAll("tr")).map((row) =>
    Array.from(row.querySelectorAll("th, td"))
      .map((cell) => cell.textContent?.trim() ?? "")
      .filter(Boolean)
      .join("  |  "),
  );
  const tables = new Set(Array.from(parsed.querySelectorAll("table")));
  const otherBlocks = Array.from(parsed.body.querySelectorAll("p, h1, h2, h3, li"))
    .filter((element) => !Array.from(tables).some((table) => table.contains(element)))
    .map((element) => element.textContent?.trim() ?? "")
    .filter(Boolean);
  return [...otherBlocks, ...tableRows].join("\n");
}

function splitIntoPassages(text: string, page: number | null, pageIndex: number, documentName: string): Passage[] {
  const normalized = text.replace(/\r/g, "").replace(/[\t ]+\n/g, "\n").trim();
  if (!normalized) return [];
  const passages: Passage[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + TARGET_CHUNK_CHARS, normalized.length);
    if (end < normalized.length) {
      const boundary = Math.max(
        normalized.lastIndexOf("\n", end),
        normalized.lastIndexOf(". ", end),
        normalized.lastIndexOf("; ", end),
      );
      if (boundary > start + TARGET_CHUNK_CHARS * 0.55) end = boundary + 1;
    }
    const excerpt = normalized.slice(start, end).trim();
    if (excerpt) {
      passages.push({
        id: `${page ?? 0}-${passages.length + 1}-${crypto.randomUUID().slice(0, 6)}`,
        documentId: "",
        documentName,
        page,
        text: excerpt,
      });
    }
    if (end >= normalized.length) break;
    start = Math.max(end - CHUNK_OVERLAP_CHARS, start + 1);
  }
  return passages.map((passage) => ({ ...passage, id: `${pageIndex}-${passage.id}` }));
}

function extensionMimeType(extension: string): string {
  if (extension === "pdf") return "application/pdf";
  if (extension === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (extension === "csv") return "text/csv";
  if (extension === "md") return "text/markdown";
  return "text/plain";
}
