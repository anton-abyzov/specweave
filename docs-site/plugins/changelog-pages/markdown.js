// A small, escaped Markdown subset for changelog entry bodies: paragraphs, "## " headings,
// "- " lists, **bold**, `code` and [links](https://… or /…). Everything else is text, so an
// entry can never inject HTML or script into the page or the feed.
'use strict';

const escapeHtml = text => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const SAFE_HREF = /^(https:\/\/[^\s"'<>]+|\/[^\s"'<>]*|#[A-Za-z0-9-]+)$/;

function inline(text) {
  // Split out code spans first so their contents are never formatted.
  return String(text).split(/(`[^`]+`)/g).map(part => {
    if (/^`[^`]+`$/.test(part)) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
    let html = escapeHtml(part);
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      const raw = href.replace(/&amp;/g, '&');
      if (!SAFE_HREF.test(raw)) return label;
      const external = raw.startsWith('https://');
      return `<a href="${escapeHtml(raw)}"${external ? ' rel="noopener"' : ''}>${label}</a>`;
    });
    return html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }).join('');
}

/** Render an entry body to safe HTML. */
function renderBody(markdown) {
  const blocks = String(markdown).replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  return blocks.map(block => {
    const lines = block.split('\n').map(line => line.trimEnd());
    if (lines.length === 1 && /^##\s+/.test(lines[0])) return `<h2>${inline(lines[0].replace(/^##\s+/, ''))}</h2>`;
    if (lines.every(line => /^[-*]\s+/.test(line))) {
      return `<ul>${lines.map(line => `<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    }
    return `<p>${inline(lines.join(' '))}</p>`;
  }).filter(Boolean).join('\n');
}

/** Plain text for feeds and descriptions. */
function plainText(markdown) {
  return String(markdown)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^##\s+/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {renderBody, plainText, escapeHtml};
