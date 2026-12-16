import {
  DOCX_MIME,
  MAX_DOCX_UNCOMPRESSED_BYTES,
  MAX_DOMAIN_CHARS,
  MAX_EXPERIENCE_CHARS,
  MAX_COMPANY_CHARS,
  MAX_EXTRACTED_TEXT_CHARS,
  MAX_FILE_NAME_CHARS,
  MAX_FILE_SIZE_BYTES,
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_PDF_PAGES,
  MAX_ROLE_CHARS,
  MIN_EXTRACTED_TEXT_CHARS,
  PDF_MIME,
} from "@/lib/constants";
import {
  AppError,
  FileTooLargeError,
  ScannedPdfError,
  UnreadableFileError,
  UnsupportedFileTypeError,
} from "./errors";
import type { AnalyzeInput, ExtractedResume, FileType } from "./types";

const PDF_SIGNATURE = "%PDF-";
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04] as const;
const DOCX_MARKER = "word/document.xml";
const PDF_SCAN_LIMIT_BYTES = 1024;

const HEADING_PATTERNS = [
  /^(work\s+)?experience\b/i,
  /^professional experience\b/i,
  /^employment( history)?\b/i,
  /^work history\b/i,
  /^education\b/i,
  /^academic background\b/i,
  /^skills\b/i,
  /^technical skills\b/i,
  /^core competencies\b/i,
  /^projects?\b/i,
  /^selected projects\b/i,
  /^personal projects\b/i,
  /^certifications?\b/i,
  /^summary\b/i,
  /^profile\b/i,
];

function hasPdfMagic(bytes: Uint8Array): boolean {
  const head = Buffer.from(
    bytes.subarray(0, Math.min(bytes.length, PDF_SCAN_LIMIT_BYTES)),
  );
  return head.includes(PDF_SIGNATURE);
}

function hasDocxMagic(bytes: Uint8Array): boolean {
  if (bytes.length < ZIP_SIGNATURE.length) return false;
  const hasZipHeader = ZIP_SIGNATURE.every(
    (byte, index) => bytes[index] === byte,
  );
  if (!hasZipHeader) return false;
  return Buffer.from(bytes).includes(DOCX_MARKER);
}

export function detectFileType(
  bytes: Uint8Array,
  mimeType: string,
): FileType {
  const normalizedMime = (mimeType.split(";")[0] ?? "").trim().toLowerCase();

  if (normalizedMime === PDF_MIME) {
    if (!hasPdfMagic(bytes)) {
      throw new UnsupportedFileTypeError(
        "This file is declared as a PDF, but its contents are not a valid PDF.",
      );
    }
    return "pdf";
  }

  if (normalizedMime === DOCX_MIME) {
    if (!hasDocxMagic(bytes)) {
      throw new UnsupportedFileTypeError(
        "This file is declared as a DOCX, but its contents are not a valid DOCX document.",
      );
    }
    return "docx";
  }

  throw new UnsupportedFileTypeError();
}

function readRequiredString(
  formData: FormData,
  key: string,
  label: string,
  maxLength: number,
): string {
  const value = formData.get(key);
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AppError("VALIDATION_ERROR", `${label} is required.`, 400, {
      details: { [key]: `${label} is required.` },
    });
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    const message = `${label} must be ${maxLength} characters or fewer.`;
    throw new AppError("VALIDATION_ERROR", message, 400, {
      details: { [key]: message },
    });
  }

  return trimmed;
}

function readOptionalString(
  formData: FormData,
  key: string,
  label: string,
  maxLength: number,
): string {
  const value = formData.get(key);
  if (typeof value !== "string") return "";

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    const message = `${label} must be ${maxLength} characters or fewer.`;
    throw new AppError("VALIDATION_ERROR", message, 400, {
      details: { [key]: message },
    });
  }

  return trimmed;
}

function sanitizeFileName(fileName: string): string {
  const clean = fileName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_FILE_NAME_CHARS);
  return clean.length > 0 ? clean : "resume";
}

