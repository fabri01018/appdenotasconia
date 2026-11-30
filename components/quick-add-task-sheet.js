import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useProjects } from '@/hooks/use-projects';
import { useSectionsByProject } from '@/hooks/use-sections';
import { useSetting } from '@/hooks/use-settings';
import { useTags } from '@/hooks/use-tags';
import { useCreateTask } from '@/hooks/use-tasks';
import { useDeepgramFlux } from '@/hooks/useDeepgramFlux';
import { addTagToTask } from '@/repositories/tasks';

/* -------------------------------------------------------------------------- */
/* Constants                                                                   */
/* -------------------------------------------------------------------------- */

const ACCENT = '#FF6B35';
const SHEET_MIN_HEIGHT = 190;
const MIN_PANEL_HEIGHT = 300;
const DEFAULT_KEYBOARD_HEIGHT = 300;

const EMPTY_DRAFT = null;

function getColors(isDark) {
  return isDark
    ? {
        sheet: '#1F1F1F',
        text: '#F2F2F2',
        subtext: '#8E8E93',
        placeholder: '#5A5A5E',
        icon: '#7C7C80',
        divider: 'rgba(255,255,255,0.08)',
        chip: 'rgba(255,255,255,0.08)',
        chipActive: 'rgba(255,107,53,0.2)',
        backdrop: 'rgba(0,0,0,0.5)',
      }
    : {
        sheet: '#FFFFFF',
        text: '#1A1A1A',
        subtext: '#8A8A8E',
        placeholder: '#D0D0D0',
        icon: '#B4B4B4',
        divider: 'rgba(0,0,0,0.06)',
        chip: '#F4F4F5',
        chipActive: 'rgba(255,107,53,0.12)',
        backdrop: 'rgba(0,0,0,0.32)',
      };
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Panels (shown in place of the keyboard)                                     */
/* -------------------------------------------------------------------------- */

function PanelShell({ title, onDone, colors, height, children }) {
  return (
    <View style={[styles.panel, { height, borderTopColor: colors.divider }]}>
      <View style={styles.panelHeader}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>{title}</Text>
        <TouchableOpacity onPress={onDone} hitSlop={10} activeOpacity={0.6}>
          <Text style={[styles.panelDone, { color: ACCENT }]}>Done</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.panelScroll}
        contentContainerStyle={styles.panelScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        {children}
      </ScrollView>
    </View>
  );
}

function Chip({ label, icon, active, onPress, colors, accentColor }) {
  const activeColor = accentColor || ACCENT;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.chip, { backgroundColor: active ? colors.chipActive : colors.chip }]}
    >
      {icon ? (
        <Ionicons name={icon} size={15} color={active ? activeColor : colors.subtext} style={styles.chipIcon} />
      ) : null}
      <Text style={[styles.chipText, { color: active ? activeColor : colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function OptionRow({ label, selected, onPress, colors, left }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.6} style={styles.optionRow}>
      {left}
      <Text style={[styles.optionLabel, { color: colors.text }]} numberOfLines={1}>
        {label}
      </Text>
      {selected ? <Ionicons name="checkmark" size={20} color={ACCENT} /> : null}
    </TouchableOpacity>
  );
}

function TagsPanel({ colors, tags, selectedIds, onToggle, onDone, height }) {
  return (
    <PanelShell title="Tags" onDone={onDone} colors={colors} height={height}>
      {tags.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.subtext }]}>
          No tags yet. You can create tags from the Tags screen.
        </Text>
      ) : (
        <View style={styles.chipRow}>
          {tags.map((tag) => (
            <Chip
              key={tag.id}
              label={`# ${tag.name}`}
              colors={colors}
              accentColor={tag.color || ACCENT}
              active={selectedIds.includes(tag.id)}
              onPress={() => onToggle(tag.id)}
            />
          ))}
        </View>
      )}
    </PanelShell>
  );
}

