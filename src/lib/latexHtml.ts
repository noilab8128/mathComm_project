/**
 * Problem and solution text as HTML for MathPreview: plain text is escaped and keeps its line breaks, LaTeX parts
 * ($…$, $$…$$, \(…\), \[…\], \commands, x^2) are kept for MathJax. Pure, so it runs in the browser too
 * (the problem window no longer waits for /api/preview, 2026-12-23).
 * LaTeX parts are escaped as well: MathJax reads the text, so "$a<b$" still renders, and markup cannot slip in.
 */
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

const LATEX = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]+\$|\\[a-zA-Z]+|[\w\d]*[\^_]\{?[^}\s]+\}?)/g;

export function latexToHtml(content: string): string {
  if (!content) return "";
  // Text between LaTeX parts is kept even when it is only a space, so "\geq \cdots" stays two commands.
  const text = (s: string) => escapeHtml(s).replace(/\n\n+/g, "<br><br>").replace(/\n/g, "<br>");
  let html = "";
  let last = 0;
  for (const match of content.matchAll(LATEX)) {
    html += text(content.slice(last, match.index)) + escapeHtml(match[0]);
    last = (match.index ?? 0) + match[0].length;
  }
  return (html + text(content.slice(last))).replace(/^(<br>)+|(<br>)+$/g, "");
}
