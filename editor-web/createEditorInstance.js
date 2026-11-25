import { Editor } from '@tiptap/core';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import StarterKit from '@tiptap/starter-kit';
import { CustomTaskItem } from './TaskItemExtension.js';
import {
  ToggleBlock,
  ToggleContent,
  ToggleSummary,
  toggleToggleBlock,
} from './ToggleExtension.js';
import { descriptionToDoc, docToDescription } from './serializer.js';

const DEFAULT_PLACEHOLDER = 'Write something, or type #, -, - [ ], > ...';

const TOOLBAR_MARKUP = `
  <div class="editor-toolbar-group">
    <button type="button" class="editor-tool-btn" data-cmd="toggleCheck" title="Checkbox" aria-label="Checkbox">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4"/></svg>
    </button>
    <button type="button" class="editor-tool-btn" data-cmd="insertToggle" title="Collapsible toggle" aria-label="Insert toggle">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <button type="button" class="editor-tool-btn" data-cmd="toggleBullet" title="Bullet list" aria-label="Bullet list">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4" cy="6" r="1.2" fill="currentColor"/><circle cx="4" cy="12" r="1.2" fill="currentColor"/><circle cx="4" cy="18" r="1.2" fill="currentColor"/></svg>
    </button>
    <button type="button" class="editor-tool-btn" data-cmd="cycleHeading" title="Heading" aria-label="Cycle heading">H</button>
    <div class="editor-tool-divider"></div>
    <button type="button" class="editor-tool-btn" data-cmd="indent" title="Indent / tab" aria-label="Indent">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 5 7 7-7 7"/></svg>
    </button>
  </div>
  <div class="editor-toolbar-group">
    <button type="button" class="editor-tool-btn" data-cmd="undo" title="Undo" aria-label="Undo">↶</button>
    <button type="button" class="editor-tool-btn" data-cmd="redo" title="Redo" aria-label="Redo">↷</button>
  </div>
`;

/**
 * Shared TipTap/ProseMirror editor factory used by both:
 *   - editor-web/editor.js (bundled offline for react-native-webview on Android/iOS)
 *   - components/editor/RichNoteEditor.web.js (mounted directly in DOM on Web)
 */
