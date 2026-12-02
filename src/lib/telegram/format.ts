/**
 * Converts common Markdown output from Gemini (**bold**, *italic*, `code`,
 * ### Headings, bullet lists) into clean, safe Telegram HTML so users never
 * see raw `**` or `###` symbols in Telegram.
 */
export function markdownToTelegramHtml(input: string): string {
  // 1. Escape raw HTML entities first
  let out = input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 2. Preserve inline code spans before formatting bold/italic
  const codePlaceholders: string[] = [];
  out = out.replace(/`([^`\n]+)`/g, (_, code: string) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // 3. Markdown headings (### Title -> <b>Title</b>)
  out = out.replace(/^#{1,6}\s+(.+)$/gm, "<b>$1</b>");

  // 4. Bullet points (* item or - item -> • item)
  out = out.replace(/^[*-]\s+/gm, "• ");

  // 5. Bold (**text**)
  out = out.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");

  // 6. Italic (*text*) — avoid matching inside words
  out = out.replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>");

  // 7. Restore inline code placeholders
  out = out.replace(
    /\u0000CODE(\d+)\u0000/g,
    (_, idxStr: string) => codePlaceholders[Number(idxStr)] || ""
  );

  return out;
}
