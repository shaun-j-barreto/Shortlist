import { describe, expect, it } from "vitest";
import {
  declaredUncompressedSize,
  detectFileType,
  extractResume,
} from "@/lib/analyzer/extract";
import { UnsupportedFileTypeError } from "@/lib/analyzer/errors";
import {
  DOCX_MIME,
  MAX_DOCX_UNCOMPRESSED_BYTES,
  PDF_MIME,
} from "@/lib/constants";
import type { AnalyzeInput } from "@/lib/analyzer/types";

const encoder = new TextEncoder();

function ascii(value: string): Uint8Array {
  return encoder.encode(value);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
}

describe("file type detection", () => {
  it("accepts a PDF magic header", () => {
    expect(detectFileType(ascii("%PDF-1.7\nbody"), PDF_MIME)).toBe("pdf");
  });

  it("rejects a PDF declared with the wrong contents", () => {
    expect(() => detectFileType(ascii("not a pdf"), PDF_MIME)).toThrow(
      UnsupportedFileTypeError,
    );
  });

  it("accepts a DOCX zip containing word/document.xml", () => {
    const bytes = concat(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
      ascii("word/document.xml"),
    );
    expect(detectFileType(bytes, DOCX_MIME)).toBe("docx");
  });

  it("rejects a zip that is not a DOCX", () => {
    const bytes = concat(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
      ascii("word/other.xml"),
    );
    expect(() => detectFileType(bytes, DOCX_MIME)).toThrow(
      UnsupportedFileTypeError,
    );
  });

  it("rejects unsupported MIME types", () => {
    expect(() =>
      detectFileType(ascii("%PDF-1.7"), "text/plain"),
    ).toThrow(UnsupportedFileTypeError);
  });
});

/**
 * Minimal single-entry ZIP writer. Only the fields the guard reads are
 * meaningful; everything else is zero. Storing the payload uncompressed keeps
 * the fixture honest: the archive really is small, while the directory claims
 * it expands to hundreds of megabytes.
 */
function fakeZip(name: string, uncompressedSize: number): Uint8Array {
  const nameBytes = ascii(name);
  const payload = ascii("x");
  const local = new Uint8Array(30 + nameBytes.length);
  const localView = new DataView(local.buffer);
  localView.setUint32(0, 0x04034b50, true);
  localView.setUint16(4, 20, true);
  localView.setUint32(18, payload.length, true);
  localView.setUint32(22, uncompressedSize, true);
  localView.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);

  const central = new Uint8Array(46 + nameBytes.length);
  const centralView = new DataView(central.buffer);
  centralView.setUint32(0, 0x02014b50, true);
  centralView.setUint16(4, 20, true);
  centralView.setUint16(6, 20, true);
  centralView.setUint32(20, payload.length, true);
  centralView.setUint32(24, uncompressedSize, true);
  centralView.setUint16(28, nameBytes.length, true);
  central.set(nameBytes, 46);

  const localOffset = 0;
  const directoryOffset = local.length + payload.length;
  centralView.setUint32(42, localOffset, true);

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, 1, true);
  eocdView.setUint16(10, 1, true);
  eocdView.setUint32(12, central.length, true);
  eocdView.setUint32(16, directoryOffset, true);

  return concat(local, payload, central, eocd);
}

function docxInput(bytes: Uint8Array): AnalyzeInput {
  return {
    role: "Engineer",
    experience: "5 years",
    domain: "software",
    targetCompany: "",
    jobDescription: "",
    file: {
      bytes,
      fileName: "resume.docx",
      mimeType: DOCX_MIME,
      fileType: "docx",
      size: bytes.byteLength,
    },
  };
}

describe("DOCX zip-bomb guard", () => {
  it("reads the declared uncompressed size from the central directory", () => {
    expect(declaredUncompressedSize(fakeZip("word/document.xml", 1234))).toBe(
      1234,
    );
  });

  it("rejects an archive that declares 500 MB before inflating it", async () => {
    const bytes = fakeZip("word/document.xml", 500 * 1024 * 1024);

    expect(declaredUncompressedSize(bytes)).toBeGreaterThan(
      MAX_DOCX_UNCOMPRESSED_BYTES,
    );
    await expect(extractResume(docxInput(bytes))).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      status: 422,
    });
  });

  it("does not block an archive under the ceiling", async () => {
    const bytes = fakeZip("word/document.xml", 1024);

    // The payload is not a real document, so extraction fails later — the
    // point is that it fails for content, not for the declared size.
    await expect(extractResume(docxInput(bytes))).rejects.toMatchObject({
      code: "UNREADABLE_FILE",
    });
  });
});

/**
 * Builds a real, single-font PDF with a valid xref table so the production
 * PDF path is exercised without committing a binary fixture.
 */
function buildPdf(pages: string[][]): Uint8Array {
  const pageIds = pages.map((_, index) => index + 3);
  const contentIds = pages.map((_, index) => index + 3 + pages.length);
  const fontId = 3 + pages.length * 2;

  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  ];

  pages.forEach((lines, index) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentIds[index]} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`,
    );
  });

  pages.forEach((lines) => {
    const content = ["BT", "/F1 11 Tf", "72 720 Td", "14 TL"];
    lines.forEach((line, index) => {
      const escaped = line.replace(/([()\\])/g, "\\$1");
      content.push(index === 0 ? `(${escaped}) Tj` : `T* (${escaped}) Tj`);
    });
    content.push("ET");
    const stream = content.join("\n");
    objects.push(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });

  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

function pdfInput(bytes: Uint8Array): AnalyzeInput {
  return {
    role: "Engineer",
    experience: "5 years",
    domain: "software",
    targetCompany: "",
    jobDescription: "",
    file: {
      bytes,
      fileName: "resume.pdf",
      mimeType: PDF_MIME,
      fileType: "pdf",
      size: bytes.byteLength,
    },
  };
}

const RESUME_LINES = [
  "Priya Raman",
  "priya.raman@example.com | +1 415 555 0142",
  "EXPERIENCE",
  "Staff Software Engineer, Marqeta",
  "Led the ledger migration, cutting p95 latency 42% across 12M transactions.",
  "Mentored 7 engineers and cut on-call pages 61% with better alerts.",
  "EDUCATION",
  "BSc Computer Science, University of Illinois",
  "SKILLS",
  "Go, TypeScript, Postgres, Kafka, Kubernetes, OpenTelemetry",
];

describe("PDF extraction", () => {
  it("extracts text, headings, and the page count", async () => {
    const result = await extractResume(pdfInput(buildPdf([RESUME_LINES])));

    expect(result.fileType).toBe("pdf");
    expect(result.pageCount).toBe(1);
    expect(result.pageCountEstimated).toBe(false);
    expect(result.text).toContain("Priya Raman");
    expect(result.text).toContain("cutting p95 latency 42%");
    expect(result.structuralHeadings).toContain("EXPERIENCE");
    expect(result.structuralHeadings).toContain("SKILLS");
  });

  it("counts every page in a multi-page PDF", async () => {
    const result = await extractResume(
      pdfInput(buildPdf([RESUME_LINES, [...RESUME_LINES].reverse()])),
    );

    expect(result.pageCount).toBe(2);
    expect(result.text).toContain("Priya Raman");
  });

  it("rejects an image-only PDF as scanned", async () => {
    await expect(
      extractResume(pdfInput(buildPdf([[" ", " "] ]))),
    ).rejects.toMatchObject({ code: "SCANNED_PDF" });
  });
});
