/**
 * Update Tag Tool
 * 
 * Tool definition for updating a tag's name and/or color.
 */

import { updateTag } from '../../../repositories/tags.js';

/**
 * Creates and returns the update_tag tool definition
 * @returns {Object} Tool definition object
 */
export function getUpdateTagTool() {
  return {
    name: 'update_tag',
    description: 'Updates a tag\'s name and/or color. Use this when the user wants to rename a tag or change its color.',
    input_schema: {
      type: 'object',
      properties: {
        tag_id: {
          type: 'number',
          description: 'The ID of the tag to update.',
        },
        name: {
          type: 'string',
          description: 'The new name for the tag.',
        },
        color: {
          type: 'string',
          description: 'The new hex color for the tag (e.g. "#007AFF").',
        },
      },
      required: ['tag_id'],
    },
    handler: async (parameters) => {
      const { tag_id, name, color } = parameters;
      
      if (!tag_id || typeof tag_id !== 'number') {
        throw new Error('tag_id must be a valid number');
      }

      const updates = {};

      if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length === 0) {
          throw new Error('name must be a non-empty string');
        }
        updates.name = name.trim();
      }

      if (color !== undefined) {
        if (typeof color !== 'string' || color.trim().length === 0) {
          throw new Error('color must be a non-empty string');
        }
        updates.color = color.trim();
      }

      if (Object.keys(updates).length === 0) {
        throw new Error('Provide a name and/or color to update');
      }

      const updatedTag = await updateTag(tag_id, updates);

      const parts = [];
      if (updates.name) parts.push(`renamed to "${updatedTag.name}"`);
      if (updates.color) parts.push(`color set to ${updatedTag.color}`);
      
      return {
        success: true,
        tag: updatedTag,
        message: `Tag ${parts.join(' and ')}`,
      };
    },
  };
}
