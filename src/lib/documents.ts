// Shared bits for the private deal document folders.
export const DOC_BUCKET = "deal-documents";
export const DOC_CATEGORIES = ["Contract", "Disclosures", "Inspection", "Appraisal", "Survey", "Closing", "Other"] as const;
export const DOC_MAX_BYTES = 25 * 1024 * 1024;
export const DOC_TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif",
  webp: "image/webp", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain",
};
export const DOC_ACCEPT = Object.keys(DOC_TYPES).map((e) => `.${e}`).join(",");

export const docType = (name: string) => DOC_TYPES[(name.split(".").pop() ?? "").toLowerCase()] ?? null;
// Keep letters, numbers, dots, dashes, spaces and brackets so the stored name is safe in a path.
export const safeFileName = (name: string) => name.replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || "document";
export const docSize = (n?: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
export const byCategory = <T extends { category: string }>(docs: T[]) =>
  DOC_CATEGORIES.map((c) => [c, docs.filter((d) => d.category === c)] as const).filter(([, list]) => list.length);
