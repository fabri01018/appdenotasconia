import { DEFAULT_TAG_COLOR, TAG_COLORS } from '@/constants/tags';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from './themed-text';

export default function TagColorPicker({ selectedColor, onSelect, label = 'Color' }) {
  const current = selectedColor || DEFAULT_TAG_COLOR;

  return (
    <View style={styles.container}>
      {label ? <ThemedText style={styles.label}>{label}</ThemedText> : null}
      <View style={styles.row}>
        {TAG_COLORS.map((color) => {
          const isSelected = current.toLowerCase() === color.toLowerCase();
          return (
            <TouchableOpacity
              key={color}
              onPress={() => onSelect(color)}
              activeOpacity={0.8}
              style={[
                styles.swatch,
                { backgroundColor: color },
                isSelected && styles.swatchSelected,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Select color ${color}`}
              accessibilityState={{ selected: isSelected }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: {
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 3,
    transform: [{ scale: 1.12 }],
  },
});