function ProjectPanel({ colors, projects, selectedId, onSelect, onDone, height }) {
  return (
    <PanelShell title="List" onDone={onDone} colors={colors} height={height}>
      {projects.map((project) => (
        <OptionRow
          key={project.id}
          label={project.name}
          colors={colors}
          selected={project.id === selectedId}
          onPress={() => onSelect(project.id)}
          left={
            <Ionicons
              name={project.name === 'Inbox' ? 'file-tray-outline' : 'folder-outline'}
              size={20}
              color={colors.subtext}
              style={styles.optionIcon}
            />
          }
        />
      ))}
    </PanelShell>
  );
}

function MorePanel({
  colors,
  sections,
  selectedSectionId,
  onSelectSection,
  onDone,
  height,
}) {
  return (
    <PanelShell title="More" onDone={onDone} colors={colors} height={height}>
      {sections.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.subtext }]}>
          This list has no sections.
        </Text>
      ) : (
        <>
          <Text style={[styles.sectionCaption, { color: colors.subtext }]}>Section</Text>
          <OptionRow
            label="No section"
            colors={colors}
            selected={!selectedSectionId}
            onPress={() => onSelectSection(null)}
          />
          {sections.map((section) => (
            <OptionRow
              key={section.id}
              label={section.name}
              colors={colors}
              selected={selectedSectionId === section.id}
              onPress={() => onSelectSection(section.id)}
            />
          ))}
        </>
      )}
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Sheet                                                                       */
/* -------------------------------------------------------------------------- */