export async function parseAnalyzeRequest(
  formData: FormData,
): Promise<AnalyzeInput> {
  const role = readRequiredString(formData, "role", "Role", MAX_ROLE_CHARS);
  const experience = readRequiredString(
    formData,
    "experience",
    "Experience",
    MAX_EXPERIENCE_CHARS,
  );
  const domain = readRequiredString(
    formData,
    "domain",
    "Domain",
    MAX_DOMAIN_CHARS,
  );
  const targetCompany = readOptionalString(
    formData,
    "targetCompany",
    "Target company",
    MAX_COMPANY_CHARS,
  );
  const jobDescription = readOptionalString(
    formData,
    "jobDescription",
    "Job description",
    MAX_JOB_DESCRIPTION_CHARS,
  );

  const fileEntry = formData.get("file");
  if (fileEntry === null || typeof fileEntry === "string") {
    throw new AppError("VALIDATION_ERROR", "A resume file is required.", 400, {
      details: { file: "Upload a PDF or DOCX file." },
    });
  }

  if (fileEntry.size === 0) {
    throw new AppError("VALIDATION_ERROR", "The uploaded file is empty.", 400, {
      details: { file: "Upload a non-empty PDF or DOCX file." },
    });
  }

  if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
    throw new FileTooLargeError();
  }

  const mimeType = fileEntry.type.trim().toLowerCase();
  if (mimeType !== PDF_MIME && mimeType !== DOCX_MIME) {
    throw new UnsupportedFileTypeError();
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  const fileType = detectFileType(bytes, mimeType);

  return {
    role,
    experience,
    domain,
    targetCompany,
    jobDescription,
    file: {
      bytes,
      fileName: sanitizeFileName(fileEntry.name),
      mimeType,
      fileType,
      size: fileEntry.size,
    },
  };
}

function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function countWords(value: string): number {
  const trimmed = value.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

function extractHeadingsFromHtml(value: string): string[] {
  const matches = value.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi);
  const headings: string[] = [];

  for (const match of matches) {
    const raw = match[1] ?? "";
    const text = decodeHtmlEntities(raw.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (text.length > 0 && text.length <= 80) headings.push(text);
  }

  return uniqueStrings(headings);
}

function detectHeadings(value: string): string[] {
  const headings: string[] = [];

  for (const line of value.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.length > 80) continue;
    if (HEADING_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      headings.push(trimmed);
    }
  }

  return uniqueStrings(headings);
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }

  return result;
}

function assertTextWithinLimits(text: string, label: string): void {
  if (text.length > MAX_EXTRACTED_TEXT_CHARS) {
    throw new AppError(
      "VALIDATION_ERROR",
      `${label} contains too much text to analyze. Upload a concise resume.`,
      422,
    );
  }
}

async function extractPdf(input: AnalyzeInput): Promise<ExtractedResume> {
  const { extractText } = await import("unpdf");

  let totalPages = 0;
  let rawText = "";

  try {
    // unpdf detaches the array buffer it is given, so hand it a copy and keep
    // the original bytes intact for the multimodal request.
    const result = await extractText(input.file.bytes.slice(), {
      mergePages: true,
    });
    totalPages = result.totalPages;
    rawText = Array.isArray(result.text)
      ? result.text.join("\n")
      : result.text;
  } catch {
    throw new UnreadableFileError(
      "We could not read this PDF. It may be corrupted or password-protected.",
    );
  }

  const text = cleanText(rawText);
  if (text.replace(/\s/g, "").length < MIN_EXTRACTED_TEXT_CHARS) {
    throw new ScannedPdfError();
  }

  if (totalPages > MAX_PDF_PAGES) {
    throw new AppError(
      "VALIDATION_ERROR",
      `This PDF has ${totalPages} pages. Upload a resume with ${MAX_PDF_PAGES} pages or fewer.`,
      422,
    );
  }

  assertTextWithinLimits(text, "This PDF");

  return {
    text,
    pageCount: Math.max(1, totalPages),
    pageCountEstimated: false,
    fileType: "pdf",
    structuralHeadings: detectHeadings(text),
  };
}

