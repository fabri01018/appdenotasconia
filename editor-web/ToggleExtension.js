import { InputRule, Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';

/**
 * Custom TipTap / ProseMirror Collapsible Toggle Nodes
 * Schema: toggleBlock -> toggleSummary + toggleContent (recursive!)
 */

function createEmptyToggleNode(schema, summaryText = '') {
  const { toggleBlock, toggleSummary, toggleContent, paragraph } = schema.nodes;
  return toggleBlock.create({ open: true }, [
    toggleSummary.create(null, summaryText ? schema.text(summaryText) : null),
    toggleContent.create(null, [paragraph.create()]),
  ]);
}

/**
 * Replace a toggleBlock with a normal paragraph containing its summary,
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
 * Enter inside toggleSummary:
 * - If summary is empty: convert toggle back to a normal paragraph (exit toggle mode).
 * - If summary has text: create a new sibling toggleBlock right after this toggle (not nested).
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

  // Empty toggle summary -> exit toggle mode (convert back to normal paragraph)
  if (empty && $from.parent.content.size === 0) {
    return editor.commands.command(({ tr, dispatch }) => {
      unwrapToggleBlock(tr, state.schema, togglePos, toggleNode);
      tr.setSelection(TextSelection.near(tr.doc.resolve(togglePos + 1)));
      tr.setMeta('toggleHandled', true);
      if (dispatch) dispatch(tr.scrollIntoView());
      return true;
    });
  }

  // Non-empty toggle summary -> split trailing text into a new sibling toggle right after this toggle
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
 * Enter on an empty last paragraph inside toggleContent -> exit to a normal paragraph after the toggle.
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

      Backspace: ({ editor }) => {
        const { state } = editor;
        const { $from, empty } = state.selection;
        if (!empty || $from.parent.type.name !== 'toggleSummary' || $from.parentOffset !== 0) {
          return false;
        }
        // Convert toggle back to regular paragraph + lift non-empty children
        const toggleDepth = $from.depth - 1;
        const togglePos = $from.before(toggleDepth);
        const toggleNode = $from.node(toggleDepth);

        return editor.commands.command(({ tr, dispatch }) => {
          unwrapToggleBlock(tr, state.schema, togglePos, toggleNode);
          tr.setSelection(TextSelection.near(tr.doc.resolve(togglePos + 1)));
          tr.setMeta('toggleHandled', true);
          if (dispatch) dispatch(tr.scrollIntoView());
          return true;
        });
      },
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    let lastCompositionEndAt = 0;

    return [
      new Plugin({
        key: new PluginKey('toggleAndroidEnterGuard'),
        props: {
          handleDOMEvents: {
            compositionend() {
              lastCompositionEndAt = Date.now();
              return false;
            },
            beforeinput(view, event) {
              if (
                event.inputType !== 'insertParagraph' &&
                event.inputType !== 'insertLineBreak'
              ) {
                return false;
              }
              // When Android IME composition is active or just ended, allow ProseMirror to flush
              // committed characters first; appendTransaction below fixes any DOM-split artifact.
              if (
                view.composing ||
                !event.cancelable ||
                Date.now() - lastCompositionEndAt < 100
              ) {
                return false;
              }
              if (handleToggleSummaryEnter(editor) || handleToggleContentEnter(editor)) {
                event.preventDefault();
                return true;
              }
              return false;
            },
          },
        },
        appendTransaction(transactions, oldState, newState) {
          const docChanged = transactions.some((t) => t.docChanged);
          if (!docChanged) return null;

          const shouldSkip = transactions.some(
            (t) =>
              t.getMeta('toggleHandled') ||
              t.getMeta('paste') ||
              t.getMeta('uiEvent') === 'paste' ||
              t.getMeta('history$') ||
              t.getMeta('addToHistory') === false
          );
          if (shouldSkip) return null;

          const oldFrom = oldState.selection.$from;
          if (oldFrom.parent.type.name !== 'toggleSummary') return null;

          // Detect Android Chromium splitting <div data-type="toggle-summary"> natively,
          // which ProseMirror's DOMParser auto-wraps into a nested toggleBlock at toggleContent[0].
          const newFrom = newState.selection.$from;
          const oldDepth = oldFrom.depth;
          if (
            newFrom.parent.type.name !== 'toggleSummary' ||
            newFrom.depth !== oldDepth + 2
          ) {
            return null;
          }

          const nestedToggleDepth = oldDepth + 1;
          const parentContentDepth = oldDepth;
          const origToggleDepth = oldDepth - 1;

          if (
            newFrom.node(nestedToggleDepth).type.name !== 'toggleBlock' ||
            newFrom.node(parentContentDepth).type.name !== 'toggleContent' ||
            newFrom.index(parentContentDepth) !== 0 ||
            newFrom.node(origToggleDepth).type.name !== 'toggleBlock'
          ) {
            return null;
          }

          let mappedOldTogglePos = oldFrom.before(oldDepth - 1);
          for (const t of transactions) {
            mappedOldTogglePos = t.mapping.map(mappedOldTogglePos);
          }
          const origTogglePos = newFrom.before(origToggleDepth);
          if (origTogglePos !== mappedOldTogglePos) return null;

          const origToggleNode = newFrom.node(origToggleDepth);
          const origSummaryNode = origToggleNode.child(0);
          const origContentNode = origToggleNode.child(1);
          const nestedToggleNode = newFrom.node(nestedToggleDepth);
          const nestedSummaryContent = nestedToggleNode.child(0).content;
          const nestedTogglePos = newFrom.before(nestedToggleDepth);
          const nestedToggleEnd = nestedTogglePos + nestedToggleNode.nodeSize;

          const tr = newState.tr;
          tr.setMeta('toggleHandled', true);

          if (origContentNode.childCount === 1) {
            tr.replaceWith(
              nestedTogglePos,
              nestedToggleEnd,
              newState.schema.nodes.paragraph.create()
            );
          } else {
            tr.delete(nestedTogglePos, nestedToggleEnd);
          }

          const mappedOrigPos = tr.mapping.map(origTogglePos);
          const updatedOrigToggle = tr.doc.nodeAt(mappedOrigPos);
          if (!updatedOrigToggle || updatedOrigToggle.type.name !== 'toggleBlock') {
            return null;
          }

          // Enter on an empty summary -> convert toggle back to normal paragraph
          if (origSummaryNode.content.size === 0 && nestedSummaryContent.size === 0) {
            unwrapToggleBlock(tr, newState.schema, mappedOrigPos, updatedOrigToggle);
            tr.setSelection(TextSelection.near(tr.doc.resolve(mappedOrigPos + 1)));
            return tr.scrollIntoView();
          }

          // Enter on a non-empty summary -> hoist into a sibling toggleBlock right after origToggle
          const afterOrigToggle = mappedOrigPos + updatedOrigToggle.nodeSize;
          const siblingToggle = newState.schema.nodes.toggleBlock.create({ open: true }, [
            newState.schema.nodes.toggleSummary.create(null, nestedSummaryContent),
            newState.schema.nodes.toggleContent.create(null, [
              newState.schema.nodes.paragraph.create(),
            ]),
          ]);
          tr.insert(afterOrigToggle, siblingToggle);
          tr.setSelection(TextSelection.create(tr.doc, afterOrigToggle + 2));
          return tr.scrollIntoView();
        },
      }),
    ];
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
      // Pressing Enter on an empty last paragraph inside toggleContent exits the toggle
      Enter: ({ editor }) => handleToggleContentEnter(editor),

      // Pressing Backspace at offset 0 of sole empty paragraph inside toggleContent moves cursor to toggleSummary end
      Backspace: ({ editor }) => {
        const { state } = editor;
        const { $from, empty } = state.selection;
        if (
          !empty ||
          $from.parent.type.name !== 'paragraph' ||
          $from.parentOffset !== 0 ||
          $from.parent.content.size !== 0
        ) {
          return false;
        }
        if ($from.depth < 2 || $from.node($from.depth - 1).type.name !== 'toggleContent') {
          return false;
        }
        const contentNode = $from.node($from.depth - 1);
        if (contentNode.childCount !== 1) return false;

        const toggleDepth = $from.depth - 2;
        const togglePos = $from.before(toggleDepth);
        const summaryNode = $from.node(toggleDepth).child(0);
        const summaryEndPos = togglePos + summaryNode.nodeSize;

        return editor.commands.command(({ tr, dispatch }) => {
          tr.setSelection(TextSelection.create(tr.doc, summaryEndPos));
          if (dispatch) dispatch(tr.scrollIntoView());
          return true;
        });
      },
    };
  },
});

export const ToggleBlock = Node.create({
  name: 'toggleBlock',
  group: 'block',
  content: 'toggleSummary toggleContent',
  defining: true,

  addAttributes() {
    return {
      open: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-open') === 'true',
        renderHTML: (attrs) => ({ 'data-open': String(Boolean(attrs.open)) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="toggle-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'toggle-block',
        class: 'toggle-block',
      }),
      0,
    ];
  },

  // Type "> " at start of any paragraph to convert it into a Toggle Block
  addInputRules() {
    return [
      new InputRule({
        find: /^>\s$/,
        handler: ({ state, range }) => {
          const { $from } = state.selection;
          if ($from.parent.type.name !== 'paragraph') return null;

          // Only convert paragraphs directly inside doc or toggleContent (schema-safe)
          const parentContainer = $from.depth >= 1 ? $from.node($from.depth - 1) : null;
          if (
            !parentContainer ||
            (parentContainer.type.name !== 'doc' && parentContainer.type.name !== 'toggleContent')
          ) {
            return null;
          }

          const start = $from.before($from.depth);
          const end = $from.after($from.depth);
          const remainingText = $from.parent.textBetween(
            range.to - $from.start(),
            $from.parent.content.size
          );

          const { tr } = state;
          const toggleNode = createEmptyToggleNode(state.schema, remainingText);
          tr.replaceWith(start, end, toggleNode);
          tr.setSelection(TextSelection.create(tr.doc, start + 2));
          tr.setMeta('toggleHandled', true);
          return tr;
        },
      }),
    ];
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      let currentNode = node;

      const dom = document.createElement('div');
      dom.className = 'toggle-block';
      dom.setAttribute('data-type', 'toggle-block');
      dom.setAttribute('data-open', String(Boolean(node.attrs.open)));
      dom.style.position = 'relative';

      const chevronBtn = document.createElement('button');
      chevronBtn.type = 'button';
      chevronBtn.className = 'toggle-chevron-btn';
      chevronBtn.contentEditable = 'false';
      chevronBtn.setAttribute('aria-label', 'Toggle section');
      chevronBtn.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
      chevronBtn.style.position = 'absolute';
      chevronBtn.style.left = '0';
      chevronBtn.style.top = '1px';

      // CRITICAL: preventDefault on pointerdown/mousedown so clicking chevron NEVER blurs editor / drops keyboard!
      const handleToggleClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const nextOpen = !currentNode.attrs.open;
        const { tr } = editor.state;
        tr.setNodeMarkup(pos, undefined, { ...currentNode.attrs, open: nextOpen });
        editor.view.dispatch(tr);
      };

      chevronBtn.addEventListener('pointerdown', (e) => e.preventDefault());
      chevronBtn.addEventListener('mousedown', (e) => e.preventDefault());
      chevronBtn.addEventListener('click', handleToggleClick);

      const contentDOM = document.createElement('div');
      contentDOM.className = 'toggle-inner';
      contentDOM.style.paddingLeft = '26px';

      dom.appendChild(chevronBtn);
      dom.appendChild(contentDOM);

      const syncOpen = (open) => {
        const isOpen = Boolean(open);
        dom.setAttribute('data-open', String(isOpen));
        const svg = chevronBtn.querySelector('svg');
        if (svg) svg.style.transform = isOpen ? 'rotate(90deg)' : 'rotate(0deg)';
      };
      syncOpen(node.attrs.open);

      return {
        dom,
        contentDOM,
        update(updatedNode) {
          if (updatedNode.type !== node.type) return false;
          currentNode = updatedNode;
          syncOpen(updatedNode.attrs.open);
          return true;
        },
        ignoreMutation(mutation) {
          if (
            mutation.target === dom ||
            mutation.target === chevronBtn ||
            chevronBtn.contains(mutation.target)
          ) {
            return true;
          }
          return false;
        },
      };
    };
  },
});

/**
 * Toggle command used by the toolbar button and RN CMD bridge.
 * - Inside any toggleBlock (toggleSummary or toggleContent): converts that toggle back to normal paragraph(s).
 * - On a paragraph directly inside doc: converts it in place into a toggleBlock (preserving text & cursor).
 * - Anywhere else (e.g. heading/bulletList/taskList): inserts a new toggleBlock right after the nearest doc child.
 */
export function toggleToggleBlock(editor) {
  if (!editor) return false;
  const { state } = editor;
  const { $from } = state.selection;
  const { toggleBlock, toggleSummary, toggleContent, paragraph } = state.schema.nodes;

  // Case 1: Cursor is anywhere inside a toggleBlock -> convert back to normal
  let enclosingToggleDepth = -1;
  for (let d = $from.depth; d >= 1; d -= 1) {
    if ($from.node(d).type.name === 'toggleBlock') {
      enclosingToggleDepth = d;
      break;
    }
  }

  if (enclosingToggleDepth !== -1) {
    const toggleNode = $from.node(enclosingToggleDepth);
    const togglePos = $from.before(enclosingToggleDepth);
    const summaryNode = toggleNode.child(0);
    const contentNode = toggleNode.child(1);
    const isInSummary =
      $from.depth === enclosingToggleDepth + 1 &&
      $from.parent.type.name === 'toggleSummary';

    const handled = editor.commands.command(({ tr, dispatch }) => {
      unwrapToggleBlock(tr, state.schema, togglePos, toggleNode);

      let targetPos;
      if (isInSummary) {
        targetPos = togglePos + 1 + $from.parentOffset;
      } else {
        const isSoleEmpty =
          contentNode.childCount === 1 &&
          contentNode.firstChild.type.name === 'paragraph' &&
          contentNode.firstChild.content.size === 0;
        if (isSoleEmpty) {
          targetPos = togglePos + 1 + summaryNode.content.size;
        } else {
          const contentInnerStart = togglePos + 1 + summaryNode.nodeSize + 1;
          const offsetInContent = Math.max(0, $from.pos - contentInnerStart);
          targetPos = togglePos + summaryNode.nodeSize + offsetInContent;
        }
      }

      const clampedPos = Math.max(0, Math.min(targetPos, tr.doc.content.size));
      tr.setSelection(TextSelection.near(tr.doc.resolve(clampedPos)));
      tr.setMeta('toggleHandled', true);
      if (dispatch) dispatch(tr.scrollIntoView());
      return true;
    });
    editor.view.focus();
    return handled;
  }

  // Case 2: Cursor is in a paragraph directly inside doc -> convert in place into a toggleBlock
  const parentContainer = $from.depth >= 1 ? $from.node($from.depth - 1) : null;
  if (parentContainer && parentContainer.type.name === 'doc' && $from.parent.type.name === 'paragraph') {
    const start = $from.before($from.depth);
    const end = $from.after($from.depth);
    const paraContent = $from.parent.content;
    const cursorOffset = $from.parentOffset;

    const handled = editor.commands.command(({ tr, dispatch }) => {
      const newToggle = toggleBlock.create({ open: true }, [
        toggleSummary.create(null, paraContent),
        toggleContent.create(null, [paragraph.create()]),
      ]);
      tr.replaceWith(start, end, newToggle);
      tr.setSelection(TextSelection.create(tr.doc, start + 2 + cursorOffset));
      tr.setMeta('toggleHandled', true);
      if (dispatch) dispatch(tr.scrollIntoView());
      return true;
    });
    editor.view.focus();
    return handled;
  }

  // Case 3: Inside another block (e.g. bulletList/taskList/heading) -> insert new toggle after nearest doc child
  let targetDepth = $from.depth;
  while (targetDepth > 1) {
    const ancestorParent = $from.node(targetDepth - 1);
    if (ancestorParent.type.name === 'doc') {
      break;
    }
    targetDepth -= 1;
  }

  const insertPos = $from.after(targetDepth);
  const handled = editor.commands.command(({ tr, dispatch }) => {
    const newToggle = createEmptyToggleNode(state.schema);
    tr.insert(insertPos, newToggle);
    tr.setSelection(TextSelection.create(tr.doc, insertPos + 2));
    tr.setMeta('toggleHandled', true);
    if (dispatch) dispatch(tr.scrollIntoView());
    return true;
  });
  editor.view.focus();
  return handled;
}

export const insertToggleBlock = toggleToggleBlock;
