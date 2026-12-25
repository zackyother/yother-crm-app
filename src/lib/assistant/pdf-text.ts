// The words in a PDF, page by page, read on our own server. Only this text (with private numbers
// taken out) can go to the AI service, never the file.
export async function pdfPages(bytes: ArrayBuffer): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).map((t) => t.replace(/[ \t]+/g, " ").trim());
}
