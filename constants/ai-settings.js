export const AI_SETTING_KEYS = {
  DEFAULT_SYSTEM_PROMPT: 'ai_default_system_prompt',
  VOICE_MODE_DEFAULT: 'ai_voice_mode_default',
  TOOLS_DISABLED_DEFAULT: 'ai_tools_disabled_default',

  // Active AI provider
  ACTIVE_PROVIDER: 'ai_active_provider',

  // Provider API keys
  CLAUDE_API_KEY: 'ai_claude_api_key',
  OPENAI_API_KEY: 'ai_openai_api_key',
  GEMINI_API_KEY: 'ai_gemini_api_key',
  OPENROUTER_API_KEY: 'ai_openrouter_api_key',
  GROQ_API_KEY: 'ai_groq_api_key',
  CUSTOM_API_KEY: 'ai_custom_api_key',

  // Custom OpenAI-compatible base URL
  CUSTOM_BASE_URL: 'ai_custom_base_url',

  // Per-provider selected models
  CLAUDE_MODEL: 'ai_model_anthropic',
  OPENAI_MODEL: 'ai_model_openai',
  GEMINI_MODEL: 'ai_model_gemini',
  OPENROUTER_MODEL: 'ai_model_openrouter',
  GROQ_MODEL: 'ai_model_groq',
  CUSTOM_MODEL: 'ai_model_custom',

  // Voice (TTS / STT)
  DEEPGRAM_API_KEY: 'ai_deepgram_api_key',
};

export const boolFromSetting = (value) => value === 'true';
export const settingFromBool = (value) => (value ? 'true' : 'false');