export function createRichNoteEditor({
  container,
  initialDescription = '',
  theme = 'light',
  readOnly = false,
  placeholder = DEFAULT_PLACEHOLDER,
  showToolbar = true,
  debounceMs = 200,
  onChange,
  onActiveState,
  onFocus,
  onBlur,
} = {}) {
  if (!container) {
    throw new Error('createRichNoteEditor requires a DOM container');
  }

  container.innerHTML = '';

  const rootEl = document.createElement('div');
  rootEl.className = 'editor-root';
  rootEl.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');

  const scrollArea = document.createElement('div');
  scrollArea.className = 'editor-scroll-area';

  const editorHost = document.createElement('div');
  editorHost.className = 'editor-host';
  scrollArea.appendChild(editorHost);

  const toolbarEl = document.createElement('div');
  toolbarEl.className = 'editor-toolbar';
  if (!showToolbar || readOnly) {
    toolbarEl.classList.add('hidden');
  }
  toolbarEl.innerHTML = TOOLBAR_MARKUP;

  rootEl.appendChild(scrollArea);
  rootEl.appendChild(toolbarEl);
  container.appendChild(rootEl);

  let currentDescription = initialDescription || '';
  let lastEmittedDescription = currentDescription;
  let changeTimer = null;
  let scrollRaf = null;
  let lastActiveStateKey = '';

  const btnCheck = toolbarEl.querySelector('[data-cmd="toggleCheck"]');
  const btnToggle = toolbarEl.querySelector('[data-cmd="insertToggle"]');
  const btnBullet = toolbarEl.querySelector('[data-cmd="toggleBullet"]');
  const btnHeading = toolbarEl.querySelector('[data-cmd="cycleHeading"]');
  const btnUndo = toolbarEl.querySelector('[data-cmd="undo"]');
  const btnRedo = toolbarEl.querySelector('[data-cmd="redo"]');

  function getActiveState(ed) {
    let headingLevel = 0;
    if (ed.isActive('heading', { level: 1 })) headingLevel = 1;
    else if (ed.isActive('heading', { level: 2 })) headingLevel = 2;
    else if (ed.isActive('heading', { level: 3 })) headingLevel = 3;

    return {
      isCheck: ed.isActive('taskList'),
      isToggle: ed.isActive('toggleBlock'),
      isBullet: ed.isActive('bulletList'),
      headingLevel,
      canUndo: ed.can().undo(),
      canRedo: ed.can().redo(),
    };
  }

  function syncToolbarState(ed) {
    const state = getActiveState(ed);

    if (btnCheck) btnCheck.classList.toggle('active', state.isCheck);
    if (btnBullet) btnBullet.classList.toggle('active', state.isBullet);
    if (btnToggle) btnToggle.classList.toggle('active', state.isToggle);
    if (btnHeading) {
      btnHeading.classList.toggle('active', state.headingLevel > 0);
      btnHeading.textContent = state.headingLevel > 0 ? `H${state.headingLevel}` : 'H';
    }
    if (btnUndo) btnUndo.disabled = !state.canUndo;
    if (btnRedo) btnRedo.disabled = !state.canRedo;

    const key = JSON.stringify(state);
    if (key !== lastActiveStateKey) {
      lastActiveStateKey = key;
      onActiveState?.(state);
    }
  }

  function scrollCaretIntoView() {
    if (!editor || editor.isDestroyed || !editor.isFocused || !scrollArea) return;
    try {
      const head = editor.state.selection.head;
      const coords = editor.view.coordsAtPos(head);
      const containerRect = scrollArea.getBoundingClientRect();
      const bottomMargin = 28;
      const topMargin = 20;

      if (coords.bottom > containerRect.bottom - bottomMargin) {
        const delta = coords.bottom - (containerRect.bottom - bottomMargin);
        scrollArea.scrollTop += delta;
      } else if (coords.top < containerRect.top + topMargin) {
        const delta = containerRect.top + topMargin - coords.top;
        scrollArea.scrollTop = Math.max(0, scrollArea.scrollTop - delta);
      }
    } catch (_) {
      // Ignore transient coordsAtPos errors during layout transitions
    }
  }

  function scheduleScrollCaretIntoView() {
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = null;
      scrollCaretIntoView();
    });
  }

  function emitChangeNow() {
    if (changeTimer) {
      clearTimeout(changeTimer);
      changeTimer = null;
    }
    if (!editor || editor.isDestroyed) return;
    const nextDescription = docToDescription(editor.getJSON());
    currentDescription = nextDescription;
    if (nextDescription !== lastEmittedDescription) {
      lastEmittedDescription = nextDescription;
      onChange?.(nextDescription);
    }
  }

  function scheduleEmitChange() {
    if (!editor || editor.isDestroyed) return;
    currentDescription = docToDescription(editor.getJSON());
    if (debounceMs <= 0) {
      emitChangeNow();
      return;
    }
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      changeTimer = null;
      emitChangeNow();
    }, debounceMs);
  }

  const editor = new Editor({
    element: editorHost,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        blockquote: false, // "> " is reserved for collapsible ToggleBlock
        codeBlock: false,
        orderedList: false,
        horizontalRule: false,
        bold: false,
        italic: false,
        strike: false,
        code: false,
        heading: { levels: [1, 2, 3] },
      }),
      TaskList,
      CustomTaskItem.configure({
        nested: true,
      }),
      ToggleBlock,
      ToggleSummary,
      ToggleContent,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: descriptionToDoc(currentDescription, { defaultToggleOpen: false }),
    editorProps: {
      scrollThreshold: 40,
      scrollMargin: 40,
    },
    onFocus() {
      onFocus?.();
      scheduleScrollCaretIntoView();
    },
    onBlur() {
      emitChangeNow();
      onBlur?.();
    },
    onSelectionUpdate({ editor: ed }) {
      syncToolbarState(ed);
      scheduleScrollCaretIntoView();
    },
    onUpdate({ editor: ed }) {
      scheduleEmitChange();
      syncToolbarState(ed);
      scheduleScrollCaretIntoView();
    },
  });

  // Prevent clicking checkboxes from stealing keyboard focus
  const handleHostPointerDown = (e) => {
    if (e.target && e.target.matches && e.target.matches('input[type="checkbox"]')) {
      e.preventDefault();
    }
  };
  editorHost.addEventListener('mousedown', handleHostPointerDown);

  // Tapping blank space below editor content focuses at end of document
  const handleScrollAreaClick = (e) => {
    if (e.target === scrollArea || e.target === editorHost) {
      editor.commands.focus('end');
    }
  };
  scrollArea.addEventListener('click', handleScrollAreaClick);

  function execCommand(action) {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;

    switch (action) {
      case 'toggleCheck':
        editor.chain().focus().toggleTaskList().run();
        break;
      case 'insertToggle':
        toggleToggleBlock(editor);
        break;
      case 'toggleBullet':
        editor.chain().focus().toggleBulletList().run();
        break;
      case 'cycleHeading':
        if (editor.isActive('heading', { level: 1 })) {
          editor.chain().focus().setHeading({ level: 2 }).run();
        } else if (editor.isActive('heading', { level: 2 })) {
          editor.chain().focus().setHeading({ level: 3 }).run();
        } else if (editor.isActive('heading', { level: 3 })) {
          editor.chain().focus().setParagraph().run();
        } else {
          editor.chain().focus().setHeading({ level: 1 }).run();
        }
        break;
      case 'indent':
        if (editor.can().sinkListItem('taskItem')) {
          editor.chain().focus().sinkListItem('taskItem').run();
        } else if (editor.can().sinkListItem('listItem')) {
          editor.chain().focus().sinkListItem('listItem').run();
        } else {
          editor.chain().focus().insertContent('    ').run();
        }
        break;
      case 'undo':
        editor.chain().focus().undo().run();
        break;
      case 'redo':
        editor.chain().focus().redo().run();
        break;
      default:
        break;
    }

    syncToolbarState(editor);
    scheduleScrollCaretIntoView();
  }

  // Bind toolbar buttons with pointerdown/mousedown preventDefault to keep soft keyboard steady
  const toolbarButtons = Array.from(toolbarEl.querySelectorAll('[data-cmd]'));
  const cleanups = [];
  for (const btn of toolbarButtons) {
    const cmd = btn.getAttribute('data-cmd');
    const onPointerDown = (e) => e.preventDefault();
    const onMouseDown = (e) => e.preventDefault();
    const onClick = (e) => {
      e.preventDefault();
      execCommand(cmd);
    };
    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('mousedown', onMouseDown);
    btn.addEventListener('click', onClick);
    cleanups.push(() => {
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('mousedown', onMouseDown);
      btn.removeEventListener('click', onClick);
    });
  }

  syncToolbarState(editor);

  function setDescription(nextDescription, { force = false } = {}) {
    const normalized = typeof nextDescription === 'string' ? nextDescription : '';
    if (!editor || editor.isDestroyed) return;

    const currentDocText = docToDescription(editor.getJSON());
    if (!force && normalized === currentDocText) {
      lastEmittedDescription = normalized;
      currentDescription = normalized;
      return;
    }

    if (changeTimer) {
      clearTimeout(changeTimer);
      changeTimer = null;
    }
    currentDescription = normalized;
    lastEmittedDescription = normalized;

    // Pass emitUpdate = false so external loads never echo CHANGE back to RN
    editor.commands.setContent(
      descriptionToDoc(normalized, { defaultToggleOpen: false }),
      false
    );
    syncToolbarState(editor);
  }

  function setTheme(nextTheme) {
    const resolved = nextTheme === 'dark' ? 'dark' : 'light';
    rootEl.setAttribute('data-theme', resolved);
  }

  function setReadOnly(nextReadOnly) {
    const ro = Boolean(nextReadOnly);
    if (editor && !editor.isDestroyed) {
      editor.setEditable(!ro);
    }
    toolbarEl.classList.toggle('hidden', !showToolbar || ro);
  }

  function setSafeBottom(px) {
    const safe = Math.max(0, Number(px) || 0);
    rootEl.style.setProperty('--safe-bottom', `${safe}px`);
  }

  function focus(position) {
    if (editor && !editor.isDestroyed) {
      editor.commands.focus(position);
    }
  }

  function blur() {
    if (editor && !editor.isDestroyed) {
      editor.commands.blur();
    }
  }

  function destroy() {
    if (changeTimer) {
      clearTimeout(changeTimer);
      changeTimer = null;
    }
    if (scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = null;
    }
    editorHost.removeEventListener('mousedown', handleHostPointerDown);
    scrollArea.removeEventListener('click', handleScrollAreaClick);
    for (const fn of cleanups) fn();
    if (editor && !editor.isDestroyed) {
      editor.destroy();
    }
    container.innerHTML = '';
  }

  return {
    editor,
    setDescription,
    setTheme,
    setReadOnly,
    setSafeBottom,
    execCommand,
    scrollCaretIntoView: scheduleScrollCaretIntoView,
    focus,
    blur,
    flush: emitChangeNow,
    destroy,
  };
}
