import AddBlockButton from '@/components/blocks/AddBlockButton';
import { ThemedText } from '@/components/themed-text';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

/**
 * Renders a single block with a persistent TextInput (no Text↔Input remount cycle).
 */
export default function BlockItem({
  block,
  path,
  depth = 0,
  focusedBlockId,
  onSave,
  onDelete,
  onTextChange,
  onKeyPress,
  onEnterPress,
  onToggle,
  onAddChildBlock,
  onAddChildToggle,
  onBackspaceOnEmpty,
  onCheckToggle,
  inputRef,
  onFocus,
  onBlur,
  onSelectionChange,
}) {
  const colorScheme = useColorScheme();
  const inputRefInternal = useRef(null);

  const VALID_BLOCK_TYPES = ['block', 'toggle', 'check', 'header', 'bullet'];
  if (!VALID_BLOCK_TYPES.includes(block.type)) return null;

  const isToggle = block.type === 'toggle';
  const isCheck = block.type === 'check';
  const isHeader = block.type === 'header';
  const isBullet = block.type === 'bullet';
  const isOpen = block.isOpen || false;
  const isChecked = isCheck && (block.checked || false);
  const headerLevel = isHeader ? (block.level || 1) : 0;
  const pathArray = Array.isArray(path) ? path : [path];
  const blockId = block.id;
  const isFocused = focusedBlockId != null && focusedBlockId === blockId;

  const iconColor = colorScheme === 'dark'
    ? 'rgba(255,255,255,0.6)'
    : 'rgba(55,53,47,0.6)';
  const deleteIconColor = colorScheme === 'dark'
    ? 'rgba(255,255,255,0.4)'
    : 'rgba(55,53,47,0.4)';
  const hoverBackground = colorScheme === 'dark'
    ? 'rgba(255,255,255,0.05)'
    : 'rgba(55,53,47,0.08)';

  const registerRef = (ref) => {
    inputRefInternal.current = ref;
    if (!inputRef) return;
    if (typeof inputRef === 'function') {
      inputRef(ref, blockId || pathArray.join('-'));
    } else {
      inputRef(ref);
    }
  };

  return (
    <View style={[styles.blockWrapper, { paddingLeft: depth * 16 }]}>
      <Pressable
        style={({ pressed, hovered }) => [
          styles.blockContainer,
          (hovered || pressed) && !isFocused && {
            backgroundColor: hoverBackground,
          },
        ]}
      >
        {isToggle && (
          <TouchableOpacity
            style={styles.toggleIcon}
            onPress={() => onToggle && onToggle(blockId || pathArray)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isOpen ? 'chevron-down' : 'chevron-forward'}
              size={18}
              color={iconColor}
            />
          </TouchableOpacity>
        )}
        {isCheck && (
          <TouchableOpacity
            style={styles.checkboxIcon}
            onPress={() => onCheckToggle && onCheckToggle(blockId || pathArray)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isChecked ? 'checkbox' : 'checkbox-outline'}
              size={20}
              color={iconColor}
            />
          </TouchableOpacity>
        )}
        {isBullet && (
          <View style={styles.bulletIcon}>
            <ThemedText style={[styles.bulletDot, { color: iconColor }]}>
              •
            </ThemedText>
          </View>
        )}
        <View style={styles.blockLine}>
          <TextInput
            ref={registerRef}
            style={[
              styles.blockInput,
              {
                color: colorScheme === 'dark' ? '#fff' : '#000',
              },
              isCheck && isChecked && styles.checkedText,
              isHeader && headerLevel === 1 && styles.header1,
              isHeader && headerLevel === 2 && styles.header2,
              isHeader && headerLevel === 3 && styles.header3,
              isBullet && styles.bulletText,
            ]}
            value={block.content || ''}
            onChangeText={(text) => {
              if (onTextChange) {
                onTextChange(text, blockId || pathArray);
              }
            }}
            onKeyPress={(e) => {
              const key = e.nativeEvent.key;
              if ((key === 'Backspace' || key === 'Delete') && (block.content || '').trim() === '') {
                if (onBackspaceOnEmpty && onBackspaceOnEmpty(blockId || pathArray)) {
                  e.preventDefault?.();
                  return;
                }
              }
              if (key === 'Enter' && Platform.OS === 'web') {
                e.preventDefault?.();
                if (onEnterPress) {
                  onEnterPress(blockId || pathArray);
                }
                return;
              }
              if (onKeyPress) {
                onKeyPress(e, blockId || pathArray);
              }
            }}
            onSelectionChange={(e) => {
              if (onSelectionChange && blockId) {
                onSelectionChange(blockId, e.nativeEvent.selection);
              }
            }}
            onFocus={() => {
              if (onFocus) {
                onFocus(blockId || pathArray, inputRefInternal.current);
              }
            }}
            onBlur={() => {
              if (onBlur) {
                onBlur(blockId || pathArray);
              } else if (onSave) {
                onSave(blockId || pathArray);
              }
            }}
            multiline
            blurOnSubmit={false}
            textAlignVertical="top"
          />
        </View>
        {isFocused && (
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => onDelete && onDelete(blockId || pathArray)}
            activeOpacity={0.7}
          >
            <Ionicons
              name="close-circle"
              size={18}
              color={deleteIconColor}
            />
          </TouchableOpacity>
        )}
      </Pressable>

      {isToggle && isOpen && (
        <View style={styles.childrenContainer}>
          {(block.children || []).map((child, childIndex) => {
            if (!child || !VALID_BLOCK_TYPES.includes(child.type)) return null;
            const childPath = [...pathArray, childIndex];
            return (
              <BlockItem
                key={child.id || childPath.join('-')}
                block={child}
                path={childPath}
                depth={depth + 1}
                focusedBlockId={focusedBlockId}
                onSave={onSave}
                onDelete={onDelete}
                onTextChange={onTextChange}
                onKeyPress={onKeyPress}
                onEnterPress={onEnterPress}
                onToggle={onToggle}
                onAddChildBlock={onAddChildBlock}
                onAddChildToggle={onAddChildToggle}
                onBackspaceOnEmpty={onBackspaceOnEmpty}
                onCheckToggle={onCheckToggle}
                inputRef={inputRef}
                onFocus={onFocus}
                onBlur={onBlur}
                onSelectionChange={onSelectionChange}
              />
            );
          })}

          <View style={styles.addButtonsContainer}>
            {onAddChildBlock && (
              <AddBlockButton onPress={() => onAddChildBlock(pathArray)} />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  blockWrapper: {
    marginBottom: 0,
  },
  blockContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 4,
    paddingVertical: 0,
    paddingHorizontal: 4,
  },
  toggleIcon: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: -4,
    marginTop: 2,
  },
  checkboxIcon: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: -4,
    marginTop: 2,
  },
  blockLine: {
    flex: 1,
    paddingVertical: 2,
    paddingHorizontal: 0,
    minHeight: 24,
  },
  checkedText: {
    textDecorationLine: 'line-through',
    opacity: 0.6,
  },
  blockInput: {
    fontSize: 16,
    lineHeight: 24,
    minHeight: 24,
    flex: 1,
    paddingVertical: 0,
    margin: 0,
  },
  deleteButton: {
    padding: 4,
    marginRight: -4,
  },
  childrenContainer: {
    marginTop: 2,
    marginLeft: 8,
  },
  addButtonsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    marginLeft: 0,
  },
  header1: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 8,
    lineHeight: 32,
  },
  header2: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
    lineHeight: 28,
  },
  header3: {
    fontSize: 17,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
    lineHeight: 24,
  },
  bulletIcon: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: -4,
    marginTop: 2,
    width: 24,
  },
  bulletDot: {
    fontSize: 16,
    lineHeight: 20,
  },
  bulletText: {
    fontSize: 16,
    lineHeight: 24,
  },
});
