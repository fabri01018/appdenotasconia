import AddBlockButton from '@/components/blocks/AddBlockButton';
import BlockItem from '@/components/blocks/BlockItem';
import BlocksHeader from '@/components/blocks/BlocksHeader';
import { blocksStyles } from '@/components/blocks/blocks-styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useBlocks } from '@/hooks/use-blocks';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

export default function BlocksScreen() {
  const inputRefs = useRef({});

  const {
    task,
    loading,
    blocks,
    focusedBlockId,
    pendingFocusId,
    clearPendingFocus,
    saveStatus,
    handleSave,
    addBlock,
    deleteBlock,
    handleEnterPress,
    handleTextChange,
    handleToggle,
    addChildBlock,
    addChildToggle,
    handleBackspaceOnEmpty,
    handleCheckToggle,
    handleBlockFocus,
    handleBlockBlur,
    handleSelectionChange,
  } = useBlocks('project', 'test');

  useEffect(() => {
    if (!pendingFocusId) return;
    const input = inputRefs.current[pendingFocusId];
    if (input && typeof input.focus === 'function') {
      input.focus();
    }
    clearPendingFocus?.();
  }, [pendingFocusId, blocks, clearPendingFocus]);

  if (loading) {
    return (
      <ThemedView style={blocksStyles.container}>
        <View style={blocksStyles.loadingContainer}>
          <ActivityIndicator size="large" />
          <ThemedText style={blocksStyles.loadingText}>Loading blocks...</ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (!task) {
    return (
      <ThemedView style={blocksStyles.container}>
        <View style={blocksStyles.errorContainer}>
          <ThemedText style={blocksStyles.errorText}>
            Task "test" not found in project "project"
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={blocksStyles.container}>
      <BlocksHeader task={task} saveStatus={saveStatus} />
      <ScrollView
        style={blocksStyles.scrollView}
        contentContainerStyle={blocksStyles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={blocksStyles.editor}>
          {blocks.length === 0 ? (
            <View style={blocksStyles.emptyContainer}>
              <ThemedText style={blocksStyles.emptyText}>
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
                onSave={handleSave}
                onDelete={deleteBlock}
                onTextChange={handleTextChange}
                onEnterPress={handleEnterPress}
                onToggle={handleToggle}
                onAddChildBlock={addChildBlock}
                onAddChildToggle={addChildToggle}
                onBackspaceOnEmpty={handleBackspaceOnEmpty}
                onCheckToggle={handleCheckToggle}
                inputRef={(ref, key) => {
                  const refKey = key || block.id || String(index);
                  if (ref) {
                    inputRefs.current[refKey] = ref;
                  } else {
                    delete inputRefs.current[refKey];
                  }
                }}
                onFocus={(blockId) => handleBlockFocus(blockId)}
                onBlur={handleBlockBlur}
                onSelectionChange={handleSelectionChange}
              />
            ))
          )}
          <View style={blocksStyles.addButtonsContainer}>
            <AddBlockButton onPress={() => addBlock(null)} />
          </View>
        </View>
      </ScrollView>
    </ThemedView>
  );
}