function SheetContent({ projectId, draft, onDraftChange, onClose }) {
  const isDark = useColorScheme() === 'dark';
  const colors = getColors(isDark);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const queryClient = useQueryClient();

  /* ----- data ----- */
  const { data: projects = [] } = useProjects();
  const { data: allTags = [] } = useTags();
  const { value: defaultProjectSetting } = useSetting('default_project_id');
  const { value: defaultSectionSetting } = useSetting('default_section_id');
  const { value: defaultTagSetting } = useSetting('default_tag_id');
  const createTaskMutation = useCreateTask();

  /* ----- draft state (undefined = "use the automatic default") ----- */
  const [title, setTitle] = useState(draft?.title ?? '');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [explicitTagIds, setExplicitTagIds] = useState(draft?.explicitTagIds);
  const [explicitProjectId, setExplicitProjectId] = useState(draft?.explicitProjectId);
  const [explicitSectionId, setExplicitSectionId] = useState(draft?.explicitSectionId);

  /* ----- ui state ----- */
  const [activePanel, setActivePanel] = useState(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [panelHeight, setPanelHeight] = useState(DEFAULT_KEYBOARD_HEIGHT);
  const [saving, setSaving] = useState(false);

  const inputRef = useRef(null);
  const descriptionRef = useRef(null);
  const closingRef = useRef(false);
  const stateRef = useRef({});

  /* ----- effective values ----- */
  const inboxProject = useMemo(() => projects.find((p) => p.name === 'Inbox'), [projects]);
  const defaultProjectId = useMemo(() => {
    if (projectId) return Number(projectId);
    const fromSetting = parseInt(defaultProjectSetting, 10);
    if (!Number.isNaN(fromSetting) && projects.some((p) => p.id === fromSetting)) return fromSetting;
    return inboxProject?.id ?? projects[0]?.id ?? null;
  }, [projectId, defaultProjectSetting, projects, inboxProject]);

  const effectiveProjectId = explicitProjectId ?? defaultProjectId;
  const effectiveProject = projects.find((p) => p.id === effectiveProjectId);
  const { data: sections = [] } = useSectionsByProject(effectiveProjectId);

  const effectiveSectionId = useMemo(() => {
    let candidate = null;
    if (explicitSectionId !== undefined) {
      candidate = explicitSectionId;
    } else if (effectiveProject?.default_section_id) {
      candidate = effectiveProject.default_section_id;
    } else if (
      defaultSectionSetting &&
      defaultProjectSetting &&
      String(effectiveProjectId) === String(defaultProjectSetting)
    ) {
      const parsed = parseInt(defaultSectionSetting, 10);
      candidate = Number.isNaN(parsed) ? null : parsed;
    }
    return candidate && sections.some((s) => s.id === candidate) ? candidate : null;
  }, [explicitSectionId, effectiveProject, defaultSectionSetting, defaultProjectSetting, effectiveProjectId, sections]);

  const effectiveTagIds = useMemo(() => {
    if (explicitTagIds !== undefined) return explicitTagIds;
    const parsed = parseInt(defaultTagSetting, 10);
    return !Number.isNaN(parsed) && allTags.some((t) => t.id === parsed) ? [parsed] : [];
  }, [explicitTagIds, defaultTagSetting, allTags]);

  /* ----- voice input ----- */
  const {
    isRecording,
    isConnecting,
    finalTranscript,
    fullTranscript,
    error: voiceError,
    startRecording,
    stopRecording,
    clearTranscript,
  } = useDeepgramFlux();
  const voiceBaseRef = useRef('');
  const voiceActiveRef = useRef(false);

  useEffect(() => {
    if (!voiceActiveRef.current) return;
    const join = (t) => [voiceBaseRef.current, t].filter(Boolean).join(' ');
    if (isRecording) {
      if (fullTranscript) setTitle(join(fullTranscript));
    } else if (finalTranscript && finalTranscript.trim()) {
      setTitle(join(finalTranscript.trim()));
      voiceActiveRef.current = false;
      clearTranscript();
    }
  }, [isRecording, fullTranscript, finalTranscript, clearTranscript]);

  const handleMicPress = async () => {
    if (isConnecting) return;
    if (isRecording) {
      await stopRecording();
      return;
    }
    voiceBaseRef.current = title.trim();
    voiceActiveRef.current = true;
    setActivePanel(null);
    await startRecording();
  };

  /* ----- animation ----- */
  const translateY = useRef(new Animated.Value(windowHeight)).current;
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, 420],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  stateRef.current = {
    title,
    description,
    explicitTagIds,
    explicitProjectId,
    explicitSectionId,
  };

  const dismiss = useCallback(
    (saved = false) => {
      if (closingRef.current) return;
      closingRef.current = true;
      Keyboard.dismiss();
      const snapshot = stateRef.current;
      // Nothing typed (or already saved) -> discard the draft entirely.
      onDraftChange(saved || !snapshot.title.trim() ? EMPTY_DRAFT : snapshot);
      Animated.timing(translateY, {
        toValue: windowHeight,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => onClose());
    },
    [onClose, onDraftChange, translateY, windowHeight]
  );
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: 0,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(focusTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const springBack = useCallback(() => {
    Animated.spring(translateY, {
      toValue: 0,
      bounciness: 0,
      speed: 20,
      useNativeDriver: true,
    }).start();
  }, [translateY]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderGrant: () => translateY.stopAnimation(),
      onPanResponderMove: (_, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.9) dismissRef.current();
        else springBack();
      },
      onPanResponderTerminate: springBack,
    })
  ).current;

  /* ----- keyboard ----- */
  useEffect(() => {
    const isIOS = Platform.OS === 'ios';
    const showSub = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setKeyboardVisible(true);
      const h = e?.endCoordinates?.height;
      if (h && h > 120) setPanelHeight(Math.max(h, MIN_PANEL_HEIGHT));
    });
    const hideSub = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  /* ----- panels ----- */
  const openPanel = (name) => {
    if (activePanel === name) {
      closePanel();
      return;
    }
    Keyboard.dismiss();
    setActivePanel(name);
  };

  const closePanel = useCallback(() => {
    setActivePanel(null);
    setTimeout(() => inputRef.current?.focus(), 30);
  }, []);

  /* ----- save ----- */
  const canSave = title.trim().length > 0 && !saving;

  const handleSave = async () => {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    if (!effectiveProjectId) {
      Alert.alert('No list available', 'Create a list first, then add tasks to it.');
      return;
    }
    if (isRecording) await stopRecording();

    setSaving(true);
    try {
      const newTask = await createTaskMutation.mutateAsync({
        projectId: effectiveProjectId,
        sectionId: effectiveSectionId,
        title: trimmed,
        description: description.trim() || null,
        parentId: null,
      });

      if (effectiveTagIds.length > 0 && newTask?.id) {
        for (const tagId of effectiveTagIds) {
          try {
            await addTagToTask(newTask.id, tagId);
          } catch (error) {
            console.error('Error adding tag to task:', error);
          }
        }
        queryClient.invalidateQueries({ queryKey: ['tasks'] });
      }

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      dismiss(true);
    } catch (error) {
      console.error('Error creating task:', error);
      Alert.alert('Error', 'Failed to create task');
      setSaving(false);
    }
  };

  /* ----- toolbar ----- */
  const hasTags = effectiveTagIds.length > 0;
  const projectChanged = explicitProjectId !== undefined && explicitProjectId !== defaultProjectId;

  const iconColor = (active, activeColor = ACCENT) => (active ? activeColor : colors.icon);

  const toolbarButton = (name, panel, icon, active, activeColor, extra) => (
    <TouchableOpacity
      key={name}
      style={styles.toolbarButton}
      onPress={() => openPanel(panel)}
      activeOpacity={0.6}
      accessibilityLabel={name}
      hitSlop={{ top: 6, bottom: 6 }}
    >
      <Ionicons name={icon} size={24} color={iconColor(active || activePanel === panel, activeColor)} />
      {extra}
    </TouchableOpacity>
  );

  const bottomPadding = keyboardVisible ? 6 : Math.max(insets.bottom, 12);
  const panelAreaHeight = Math.min(panelHeight, windowHeight * 0.6);

  const renderPanel = () => {
    switch (activePanel) {
      case 'tags':
        return (
          <TagsPanel
            colors={colors}
            tags={allTags}
            selectedIds={effectiveTagIds}
            height={panelAreaHeight}
            onDone={closePanel}
            onToggle={(id) =>
              setExplicitTagIds(
                effectiveTagIds.includes(id) ? effectiveTagIds.filter((t) => t !== id) : [...effectiveTagIds, id]
              )
            }
          />
        );
      case 'project':
        return (
          <ProjectPanel
            colors={colors}
            projects={projects}
            selectedId={effectiveProjectId}
            height={panelAreaHeight}
            onDone={closePanel}
            onSelect={(id) => {
              setExplicitProjectId(id);
              setExplicitSectionId(undefined);
              closePanel();
            }}
          />
        );
      case 'more':
        return (
          <MorePanel
            colors={colors}
            sections={sections}
            selectedSectionId={effectiveSectionId}
            height={panelAreaHeight}
            onDone={closePanel}
            onSelectSection={(id) => {
              setExplicitSectionId(id);
              closePanel();
            }}
          />
        );
      default:
        return null;
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => dismissRef.current()}
    >
      <View style={styles.root}>
        {/* Dimmed overlay: tap to dismiss */}
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop, opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => dismiss()} accessibilityLabel="Close" />
        </Animated.View>

        <KeyboardAvoidingView behavior="padding" style={styles.avoider} pointerEvents="box-none">
          <Animated.View
            {...panResponder.panHandlers}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.sheet,
                paddingBottom: activePanel ? Math.max(insets.bottom, 0) : bottomPadding,
                transform: [{ translateY }],
              },
            ]}
          >
            {/* Input */}
            <View style={styles.inputArea}>
              <TextInput
                ref={inputRef}
                value={title}
                onChangeText={setTitle}
                placeholder="What do you need to do?"
                placeholderTextColor={colors.placeholder}
                selectionColor={ACCENT}
                style={[styles.titleInput, { color: colors.text }]}
                multiline
                autoFocus
                autoCorrect
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={handleSave}
                onFocus={() => setActivePanel(null)}
                underlineColorAndroid="transparent"
                maxLength={500}
              />
              <TextInput
                ref={descriptionRef}
                value={description}
                onChangeText={setDescription}
                placeholder="Description"
                placeholderTextColor={colors.placeholder}
                selectionColor={ACCENT}
                style={[styles.descriptionInput, { color: colors.text }]}
                multiline
                onFocus={() => setActivePanel(null)}
                underlineColorAndroid="transparent"
              />
              {voiceError && !isRecording ? (
                <Text style={styles.voiceError} numberOfLines={2}>
                  {voiceError}
                </Text>
              ) : null}
            </View>

            {/* Quick action toolbar */}
            <View style={styles.toolbar}>
              <View style={styles.toolbarLeft}>
                {toolbarButton(
                  'Tags',
                  'tags',
                  'pricetag-outline',
                  hasTags,
                  ACCENT,
                  hasTags ? <Text style={[styles.toolbarLabel, { color: ACCENT }]}>{effectiveTagIds.length}</Text> : null
                )}
                {toolbarButton(
                  effectiveProject?.name ? `List: ${effectiveProject.name}` : 'List',
                  'project',
                  'file-tray-outline',
                  projectChanged,
                  ACCENT
                )}
                {toolbarButton('More', 'more', 'ellipsis-horizontal', !!effectiveSectionId, ACCENT)}
              </View>

              <View style={styles.toolbarRight}>
                <TouchableOpacity
                  style={styles.toolbarButton}
                  onPress={handleMicPress}
                  activeOpacity={0.6}
                  accessibilityLabel="Voice input"
                >
                  {isConnecting ? (
                    <ActivityIndicator size="small" color={colors.icon} />
                  ) : (
                    <Ionicons
                      name={isRecording ? 'mic' : 'mic-outline'}
                      size={24}
                      color={isRecording ? '#E5484D' : colors.icon}
                    />
                  )}
                </TouchableOpacity>
                {canSave || saving ? (
                  <TouchableOpacity
                    style={[styles.sendButton, { backgroundColor: ACCENT }]}
                    onPress={handleSave}
                    disabled={saving}
                    activeOpacity={0.8}
                    accessibilityLabel="Save task"
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Option panel (takes the place of the keyboard) */}
            {renderPanel()}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/**
 * TickTick-style quick-entry bottom sheet.
 *
 * Mounts its content only while open, so every open starts from a fresh,
 * auto-focused composer. Drafts that contain text survive an accidental
 * dismiss; empty drafts are discarded.
 */
export default function QuickAddTaskSheet({ visible, onClose, projectId }) {
  const [mounted, setMounted] = useState(visible);
  const draftRef = useRef(EMPTY_DRAFT);

  useEffect(() => {
    if (visible) setMounted(true);
    else setMounted(false);
  }, [visible]);

  const handleDraftChange = useCallback((next) => {
    draftRef.current = next;
  }, []);

  if (!mounted) return null;

  return (
    <SheetContent
      projectId={projectId}
      draft={draftRef.current}
      onDraftChange={handleDraftChange}
      onClose={onClose}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                      */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  avoider: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    minHeight: SHEET_MIN_HEIGHT,
    paddingTop: 24,
    justifyContent: 'space-between',
  },
  inputArea: {
    paddingHorizontal: 24,
    flexGrow: 1,
  },
  titleInput: {
    fontSize: 19,
    lineHeight: 26,
    minHeight: 52,
    maxHeight: 170,
    padding: 0,
    margin: 0,
    textAlignVertical: 'top',
  },
  descriptionInput: {
    fontSize: 15,
    lineHeight: 21,
    minHeight: 40,
    maxHeight: 110,
    marginTop: 8,
    padding: 0,
    textAlignVertical: 'top',
  },
  voiceError: {
    marginTop: 6,
    fontSize: 12,
    color: '#E5484D',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  toolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolbarButton: {
    minWidth: 42,
    height: 44,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginLeft: 5,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    marginRight: 4,
  },

  /* panels */
  panel: {
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 6,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  panelDone: {
    fontSize: 15,
    fontWeight: '600',
  },
  panelScroll: {
    flex: 1,
  },
  panelScrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipIcon: {
    marginRight: 5,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 4,
  },
  optionIcon: {
    marginRight: 14,
    width: 22,
    textAlign: 'center',
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
  },
  sectionCaption: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  emptyText: {
    fontSize: 14,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
});
