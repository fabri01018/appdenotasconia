/**
 * Portfolio Excerpt — Custom TipTap / ProseMirror Collapsible Toggle Node
 *
 * Implements a Notion-style recursive collapsible toggle schema:
 *   toggleBlock -> toggleSummary (inline*) + toggleContent (block+)
 *
 * Highlights:
 *   - Atomic ProseMirror transactions with `tr.mapping.map` position tracking
 *   - Ergonomic keyboard UX:
 *       • Enter on empty summary -> unwraps toggle back to a normal paragraph
 *       • Enter mid-summary      -> splits trailing text into a new sibling toggle
 *       • Enter on trailing empty paragraph inside content -> exits toggle cleanly
 */

import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

function createEmptyToggleNode(schema, summaryText = '') {
  const { toggleBlock, toggleSummary, toggleContent, paragraph } = schema.nodes;
  return toggleBlock.create({ open: true }, [
    toggleSummary.create(null, summaryText ? schema.text(summaryText) : null),
    toggleContent.create(null, [paragraph.create()]),
  ]);
}

/**
 * Replaces a toggleBlock with a normal paragraph containing its summary,
 * followed by any non-empty children from its toggleContent.
 */
function unwrapToggleBlock(tr, schema, togglePos, toggleNode) {
  const summaryNode = toggleNode.child(0);
  const contentNode = toggleNode.child(1);
  const replacement = [schema.nodes.paragraph.create(null, summaryNode.content)];

  contentNode.forEach((child) => {
    const isSoleEmpty =
      child.type.name === 'paragraph' &&
      child.content.size === 0 &&
      contentNode.childCount === 1;
    if (!isSoleEmpty) {
      replacement.push(child);
    }
  });

  tr.replaceWith(togglePos, togglePos + toggleNode.nodeSize, replacement);
  return replacement;
}

/**
 * Handles Enter inside `toggleSummary`:
 * - Empty summary: exit toggle mode (convert back to normal paragraph).
 * - Non-empty summary: split trailing text into a sibling toggleBlock right after.
 */
function handleToggleSummaryEnter(editor) {
  const { state } = editor;
  const { $from, $to, empty } = state.selection;
  if ($from.parent.type.name !== 'toggleSummary' || !$from.sameParent($to)) {
    return false;
  }

  const toggleDepth = $from.depth - 1;
  const toggleNode = $from.node(toggleDepth);
  const togglePos = $from.before(toggleDepth);

  if (empty && $from.parent.content.size === 0) {
    return editor.commands.command(({ tr, dispatch }) => {
      unwrapToggleBlock(tr, state.schema, togglePos, toggleNode);
      tr.setSelection(TextSelection.near(tr.doc.resolve(togglePos + 1)));
      tr.setMeta('toggleHandled', true);
      if (dispatch) dispatch(tr.scrollIntoView());
      return true;
    });
  }

  const afterText = $to.parent.textBetween(
    $to.parentOffset,
    $to.parent.content.size,
    undefined,
    '\ufffc'
  );
  const afterTogglePos = togglePos + toggleNode.nodeSize;

  return editor.commands.command(({ tr, dispatch }) => {
    if ($from.pos < $to.end()) {
      tr.delete($from.pos, $to.end());
    }
    const insertPos = tr.mapping.map(afterTogglePos);
    const newToggle = createEmptyToggleNode(state.schema, afterText);
    tr.insert(insertPos, newToggle);
    tr.setSelection(TextSelection.create(tr.doc, insertPos + 2));
    tr.setMeta('toggleHandled', true);
    if (dispatch) dispatch(tr.scrollIntoView());
    return true;
  });
}

/**
 * Handles Enter on an empty last paragraph inside `toggleContent`
 * to exit cleanly into a normal paragraph after the toggle.
 */
function handleToggleContentEnter(editor) {
  const { state } = editor;
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== 'paragraph' || $from.parent.content.size !== 0) {
    return false;
  }
  if ($from.depth < 2 || $from.node($from.depth - 1).type.name !== 'toggleContent') {
    return false;
  }

  const contentNode = $from.node($from.depth - 1);
  const isLastChild = $from.index($from.depth - 1) === contentNode.childCount - 1;
  if (!isLastChild) return false;

  const toggleDepth = $from.depth - 2;
  const togglePos = $from.before(toggleDepth);
  const toggleNode = $from.node(toggleDepth);
  const emptyParaStart = $from.before($from.depth);
  const emptyParaEnd = $from.after($from.depth);

  return editor.commands.command(({ tr, dispatch }) => {
    if (contentNode.childCount > 1) {
      tr.delete(emptyParaStart, emptyParaEnd);
    }
    const afterToggle = tr.mapping.map(togglePos + toggleNode.nodeSize);
    const newPara = state.schema.nodes.paragraph.create();
    tr.insert(afterToggle, newPara);
    tr.setSelection(TextSelection.create(tr.doc, afterToggle + 1));
    tr.setMeta('toggleHandled', true);
    if (dispatch) dispatch(tr.scrollIntoView());
    return true;
  });
}

export const ToggleSummary = Node.create({
  name: 'toggleSummary',
  content: 'inline*',
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-type="toggle-summary"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'toggle-summary',
        class: 'toggle-summary',
      }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => handleToggleSummaryEnter(editor),
    };
  },
});

export const ToggleContent = Node.create({
  name: 'toggleContent',
  content: 'block+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="toggle-content"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'toggle-content',
        class: 'toggle-content',
      }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => handleToggleContentEnter(editor),
    };
  },
});
