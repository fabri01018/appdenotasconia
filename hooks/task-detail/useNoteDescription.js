import { useDebouncedAutoSave } from '@/hooks/task-detail/useDebouncedAutoSave';
import { useDatabase } from '@/hooks/use-database';
import { getTaskById, updateTask } from '@/repositories/tasks';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Simplified replacement for useBlocksForTask.
 * Holds the plain-text task.description string, manages debounced auto-save (1500ms)
 * plus flush on blur / app background / mode switch / unmount, and prevents echoing
 * local editor edits back into the TipTap WebView via externalVersion.
 *
 * @param {string|number} taskId
 * @param {object|null} task
 * @param {Function} setTask
 * @param {{ getLatestTitle?: () => string }} [options]
 */
export function useNoteDescription(taskId, task, setTask, options = {}) {
  const { isInitialized } = useDatabase();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(true);
  const [description, setDescription] = useState('');
  const [savedDescription, setSavedDescription] = useState('');
  const [externalVersion, setExternalVersion] = useState(0);

  const descriptionRef = useRef('');
  const savedDescriptionRef = useRef('');
  const taskRef = useRef(task);
  const taskIdRef = useRef(taskId);
  const getLatestTitleRef = useRef(options.getLatestTitle);
  const isSavingRef = useRef(false);
  const isFocusedRef = useRef(false);
  const lastInitializedTaskIdRef = useRef(null);

  useEffect(() => {
    descriptionRef.current = description;
  }, [description]);

  useEffect(() => {
    savedDescriptionRef.current = savedDescription;
  }, [savedDescription]);

  useEffect(() => {
    taskRef.current = task;
  }, [task]);

  useEffect(() => {
    taskIdRef.current = taskId;
  }, [taskId]);

  useEffect(() => {
    getLatestTitleRef.current = options.getLatestTitle;
  }, [options.getLatestTitle]);

  const persistDescription = useCallback(
    async (nextDescription) => {
      const currentTask = taskRef.current;
      const currentTaskId = taskIdRef.current;
      if (!currentTask || !currentTaskId) return;

      const latestTitle =
        typeof getLatestTitleRef.current === 'function'
          ? getLatestTitleRef.current()
          : currentTask.title;

      isSavingRef.current = true;
      try {
        await updateTask(currentTask.id, {
          project_id: currentTask.project_id,
          section_id: currentTask.section_id,
          title: typeof latestTitle === 'string' ? latestTitle.trim() : currentTask.title,
          description: nextDescription,
        });

        const updatedTask = await getTaskById(parseInt(currentTaskId, 10));
        if (updatedTask && String(updatedTask.id) === String(taskIdRef.current)) {
          setTask(updatedTask);
        }

        queryClient.invalidateQueries({ queryKey: ['tasks'] });
        if (currentTask.project_id) {
          queryClient.invalidateQueries({ queryKey: ['tasks', currentTask.project_id] });
        }

        savedDescriptionRef.current = nextDescription;
        setSavedDescription(nextDescription);
      } finally {
        Promise.resolve().then(() => {
          isSavingRef.current = false;
        });
      }
    },
    [queryClient, setTask]
  );

  // Initialize when taskId changes or task finishes loading
  useEffect(() => {
    if (!isInitialized || !taskId) {
      setLoading(true);
      return;
    }

    if (lastInitializedTaskIdRef.current === String(taskId)) {
      return;
    }

    if (!task || String(task.id) !== String(taskId)) {
      setLoading(true);
      return;
    }

    const initialDesc = task.description || '';
    descriptionRef.current = initialDesc;
    savedDescriptionRef.current = initialDesc;
    setDescription(initialDesc);
    setSavedDescription(initialDesc);
    setExternalVersion((v) => v + 1);
    setLoading(false);
    lastInitializedTaskIdRef.current = String(taskId);
  }, [taskId, task, isInitialized]);

  // Sync external updates (AI view, Supabase sync, etc.) without echoing local edits
  useEffect(() => {
    if (!task || !taskId || !isInitialized) return;
    if (String(task.id) !== String(taskId)) return;
    if (lastInitializedTaskIdRef.current !== String(taskId)) return;
    if (isSavingRef.current) return;
    if (isFocusedRef.current) return;

    const incomingDesc = task.description || '';
    // Do not clobber unsaved local edits
    if (descriptionRef.current !== savedDescriptionRef.current) return;
    if (incomingDesc === descriptionRef.current) return;

    descriptionRef.current = incomingDesc;
    savedDescriptionRef.current = incomingDesc;
    setDescription(incomingDesc);
    setSavedDescription(incomingDesc);
    setExternalVersion((v) => v + 1);
  }, [task?.description, task?.id, taskId, isInitialized]);

  const saveStatus = useDebouncedAutoSave(
    description,
    savedDescription,
    persistDescription,
    1500
  );

  const flushSave = useCallback(() => {
    const latest = descriptionRef.current;
    if (latest === savedDescriptionRef.current) return;

    if (isSavingRef.current) {
      saveStatus.forceSave();
      return;
    }

    persistDescription(latest).catch((err) => {
      console.error('[useNoteDescription] Error flushing save:', err);
    });
  }, [persistDescription, saveStatus]);

  // Flush unsaved edits when app goes to background or becomes inactive
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if (descriptionRef.current !== savedDescriptionRef.current) {
          persistDescription(descriptionRef.current).catch((err) => {
            console.error('[useNoteDescription] Error flushing save on background:', err);
          });
        }
      }
    });
    return () => subscription.remove();
  }, [persistDescription]);

  // Local edits from RichNoteEditor — never bumps externalVersion
  const handleEditorChange = useCallback((nextDescription) => {
    const normalized = typeof nextDescription === 'string' ? nextDescription : '';
    descriptionRef.current = normalized;
    setDescription(normalized);
  }, []);

  // External / modal replacements (e.g. TaskTextEditMode "Done" or AI prompt)
  const replaceDescription = useCallback(
    async (nextDescription) => {
      const normalized = typeof nextDescription === 'string' ? nextDescription : '';
      descriptionRef.current = normalized;
      setDescription(normalized);
      setExternalVersion((v) => v + 1);

      try {
        await persistDescription(normalized);
      } catch (err) {
        console.error('[useNoteDescription] Error saving replaced description:', err);
      }
    },
    [persistDescription]
  );

  const handleEditorFocus = useCallback(() => {
    isFocusedRef.current = true;
  }, []);

  const handleEditorBlur = useCallback(() => {
    isFocusedRef.current = false;
    flushSave();
  }, [flushSave]);

  return {
    loading,
    description,
    externalVersion,
    saveStatus,
    handleEditorChange,
    replaceDescription,
    handleEditorFocus,
    handleEditorBlur,
    flushSave,
  };
}
