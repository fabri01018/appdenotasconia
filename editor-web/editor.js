import { createRichNoteEditor } from './createEditorInstance.js';

/**
 * WebView entry point bundled into components/editor/editorHtml.generated.js
 *
 * Bridge protocol:
 *   WebView -> RN (window.ReactNativeWebView.postMessage):
 *     { type: 'READY' }
 *     { type: 'CHANGE', description: string }
 *     { type: 'ACTIVE_STATE', state: { isCheck, isToggle, isBullet, headingLevel, canUndo, canRedo } }
 *     { type: 'FOCUS' }
 *     { type: 'BLUR' }
 *
 *   RN -> WebView (window.__handleRNMessage / message event):
 *     { type: 'INIT_DOC', description, theme, readOnly, force }
 *     { type: 'SET_THEME', theme: 'dark' | 'light' }
 *     { type: 'CMD', action: 'toggleCheck' | 'insertToggle' | 'toggleBullet' | 'cycleHeading' | 'indent' | 'undo' | 'redo' }
 *     { type: 'SET_VIEWPORT_PADDING', bottomInset }
 *     { type: 'SCROLL_CARET_INTO_VIEW' }
 *     { type: 'FLUSH' }
 *     { type: 'BLUR' }
 */

function postToRN(payload) {
  try {
    if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  } catch (_) {
    // Ignore bridge post errors outside WebView
  }
}

const rootContainer = document.getElementById('root');

const controller = createRichNoteEditor({
  container: rootContainer,
  initialDescription: '',
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  readOnly: false,
  showToolbar: true,
  debounceMs: 120,
  onChange(description) {
    postToRN({ type: 'CHANGE', description });
  },
  onActiveState(state) {
    postToRN({ type: 'ACTIVE_STATE', state });
  },
  onFocus() {
    postToRN({ type: 'FOCUS' });
  },
  onBlur() {
    postToRN({ type: 'BLUR' });
  },
});

function applyDocumentTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  if (document.documentElement) {
    document.documentElement.setAttribute('data-theme', resolved);
  }
  controller.setTheme(resolved);
}

function handleMessage(raw) {
  let msg = raw;
  if (typeof raw === 'string') {
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }
  }
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'INIT_DOC':
      if (msg.theme) applyDocumentTheme(msg.theme);
      if (typeof msg.readOnly === 'boolean') controller.setReadOnly(msg.readOnly);
      controller.setDescription(msg.description ?? '', { force: Boolean(msg.force) });
      break;
    case 'SET_THEME':
      applyDocumentTheme(msg.theme);
      break;
    case 'CMD':
      controller.execCommand(msg.action);
      break;
    case 'SET_VIEWPORT_PADDING':
      controller.setSafeBottom(msg.bottomInset ?? 0);
      controller.scrollCaretIntoView();
      break;
    case 'SCROLL_CARET_INTO_VIEW':
      controller.scrollCaretIntoView();
      break;
    case 'FLUSH':
      controller.flush();
      break;
    case 'BLUR':
      controller.blur();
      break;
    default:
      break;
  }
}

// Fast direct hook for RN webViewRef.injectJavaScript
window.__handleRNMessage = handleMessage;

// Fallback listeners for RN WebView postMessage (Android uses document, iOS uses window)
window.addEventListener('message', (event) => handleMessage(event.data));
document.addEventListener('message', (event) => handleMessage(event.data));

// Keep caret visible when Android/iOS soft keyboard opens or resizes viewport
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    controller.scrollCaretIntoView();
  });
}
window.addEventListener('resize', () => {
  controller.scrollCaretIntoView();
});

// Signal to React Native that WebView is mounted and ready for INIT_DOC
postToRN({ type: 'READY' });
