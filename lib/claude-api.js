import { sendMessageToAI } from './ai-api.js';

/**
 * Backward-compatible alias for sendMessageToAI.
 */
export async function sendMessageToClaude(
  message,
  conversationHistory = [],
  systemMessage = null,
  toolsDisabled = false,
  onToolUpdate = null,
  onApiCall = null
) {
  return sendMessageToAI(
    message,
    conversationHistory,
    systemMessage,
    toolsDisabled,
    onToolUpdate,
    onApiCall
  );
}
