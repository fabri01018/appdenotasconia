/**
 * Round-trip serializer between TipTap / ProseMirror JSON documents
 * and the app's existing SQLite task.description plain-text format.
 *
 * Must stay 100% compatible with lib/blocks-utils.js:
 *   # / ## / ### headers
 *   - [ ] / - [x] checkboxes
 *   - bullet items
 *   > collapsible toggles (children indented by 2 spaces per level)
 *   plain paragraphs and blank lines
 */

/**
 * Extract plain inline text from a ProseMirror JSON node.
 * Preserves hardBreak as newline characters so callers can handle multi-line breaks safely.
 * @param {object} node
 * @returns {string}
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

/**
 * Push a possibly multi-line text value with the given prefix on line 0 and indent on continuation lines.
 */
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
 * Recursively serialize TipTap JSON block nodes to indented lines.
 * @param {Array} nodes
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
      const text = extractInlineText(node);
      pushPrefixedText(lines, indent, '', text);
    } else if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level) || 1;
      const level = Math.min(3, Math.max(1, rawLevel));
      const prefix = `${'#'.repeat(level)} `;
      pushPrefixedText(lines, indent, prefix, extractInlineText(node));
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

/**
 * Convert a TipTap JSON document into the app's stored task.description string.
 * @param {object} json
 * @returns {string}
 */
export function docToDescription(json) {
  if (!json || !Array.isArray(json.content)) return '';
  return serializeNodesToLines(json.content, 0).join('\n');
}

/**
 * Parse task.description plain text into a TipTap JSON document.
 * Saved toggle blocks default to collapsed (`open: false`), matching lib/blocks-utils.js.
 *
 * @param {string|null|undefined} text
 * @param {{ defaultToggleOpen?: boolean }} [options]
 * @returns {object} TipTap JSON doc
 */
export function descriptionToDoc(text, options = {}) {
  const { defaultToggleOpen = false } = options;

  if (typeof text !== 'string' || text.length === 0) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }

  const lines = text.split('\n');
  const root = [];
  const stack = []; // Stack of { children: Array, indentLevel: number }

  const textContent = (str) => (str ? [{ type: 'text', text: str }] : undefined);

  const pushNode = (targetArray, node) => {
    // Group consecutive bullet items into one bulletList and consecutive task items into one taskList
    const prev = targetArray[targetArray.length - 1];
    if (node.type === 'listItem') {
      if (prev && prev.type === 'bulletList') {
        prev.content.push(node);
      } else {
        targetArray.push({ type: 'bulletList', content: [node] });
      }
      return;
    }
    if (node.type === 'taskItem') {
      if (prev && prev.type === 'taskList') {
        prev.content.push(node);
      } else {
        targetArray.push({ type: 'taskList', content: [node] });
      }
      return;
    }
    targetArray.push(node);
  };

  for (const line of lines) {
    const indentMatch = line.match(/^(\s*)/);
    const indent = indentMatch ? indentMatch[1].length : 0;
    const indentLevel = Math.floor(indent / 2);
    const trimmed = line.trim();

    while (stack.length > 0 && stack[stack.length - 1].indentLevel >= indentLevel) {
      stack.pop();
    }

    const targetArray = stack.length > 0 ? stack[stack.length - 1].children : root;

    // Empty line -> empty paragraph at current nesting level
    if (trimmed.length === 0) {
      pushNode(targetArray, { type: 'paragraph' });
      continue;
    }

    // Priority 1: Check blocks (- [ ] or - [x] / - [X])
    const checkMatch = trimmed.match(/^-\s*\[([\sxX])\]\s*(.*)$/);
    // Priority 2: Header blocks (# , ## , ### with non-empty content, matching lib/blocks-utils.js)
    const headerMatch = !checkMatch && trimmed.match(/^(#{1,3})\s+(.+)$/);
    // Priority 3: Toggle blocks (starts with "> " or bare ">" for empty toggle)
    const isToggle = !checkMatch && !headerMatch && (trimmed === '>' || trimmed.startsWith('> '));
    // Priority 4: Bullet blocks (- content)
    const bulletMatch = !checkMatch && !headerMatch && !isToggle && trimmed.match(/^-\s+(.*)$/);

    if (checkMatch) {
      pushNode(targetArray, {
        type: 'taskItem',
        attrs: { checked: checkMatch[1].toLowerCase() === 'x' },
        content: [{ type: 'paragraph', content: textContent(checkMatch[2] || '') }],
      });
    } else if (headerMatch) {
      pushNode(targetArray, {
        type: 'heading',
        attrs: { level: headerMatch[1].length },
        content: textContent(headerMatch[2] || ''),
      });
    } else if (isToggle) {
      const summaryText = trimmed.startsWith('> ') ? trimmed.substring(2).trim() : '';
      const children = [];
      const toggleNode = {
        type: 'toggleBlock',
        attrs: { open: Boolean(defaultToggleOpen) },
        content: [
          { type: 'toggleSummary', content: textContent(summaryText) },
          { type: 'toggleContent', content: children },
        ],
      };
      pushNode(targetArray, toggleNode);
      stack.push({ children, indentLevel });
    } else if (bulletMatch) {
      pushNode(targetArray, {
        type: 'listItem',
        content: [{ type: 'paragraph', content: textContent(bulletMatch[1] || '') }],
      });
    } else {
      pushNode(targetArray, {
        type: 'paragraph',
        content: textContent(trimmed),
      });
    }
  }

  // Ensure every toggleContent has at least one block (ProseMirror schema: content = 'block+')
  const ensureNonEmptyToggles = (nodes) => {
    for (const n of nodes) {
      if (n.type === 'toggleBlock') {
        const content = n.content[1];
        if (!content.content || content.content.length === 0) {
          content.content = [{ type: 'paragraph' }];
        } else {
          ensureNonEmptyToggles(content.content);
        }
      }
    }
  };
  ensureNonEmptyToggles(root);

  return {
    type: 'doc',
    content: root.length > 0 ? root : [{ type: 'paragraph' }],
  };
}
