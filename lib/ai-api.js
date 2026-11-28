import { getActiveAIConfig, maskApiKey } from './api-keys.js';
import {
  executeTool,
  getToolsForClaude,
  getToolsForGemini,
  getToolsForOpenAI,
} from './tools.js';

const MAX_TOOL_ITERATIONS = 5;
const DEFAULT_MAX_TOKENS = 4096;

function formatTimestamp() {
  const now = new Date();
  return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
}

function extractMessageText(msg) {
  if (!msg) return '';
  if (typeof msg.text === 'string') return msg.text;
  if (typeof msg.content === 'string') return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n');
  }
  return '';
}

/**
 * Normalizes conversation history into clean alternating user/assistant messages.
 * Drops placeholder messages ('...') and leading assistant greetings (e.g. initial welcome bubble).
 */
function cleanConversationHistory(conversationHistory = []) {
  const normalized = [];

  for (const msg of conversationHistory) {
    const text = extractMessageText(msg).trim();
    if (!text || text === '...') continue;

    const role = msg.isUser ? 'user' : 'assistant';

    // Skip leading assistant messages (like the welcome greeting)
    if (normalized.length === 0 && role === 'assistant') continue;

    // Merge consecutive messages with the same role
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n\n${text}`;
    } else {
      normalized.push({ role, text });
    }
  }

  return normalized;
}

function buildHttpError(provider, status, errorData, statusText) {
  const apiMessage =
    errorData?.error?.message ||
    (typeof errorData?.error === 'string' ? errorData.error : null) ||
    errorData?.message ||
    statusText ||
    `HTTP ${status}`;

  if (status === 401 || status === 403) {
    return `Invalid API key for ${provider.name}. Please check your key in AI Settings.`;
  }
  if (status === 429) {
    return `Rate limit exceeded for ${provider.name}. Please try again later.`;
  }
  if (status === 404) {
    return `Model or endpoint not found for ${provider.name}: ${apiMessage}`;
  }
  return `${provider.name} API Error: ${apiMessage}`;
}

function logRequest({ provider, iterations, url, maskedHeaders, requestBody, toolNames, toolsDisabled, messageCount }) {
  const requestBodyLog = {
    ...requestBody,
    ...(requestBody.tools
      ? { tools: `[${toolNames.join(', ')}] (${toolNames.length} tools)` }
      : {}),
  };

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`📤 ${provider.name} API Request`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`Iteration: ${iterations}${iterations === 1 ? ' (Initial)' : ' (Tool Follow-up)'}`);
  console.log(`URL: ${url}`);
  console.log(`Method: POST`);
  console.log('Headers:', maskedHeaders);
  console.log('Request Body:', JSON.stringify(requestBodyLog, null, 2));
  console.log(`Context: ${toolNames.length} tools available [${toolNames.join(', ') || 'None'}], ${toolsDisabled ? 'disabled' : 'enabled'}, ${messageCount} messages in conversation`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

// ─── Anthropic (Claude) ───────────────────────────────────────────────────────

async function sendWithAnthropic({
  provider,
  apiKey,
  model,
  baseUrl,
  message,
  conversationHistory,
  systemMessage,
  toolsDisabled,
  onToolUpdate,
  onApiCall,
}) {
  const normalizedBase = (baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
  const url = `${normalizedBase}/messages`;
  const tools = getToolsForClaude();
  const toolNames = tools.map((t) => t.name);

  const history = cleanConversationHistory(conversationHistory);
  const messages = history.map((msg) => ({
    role: msg.role,
    content: [{ type: 'text', text: msg.text }],
  }));

  // Append current user message (merging if previous was also user)
  const lastMsg = messages[messages.length - 1];
  if (lastMsg && lastMsg.role === 'user') {
    lastMsg.content = [...lastMsg.content, { type: 'text', text: message }];
  } else {
    messages.push({
      role: 'user',
      content: [{ type: 'text', text: message }],
    });
  }

  let iterations = 0;
  let finalResponse = null;

  while (iterations < MAX_TOOL_ITERATIONS) {
    iterations++;

    const requestBody = {
      model,
      max_tokens: DEFAULT_MAX_TOKENS,
      messages,
    };

    if (systemMessage) {
      requestBody.system = systemMessage;
    }

    if (tools.length > 0 && !toolsDisabled) {
      requestBody.tools = tools;
    }

    logRequest({
      provider,
      iterations,
      url,
      maskedHeaders: {
        'Content-Type': 'application/json',
        'x-api-key': maskApiKey(apiKey),
        'anthropic-version': '2023-06-01',
      },
      requestBody,
      toolNames,
      toolsDisabled,
      messageCount: messages.length,
    });

    if (onApiCall) {
      onApiCall({
        iteration: iterations,
        timestamp: formatTimestamp(),
        provider: provider.id,
        providerName: provider.shortName,
        model,
        requestBody: { ...requestBody, messages: [...messages] },
      });
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`${provider.name} API Error:`, errorData);
      return { text: '', error: buildHttpError(provider, response.status, errorData, response.statusText) };
    }

    const data = await response.json();
    const toolUseBlocks = data.content?.filter((item) => item.type === 'tool_use') || [];

    if (toolUseBlocks.length > 0) {
      console.log(`🔧 ${provider.shortName} requested ${toolUseBlocks.length} tool(s)`);

      messages.push({
        role: 'assistant',
        content: data.content,
      });

      const toolResults = [];
      for (const toolUse of toolUseBlocks) {
        try {
          if (onToolUpdate) {
            onToolUpdate(toolUse.name, 'running', toolUse.id);
          }

          const result = await executeTool(toolUse.name, toolUse.input);

          if (onToolUpdate) {
            onToolUpdate(toolUse.name, 'completed', toolUse.id);
          }

          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: JSON.stringify(result),
          });
        } catch (error) {
          console.error(`Error executing tool ${toolUse.name}:`, error);
          if (onToolUpdate) {
            onToolUpdate(toolUse.name, 'completed', toolUse.id);
          }
          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            is_error: true,
            content: JSON.stringify({ error: error.message }),
          });
        }
      }

      messages.push({
        role: 'user',
        content: toolResults,
      });

      continue;
    }

    const textParts = (data.content || [])
      .filter((item) => item.type === 'text' && typeof item.text === 'string')
      .map((item) => item.text);
    finalResponse = textParts.join('\n').trim() || 'No response generated.';
    break;
  }

  if (iterations >= MAX_TOOL_ITERATIONS && !finalResponse) {
    console.warn('⚠️ Maximum tool iterations reached');
  }

  return { text: finalResponse || 'No response generated.', error: null };
}

// ─── OpenAI-Compatible (OpenAI, OpenRouter, Groq, Custom) ─────────────────────

function buildOpenAIChatUrl(baseUrl) {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function parseOpenAIToolArgs(rawArgs, toolName) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'object') return rawArgs;
  if (typeof rawArgs === 'string') {
    const trimmed = rawArgs.trim();
    if (!trimmed) return {};
    try {
      return JSON.parse(trimmed);
    } catch {
      console.warn(`Failed to parse tool arguments for ${toolName}:`, trimmed);
      return {};
    }
  }
  return {};
}

function extractOpenAIContentText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((part) => part?.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n');
  }
  return '';
}

async function sendWithOpenAICompatible({
  provider,
  apiKey,
  model,
  baseUrl,
  message,
  conversationHistory,
  systemMessage,
  toolsDisabled,
  onToolUpdate,
  onApiCall,
}) {
  const url = buildOpenAIChatUrl(baseUrl);
  const tools = getToolsForOpenAI();
  const toolNames = tools.map((t) => t.function.name);

  const history = cleanConversationHistory(conversationHistory);
  const messages = [];

  if (systemMessage) {
    messages.push({ role: 'system', content: systemMessage });
  }

  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.text });
  }

  messages.push({ role: 'user', content: message });

  const headers = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (provider.id === 'openrouter') {
    headers['X-Title'] = 'ProductionAI';
  }

  const maskedHeaders = {
    ...headers,
    ...(apiKey ? { Authorization: `Bearer ${maskApiKey(apiKey)}` } : {}),
  };

  let iterations = 0;
  let finalResponse = null;

  while (iterations < MAX_TOOL_ITERATIONS) {
    iterations++;

    const requestBody = {
      model,
      messages,
      ...(provider.id === 'openai'
        ? { max_completion_tokens: DEFAULT_MAX_TOKENS }
        : { max_tokens: DEFAULT_MAX_TOKENS }),
    };

    if (tools.length > 0 && !toolsDisabled) {
      requestBody.tools = tools;
    }

    logRequest({
      provider,
      iterations,
      url,
      maskedHeaders,
      requestBody,
      toolNames,
      toolsDisabled,
      messageCount: messages.length,
    });

    if (onApiCall) {
      onApiCall({
        iteration: iterations,
        timestamp: formatTimestamp(),
        provider: provider.id,
        providerName: provider.shortName,
        model,
        requestBody: { ...requestBody, messages: [...messages] },
      });
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`${provider.name} API Error:`, errorData);
      return { text: '', error: buildHttpError(provider, response.status, errorData, response.statusText) };
    }

    const data = await response.json();
    const assistantMsg = data.choices?.[0]?.message;

    if (!assistantMsg) {
      return { text: '', error: `${provider.name} returned an empty response.` };
    }

    const toolCalls = Array.isArray(assistantMsg.tool_calls) ? assistantMsg.tool_calls : [];

    if (toolCalls.length > 0) {
      console.log(`🔧 ${provider.shortName} requested ${toolCalls.length} tool(s)`);

      messages.push({
        role: 'assistant',
        content: assistantMsg.content ?? null,
        tool_calls: toolCalls,
      });

      for (let i = 0; i < toolCalls.length; i++) {
        const tc = toolCalls[i];
        const toolName = tc.function?.name;
        const toolCallId = tc.id || `tool_${iterations}_${i}_${toolName}`;
        const args = parseOpenAIToolArgs(tc.function?.arguments, toolName);

        try {
          if (onToolUpdate) {
            onToolUpdate(toolName, 'running', toolCallId);
          }

          const result = await executeTool(toolName, args);

          if (onToolUpdate) {
            onToolUpdate(toolName, 'completed', toolCallId);
          }

          messages.push({
            role: 'tool',
            tool_call_id: toolCallId,
            content: JSON.stringify(result),
          });
        } catch (error) {
          console.error(`Error executing tool ${toolName}:`, error);
          if (onToolUpdate) {
            onToolUpdate(toolName, 'completed', toolCallId);
          }
          messages.push({
            role: 'tool',
            tool_call_id: toolCallId,
            content: JSON.stringify({ success: false, error: error.message }),
          });
        }
      }

      continue;
    }

    finalResponse = extractOpenAIContentText(assistantMsg.content).trim() || 'No response generated.';
    break;
  }

  if (iterations >= MAX_TOOL_ITERATIONS && !finalResponse) {
    console.warn('⚠️ Maximum tool iterations reached');
  }

  return { text: finalResponse || 'No response generated.', error: null };
}

// ─── Google Gemini ────────────────────────────────────────────────────────────

async function sendWithGemini({
  provider,
  apiKey,
  model,
  baseUrl,
  message,
  conversationHistory,
  systemMessage,
  toolsDisabled,
  onToolUpdate,
  onApiCall,
}) {
  const normalizedBase = (baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const url = `${normalizedBase}/models/${encodeURIComponent(model)}:generateContent`;
  const tools = getToolsForGemini();
  const toolNames = tools[0]?.functionDeclarations?.map((d) => d.name) || [];

  const history = cleanConversationHistory(conversationHistory);
  const contents = history.map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'model',
    parts: [{ text: msg.text }],
  }));

  // Append current user message (merging if previous turn is also user)
  const lastContent = contents[contents.length - 1];
  if (lastContent && lastContent.role === 'user') {
    lastContent.parts = [...lastContent.parts, { text: message }];
  } else {
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });
  }

  let iterations = 0;
  let finalResponse = null;

  while (iterations < MAX_TOOL_ITERATIONS) {
    iterations++;

    const requestBody = {
      contents,
      generationConfig: {
        maxOutputTokens: DEFAULT_MAX_TOKENS,
      },
    };

    if (systemMessage) {
      requestBody.systemInstruction = {
        parts: [{ text: systemMessage }],
      };
    }

    if (tools.length > 0 && !toolsDisabled) {
      requestBody.tools = tools;
    }

    logRequest({
      provider,
      iterations,
      url,
      maskedHeaders: {
        'Content-Type': 'application/json',
        'x-goog-api-key': maskApiKey(apiKey),
      },
      requestBody,
      toolNames,
      toolsDisabled,
      messageCount: contents.length,
    });

    if (onApiCall) {
      onApiCall({
        iteration: iterations,
        timestamp: formatTimestamp(),
        provider: provider.id,
        providerName: provider.shortName,
        model,
        requestBody: { ...requestBody, contents: [...contents] },
      });
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`${provider.name} API Error:`, errorData);
      return { text: '', error: buildHttpError(provider, response.status, errorData, response.statusText) };
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const functionCallParts = parts.filter((part) => part.functionCall);

    if (functionCallParts.length > 0) {
      console.log(`🔧 ${provider.shortName} requested ${functionCallParts.length} tool(s)`);

      // Preserve candidate.content verbatim (keeps thoughtSignature for Gemini 2.5/3 models)
      contents.push({
        role: 'model',
        parts,
      });

      const responseParts = [];
      for (let i = 0; i < functionCallParts.length; i++) {
        const fc = functionCallParts[i].functionCall;
        const toolName = fc.name;
        const toolCallId = `gemini_${iterations}_${i}_${toolName}`;

        try {
          if (onToolUpdate) {
            onToolUpdate(toolName, 'running', toolCallId);
          }

          const result = await executeTool(toolName, fc.args || {});

          if (onToolUpdate) {
            onToolUpdate(toolName, 'completed', toolCallId);
          }

          responseParts.push({
            functionResponse: {
              name: toolName,
              response: result,
            },
          });
        } catch (error) {
          console.error(`Error executing tool ${toolName}:`, error);
          if (onToolUpdate) {
            onToolUpdate(toolName, 'completed', toolCallId);
          }
          responseParts.push({
            functionResponse: {
              name: toolName,
              response: { success: false, error: error.message },
            },
          });
        }
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });

      continue;
    }

    const textParts = parts
      .filter((part) => typeof part.text === 'string' && !part.thought)
      .map((part) => part.text);
    const joinedText = textParts.join('').trim();

    if (!joinedText && candidate?.finishReason && candidate.finishReason !== 'STOP') {
      finalResponse = `Response stopped (${candidate.finishReason}).`;
    } else {
      finalResponse = joinedText || 'No response generated.';
    }
    break;
  }

  if (iterations >= MAX_TOOL_ITERATIONS && !finalResponse) {
    console.warn('⚠️ Maximum tool iterations reached');
  }

  return { text: finalResponse || 'No response generated.', error: null };
}

// ─── Unified Entry Point ──────────────────────────────────────────────────────

/**
 * Sends a message to the currently configured AI provider (Anthropic, OpenAI,
 * Gemini, OpenRouter, Groq, or Custom OpenAI-compatible) and handles tool use.
 *
 * @param {string} message - The user's message
 * @param {Array} conversationHistory - Previous messages in the conversation
 * @param {string|null} systemMessage - Optional system prompt
 * @param {boolean} toolsDisabled - If true, disables tool calling for this request
 * @param {function|null} onToolUpdate - Optional callback (name, status, id)
 * @param {function|null} onApiCall - Optional callback for DevLogModal
 * @returns {Promise<{text: string, error: string|null}>}
 */
export async function sendMessageToAI(
  message,
  conversationHistory = [],
  systemMessage = null,
  toolsDisabled = false,
  onToolUpdate = null,
  onApiCall = null
) {
  const { provider, apiKey, model, baseUrl } = await getActiveAIConfig();

  if (!provider.apiKeyOptional && !apiKey) {
    return {
      text: '',
      error: `${provider.name} API key is not configured. Add it in AI Settings → API Keys.`,
    };
  }

  if (provider.baseUrlSettingKey && !baseUrl) {
    return {
      text: '',
      error: `${provider.name} Base URL is not configured. Add it in AI Settings → API Keys.`,
    };
  }

  if (!model) {
    return {
      text: '',
      error: `Model name is not configured for ${provider.name}. Set it in AI Settings → API Keys.`,
    };
  }

  const params = {
    provider,
    apiKey,
    model,
    baseUrl,
    message,
    conversationHistory,
    systemMessage,
    toolsDisabled,
    onToolUpdate,
    onApiCall,
  };

  try {
    if (provider.protocol === 'anthropic') {
      return await sendWithAnthropic(params);
    }
    if (provider.protocol === 'gemini') {
      return await sendWithGemini(params);
    }
    return await sendWithOpenAICompatible(params);
  } catch (error) {
    console.error(`Error calling ${provider.name} API:`, error);
    return {
      text: '',
      error: error.message || `Failed to connect to ${provider.name}. Please check your internet connection.`,
    };
  }
}
