import { ThemedText } from '@/components/themed-text';
import { getTagColor, hexToRgba } from '@/constants/tags';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, View } from 'react-native';
import { styles } from './task-detail-styles';

export default function TaskTagsDisplay({ tags, onRemoveTag }) {
  const colorScheme = useColorScheme();

  if (!tags || tags.length === 0) {
    return null;
  }

  return (
    <View style={styles.tagsSection}>
      <View style={styles.tagsContainer}>
        {tags.map((tag) => {
          const tagColor = getTagColor(tag);
          return (
            <View key={tag.id} style={[
              styles.tagItem,
              {
                backgroundColor: hexToRgba(tagColor, colorScheme === 'dark' ? 0.22 : 0.12),
                borderColor: hexToRgba(tagColor, 0.35),
              }
            ]}>
              <Ionicons 
                name="pricetag" 
                size={14} 
                color={tagColor} 
              />
              <ThemedText style={[styles.tagText, { color: tagColor }]}>{tag.name}</ThemedText>
              {onRemoveTag && (
                <TouchableOpacity
                  style={styles.tagDeleteButton}
                  onPress={() => onRemoveTag(tag.id)}
                  activeOpacity={0.7}
                  accessibilityLabel={`Remove ${tag.name} tag`}
                >
                  <Ionicons
                    name="close-circle"
                    size={14}
                    color={tagColor}
                  />
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
