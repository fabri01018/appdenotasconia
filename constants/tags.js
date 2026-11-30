export const DEFAULT_TAG_COLOR = '#007AFF';

export const TAG_COLORS = [
  '#007AFF', // blue
  '#34C759', // green
  '#FF9500', // orange
  '#FF3B30', // red
  '#AF52DE', // purple
  '#5856D6', // indigo
  '#FF2D55', // pink
  '#00C7BE', // teal
  '#8E8E93', // gray
  '#A2845E', // brown
];

/**
 * Convert a hex color (#RGB or #RRGGBB) to an rgba() string.
 */
export function hexToRgba(hex, alpha = 1) {
  if (!hex || typeof hex !== 'string') {
    return `rgba(0, 122, 255, ${alpha})`;
  }

  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;

  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(0, 122, 255, ${alpha})`;
  }

  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getTagColor(tag) {
  return tag?.color || DEFAULT_TAG_COLOR;
}
