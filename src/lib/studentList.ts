import { extractRegNos, listTypeOf } from "./rules";

export const MAX_LIST_BYTES = 2 * 1024 * 1024;

/**
 * Reads a department's student list and returns the Reg. Nos. in it.
 * Excel, CSV, PDF, Word (.docx) and plain text are all turned into text first,
 * so a Reg. No. is found wherever it sits: any column, a table, or a sentence.
 */
export async function readStudentList(file: File): Promise<{ regNos: string[] } | { error: string }> {
  const type = listTypeOf(file.name);
  if (!type) return { error: "Upload an Excel (.xlsx), CSV, PDF or Word (.docx) file." };
  if (file.size === 0) return { error: "That file is empty." };
  if (file.size > MAX_LIST_BYTES) return { error: "The file must be 2 MB or smaller." };

  const buffer = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    text = await fileToText(type, buffer);
  } catch {
    return { error: "Couldn't read that file. Check it opens normally, or save it as CSV and try again." };
  }
  const regNos = extractRegNos(text);
  if (regNos.length === 0) {
    return { error: "No Reg. Nos. (like RA2311004010123) were found in that file." };
  }
  return { regNos };
}

async function fileToText(type: string, buffer: Buffer): Promise<string> {
  switch (type) {
    case "csv":
    case "txt":
      return buffer.toString("utf8");
    case "xlsx": {
      // Every sheet, every cell: lists are often split across sheets by section.
      const { default: readSheets } = await import("read-excel-file/node");
      const sheets = await readSheets(buffer);
      return sheets.map((s) => s.data.map((row) => row.map((cell) => String(cell ?? "")).join(" ")).join("\n")).join("\n");
    }
    case "docx": {
      const mammoth = await import("mammoth");
      return (await mammoth.extractRawText({ buffer })).value;
    }
    case "pdf": {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      return text;
    }
    default:
      throw new Error(`Unsupported list type ${type}`);
  }
}