/**
 * Reads the ZIP central directory and sums the declared uncompressed sizes.
 *
 * Mammoth (via jszip) inflates the whole archive before the extracted-text cap
 * can run, so a 1 MB DOCX that expands to 500 MB is a cheap denial of service.
 * The central directory states the expanded size up front: 46-byte records,
 * uncompressed size at +24, name/extra/comment lengths at +28/+30/+32.
 *
 * Returns 0 when the archive cannot be parsed; mammoth then reports the real
 * problem. A ZIP64 marker (0xffffffff) is treated as unbounded, because parsing
 * the extra field for a document that large buys nothing.
 */
export function declaredUncompressedSize(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const EOCD_SIGNATURE = 0x06054b50;
  const CENTRAL_SIGNATURE = 0x02014b50;
  const ZIP64_MARKER = 0xffffffff;
  const EOCD_MIN = 22;
  const searchFloor = Math.max(0, bytes.byteLength - (EOCD_MIN + 0xffff));

  let eocd = -1;
  for (let offset = bytes.byteLength - EOCD_MIN; offset >= searchFloor; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      eocd = offset;
      break;
    }
  }

  if (eocd < 0) return 0;

  const entryCount = view.getUint16(eocd + 10, true);
  const directoryOffset = view.getUint32(eocd + 16, true);

  if (directoryOffset === ZIP64_MARKER) return Number.MAX_SAFE_INTEGER;
  if (directoryOffset + 4 > bytes.byteLength) return 0;

  let cursor = directoryOffset;
  let total = 0;

  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > bytes.byteLength) return 0;
    if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) return 0;

    const uncompressed = view.getUint32(cursor + 24, true);
    if (uncompressed === ZIP64_MARKER) return Number.MAX_SAFE_INTEGER;
    total += uncompressed;

    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    cursor += 46 + nameLength + extraLength + commentLength;

    if (total > MAX_DOCX_UNCOMPRESSED_BYTES) return total;
  }

  return total;
}

async function extractDocx(input: AnalyzeInput): Promise<ExtractedResume> {
  // Check the declared size before importing mammoth: the point is to avoid
  // inflating anything at all.
  if (declaredUncompressedSize(input.file.bytes) > MAX_DOCX_UNCOMPRESSED_BYTES) {
    throw new AppError(
      "FILE_TOO_LARGE",
      "This document is too large when expanded. Upload a smaller DOCX.",
      422,
    );
  }

  const mammoth = (await import("mammoth")).default;
  const buffer = Buffer.from(input.file.bytes);

  let rawText = "";
  let html = "";

  try {
    const [rawResult, htmlResult] = await Promise.all([
      mammoth.extractRawText({ buffer }),
      mammoth.convertToHtml({ buffer }),
    ]);
    rawText = rawResult.value;
    html = htmlResult.value;
  } catch {
    throw new UnreadableFileError(
      "We could not read this DOCX. It may be corrupted or password-protected.",
    );
  }

  const text = cleanText(rawText);
  if (text.replace(/\s/g, "").length < MIN_EXTRACTED_TEXT_CHARS) {
    throw new UnreadableFileError(
      "We could not read enough text from this DOCX. Upload a text-based resume.",
    );
  }

  assertTextWithinLimits(text, "This DOCX");

  const structuralHeadings = uniqueStrings([
    ...extractHeadingsFromHtml(html),
    ...detectHeadings(text),
  ]);

  return {
    text,
    pageCount: Math.max(1, Math.ceil(countWords(text) / 500)),
    pageCountEstimated: true,
    fileType: "docx",
    structuralHeadings,
  };
}

export async function extractResume(
  input: AnalyzeInput,
): Promise<ExtractedResume> {
  return input.file.fileType === "pdf"
    ? extractPdf(input)
    : extractDocx(input);
}
