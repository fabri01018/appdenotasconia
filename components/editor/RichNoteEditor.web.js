import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { createRichNoteEditor } from '../../editor-web/createEditorInstance';
import '../../editor-web/styles.css';

const BG_DARK = '#151718';
const BG_LIGHT = '#ffffff';

/**
 * Web implementation of RichNoteEditor.
 * Mounts the exact same TipTap/ProseMirror editor directly in the DOM (no WebView).
 */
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
  const hostRef = useRef(null);
  const controllerRef = useRef(null);

  const callbacksRef = useRef({ onChange, onActiveStateChange, onFocus, onBlur });
  callbacksRef.current = { onChange, onActiveStateChange, onFocus, onBlur };

  const initialPropsRef = useRef({ description, theme, readOnly });
  initialPropsRef.current = { description, theme, readOnly };

  // Mount TipTap editor directly inside DOM container once loading completes
  useEffect(() => {
    if (loading || !hostRef.current) return;

    const controller = createRichNoteEditor({
      container: hostRef.current,
      initialDescription: initialPropsRef.current.description,
      theme: initialPropsRef.current.theme === 'dark' ? 'dark' : 'light',
      readOnly: initialPropsRef.current.readOnly,
      showToolbar: true,
      debounceMs: 120,
      onChange: (nextDesc) => callbacksRef.current.onChange?.(nextDesc),
      onActiveState: (state) => callbacksRef.current.onActiveStateChange?.(state),
      onFocus: () => callbacksRef.current.onFocus?.(),
      onBlur: () => callbacksRef.current.onBlur?.(),
    });

    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, [loading]);

  useImperativeHandle(
    ref,
    () => ({
      sendCommand(action) {
        controllerRef.current?.execCommand(action);
      },
      scrollCaretIntoView() {
        controllerRef.current?.scrollCaretIntoView();
      },
      flush() {
        controllerRef.current?.flush();
      },
      blur() {
        controllerRef.current?.blur();
      },
    }),
    []
  );

  // Sync external document updates only when externalVersion increments
  useEffect(() => {
    controllerRef.current?.setDescription(description, { force: true });
  }, [externalVersion]);

  useEffect(() => {
    controllerRef.current?.setTheme(theme === 'dark' ? 'dark' : 'light');
  }, [theme]);

  useEffect(() => {
    controllerRef.current?.setReadOnly(readOnly);
  }, [readOnly]);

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
      <div
        ref={hostRef}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          width: '100%',
          height: '100%',
        }}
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
  saveStatusIndicator: {
    position: 'absolute',
    top: 6,
    right: 12,
    padding: 4,
    zIndex: 10,
  },
});

export default RichNoteEditor;
