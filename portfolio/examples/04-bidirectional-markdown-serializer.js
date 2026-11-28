/**
 * Portfolio Excerpt — ProseMirror JSON to Plain-Text Markdown Serializer
 *
 * Converts TipTap/ProseMirror JSON documents into a compact, human-readable
 * plain-text representation stored in local SQLite and passed directly into
 * AI prompts:
 *   # / ## / ###   Headings
 *   - [ ] / - [x]  Checkboxes (with arbitrary nesting)
 *   -              Bullet lists (with arbitrary nesting)
 *   >              Collapsible toggles (children indented by 2 spaces per level)
 *
 * Includes a defensive fallback so unrecognized node types never silently drop
 * user content.
 */

export function extractInlineText(node) {
  if (!node || !Array.isArray(node.content)) return '';
  return node.content
    .map((child) => {
      if (!child) return '';
      if (child.type === 'text') return child.text || '';
      if (child.type === 'hardBreak') return '\n';
      return extractInlineText(child);
    })
    .join('');
}

function pushPrefixedText(lines, indent, prefix, text) {
  if (!text.includes('\n')) {
    lines.push(`${indent}${prefix}${text}`);
    return;
  }
  const parts = text.split('\n');
  lines.push(`${indent}${prefix}${parts[0]}`);
  for (let i = 1; i < parts.length; i += 1) {
    lines.push(`${indent}${parts[i]}`);
  }
}

/**
 * Recursively serializes ProseMirror block nodes to 2-space indented lines.
 * @param {Array<Object>} nodes
 * @param {number} indentLevel
 * @returns {string[]}
 */
export function serializeNodesToLines(nodes, indentLevel = 0) {
  if (!Array.isArray(nodes)) return [];
  const indent = '  '.repeat(indentLevel);
  const lines = [];

  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;

    if (node.type === 'paragraph') {
      pushPrefixedText(lines, indent, '', extractInlineText(node));
    } else if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level) || 1;
      const level = Math.min(3, Math.max(1, rawLevel));
      pushPrefixedText(lines, indent, `${'#'.repeat(level)} `, extractInlineText(node));
    } else if (node.type === 'bulletList') {
      for (const item of node.content || []) {
        const firstPara = (item.content || []).find((c) => c.type === 'paragraph');
        pushPrefixedText(lines, indent, '- ', firstPara ? extractInlineText(firstPara) : '');
        const nested = (item.content || []).filter((c) => c !== firstPara);
        if (nested.length > 0) {
          lines.push(...serializeNodesToLines(nested, indentLevel + 1));
        }
      }
    } else if (node.type === 'taskList') {
      for (const item of node.content || []) {
        const box = item.attrs?.checked ? '[x]' : '[ ]';
        const firstPara = (item.content || []).find((c) => c.type === 'paragraph');
        pushPrefixedText(lines, indent, `- ${box} `, firstPara ? extractInlineText(firstPara) : '');
        const nested = (item.content || []).filter((c) => c !== firstPara);
        if (nested.length > 0) {
          lines.push(...serializeNodesToLines(nested, indentLevel + 1));
        }
      }
    } else if (node.type === 'toggleBlock') {
      const summary = (node.content || []).find((c) => c.type === 'toggleSummary');
      const content = (node.content || []).find((c) => c.type === 'toggleContent');
      lines.push(`${indent}> ${summary ? extractInlineText(summary) : ''}`);

      if (content && Array.isArray(content.content)) {
        const isSingleEmpty =
          content.content.length === 1 &&
          content.content[0].type === 'paragraph' &&
          extractInlineText(content.content[0]) === '';
        if (!isSingleEmpty) {
          lines.push(...serializeNodesToLines(content.content, indentLevel + 1));
        }
      }
    } else if (Array.isArray(node.content)) {
      // Defensive fallback so unexpected node types never silently lose user content
      const hasBlockChildren = node.content.some(
        (c) => c && c.type !== 'text' && c.type !== 'hardBreak'
      );
      if (hasBlockChildren) {
        lines.push(...serializeNodesToLines(node.content, indentLevel));
      } else {
        pushPrefixedText(lines, indent, '', extractInlineText(node));
      }
    }
  }

  return lines;
}

export function serializeDocToPlainText(docJson) {
  if (!docJson || !Array.isArray(docJson.content)) return '';
  return serializeNodesToLines(docJson.content, 0).join('\n');
}
