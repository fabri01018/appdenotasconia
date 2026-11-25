import { Ionicons } from '@expo/vector-icons';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { ActivityIndicator, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { EDITOR_HTML } from './editorHtml.generated';

const BG_DARK = '#151718';
const BG_LIGHT = '#ffffff';

const RichNoteEditor = forwardRef(function RichNoteEditor(
  {
    description = '',
    externalVersion = 0,
    theme = 'light',
    readOnly = false,
    loading = false,
    saveStatus,
    onChange,
    onActiveStateChange,
    onFocus,
    onBlur,
  },
  ref
) {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef(null);
  const isReadyRef = useRef(false);
  const isKeyboardVisibleRef = useRef(false);

  // Capture initial theme once so changing theme uses SET_THEME instead of reloading WebView
  const initialThemeRef = useRef(theme === 'dark' ? 'dark' : 'light');

  // Keep latest props in refs for READY handshake
  const latestPropsRef = useRef({ description, theme, readOnly, bottomInset: insets.bottom });
  latestPropsRef.current = {
    description,
    theme: theme === 'dark' ? 'dark' : 'light',
    readOnly,
    bottomInset: insets.bottom,
  };

  const initialHtml = useMemo(() => {
    return EDITOR_HTML.replace(
      '<html lang="en">',
      `<html lang="en" data-theme="${initialThemeRef.current}">`
    );
  }, []);

  const sendMessage = useCallback((payload) => {
    if (!webViewRef.current || !isReadyRef.current) return;
    const serialized = JSON.stringify(payload);
    webViewRef.current.injectJavaScript(
      `window.__handleRNMessage && window.__handleRNMessage(${serialized}); true;`
    );
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      sendCommand(action) {
        sendMessage({ type: 'CMD', action });
      },
      scrollCaretIntoView() {
        sendMessage({ type: 'SCROLL_CARET_INTO_VIEW' });
      },
      flush() {
        sendMessage({ type: 'FLUSH' });
      },
      blur() {
        sendMessage({ type: 'BLUR' });
      },
    }),
    [sendMessage]
  );

  // Reset ready flag whenever WebView unmounts during loading transitions
  useEffect(() => {
    if (loading) {
      isReadyRef.current = false;
    }
  }, [loading]);

  // Push INIT_DOC only when externalVersion bumps (taskId change, AI update, Text Mode save)
  useEffect(() => {
    if (!isReadyRef.current) return;
    sendMessage({
      type: 'INIT_DOC',
      description: latestPropsRef.current.description,
      theme: latestPropsRef.current.theme,
      readOnly: latestPropsRef.current.readOnly,
      force: true,
    });
  }, [externalVersion, readOnly, sendMessage]);

  // Sync theme changes live without reloading WebView
  useEffect(() => {
    if (!isReadyRef.current) return;
    sendMessage({
      type: 'SET_THEME',
      theme: theme === 'dark' ? 'dark' : 'light',
    });
  }, [theme, sendMessage]);

  // Adjust toolbar safe-area padding & keep caret in view when soft keyboard opens/closes
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      isKeyboardVisibleRef.current = true;
      sendMessage({ type: 'SET_VIEWPORT_PADDING', bottomInset: 0 });
      setTimeout(() => {
        sendMessage({ type: 'SCROLL_CARET_INTO_VIEW' });
      }, 60);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      isKeyboardVisibleRef.current = false;
      sendMessage({
        type: 'SET_VIEWPORT_PADDING',
        bottomInset: latestPropsRef.current.bottomInset,
      });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [sendMessage]);

  // Keep bottom safe-area inset updated when keyboard is closed
  useEffect(() => {
    if (!isReadyRef.current || isKeyboardVisibleRef.current) return;
    sendMessage({ type: 'SET_VIEWPORT_PADDING', bottomInset: insets.bottom });
  }, [insets.bottom, sendMessage]);

  const handleWebViewMessage = useCallback(
    (event) => {
      let msg;
      try {
        msg = JSON.parse(event.nativeEvent.data);
      } catch (_) {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      switch (msg.type) {
        case 'READY':
          isReadyRef.current = true;
          sendMessage({
            type: 'INIT_DOC',
            description: latestPropsRef.current.description,
            theme: latestPropsRef.current.theme,
            readOnly: latestPropsRef.current.readOnly,
            force: true,
          });
          sendMessage({
            type: 'SET_VIEWPORT_PADDING',
            bottomInset: isKeyboardVisibleRef.current ? 0 : latestPropsRef.current.bottomInset,
          });
          break;
        case 'CHANGE':
          onChange?.(msg.description ?? '');
          break;
        case 'ACTIVE_STATE':
          onActiveStateChange?.(msg.state);
          break;
        case 'FOCUS':
          onFocus?.();
          break;
        case 'BLUR':
          onBlur?.();
          break;
        default:
          break;
      }
    },
    [onActiveStateChange, onBlur, onChange, onFocus, sendMessage]
  );

  const bgColor = theme === 'dark' ? BG_DARK : BG_LIGHT;

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: bgColor }]}>
        <ActivityIndicator size="small" color={theme === 'dark' ? '#888' : '#666'} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: bgColor }]}>
      <WebView
        ref={webViewRef}
        source={{ html: initialHtml }}
        originWhitelist={['*']}
        javaScriptEnabled={true}
        domStorageEnabled={false}
        scrollEnabled={true}
        nestedScrollEnabled={true}
        hideKeyboardAccessoryView={true}
        keyboardDisplayRequiresUserAction={false}
        overScrollMode="never"
        bounces={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        automaticallyAdjustContentInsets={false}
        textZoom={100}
        onMessage={handleWebViewMessage}
        style={[styles.webview, { backgroundColor: bgColor }]}
        containerStyle={[styles.webviewContainer, { backgroundColor: bgColor }]}
      />

      {saveStatus && (
        <View style={styles.saveStatusIndicator} pointerEvents="none">
          {saveStatus.isSaving && (
            <ActivityIndicator size="small" color={theme === 'dark' ? '#888' : '#666'} />
          )}
          {saveStatus.lastSaved && !saveStatus.isSaving && (
            <Ionicons name="checkmark-circle" size={16} color="#4CAF50" />
          )}
          {saveStatus.error && !saveStatus.isSaving && (
            <Ionicons name="alert-circle" size={16} color="#FF6B6B" />
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  loadingContainer: {
    flex: 1,
    paddingVertical: 24,
    alignItems: 'center',
  },
  webviewContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  saveStatusIndicator: {
    position: 'absolute',
    top: 6,
    right: 12,
    padding: 4,
    zIndex: 10,
  },
});

export default RichNoteEditor;
