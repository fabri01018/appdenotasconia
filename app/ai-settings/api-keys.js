import AISettingsHeader from '@/components/ai-settings/AISettingsHeader';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  AI_PROVIDERS,
  DEFAULT_AI_PROVIDER_ID,
  getProviderById,
} from '@/constants/ai-providers';
import { AI_SETTING_KEYS } from '@/constants/ai-settings';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSetting } from '@/hooks/use-settings';
import { maskApiKey } from '@/lib/api-keys';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const TTS_MODEL = 'aura-2-thalia-en';

function ProviderTile({ provider, isActive, onSelect, isDark }) {
  const { value: savedKey } = useSetting(provider.apiKeySettingKey);
  const { value: savedBaseUrl } = useSetting(
    provider.baseUrlSettingKey || AI_SETTING_KEYS.CUSTOM_BASE_URL
  );

  const isConfigured = provider.baseUrlSettingKey
    ? Boolean(savedBaseUrl && savedBaseUrl.trim())
    : Boolean(savedKey && savedKey.trim());

  const borderColor = isActive ? '#0a7ea4' : isDark ? '#333' : '#ddd';
  const backgroundColor = isActive
    ? isDark
      ? 'rgba(10, 126, 164, 0.18)'
      : 'rgba(10, 126, 164, 0.08)'
    : isDark
      ? '#1c1c1e'
      : '#fff';

  return (
    <TouchableOpacity
      style={[styles.providerTile, { borderColor, backgroundColor }]}
      onPress={() => onSelect(provider.id)}
      activeOpacity={0.75}
    >
      <View style={styles.providerTileTop}>
        <View
          style={[
            styles.statusDot,
            { backgroundColor: isConfigured ? '#34C759' : isDark ? '#555' : '#ccc' },
          ]}
        />
        {isActive ? (
          <Ionicons name="checkmark-circle" size={16} color="#0a7ea4" />
        ) : null}
      </View>
      <ThemedText
        style={[
          styles.providerTileName,
          isActive && styles.providerTileNameActive,
        ]}
        numberOfLines={1}
      >
        {provider.shortName}
      </ThemedText>
      <ThemedText style={styles.providerTileStatus} numberOfLines={1}>
        {isConfigured ? 'Configured' : 'Not set'}
      </ThemedText>
    </TouchableOpacity>
  );
}

