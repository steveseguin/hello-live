import { readFile } from "node:fs/promises";

export async function serveHtml(filename: string) {
  const content = await readFile(new URL("frontend/" + filename, import.meta.url), "utf8");
  return new Response(content, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
