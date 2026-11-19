import AddBlockButton from '@/components/blocks/AddBlockButton';
import BlockItem from '@/components/blocks/BlockItem';
import { ThemedText } from '@/components/themed-text';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Keyboard, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from './task-detail-styles';

export default function TaskBlocksSection({
  loading,
  blocks,
  focusedBlockId,
  pendingFocusId,
  onClearPendingFocus,
  saveStatus,
  onSave,
  onAddBlock,
  onDeleteBlock,
  onEnterPress,
  onTextChange,
  onToggle,
  onAddChildBlock,
  onAddChildToggle,
  onBackspaceOnEmpty,
  onCheckToggle,
  onBlockFocus,
  onBlockBlur,
  onSelectionChange,
  keyboardHeight = 0,
  headerComponent,
  children,
}) {
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const inputRefs = useRef({});
  const scrollViewRef = useRef(null);
  const scrollY = useRef(0);
  const keyboardHeightRef = useRef(keyboardHeight);
  const TOOLBAR_HEIGHT = 32;

  useEffect(() => {
    keyboardHeightRef.current = keyboardHeight;
  }, [keyboardHeight]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      keyboardHeightRef.current = e.endCoordinates?.height || 0;
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Focus the pending block after Enter / toolbar insert (no autoFocus remount)
  useEffect(() => {
    if (!pendingFocusId) return;
    const focusId = pendingFocusId;
    const frame = requestAnimationFrame(() => {
      const input = inputRefs.current[focusId];
      if (input && typeof input.focus === 'function') {
        input.focus();
      }
      onClearPendingFocus?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingFocusId, blocks, onClearPendingFocus]);

  const handleScroll = (event) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
  };

  const handleKeyPress = (e, blockId) => {
    const key = e.nativeEvent.key;
    if ((key === 'Backspace' || key === 'Delete') && onBackspaceOnEmpty?.(blockId)) {
      return;
    }
  };

  // Scroll only when the focused input is occluded by the keyboard
  const handleInputFocus = (blockId, inputRef) => {
    onBlockFocus?.(blockId);

    if (!scrollViewRef.current || !inputRef?.measure) {
      return;
    }

    const runMeasure = () => {
      if (!scrollViewRef.current || !inputRef?.measure) return;

      inputRef.measure((x, y, width, height, pageX, pageY) => {
        if (!scrollViewRef.current) return;

        scrollViewRef.current.measure((sx, sy, swidth, sheight, spageX, spageY) => {
          if (!scrollViewRef.current) return;

          const kb = keyboardHeightRef.current || 0;
          const visibleBottom = spageY + sheight - kb - TOOLBAR_HEIGHT - insets.bottom;
          const inputBottom = pageY + height;
          const inputTop = pageY;
          const visibleTop = spageY + 8;

          // Already fully visible above the keyboard → do not scroll
          if (inputTop >= visibleTop && inputBottom <= visibleBottom - 8) {
            return;
          }

          const relativeY = pageY - spageY;
          let targetScroll = scrollY.current;

          if (inputBottom > visibleBottom - 8) {
            // Push up just enough to clear the keyboard
            const overflow = inputBottom - (visibleBottom - 8);
            targetScroll = scrollY.current + overflow;
          } else if (inputTop < visibleTop) {
            targetScroll = scrollY.current + (inputTop - visibleTop);
          }

          scrollViewRef.current.scrollTo({
            y: Math.max(0, targetScroll),
            animated: true,
          });
        });
      });
    };

    // Measure after the current focus/layout pass; driven by focus event, not a fixed OS delay
    requestAnimationFrame(() => {
      requestAnimationFrame(runMeasure);
    });
  };

  if (loading) {
    return (
      <View style={styles.descriptionSection}>
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={colorScheme === 'dark' ? '#888' : '#666'} />
        </View>
      </View>
    );
  }

  const bottomPadding = TOOLBAR_HEIGHT + insets.bottom + 20;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.descriptionSection}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        contentContainerStyle={{ paddingBottom: bottomPadding }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <View style={{ paddingVertical: 8 }}>
          {headerComponent}

          <View>
            {blocks.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ThemedText style={{ fontSize: 14, opacity: 0.6, textAlign: 'center' }}>
                  No blocks yet. Tap the button below to add your first block.
                </ThemedText>
              </View>
            ) : (
              blocks.map((block, index) => (
                <BlockItem
                  key={block.id || index}
                  block={block}
                  path={index}
                  depth={0}
                  focusedBlockId={focusedBlockId}
                  onSave={onSave}
                  onDelete={onDeleteBlock}
                  onTextChange={onTextChange}
                  onKeyPress={handleKeyPress}
                  onEnterPress={onEnterPress}
                  onToggle={onToggle}
                  onAddChildBlock={onAddChildBlock}
                  onAddChildToggle={onAddChildToggle}
                  onBackspaceOnEmpty={onBackspaceOnEmpty}
                  onCheckToggle={onCheckToggle}
                  inputRef={(ref, key) => {
                    const refKey = key || block.id || String(index);
                    if (ref) {
                      inputRefs.current[refKey] = ref;
                    } else {
                      delete inputRefs.current[refKey];
                    }
                  }}
                  onFocus={handleInputFocus}
                  onBlur={onBlockBlur}
                  onSelectionChange={onSelectionChange}
                />
              ))
            )}

            {blocks.length === 0 && (
              <View style={{ marginTop: 8 }}>
                <AddBlockButton onPress={() => onAddBlock(null)} />
              </View>
            )}
          </View>

          {saveStatus && (
            <View style={[styles.saveStatusIndicator, { top: 12, right: 4 }]}>
              {saveStatus.isSaving && (
                <ActivityIndicator
                  size="small"
                  color={colorScheme === 'dark' ? '#888' : '#666'}
                />
              )}
              {saveStatus.lastSaved && !saveStatus.isSaving && (
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color="#4CAF50"
                />
              )}
              {saveStatus.error && !saveStatus.isSaving && (
                <Ionicons
                  name="alert-circle"
                  size={16}
                  color={colorScheme === 'dark' ? '#FF6B6B' : '#FF6B6B'}
                />
              )}
            </View>
          )}
        </View>

        {children}
      </ScrollView>
    </View>
  );
}
