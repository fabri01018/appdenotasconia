import { AI_PROVIDERS, AI_PROVIDERS_MAP, DEFAULT_AI_PROVIDER_ID, getProviderById } from '@/constants/ai-providers';
import { AI_SETTING_KEYS } from '@/constants/ai-settings';
import { getSetting } from '@/repositories/settings';

export async function getClaudeApiKey() {
  return getSetting(AI_SETTING_KEYS.CLAUDE_API_KEY);
}

export async function getDeepgramApiKey() {
  return getSetting(AI_SETTING_KEYS.DEEPGRAM_API_KEY);
}

export async function getProviderApiKey(providerId) {
  const provider = getProviderById(providerId);
  return getSetting(provider.apiKeySettingKey);
}

export async function getProviderModel(providerId) {
  const provider = getProviderById(providerId);
  const saved = await getSetting(provider.modelSettingKey);
  return (saved && saved.trim()) || provider.defaultModel;
}

export async function getProviderBaseUrl(providerId) {
  const provider = getProviderById(providerId);
  if (provider.baseUrlSettingKey) {
    const saved = await getSetting(provider.baseUrlSettingKey);
    return (saved && saved.trim()) || provider.defaultBaseUrl;
  }
  return provider.defaultBaseUrl;
}

export async function getActiveProviderId() {
  const saved = await getSetting(AI_SETTING_KEYS.ACTIVE_PROVIDER);
  if (saved && AI_PROVIDERS_MAP[saved]) {
    return saved;
  }

  // Fallback: pick the first provider that has credentials configured
  for (const provider of AI_PROVIDERS) {
    if (provider.baseUrlSettingKey) {
      const baseUrl = await getSetting(provider.baseUrlSettingKey);
      if (baseUrl && baseUrl.trim()) return provider.id;
    } else {
      const key = await getSetting(provider.apiKeySettingKey);
      if (key && key.trim()) return provider.id;
    }
  }

  return DEFAULT_AI_PROVIDER_ID;
}

export async function getActiveAIConfig() {
  const providerId = await getActiveProviderId();
  const provider = getProviderById(providerId);
  const [apiKey, model, baseUrl] = await Promise.all([
    getProviderApiKey(provider.id),
    getProviderModel(provider.id),
    getProviderBaseUrl(provider.id),
  ]);

  return {
    provider,
    apiKey: apiKey ? apiKey.trim() : '',
    model: model ? model.trim() : '',
    baseUrl: baseUrl ? baseUrl.trim() : '',
  };
}

export function maskApiKey(apiKey) {
  if (!apiKey || apiKey.length < 8) return '***';
  const start = apiKey.substring(0, 4);
  const end = apiKey.substring(apiKey.length - 4);
  return `${start}***${end}`;
}
