import { AI_SETTING_KEYS } from './ai-settings';

export const DEFAULT_AI_PROVIDER_ID = 'anthropic';

export const AI_PROVIDERS = [
  {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    shortName: 'Claude',
    protocol: 'anthropic',
    apiKeySettingKey: AI_SETTING_KEYS.CLAUDE_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.CLAUDE_MODEL,
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-5',
    keyPlaceholder: 'Paste Anthropic API key (sk-ant-...)',
    models: [
      { id: 'claude-sonnet-4-5', label: 'Sonnet 4.5' },
      { id: 'claude-haiku-4-5', label: 'Haiku 4.5' },
      { id: 'claude-opus-4-5', label: 'Opus 4.5' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    protocol: 'openai',
    apiKeySettingKey: AI_SETTING_KEYS.OPENAI_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.OPENAI_MODEL,
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    keyPlaceholder: 'Paste OpenAI API key (sk-...)',
    models: [
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
      { id: 'o4-mini', label: 'o4-mini' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    protocol: 'gemini',
    apiKeySettingKey: AI_SETTING_KEYS.GEMINI_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.GEMINI_MODEL,
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    keyPlaceholder: 'Paste Gemini API key (AIza...)',
    models: [
      { id: 'gemini-2.5-flash', label: '2.5 Flash' },
      { id: 'gemini-2.5-pro', label: '2.5 Pro' },
      { id: 'gemini-2.5-flash-lite', label: '2.5 Flash-Lite' },
      { id: 'gemini-2.0-flash', label: '2.0 Flash' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    protocol: 'openai',
    apiKeySettingKey: AI_SETTING_KEYS.OPENROUTER_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.OPENROUTER_MODEL,
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    keyPlaceholder: 'Paste OpenRouter API key (sk-or-...)',
    description: 'Access models from OpenAI, Anthropic, Google, DeepSeek, Meta, and more with one key.',
    models: [
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini' },
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5' },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'deepseek/deepseek-chat-v3-0324', label: 'DeepSeek V3' },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    protocol: 'openai',
    apiKeySettingKey: AI_SETTING_KEYS.GROQ_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.GROQ_MODEL,
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    keyPlaceholder: 'Paste Groq API key (gsk_...)',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B' },
      { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B' },
    ],
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-compatible)',
    shortName: 'Custom',
    protocol: 'openai',
    apiKeySettingKey: AI_SETTING_KEYS.CUSTOM_API_KEY,
    modelSettingKey: AI_SETTING_KEYS.CUSTOM_MODEL,
    baseUrlSettingKey: AI_SETTING_KEYS.CUSTOM_BASE_URL,
    defaultBaseUrl: '',
    defaultModel: '',
    apiKeyOptional: true,
    keyPlaceholder: 'Paste API key (optional for local servers)',
    baseUrlPlaceholder: 'https://api.deepseek.com/v1',
    description: 'Works with DeepSeek, xAI Grok, Mistral, Together, Ollama, LM Studio, or any OpenAI-compatible API.',
    models: [],
  },
];

export const AI_PROVIDERS_MAP = AI_PROVIDERS.reduce((acc, provider) => {
  acc[provider.id] = provider;
  return acc;
}, {});

export function getProviderById(providerId) {
  return AI_PROVIDERS_MAP[providerId] || AI_PROVIDERS_MAP[DEFAULT_AI_PROVIDER_ID];
}
