import { useDebouncedAutoSave } from '@/hooks/task-detail/useDebouncedAutoSave';
import { useDatabase } from '@/hooks/use-database';
import {
    shouldDeleteOnBackspace,
    shouldEnterEmptyState,
    shouldExitEmptyState,
} from '@/lib/blocks-deletion-utils';
import {
    blocksContentKey,
    blocksToDescription,
    createBlockId,
    descriptionToBlocks,
    ensureBlockIds,
    findBlockLocationById,
} from '@/lib/blocks-utils';
import { getTaskById, updateTask } from '@/repositories/tasks';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

/**
 * Custom hook for managing blocks from a task's description (by taskId)
 * @param {string|number} taskId - ID of the task
 * @param {object} task - Task object from useTaskDetail
 * @param {function} setTask - Function to update task from useTaskDetail
 * @returns {object} Blocks state and operations
 */
export function useBlocksForTask(taskId, task, setTask) {
  const { isInitialized } = useDatabase();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [blocks, setBlocks] = useState([]);
  const [savedBlocksKey, setSavedBlocksKey] = useState('');
  const [focusedBlockId, setFocusedBlockId] = useState(null);
  const [pendingFocusId, setPendingFocusId] = useState(null);
  const [isEmptyState, setIsEmptyState] = useState(false);

  const prevContentByIdRef = useRef({});
  const isSavingBlocksRef = useRef(false);
  const isDeletingRef = useRef(false);
  const lastEditContextRef = useRef({
    blockId: null,
    source: null,
    selection: { start: 0, end: 0 },
  });
  const selectionByBlockIdRef = useRef({});
  const blocksRef = useRef(blocks);
  const focusedBlockIdRef = useRef(focusedBlockId);
  const lastInitializedTaskIdRef = useRef(null);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  useEffect(() => {
    focusedBlockIdRef.current = focusedBlockId;
  }, [focusedBlockId]);

  const resetToggleStates = (list) => {
    return list.map((block) => {
      if (block.type === 'toggle') {
        return {
          ...block,
          isOpen: false,
          children: block.children ? resetToggleStates(block.children) : [],
        };
      }
      return block;
    });
  };

  const findBlockByPath = (list, path) => {
    if (!path || path.length === 0) return null;
    let current = list;
    for (let i = 0; i < path.length; i++) {
      const index = path[i];
      if (!current || !Array.isArray(current) || index >= current.length) {
        return null;
      }
      if (i === path.length - 1) {
        return current[index];
      }
      current = current[index].children || [];
    }
    return null;
  };

  const getParentArray = (list, path) => {
    if (!path || path.length === 0) return list;
    if (path.length === 1) return list;
    let current = list;
    for (let i = 0; i < path.length - 1; i++) {
      const index = path[i];
      if (!current || !Array.isArray(current) || index >= current.length) {
        return null;
      }
      const block = current[index];
      if (block.type === 'toggle') {
        current = block.children || (block.children = []);
      } else {
        return null;
      }
    }
    return current;
  };

  const deepCopyBlocks = (list) => {
    return list.map((block) => {
      if (block.type === 'toggle') {
        return {
          ...block,
          children: block.children ? deepCopyBlocks(block.children) : [],
        };
      }
      return { ...block };
    });
  };

  const updateLastEditContext = (blockId, source = 'block', selection) => {
    const nextSelection =
      selection ||
      selectionByBlockIdRef.current[blockId] ||
      lastEditContextRef.current.selection ||
      { start: 0, end: 0 };
    lastEditContextRef.current = {
      blockId,
      source,
      selection: nextSelection,
    };
  };

  const requestFocus = (blockId) => {
    if (!blockId) return;
    setPendingFocusId(blockId);
    setFocusedBlockId(blockId);
    updateLastEditContext(blockId, 'block');
  };

  const clearPendingFocus = () => {
    setPendingFocusId(null);
  };

  // Initialize blocks from task when task ID changes
  useEffect(() => {
    if (!isInitialized || !taskId) {
      setLoading(true);
      return;
    }

    if (lastInitializedTaskIdRef.current === taskId) {
      return;
    }

    if (!task) {
      setLoading(true);
      setBlocks([]);
      setSavedBlocksKey('');
      return;
    }

    try {
      setLoading(false);
      const parsedBlocks = descriptionToBlocks(task.description || '');
      const blocksWithToggleState = resetToggleStates(parsedBlocks);
      const normalizedBlocks = ensureBlockIds(
        blocksWithToggleState.length > 0 ? blocksWithToggleState : []
      );
      setBlocks(normalizedBlocks);
      setSavedBlocksKey(blocksContentKey(normalizedBlocks));
      setFocusedBlockId(null);
      setPendingFocusId(null);
      lastInitializedTaskIdRef.current = taskId;
    } catch (error) {
      console.error('Error parsing blocks from task:', error);
      setBlocks([]);
      setSavedBlocksKey('');
      setLoading(false);
      lastInitializedTaskIdRef.current = taskId;
    }
  }, [taskId, task, isInitialized]);

  // Sync blocks when task description changes externally
  useEffect(() => {
    if (!task || !taskId || !isInitialized) return;
    if (isSavingBlocksRef.current) return;
    if (isDeletingRef.current) return;
    if (focusedBlockIdRef.current) return;

    const currentDescription = blocksToDescription(blocksRef.current);
    const taskDescription = task.description || '';

    if (currentDescription === taskDescription) {
      return;
    }

    const parsedBlocks = descriptionToBlocks(taskDescription);
    const blocksWithToggleState = resetToggleStates(parsedBlocks);
    const normalizedBlocks = ensureBlockIds(
      blocksWithToggleState.length > 0 ? blocksWithToggleState : []
    );
    setBlocks(normalizedBlocks);
    setSavedBlocksKey(blocksContentKey(normalizedBlocks));
  }, [task?.description, taskId, isInitialized, focusedBlockId]);

  const saveBlocks = async (blocksToSave) => {
    if (!task) return;

    const description = blocksToDescription(blocksToSave);
    isSavingBlocksRef.current = true;
    try {
      await updateTask(task.id, {
        project_id: task.project_id,
        section_id: task.section_id,
        title: task.title,
        description: description,
      });

      const updatedTask = await getTaskById(parseInt(taskId));
      if (updatedTask) {
        setTask(updatedTask);

        queryClient.invalidateQueries({ queryKey: ['tasks'] });
        if (task?.project_id) {
          queryClient.invalidateQueries({ queryKey: ['tasks', task.project_id] });
        }
      }

      setSavedBlocksKey(blocksContentKey(blocksToSave));
    } finally {
      // Release lock after React has processed task update effects
      Promise.resolve().then(() => {
        isSavingBlocksRef.current = false;
      });
    }
  };

  const blocksKey = blocksContentKey(blocks);

  const saveStatus = useDebouncedAutoSave(
    blocksKey,
    savedBlocksKey,
    async () => {
      await saveBlocks(blocksRef.current);
    },
    1500
  );

  const createEmptyBlock = (type = 'block') => {
    if (type === 'toggle') {
      return { id: createBlockId(), type: 'toggle', content: '', isOpen: false, children: [] };
    }
    if (type === 'check') {
      return { id: createBlockId(), type: 'check', content: '', checked: false };
    }
    if (type === 'bullet') {
      return { id: createBlockId(), type: 'bullet', content: '' };
    }
    if (type === 'header') {
      return { id: createBlockId(), type: 'header', content: '', level: 1 };
    }
    return { id: createBlockId(), type: 'block', content: '' };
  };

  const handleBlockFocus = (blockId) => {
    setFocusedBlockId(blockId);
    updateLastEditContext(blockId, 'block');
    const location = findBlockLocationById(blocksRef.current, blockId);
    prevContentByIdRef.current[blockId] = location?.block?.content || '';
    setIsEmptyState((location?.block?.content || '').trim() === '');
  };

  const handleBlockBlur = (blockId) => {
    if (isDeletingRef.current) return;

    // Keep lastEditContext for toolbar inserts; only clear focused UI state
    // when this block is still the focused one (focus may already have moved).
    if (focusedBlockIdRef.current === blockId) {
      setFocusedBlockId(null);
    }
    setIsEmptyState(false);

    // Content is already in blocks state; flush save if dirty
    const currentKey = blocksContentKey(blocksRef.current);
    if (currentKey !== savedBlocksKey) {
      isSavingBlocksRef.current = true;
      setSavedBlocksKey(currentKey);
      saveBlocks(blocksRef.current).catch((error) => {
        console.error('[Blocks] Error saving blocks on blur:', error);
        isSavingBlocksRef.current = false;
      });
    }
  };

  const handleSelectionChange = (blockId, selection) => {
    if (!blockId || !selection) return;
    selectionByBlockIdRef.current[blockId] = selection;
    if (lastEditContextRef.current.blockId === blockId) {
      lastEditContextRef.current = {
        ...lastEditContextRef.current,
        selection,
      };
    }
  };

  const handleTitleFocus = () => {
    lastEditContextRef.current = {
      ...lastEditContextRef.current,
      source: 'title',
    };
  };

  const updateAllBlocks = async (newBlocks) => {
    const normalized = ensureBlockIds(newBlocks || []);
    setBlocks(normalized);
    setFocusedBlockId(null);
    setPendingFocusId(null);

    isSavingBlocksRef.current = true;
    const key = blocksContentKey(normalized);
    setSavedBlocksKey(key);

    try {
      await saveBlocks(normalized);
    } catch (error) {
      console.error('[Blocks] Error saving all blocks:', error);
      isSavingBlocksRef.current = false;
    }
  };

  const addBlock = (parentPath = null) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const newBlock = createEmptyBlock('block');

    if (parentPath === null) {
      updatedBlocks.push(newBlock);
    } else {
      const pathArray = Array.isArray(parentPath) ? parentPath : [parentPath];
      const parentBlock = findBlockByPath(updatedBlocks, pathArray);
      if (!parentBlock || parentBlock.type !== 'toggle') return;
      if (!parentBlock.children) parentBlock.children = [];
      parentBlock.children.push(newBlock);
    }

    setBlocks(updatedBlocks);
    requestFocus(newBlock.id);
  };

  const addToggleBlock = (parentPath = null) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const newBlock = createEmptyBlock('toggle');

    if (parentPath === null) {
      updatedBlocks.push(newBlock);
    } else {
      const pathArray = Array.isArray(parentPath) ? parentPath : [parentPath];
      const parentBlock = findBlockByPath(updatedBlocks, pathArray);
      if (!parentBlock || parentBlock.type !== 'toggle') return;
      if (!parentBlock.children) parentBlock.children = [];
      parentBlock.children.push(newBlock);
    }

    setBlocks(updatedBlocks);
    requestFocus(newBlock.id);
  };

  const addCheckBlock = (parentPath = null) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const newBlock = createEmptyBlock('check');

    if (parentPath === null) {
      updatedBlocks.push(newBlock);
    } else {
      const pathArray = Array.isArray(parentPath) ? parentPath : [parentPath];
      const parentBlock = findBlockByPath(updatedBlocks, pathArray);
      if (!parentBlock || parentBlock.type !== 'toggle') return;
      if (!parentBlock.children) parentBlock.children = [];
      parentBlock.children.push(newBlock);
    }

    setBlocks(updatedBlocks);
    requestFocus(newBlock.id);
  };

  /**
   * Insert toggle/check relative to last edit context (survives blur).
   * Empty anchor → convert in place. Non-empty → insert after.
   * No block context → insert at start of document.
   */
  const insertBlockFromToolbar = (type) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const context = lastEditContextRef.current;
    const anchorId =
      context.source === 'block' && context.blockId ? context.blockId : null;
    const location = anchorId ? findBlockLocationById(updatedBlocks, anchorId) : null;

    if (location) {
      const { block, parentArray, index } = location;
      const isEmpty = (block.content || '').trim() === '';

      if (isEmpty && (block.type === 'block' || block.type === type)) {
        const converted =
          type === 'toggle'
            ? {
                id: block.id,
                type: 'toggle',
                content: '',
                isOpen: false,
                children: block.children || [],
              }
            : {
                id: block.id,
                type: 'check',
                content: '',
                checked: false,
              };
        parentArray[index] = converted;
        setBlocks(updatedBlocks);
        requestFocus(converted.id);
        return;
      }

      const newBlock = createEmptyBlock(type);
      parentArray.splice(index + 1, 0, newBlock);
      setBlocks(updatedBlocks);
      requestFocus(newBlock.id);
      return;
    }

    // Title focus or no active block: predictable position = start of document
    const newBlock = createEmptyBlock(type);
    updatedBlocks.unshift(newBlock);
    setBlocks(updatedBlocks);
    requestFocus(newBlock.id);
  };

  const deleteBlock = (pathOrId) => {
    isDeletingRef.current = true;
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    let location = null;

    if (typeof pathOrId === 'string') {
      location = findBlockLocationById(updatedBlocks, pathOrId);
    } else {
      const pathArray = Array.isArray(pathOrId) ? pathOrId : [pathOrId];
      const parentArray = getParentArray(updatedBlocks, pathArray);
      if (parentArray) {
        const index = pathArray[pathArray.length - 1];
        location = {
          block: parentArray[index],
          path: pathArray,
          parentArray,
          index,
        };
      }
    }

    if (!location) {
      isDeletingRef.current = false;
      return;
    }

    const deletedId = location.block?.id;
    location.parentArray.splice(location.index, 1);
    setBlocks(updatedBlocks);

    if (focusedBlockIdRef.current === deletedId) {
      setFocusedBlockId(null);
    }
    if (lastEditContextRef.current.blockId === deletedId) {
      lastEditContextRef.current = {
        blockId: null,
        source: null,
        selection: { start: 0, end: 0 },
      };
    }
    setIsEmptyState(false);

    // Allow pending blur from the deleted input to be ignored
    Promise.resolve().then(() => {
      isDeletingRef.current = false;
    });
  };

  const enterLockRef = useRef(false);

  const handleEnterPress = (blockId) => {
    // Guard against web firing both keyPress Enter and onChangeText "\n"
    if (enterLockRef.current) return;
    enterLockRef.current = true;
    Promise.resolve().then(() => {
      enterLockRef.current = false;
    });

    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const location = findBlockLocationById(updatedBlocks, blockId);
    if (!location) return;

    const { parentArray, index } = location;
    const newBlock = createEmptyBlock('block');
    parentArray.splice(index + 1, 0, newBlock);
    setBlocks(updatedBlocks);
    setIsEmptyState(false);
    requestFocus(newBlock.id);
  };

  const replaceBlockPreservingId = (updatedBlocks, pathArray, nextBlock) => {
    const parentArray = getParentArray(updatedBlocks, pathArray);
    if (!parentArray) return false;
    const index = pathArray[pathArray.length - 1];
    const current = parentArray[index];
    parentArray[index] = {
      ...nextBlock,
      id: current?.id || nextBlock.id || createBlockId(),
    };
    return true;
  };

  const handleTextChange = (text, blockId) => {
    const location = findBlockLocationById(blocksRef.current, blockId);
    if (!location) return;

    const { block, path } = location;
    const previousValue = prevContentByIdRef.current[blockId] ?? block.content ?? '';

    // Enter → new block (strip trailing newline)
    if (text.endsWith('\n') && previousValue !== text) {
      const textWithoutNewline = text.replace(/\n$/, '');
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      const current = findBlockLocationById(updatedBlocks, blockId);
      if (current) {
        current.block.content = textWithoutNewline;
        setBlocks(updatedBlocks);
      }
      prevContentByIdRef.current[blockId] = textWithoutNewline;
      setIsEmptyState(false);
      handleEnterPress(blockId);
      return;
    }

    const isFocused = focusedBlockIdRef.current === blockId;

    if (shouldEnterEmptyState(previousValue, text)) {
      setIsEmptyState(true);
    } else if (shouldExitEmptyState(text)) {
      setIsEmptyState(false);
    }

    // Second backspace while already empty (some platforms re-fire onChangeText)
    if (
      isEmptyState &&
      previousValue.trim() === '' &&
      text.trim() === '' &&
      isFocused
    ) {
      deleteBlock(blockId);
      return;
    }

    prevContentByIdRef.current[blockId] = text;
    updateLastEditContext(blockId, 'block');

    const isCurrentlyBlock = block.type === 'block';

    if (text.startsWith('> ') && isCurrentlyBlock) {
      const contentWithoutPrefix = text.substring(2);
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'toggle',
        content: contentWithoutPrefix,
        isOpen: false,
        children: block.children || [],
      });
      prevContentByIdRef.current[blockId] = contentWithoutPrefix;
      setIsEmptyState(false);
      setBlocks(updatedBlocks);
      return;
    }

    const checkMatch = text.match(/^-\s*\[([\sx])\]\s*(.*)$/);
    if (checkMatch && isCurrentlyBlock) {
      const checked = checkMatch[1].toLowerCase() === 'x';
      const checkContent = checkMatch[2] || '';
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'check',
        content: checkContent,
        checked,
      });
      prevContentByIdRef.current[blockId] = checkContent;
      setIsEmptyState(false);
      setBlocks(updatedBlocks);
      return;
    }

    const headerMatch = text.match(/^(#{1,3})\s+(.*)$/);
    if (headerMatch && isCurrentlyBlock) {
      const headerLevel = headerMatch[1].length;
      const headerContent = headerMatch[2] || '';
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'header',
        content: headerContent,
        level: headerLevel,
      });
      prevContentByIdRef.current[blockId] = headerContent;
      setIsEmptyState(false);
      setBlocks(updatedBlocks);
      return;
    }

    const bulletMatch = text.match(/^-\s+(.*)$/);
    if (bulletMatch && isCurrentlyBlock && !checkMatch) {
      const bulletContent = bulletMatch[1] || '';
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'bullet',
        content: bulletContent,
      });
      prevContentByIdRef.current[blockId] = bulletContent;
      setIsEmptyState(false);
      setBlocks(updatedBlocks);
      return;
    }

    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const current = findBlockLocationById(updatedBlocks, blockId);
    if (current) {
      current.block.content = text;
      setBlocks(updatedBlocks);
    }
  };

  const handleToggle = (pathOrId) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    let block = null;
    if (typeof pathOrId === 'string') {
      block = findBlockLocationById(updatedBlocks, pathOrId)?.block;
    } else {
      const pathArray = Array.isArray(pathOrId) ? pathOrId : [pathOrId];
      block = findBlockByPath(updatedBlocks, pathArray);
    }
    if (block && block.type === 'toggle') {
      block.isOpen = !block.isOpen;
      setBlocks(updatedBlocks);
    }
  };

  const handleBackspaceOnEmpty = (blockId) => {
    const isFocused = focusedBlockIdRef.current === blockId;
    const location = findBlockLocationById(blocksRef.current, blockId);
    const content = location?.block?.content ?? '';
    if (shouldDeleteOnBackspace(isEmptyState, content, isFocused)) {
      deleteBlock(blockId);
      return true;
    }
    return false;
  };

  const addChildBlock = (parentPath) => {
    addBlock(parentPath);
  };

  const addChildToggle = (parentPath) => {
    addToggleBlock(parentPath);
  };

  const handleCheckToggle = (pathOrId) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    let checkBlock = null;
    if (typeof pathOrId === 'string') {
      checkBlock = findBlockLocationById(updatedBlocks, pathOrId)?.block;
    } else {
      const pathArray = Array.isArray(pathOrId) ? pathOrId : [pathOrId];
      checkBlock = findBlockByPath(updatedBlocks, pathArray);
    }
    if (checkBlock && checkBlock.type === 'check') {
      checkBlock.checked = !checkBlock.checked;
      setBlocks(updatedBlocks);
    }
  };

  const handleInsertTab = () => {
    const context = lastEditContextRef.current;
    const blockId =
      focusedBlockIdRef.current ||
      (context.source === 'block' ? context.blockId : null);
    if (!blockId) return;

    const location = findBlockLocationById(blocksRef.current, blockId);
    if (!location) return;

    const content = location.block.content || '';
    const selection =
      selectionByBlockIdRef.current[blockId] ||
      context.selection ||
      { start: content.length, end: content.length };
    const start = selection.start ?? content.length;
    const end = selection.end ?? start;
    const newValue = content.slice(0, start) + '    ' + content.slice(end);
    const newCursor = start + 4;

    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const current = findBlockLocationById(updatedBlocks, blockId);
    if (!current) return;
    current.block.content = newValue;
    setBlocks(updatedBlocks);
    prevContentByIdRef.current[blockId] = newValue;
    selectionByBlockIdRef.current[blockId] = { start: newCursor, end: newCursor };
    updateLastEditContext(blockId, 'block', { start: newCursor, end: newCursor });
    requestFocus(blockId);
  };

  // Compatibility shims for older call sites during transition
  const handleEdit = (path) => {
    const pathArray = Array.isArray(path) ? path : [path];
    const block = findBlockByPath(blocksRef.current, pathArray);
    if (block?.id) {
      requestFocus(block.id);
    }
  };

  const handleSave = () => {
    // No-op mount switch; content already live. Flush if dirty.
    const currentKey = blocksContentKey(blocksRef.current);
    if (currentKey !== savedBlocksKey) {
      isSavingBlocksRef.current = true;
      setSavedBlocksKey(currentKey);
      saveBlocks(blocksRef.current).catch(() => {
        isSavingBlocksRef.current = false;
      });
    }
  };

  return {
    task,
    loading,
    blocks,
    focusedBlockId,
    pendingFocusId,
    clearPendingFocus,
    saveStatus,
    isEmptyState,

    // Legacy aliases so existing screens keep working during transition
    editingIndex: focusedBlockId,
    editValue: '',

    setBlocks,
    setEditValue: () => {},
    handleEdit,
    handleSave,
    handleBlockFocus,
    handleBlockBlur,
    handleSelectionChange,
    handleTitleFocus,
    updateAllBlocks,
    addBlock,
    addToggleBlock,
    addCheckBlock,
    insertBlockFromToolbar,
    deleteBlock,
    handleEnterPress,
    handleTextChange,
    handleToggle,
    addChildBlock,
    addChildToggle,
    handleBackspaceOnEmpty,
    handleCheckToggle,
    handleInsertTab,
    requestFocus,
    findBlockByPath,
    getParentArray,
  };
}
