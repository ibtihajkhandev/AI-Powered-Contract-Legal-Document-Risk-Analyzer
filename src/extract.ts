import mammoth from "mammoth";
import { extractText } from "unpdf";

export async function extractTextFromBuffer(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const ext = filename.toLowerCase().split(".").pop() ?? "";

  if (ext === "pdf") {
    const uint8 = new Uint8Array(buffer);
    const result = await extractText(uint8, { mergePages: true });
    if (Array.isArray(result.text)) {
      return result.text.join("\n");
    }
    return String(result.text ?? "");
  }

  if (ext === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    return result.value ?? "";
  }

  if (ext === "txt") {
    return buffer.toString("utf-8");
  }

  throw new Error(
    `Unsupported file type: .${ext || "unknown"}. Please upload PDF, DOCX, or TXT.`
  );
}

export function validateDocumentText(text: string): true {
  if (!text || text.trim().length < 50) {
    throw new Error(
      "This document seems empty or too short to analyze (minimum 50 characters). Please check the file."
    );
  }
  return true;
}
