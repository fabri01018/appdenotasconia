import { InputRule } from '@tiptap/core';
import TaskItem from '@tiptap/extension-task-item';
import { TextSelection } from '@tiptap/pm/state';

/**
 * Custom TaskItem extension that supports:
 * - Standard "[ ] " / "[x] " input rules from @tiptap/extension-task-item
 * - Typing "- [ ] " / "- [x] " character-by-character (where "- " already became a bulletList,
 *   and then typing "[ ] " converts that bullet item cleanly into a taskItem instead of nesting)
 * - Typing "- [ ] " / "- [x] " in a single IME commit on a plain paragraph
 */
export const CustomTaskItem = TaskItem.extend({
  addInputRules() {
    const parentRules = this.parent?.() || [];

    // 1. User typed "- " (converted to bulletList > listItem > paragraph) then typed "[ ] " or "[x] "
    const bulletToTaskRule = new InputRule({
      find: /^\[([\sxX])\]\s$/,
      handler: ({ state, range, match }) => {
        const { $from } = state.selection;
        if ($from.parent.type.name !== 'paragraph') return null;
        if ($from.depth < 3) return null;

        const listItemDepth = $from.depth - 1;
        const bulletListDepth = $from.depth - 2;
        if ($from.node(listItemDepth).type.name !== 'listItem') return null;
        if ($from.node(bulletListDepth).type.name !== 'bulletList') return null;

        const checked = match[1].toLowerCase() === 'x';
        const remainingText = $from.parent.textBetween(
          range.to - $from.start(),
          $from.parent.content.size
        );

        const bulletListNode = $from.node(bulletListDepth);
        const bulletListPos = $from.before(bulletListDepth);
        const itemIndex = $from.index(bulletListDepth);

        const { bulletList, taskList, taskItem, paragraph } = state.schema.nodes;
        const newTaskList = taskList.create(null, [
          taskItem.create({ checked }, [
            paragraph.create(null, remainingText ? state.schema.text(remainingText) : null),
          ]),
        ]);

        const beforeItems = [];
        const afterItems = [];
        bulletListNode.forEach((child, _offset, idx) => {
          if (idx < itemIndex) beforeItems.push(child);
          else if (idx > itemIndex) afterItems.push(child);
        });

        const replacement = [];
        if (beforeItems.length > 0) {
          replacement.push(bulletList.create(null, beforeItems));
        }
        const taskListOffset = replacement.reduce((acc, n) => acc + n.nodeSize, 0);
        replacement.push(newTaskList);
        if (afterItems.length > 0) {
          replacement.push(bulletList.create(null, afterItems));
        }

        const { tr } = state;
        tr.replaceWith(bulletListPos, bulletListPos + bulletListNode.nodeSize, replacement);
        const cursorPos = bulletListPos + taskListOffset + 3;
        tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
        return tr;
      },
    });

    // 2. Single-commit "- [ ] " or "- [x] " in a plain paragraph (e.g. Android IME / swipe typing)
    const dashTaskRule = new InputRule({
      find: /^-\s*\[([\sxX])\]\s$/,
      handler: ({ state, range, match }) => {
        const { $from } = state.selection;
        if ($from.parent.type.name !== 'paragraph') return null;

        const parentContainer = $from.depth >= 1 ? $from.node($from.depth - 1) : null;
        if (
          !parentContainer ||
          (parentContainer.type.name !== 'doc' && parentContainer.type.name !== 'toggleContent')
        ) {
          return null;
        }

        const checked = match[1].toLowerCase() === 'x';
        const remainingText = $from.parent.textBetween(
          range.to - $from.start(),
          $from.parent.content.size
        );
        const start = $from.before($from.depth);
        const end = $from.after($from.depth);

        const { taskList, taskItem, paragraph } = state.schema.nodes;
        const newTaskList = taskList.create(null, [
          taskItem.create({ checked }, [
            paragraph.create(null, remainingText ? state.schema.text(remainingText) : null),
          ]),
        ]);

        const { tr } = state;
        tr.replaceWith(start, end, newTaskList);
        tr.setSelection(TextSelection.near(tr.doc.resolve(start + 3)));
        return tr;
      },
    });

    return [bulletToTaskRule, dashTaskRule, ...parentRules];
  },
});
