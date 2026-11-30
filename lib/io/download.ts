export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadText = (text: string, filename: string, mime = "text/plain") => downloadBlob(new Blob([text], { type: mime + ";charset=utf-8" }), filename);

export const safeName = (s: string) => s.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60) || "pathitz";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}
