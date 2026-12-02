import AddTagModal from '@/components/add-tag-modal';
import TagColorPicker from '@/components/tag-color-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DEFAULT_TAG_COLOR, getTagColor, hexToRgba } from '@/constants/tags';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useDeleteTag, useTags, useUpdateTag } from '@/hooks/use-tags';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

export default function TagsScreen() {
  const colorScheme = useColorScheme();
  const { data: tags, isLoading } = useTags();
  const deleteTagMutation = useDeleteTag();
  const updateTagMutation = useUpdateTag();
  const [showAddTagModal, setShowAddTagModal] = useState(false);
  const [selectedTag, setSelectedTag] = useState(null);
  const [showTagOptions, setShowTagOptions] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');

  const openTagOptions = (tag) => {
    setSelectedTag(tag);
    setShowColorPicker(false);
    setIsRenaming(false);
    setDraftName(tag.name);
    setShowTagOptions(true);
  };

  const closeTagOptions = () => {
    setShowTagOptions(false);
    setShowColorPicker(false);
    setIsRenaming(false);
    setSelectedTag(null);
    setDraftName('');
  };

  const handleDeleteTag = () => {
    if (!selectedTag) return;

    Alert.alert(
      'Delete Tag',
      `Are you sure you want to delete "${selectedTag.name}"? This will remove the tag from all tasks.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTagMutation.mutateAsync(selectedTag.id);
              closeTagOptions(); // Close modal on success
            } catch (error) {
              Alert.alert('Error', 'Failed to delete tag');
              console.error('Error deleting tag:', error);
            }
          },
        },
      ]
    );
  };

  const handleRenameTag = async () => {
    if (!selectedTag) return;

    const trimmed = draftName.trim();
    if (!trimmed) {
      Alert.alert('Error', 'Please enter a tag name');
      return;
    }

    const duplicate = tags?.some(
      (tag) => tag.id !== selectedTag.id && tag.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      Alert.alert('Error', 'A tag with that name already exists');
      return;
    }

    if (trimmed === selectedTag.name) {
      setIsRenaming(false);
      return;
    }

    try {
      await updateTagMutation.mutateAsync({ id: selectedTag.id, name: trimmed });
      closeTagOptions();
    } catch (error) {
      Alert.alert('Error', 'Failed to rename tag');
      console.error('Error renaming tag:', error);
    }
  };

  const handleChangeColor = async (color) => {
    if (!selectedTag) return;

    try {
      await updateTagMutation.mutateAsync({ id: selectedTag.id, color });
      setSelectedTag({ ...selectedTag, color });
      closeTagOptions();
    } catch (error) {
      Alert.alert('Error', 'Failed to update tag color');
      console.error('Error updating tag color:', error);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView style={styles.content}>
        <ThemedText style={styles.header}>Tags</ThemedText>
        
        {isLoading ? (
          <ThemedView style={styles.infoContainer}>
            <ThemedText style={styles.infoText}>Loading tags...</ThemedText>
          </ThemedView>
        ) : tags && tags.length > 0 ? (
          <View style={styles.tagsList}>
            {tags.map((tag) => {
              const tagColor = getTagColor(tag);
              return (
                <View
                  key={tag.id}
                  style={[
                    styles.tagItem,
                    {
                      backgroundColor: hexToRgba(tagColor, 0.12),
                      borderColor: hexToRgba(tagColor, 0.28),
                    },
                  ]}
                >
                  <View style={styles.tagLeftContent}>
                    <Ionicons 
                      name="pricetag" 
                      size={20} 
                      color={tagColor} 
                    />
                    <ThemedText style={[styles.tagName, { color: tagColor }]}>
                      {tag.name}
                    </ThemedText>
                  </View>
                  <TouchableOpacity
                    onPress={() => openTagOptions(tag)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons 
                      name="ellipsis-horizontal" 
                      size={20} 
                      color={colorScheme === 'dark' ? '#999' : '#666'} 
                    />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        ) : (
          <ThemedView style={styles.infoContainer}>
            <Ionicons 
              name="pricetag-outline" 
              size={48} 
              color={colorScheme === 'dark' ? '#999' : '#666'} 
            />
            <ThemedText style={styles.infoText}>
              No tags yet. Create your first tag!
            </ThemedText>
          </ThemedView>
        )}
      </ScrollView>

      {/* Floating Add Button */}
      <TouchableOpacity
        style={[
          styles.floatingButton,
          { backgroundColor: colorScheme === 'dark' ? '#333' : '#007AFF' }
        ]}
        onPress={() => setShowAddTagModal(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add Tag Modal */}
      <AddTagModal
        visible={showAddTagModal}
        onClose={() => setShowAddTagModal(false)}
      />

      <Modal
        visible={showTagOptions}
        transparent
        animationType="fade"
        onRequestClose={closeTagOptions}
      >
        <Pressable style={styles.modalOverlay} onPress={closeTagOptions}>
            <View
              style={[
                styles.menuModalContent,
                {
                  backgroundColor: colorScheme === 'dark' ? '#2c2c2e' : '#fff',
                }
              ]}
              onStartShouldSetResponder={() => true}
            >
              <ThemedText style={styles.menuTitle}>
                {selectedTag?.name ?? 'Tag options'}
              </ThemedText>

              {showColorPicker ? (
                <TagColorPicker
                  selectedColor={getTagColor(selectedTag)}
                  onSelect={handleChangeColor}
                  label="Choose a color"
                />
              ) : isRenaming ? (
                <View style={styles.renameContainer}>
                  <TextInput
                    style={[
                      styles.renameInput,
                      {
                        backgroundColor: colorScheme === 'dark' ? '#333' : '#f5f5f5',
                        color: colorScheme === 'dark' ? '#fff' : '#000',
                        borderColor: colorScheme === 'dark' ? '#555' : '#ddd',
                      }
                    ]}
                    value={draftName}
                    onChangeText={setDraftName}
                    placeholder="Tag name"
                    placeholderTextColor={colorScheme === 'dark' ? '#888' : '#999'}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={handleRenameTag}
                  />
                  <View style={styles.renameActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setDraftName(selectedTag?.name ?? '');
                        setIsRenaming(false);
                      }}
                      style={styles.renameCancelButton}
                      activeOpacity={0.7}
                      disabled={updateTagMutation.isPending}
                    >
                      <ThemedText style={styles.renameCancelText}>Cancel</ThemedText>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleRenameTag}
                      style={[
                        styles.renameSaveButton,
                        { backgroundColor: updateTagMutation.isPending ? '#ccc' : '#007AFF' },
                      ]}
                      activeOpacity={0.7}
                      disabled={updateTagMutation.isPending}
                    >
                      <ThemedText style={styles.renameSaveText}>
                        {updateTagMutation.isPending ? 'Saving...' : 'Save'}
                      </ThemedText>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => setIsRenaming(true)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={20}
                      color={colorScheme === 'dark' ? '#fff' : '#000'}
                      style={styles.menuIcon}
                    />
                    <ThemedText style={styles.menuItemText}>
                      Rename
                    </ThemedText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.menuItem,
                      updateTagMutation.isPending && styles.menuItemDisabled
                    ]}
                    onPress={() => setShowColorPicker(true)}
                    activeOpacity={0.7}
                    disabled={updateTagMutation.isPending}
                  >
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: getTagColor(selectedTag) || DEFAULT_TAG_COLOR },
                      ]}
                    />
                    <ThemedText style={styles.menuItemText}>
                      Change color
                    </ThemedText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.menuItem,
                      deleteTagMutation.isPending && styles.menuItemDisabled
                    ]}
                    onPress={handleDeleteTag}
                    activeOpacity={0.7}
                    disabled={deleteTagMutation.isPending}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={deleteTagMutation.isPending ? '#999' : '#ff3b30'}
                      style={styles.menuIcon}
                    />
                    <ThemedText style={[
                      styles.menuItemText,
                      { color: deleteTagMutation.isPending ? '#999' : '#ff3b30' }
                    ]}>
                      {deleteTagMutation.isPending ? 'Deleting...' : 'Delete tag'}
                    </ThemedText>
                  </TouchableOpacity>
                </>
              )}
            </View>
        </Pressable>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingTop: 60,
    paddingHorizontal: 20,
  },
  header: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 40,
  },
  infoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 20,
  },
  infoText: {
    fontSize: 16,
    opacity: 0.6,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  tagsList: {
    gap: 12,
  },
  tagItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  tagLeftContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  tagName: {
    fontSize: 16,
    fontWeight: '500',
  },
  floatingButton: {
    position: 'absolute',
    bottom: 30,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  menuModalContent: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  menuTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  menuIcon: {
    marginRight: 12,
  },
  colorDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: 12,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '500',
  },
  menuItemDisabled: {
    opacity: 0.5,
  },
  renameContainer: {
    gap: 16,
  },
  renameInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  renameActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  renameCancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  renameCancelText: {
    fontSize: 16,
    fontWeight: '500',
  },
  renameSaveButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  renameSaveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
