import assert from 'node:assert/strict';
import { blocksToDescription, descriptionToBlocks } from '../lib/blocks-utils.js';
import { descriptionToDoc, docToDescription } from './serializer.js';

function stripBlockIds(blocks) {
  return blocks.map((block) => {
    const { id: _id, ...rest } = block;
    if (rest.type === 'toggle' && Array.isArray(rest.children)) {
      return { ...rest, children: stripBlockIds(rest.children) };
    }
    return rest;
  });
}

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

runTest('empty string, null, undefined round-trip to empty string', () => {
  for (const input of ['', null, undefined]) {
    const doc = descriptionToDoc(input);
    assert.deepEqual(doc, { type: 'doc', content: [{ type: 'paragraph' }] });
    assert.equal(docToDescription(doc), '');
    assert.equal(blocksToDescription(descriptionToBlocks(input)), '');
  }
});

runTest('plain paragraphs and blank lines preserve exact structure', () => {
  const input = 'First line\n\nSecond line\n\n\nThird line';
  const doc = descriptionToDoc(input);
  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));
});

runTest('headers H1, H2, H3 round-trip and match blocks-utils', () => {
  const input = '# Heading 1\n## Heading 2\n### Heading 3\n#### Not a heading\n#NoSpace';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content[0].type, 'heading');
  assert.equal(doc.content[0].attrs.level, 1);
  assert.equal(doc.content[1].type, 'heading');
  assert.equal(doc.content[1].attrs.level, 2);
  assert.equal(doc.content[2].type, 'heading');
  assert.equal(doc.content[2].attrs.level, 3);
  assert.equal(doc.content[3].type, 'paragraph');
  assert.equal(doc.content[4].type, 'paragraph');

  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));
});

runTest('checkboxes (unchecked, checked, consecutive, empty) round-trip', () => {
  const input = '- [ ] First todo\n- [x] Done todo\n- [ ] ';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content.length, 1);
  assert.equal(doc.content[0].type, 'taskList');
  assert.equal(doc.content[0].content.length, 3);
  assert.equal(doc.content[0].content[0].attrs.checked, false);
  assert.equal(doc.content[0].content[1].attrs.checked, true);
  assert.equal(doc.content[0].content[2].attrs.checked, false);

  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));
});

runTest('uppercase [X] checkbox normalizes to [x]', () => {
  const input = '- [X] Uppercase check';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content[0].content[0].attrs.checked, true);
  assert.equal(docToDescription(doc), '- [x] Uppercase check');
});

runTest('bullet lists (single, consecutive, mixed with paragraphs) round-trip', () => {
  const input = '- Bullet one\n- Bullet two\nMiddle paragraph\n- Bullet three';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content[0].type, 'bulletList');
  assert.equal(doc.content[0].content.length, 2);
  assert.equal(doc.content[1].type, 'paragraph');
  assert.equal(doc.content[2].type, 'bulletList');
  assert.equal(doc.content[2].content.length, 1);

  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));
});

runTest('toggles default to collapsed (open: false) on load', () => {
  const input = '> Parent Toggle\n  Child line\n  > Nested Toggle\n    Deep child';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content[0].type, 'toggleBlock');
  assert.equal(doc.content[0].attrs.open, false);

  const nested = doc.content[0].content[1].content[1];
  assert.equal(nested.type, 'toggleBlock');
  assert.equal(nested.attrs.open, false);

  const expandedDoc = descriptionToDoc(input, { defaultToggleOpen: true });
  assert.equal(expandedDoc.content[0].attrs.open, true);
});

runTest('empty toggle round-trips without phantom blank line', () => {
  const input = '> Empty Toggle\nNext paragraph';
  const doc = descriptionToDoc(input);
  assert.equal(doc.content[0].type, 'toggleBlock');
  // ProseMirror schema requires at least one block in toggleContent
  assert.deepEqual(doc.content[0].content[1].content, [{ type: 'paragraph' }]);

  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));
});

runTest('nested toggles (2-space, 4-space) with checkboxes, bullets, headers, and blank lines', () => {
  const input = [
    '> Level 1 Toggle',
    '  Paragraph inside level 1',
    '  - [ ] Nested unchecked',
    '  - [x] Nested checked',
    '  - Bullet inside toggle',
    '  ## Subheader inside toggle',
    '  > Level 2 Toggle',
    '    Deep paragraph',
    '    - [ ] Deep checkbox',
    '    ',
    '    After blank inside level 2',
    '  Back to level 1',
    '',
    'Back at root',
  ].join('\n');

  const doc = descriptionToDoc(input);
  const out = docToDescription(doc);
  assert.equal(out, input);
  assert.equal(out, blocksToDescription(descriptionToBlocks(input)));

  // Structural parity check via lib/blocks-utils.js
  assert.deepEqual(
    stripBlockIds(descriptionToBlocks(out)),
    stripBlockIds(descriptionToBlocks(input))
  );
});

runTest('sample note from tiptap-demo round-trips with 100% blocks-utils parity', () => {
  const sample = `# Project Ideas
Try tapping between lines or pressing Enter anywhere — the keyboard never drops.

- [ ] Test pressing Enter on a normal line
- [x] Tap checkboxes without losing keyboard focus
- [ ] Type "> " on a new line to create a toggle

> Nested Toggle Section
  This lives inside a collapsible toggle!
  - [ ] Nested checklist item
  - Bullet item inside toggle
  > Even a nested toggle inside a toggle
    Press Enter on an empty line at the bottom to exit the toggle cleanly.

## Quick Notes
- Select text across multiple lines & blocks
- Backspace merges lines smoothly
- Undo / Redo works across everything`;

  const doc = descriptionToDoc(sample);
  const out = docToDescription(doc);
  assert.equal(out, sample);
  assert.equal(out, blocksToDescription(descriptionToBlocks(sample)));
  assert.deepEqual(
    stripBlockIds(descriptionToBlocks(out)),
    stripBlockIds(descriptionToBlocks(sample))
  );
});

console.log(`\nSerializer tests complete: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
