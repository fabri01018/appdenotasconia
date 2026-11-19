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
import { createTask, getTaskByProjectAndTaskName, updateTask } from '@/repositories/tasks';
import { useEffect, useRef, useState } from 'react';

/**
 * Custom hook for managing blocks from a task's description (demo/dev screen)
 */
export function useBlocks(projectName, taskName) {
  const { isInitialized } = useDatabase();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [blocks, setBlocks] = useState([]);
  const [savedBlocksKey, setSavedBlocksKey] = useState('');
  const [focusedBlockId, setFocusedBlockId] = useState(null);
  const [pendingFocusId, setPendingFocusId] = useState(null);
  const [isEmptyState, setIsEmptyState] = useState(false);

  const prevContentByIdRef = useRef({});
  const isDeletingRef = useRef(false);
  const isSavingBlocksRef = useRef(false);
  const lastEditContextRef = useRef({
    blockId: null,
    source: null,
    selection: { start: 0, end: 0 },
  });
  const selectionByBlockIdRef = useRef({});
  const blocksRef = useRef(blocks);
  const focusedBlockIdRef = useRef(focusedBlockId);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  useEffect(() => {
    focusedBlockIdRef.current = focusedBlockId;
  }, [focusedBlockId]);

  const resetToggleStates = (list) =>
    list.map((block) =>
      block.type === 'toggle'
        ? { ...block, isOpen: false, children: resetToggleStates(block.children || []) }
        : block
    );

  const findBlockByPath = (list, path) => {
    if (!path || path.length === 0) return null;
    let current = list;
    for (let i = 0; i < path.length; i++) {
      const index = path[i];
      if (!current || !Array.isArray(current) || index >= current.length) return null;
      if (i === path.length - 1) return current[index];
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
      if (!current || !Array.isArray(current) || index >= current.length) return null;
      const block = current[index];
      if (block.type === 'toggle') {
        current = block.children || (block.children = []);
      } else {
        return null;
      }
    }
    return current;
  };

  const deepCopyBlocks = (list) =>
    list.map((block) =>
      block.type === 'toggle'
        ? { ...block, children: deepCopyBlocks(block.children || []) }
        : { ...block }
    );

  const updateLastEditContext = (blockId, source = 'block', selection) => {
    lastEditContextRef.current = {
      blockId,
      source,
      selection:
        selection ||
        selectionByBlockIdRef.current[blockId] ||
        lastEditContextRef.current.selection ||
        { start: 0, end: 0 },
    };
  };

  const requestFocus = (blockId) => {
    if (!blockId) return;
    setPendingFocusId(blockId);
    setFocusedBlockId(blockId);
    updateLastEditContext(blockId, 'block');
  };

  const clearPendingFocus = () => setPendingFocusId(null);

  useEffect(() => {
    const loadOrCreateTask = async () => {
      if (!isInitialized) return;

      try {
        setLoading(true);
        let taskData = await getTaskByProjectAndTaskName(projectName, taskName);

        if (!taskData) {
          const { getDb } = await import('@/lib/database');
          const db = getDb();
          let project = await db.getFirstAsync(
            'SELECT * FROM projects WHERE name = ? AND deleted_at IS NULL',
            [projectName]
          );
          if (!project) {
            const { createProject } = await import('@/repositories/projects');
            project = await createProject(projectName);
          }
          await createTask(project.id, taskName, '', null);
          taskData = await getTaskByProjectAndTaskName(projectName, taskName);
        }

        setTask(taskData);
        const parsedBlocks = descriptionToBlocks(taskData.description || '');
        const normalized = ensureBlockIds(resetToggleStates(parsedBlocks));
        setBlocks(normalized);
        setSavedBlocksKey(blocksContentKey(normalized));
      } catch (error) {
        console.error('Error loading/creating task:', error);
        setBlocks([]);
        setSavedBlocksKey('');
      } finally {
        setLoading(false);
      }
    };

    if (projectName && taskName && isInitialized) {
      loadOrCreateTask();
    }
  }, [projectName, taskName, isInitialized]);

  useEffect(() => {
    if (!task || !isInitialized) return;
    if (isSavingBlocksRef.current || isDeletingRef.current) return;
    if (focusedBlockIdRef.current) return;

    const currentDescription = blocksToDescription(blocksRef.current);
    const taskDescription = task.description || '';
    if (currentDescription === taskDescription) return;

    const normalized = ensureBlockIds(
      resetToggleStates(descriptionToBlocks(taskDescription))
    );
    setBlocks(normalized);
    setSavedBlocksKey(blocksContentKey(normalized));
  }, [task?.description, isInitialized, focusedBlockId]);

  const saveBlocks = async (blocksToSave) => {
    if (!task) return;
    const description = blocksToDescription(blocksToSave);
    isSavingBlocksRef.current = true;
    try {
      await updateTask(task.id, {
        project_id: task.project_id,
        section_id: task.section_id,
        title: task.title,
        description,
      });
      const updatedTask = await getTaskByProjectAndTaskName(projectName, taskName);
      if (updatedTask) setTask(updatedTask);
      setSavedBlocksKey(blocksContentKey(blocksToSave));
    } finally {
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
    if (focusedBlockIdRef.current === blockId) {
      setFocusedBlockId(null);
    }
    setIsEmptyState(false);
    const currentKey = blocksContentKey(blocksRef.current);
    if (currentKey !== savedBlocksKey) {
      isSavingBlocksRef.current = true;
      setSavedBlocksKey(currentKey);
      saveBlocks(blocksRef.current).catch(() => {
        isSavingBlocksRef.current = false;
      });
    }
  };

  const handleSelectionChange = (blockId, selection) => {
    if (!blockId || !selection) return;
    selectionByBlockIdRef.current[blockId] = selection;
    if (lastEditContextRef.current.blockId === blockId) {
      lastEditContextRef.current = { ...lastEditContextRef.current, selection };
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

  const insertBlockFromToolbar = (type) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const context = lastEditContextRef.current;
    const anchorId =
      context.source === 'block' && context.blockId ? context.blockId : null;
    const location = anchorId ? findBlockLocationById(updatedBlocks, anchorId) : null;

    if (location) {
      const { block, parentArray, index } = location;
      if ((block.content || '').trim() === '' && (block.type === 'block' || block.type === type)) {
        const converted =
          type === 'toggle'
            ? { id: block.id, type: 'toggle', content: '', isOpen: false, children: block.children || [] }
            : { id: block.id, type: 'check', content: '', checked: false };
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
        location = { block: parentArray[index], parentArray, index };
      }
    }
    if (!location) {
      isDeletingRef.current = false;
      return;
    }
    const deletedId = location.block?.id;
    location.parentArray.splice(location.index, 1);
    setBlocks(updatedBlocks);
    if (focusedBlockIdRef.current === deletedId) setFocusedBlockId(null);
    setIsEmptyState(false);
    Promise.resolve().then(() => {
      isDeletingRef.current = false;
    });
  };

  const enterLockRef = useRef(false);

  const handleEnterPress = (blockId) => {
    if (enterLockRef.current) return;
    enterLockRef.current = true;
    Promise.resolve().then(() => {
      enterLockRef.current = false;
    });

    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const location = findBlockLocationById(updatedBlocks, blockId);
    if (!location) return;
    const newBlock = createEmptyBlock('block');
    location.parentArray.splice(location.index + 1, 0, newBlock);
    setBlocks(updatedBlocks);
    setIsEmptyState(false);
    requestFocus(newBlock.id);
  };

  const replaceBlockPreservingId = (updatedBlocks, path, nextBlock) => {
    const parentArray = getParentArray(updatedBlocks, path);
    if (!parentArray) return;
    const index = path[path.length - 1];
    const current = parentArray[index];
    parentArray[index] = { ...nextBlock, id: current?.id || createBlockId() };
  };

  const handleTextChange = (text, blockId) => {
    const location = findBlockLocationById(blocksRef.current, blockId);
    if (!location) return;
    const { block, path } = location;
    const previousValue = prevContentByIdRef.current[blockId] ?? block.content ?? '';

    if (text.endsWith('\n') && previousValue !== text) {
      const textWithoutNewline = text.replace(/\n$/, '');
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      const current = findBlockLocationById(updatedBlocks, blockId);
      if (current) current.block.content = textWithoutNewline;
      setBlocks(updatedBlocks);
      prevContentByIdRef.current[blockId] = textWithoutNewline;
      setIsEmptyState(false);
      handleEnterPress(blockId);
      return;
    }

    const isFocused = focusedBlockIdRef.current === blockId;
    if (shouldEnterEmptyState(previousValue, text)) setIsEmptyState(true);
    else if (shouldExitEmptyState(text)) setIsEmptyState(false);

    if (isEmptyState && previousValue.trim() === '' && text.trim() === '' && isFocused) {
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
      setBlocks(updatedBlocks);
      return;
    }

    const checkMatch = text.match(/^-\s*\[([\sx])\]\s*(.*)$/);
    if (checkMatch && isCurrentlyBlock) {
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'check',
        content: checkMatch[2] || '',
        checked: checkMatch[1].toLowerCase() === 'x',
      });
      prevContentByIdRef.current[blockId] = checkMatch[2] || '';
      setBlocks(updatedBlocks);
      return;
    }

    const headerMatch = text.match(/^(#{1,3})\s+(.*)$/);
    if (headerMatch && isCurrentlyBlock) {
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'header',
        content: headerMatch[2] || '',
        level: headerMatch[1].length,
      });
      prevContentByIdRef.current[blockId] = headerMatch[2] || '';
      setBlocks(updatedBlocks);
      return;
    }

    const bulletMatch = text.match(/^-\s+(.*)$/);
    if (bulletMatch && isCurrentlyBlock && !checkMatch) {
      const updatedBlocks = deepCopyBlocks(blocksRef.current);
      replaceBlockPreservingId(updatedBlocks, path, {
        type: 'bullet',
        content: bulletMatch[1] || '',
      });
      prevContentByIdRef.current[blockId] = bulletMatch[1] || '';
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
    const block =
      typeof pathOrId === 'string'
        ? findBlockLocationById(updatedBlocks, pathOrId)?.block
        : findBlockByPath(updatedBlocks, Array.isArray(pathOrId) ? pathOrId : [pathOrId]);
    if (block?.type === 'toggle') {
      block.isOpen = !block.isOpen;
      setBlocks(updatedBlocks);
    }
  };

  const handleBackspaceOnEmpty = (blockId) => {
    const location = findBlockLocationById(blocksRef.current, blockId);
    const content = location?.block?.content ?? '';
    if (shouldDeleteOnBackspace(isEmptyState, content, focusedBlockIdRef.current === blockId)) {
      deleteBlock(blockId);
      return true;
    }
    return false;
  };

  const handleCheckToggle = (pathOrId) => {
    const updatedBlocks = deepCopyBlocks(blocksRef.current);
    const checkBlock =
      typeof pathOrId === 'string'
        ? findBlockLocationById(updatedBlocks, pathOrId)?.block
        : findBlockByPath(updatedBlocks, Array.isArray(pathOrId) ? pathOrId : [pathOrId]);
    if (checkBlock?.type === 'check') {
      checkBlock.checked = !checkBlock.checked;
      setBlocks(updatedBlocks);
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
    editingIndex: focusedBlockId,
    editValue: '',
    setBlocks,
    handleEdit: (path) => {
      const block = findBlockByPath(blocksRef.current, Array.isArray(path) ? path : [path]);
      if (block?.id) requestFocus(block.id);
    },
    handleSave: () => {},
    handleBlockFocus,
    handleBlockBlur,
    handleSelectionChange,
    addBlock,
    addToggleBlock,
    insertBlockFromToolbar,
    deleteBlock,
    handleEnterPress,
    handleTextChange,
    handleToggle,
    addChildBlock: (parentPath) => addBlock(parentPath),
    addChildToggle: (parentPath) => addToggleBlock(parentPath),
    handleBackspaceOnEmpty,
    handleCheckToggle,
    requestFocus,
    findBlockByPath,
    getParentArray,
  };
}