function ProviderConfigCard({ provider, isDark }) {
  const { value: savedKey, setValue: setSavedKey } = useSetting(
    provider.apiKeySettingKey
  );
  const { value: savedModel, setValue: setSavedModel } = useSetting(
    provider.modelSettingKey
  );
  const { value: savedBaseUrl, setValue: setSavedBaseUrl } = useSetting(
    provider.baseUrlSettingKey || AI_SETTING_KEYS.CUSTOM_BASE_URL
  );

  const activeModel = (savedModel && savedModel.trim()) || provider.defaultModel;

  const [keyDraft, setKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [modelDraft, setModelDraft] = useState(activeModel);
  const [baseUrlDraft, setBaseUrlDraft] = useState(savedBaseUrl || '');

  useEffect(() => {
    setModelDraft((savedModel && savedModel.trim()) || provider.defaultModel || '');
  }, [savedModel, provider.defaultModel]);

  useEffect(() => {
    if (provider.baseUrlSettingKey) {
      setBaseUrlDraft(savedBaseUrl || '');
    }
  }, [savedBaseUrl, provider.baseUrlSettingKey]);

  const inputStyle = {
    color: isDark ? '#ECEDEE' : '#11181C',
    borderColor: isDark ? '#444' : '#ddd',
    backgroundColor: isDark ? '#2c2c2e' : '#fff',
  };
  const placeholderColor = isDark ? '#9BA1A6' : '#687076';
  const cardBg = isDark ? '#1c1c1e' : '#f9f9f9';
  const cardBorder = isDark ? '#333' : '#e5e5e5';

  const saveKey = () => {
    const trimmed = keyDraft.trim();
    if (trimmed) {
      setSavedKey(trimmed);
      setKeyDraft('');
    }
  };

  const saveModel = (nextModel) => {
    const trimmed = (nextModel ?? modelDraft).trim();
    if (!trimmed) {
      setSavedModel(null);
      setModelDraft(provider.defaultModel || '');
    } else if (trimmed === provider.defaultModel) {
      setSavedModel(null);
      setModelDraft(trimmed);
    } else {
      setSavedModel(trimmed);
      setModelDraft(trimmed);
    }
  };

  const saveBaseUrl = () => {
    if (!provider.baseUrlSettingKey) return;
    const trimmed = baseUrlDraft.trim();
    setSavedBaseUrl(trimmed || null);
  };

  const isPresetSelected = (presetId) => activeModel === presetId;

  return (
    <View
      style={[
        styles.configCard,
        { backgroundColor: cardBg, borderColor: cardBorder },
      ]}
    >
      <View style={styles.configCardHeader}>
        <ThemedText style={styles.configCardTitle}>{provider.name}</ThemedText>
        <View style={styles.statusBadge}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: savedKey
                  ? '#34C759'
                  : provider.apiKeyOptional
                    ? '#FF9500'
                    : '#FF3B30',
              },
            ]}
          />
          <ThemedText style={styles.statusText}>
            {savedKey
              ? maskApiKey(savedKey)
              : provider.apiKeyOptional
                ? 'Optional'
                : 'Not set'}
          </ThemedText>
        </View>
      </View>

      {provider.description ? (
        <ThemedText style={styles.providerDescription}>
          {provider.description}
        </ThemedText>
      ) : null}

      {/* Custom Base URL */}
      {provider.baseUrlSettingKey ? (
        <View style={styles.fieldGroup}>
          <ThemedText style={styles.fieldLabel}>Base URL</ThemedText>
          <View style={[styles.keyInputRow, inputStyle]}>
            <TextInput
              style={[styles.keyInput, { color: inputStyle.color }]}
              value={baseUrlDraft}
              onChangeText={setBaseUrlDraft}
              onBlur={saveBaseUrl}
              onSubmitEditing={saveBaseUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder={provider.baseUrlPlaceholder || 'https://api.example.com/v1'}
              placeholderTextColor={placeholderColor}
            />
            {baseUrlDraft.trim() !== (savedBaseUrl || '').trim() ? (
              <TouchableOpacity
                onPress={saveBaseUrl}
                style={styles.inlineSaveButton}
                activeOpacity={0.7}
              >
                <ThemedText style={styles.inlineSaveText}>Save</ThemedText>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* API Key */}
      <View style={styles.fieldGroup}>
        <ThemedText style={styles.fieldLabel}>
          API Key{provider.apiKeyOptional ? ' (optional)' : ''}
        </ThemedText>
        <View style={[styles.keyInputRow, inputStyle]}>
          <TextInput
            style={[styles.keyInput, { color: inputStyle.color }]}
            value={keyDraft}
            onChangeText={setKeyDraft}
            onBlur={saveKey}
            onSubmitEditing={saveKey}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={provider.keyPlaceholder}
            placeholderTextColor={placeholderColor}
          />
          {keyDraft.trim().length > 0 ? (
            <TouchableOpacity
              onPress={saveKey}
              style={styles.inlineSaveButton}
              activeOpacity={0.7}
            >
              <ThemedText style={styles.inlineSaveText}>Save</ThemedText>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => setShowKey((v) => !v)}
            style={styles.keyToggle}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={showKey ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={placeholderColor}
            />
          </TouchableOpacity>
        </View>
        {savedKey ? (
          <TouchableOpacity
            onPress={() => setSavedKey(null)}
            style={styles.clearKeyButton}
            activeOpacity={0.7}
          >
            <ThemedText style={styles.clearKeyText}>
              Clear {provider.shortName} key
            </ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Model Selection */}
      <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
        <ThemedText style={styles.fieldLabel}>Model</ThemedText>

        {provider.models.length > 0 ? (
          <View style={styles.modelChipsWrap}>
            {provider.models.map((m) => {
              const selected = isPresetSelected(m.id);
              return (
                <TouchableOpacity
                  key={m.id}
                  style={[
                    styles.modelChip,
                    {
                      borderColor: selected
                        ? '#0a7ea4'
                        : isDark
                          ? '#444'
                          : '#d4d4d8',
                      backgroundColor: selected
                        ? '#0a7ea4'
                        : isDark
                          ? '#2c2c2e'
                          : '#fff',
                    },
                  ]}
                  onPress={() => saveModel(m.id)}
                  activeOpacity={0.75}
                >
                  <ThemedText
                    style={[
                      styles.modelChipText,
                      selected && styles.modelChipTextActive,
                    ]}
                  >
                    {m.label}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <View style={[styles.keyInputRow, inputStyle]}>
          <TextInput
            style={[
              styles.keyInput,
              styles.monoInput,
              { color: inputStyle.color },
            ]}
            value={modelDraft}
            onChangeText={setModelDraft}
            onBlur={() => saveModel()}
            onSubmitEditing={() => saveModel()}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={
              provider.defaultModel || 'Enter model ID (e.g. deepseek-chat)'
            }
            placeholderTextColor={placeholderColor}
          />
          {modelDraft.trim() !== activeModel ? (
            <TouchableOpacity
              onPress={() => saveModel()}
              style={styles.inlineSaveButton}
              activeOpacity={0.7}
            >
              <ThemedText style={styles.inlineSaveText}>Save</ThemedText>
            </TouchableOpacity>
          ) : null}
        </View>
        <ThemedText style={styles.fieldHint}>
          Pick a preset above or enter any model ID supported by {provider.shortName}.
        </ThemedText>
      </View>
    </View>
  );
}

export default function AISettingsApiKeysScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const { value: savedActiveProvider, setValue: setSavedActiveProvider } =
    useSetting(AI_SETTING_KEYS.ACTIVE_PROVIDER);
  const { value: savedDeepgramKey, setValue: setSavedDeepgramKey } = useSetting(
    AI_SETTING_KEYS.DEEPGRAM_API_KEY
  );

  const activeProvider = getProviderById(
    savedActiveProvider || DEFAULT_AI_PROVIDER_ID
  );

  const [deepgramKeyDraft, setDeepgramKeyDraft] = useState('');
  const [showDeepgramKey, setShowDeepgramKey] = useState(false);

  const inputStyle = {
    color: isDark ? '#ECEDEE' : '#11181C',
    borderColor: isDark ? '#444' : '#ddd',
    backgroundColor: isDark ? '#2c2c2e' : '#fff',
  };
  const placeholderColor = isDark ? '#9BA1A6' : '#687076';

  const saveDeepgramKey = () => {
    const trimmed = deepgramKeyDraft.trim();
    if (trimmed) {
      setSavedDeepgramKey(trimmed);
      setDeepgramKeyDraft('');
    }
  };

  return (
    <ThemedView style={styles.container}>
      <AISettingsHeader title="Providers & API Keys" />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
      >
        <ThemedText style={styles.description}>
          Choose your AI provider and configure your API keys. All keys are stored
          locally on this device only.
        </ThemedText>

        {/* Active AI Provider Picker */}
        <ThemedText style={styles.sectionTitle}>Active AI Provider</ThemedText>
        <View style={styles.providerGrid}>
          {AI_PROVIDERS.map((provider) => (
            <ProviderTile
              key={provider.id}
              provider={provider}
              isActive={activeProvider.id === provider.id}
              onSelect={(id) => setSavedActiveProvider(id)}
              isDark={isDark}
            />
          ))}
        </View>

        {/* Selected Provider Configuration */}
        <ProviderConfigCard
          key={activeProvider.id}
          provider={activeProvider}
          isDark={isDark}
        />

        {/* Voice (Deepgram) Section */}
        <ThemedText style={[styles.sectionTitle, { marginTop: 28 }]}>
          Voice (Speech & Audio)
        </ThemedText>

        <View
          style={[
            styles.configCard,
            {
              backgroundColor: isDark ? '#1c1c1e' : '#f9f9f9',
              borderColor: isDark ? '#333' : '#e5e5e5',
            },
          ]}
        >
          <View style={styles.configCardHeader}>
            <ThemedText style={styles.configCardTitle}>Deepgram</ThemedText>
            <View style={styles.statusBadge}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: savedDeepgramKey ? '#34C759' : '#FF3B30' },
                ]}
              />
              <ThemedText style={styles.statusText}>
                {savedDeepgramKey ? maskApiKey(savedDeepgramKey) : 'Not set'}
              </ThemedText>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText style={styles.fieldLabel}>Deepgram API Key</ThemedText>
            <View style={[styles.keyInputRow, inputStyle]}>
              <TextInput
                style={[styles.keyInput, { color: inputStyle.color }]}
                value={deepgramKeyDraft}
                onChangeText={setDeepgramKeyDraft}
                onBlur={saveDeepgramKey}
                onSubmitEditing={saveDeepgramKey}
                secureTextEntry={!showDeepgramKey}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Paste Deepgram API key"
                placeholderTextColor={placeholderColor}
              />
              {deepgramKeyDraft.trim().length > 0 ? (
                <TouchableOpacity
                  onPress={saveDeepgramKey}
                  style={styles.inlineSaveButton}
                  activeOpacity={0.7}
                >
                  <ThemedText style={styles.inlineSaveText}>Save</ThemedText>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => setShowDeepgramKey((v) => !v)}
                style={styles.keyToggle}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={showDeepgramKey ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={placeholderColor}
                />
              </TouchableOpacity>
            </View>
            {savedDeepgramKey ? (
              <TouchableOpacity
                onPress={() => setSavedDeepgramKey(null)}
                style={styles.clearKeyButton}
                activeOpacity={0.7}
              >
                <ThemedText style={styles.clearKeyText}>
                  Clear Deepgram key
                </ThemedText>
              </TouchableOpacity>
            ) : null}
          </View>

          <View
            style={[
              styles.statusRow,
              { borderColor: isDark ? '#333' : '#e5e5e5' },
            ]}
          >
            <ThemedText style={styles.statusLabel}>Voice Model</ThemedText>
            <ThemedText style={styles.statusValue}>{TTS_MODEL}</ThemedText>
          </View>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  contentContainer: {
    paddingTop: 20,
    paddingBottom: 48,
  },
  description: {
    fontSize: 14,
    opacity: 0.6,
    lineHeight: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.55,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  providerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  providerTile: {
    width: '31%',
    flexGrow: 1,
    minWidth: 96,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4,
  },
  providerTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 16,
  },
  providerTileName: {
    fontSize: 14,
    fontWeight: '600',
  },
  providerTileNameActive: {
    color: '#0a7ea4',
  },
  providerTileStatus: {
    fontSize: 11,
    opacity: 0.55,
  },
  configCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  configCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  configCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  providerDescription: {
    fontSize: 13,
    opacity: 0.6,
    lineHeight: 18,
    marginTop: -6,
    marginBottom: 14,
  },
  fieldGroup: {
    marginBottom: 18,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  fieldHint: {
    fontSize: 12,
    opacity: 0.5,
    lineHeight: 16,
  },
  keyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    gap: 6,
  },
  keyInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 11,
  },
  monoInput: {
    fontFamily: 'monospace',
    fontSize: 13,
  },
  inlineSaveButton: {
    backgroundColor: '#0a7ea4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  inlineSaveText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  keyToggle: {
    padding: 4,
  },
  clearKeyButton: {
    alignSelf: 'flex-start',
  },
  clearKeyText: {
    fontSize: 13,
    color: '#FF3B30',
  },
  modelChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  modelChip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  modelChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  modelChipTextActive: {
    color: '#FFFFFF',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  statusLabel: {
    fontSize: 14,
    opacity: 0.75,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    opacity: 0.7,
  },
  statusValue: {
    fontSize: 13,
    opacity: 0.7,
    fontFamily: 'monospace',
  },
});
