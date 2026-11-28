/**
 * Portfolio Excerpt — Multi-Provider AI Tool Registry & Schema Adapters
 *
 * Demonstrates how Thinknote defines each AI workspace tool once using standard
 * JSON Schema, then dynamically adapts the registry to three different LLM wire
 * protocols:
 *   1. Anthropic Claude (`input_schema`)
 *   2. OpenAI / OpenRouter / Groq / Custom (`type: "function"`)
 *   3. Google Gemini (`functionDeclarations` with uppercase OpenAPI types)
 */

const toolRegistry = new Map();

/**
 * Registers a tool definition with runtime validation.
 * @param {{ name: string, description: string, input_schema: Object, handler: Function }} toolDefinition
 */
export function registerTool(toolDefinition) {
  const { name, description, input_schema, handler } = toolDefinition;

  if (!name || !description || !input_schema || !handler) {
    throw new Error('Tool definition must include: name, description, input_schema, and handler');
  }
  if (toolRegistry.has(name)) {
    throw new Error(`Tool with name "${name}" is already registered`);
  }
  if (typeof handler !== 'function') {
    throw new Error('Tool handler must be a function');
  }

  toolRegistry.set(name, { name, description, input_schema, handler });
}

/**
 * Adapter 1: Anthropic Claude Messages API format
 */
export function getToolsForClaude() {
  return Array.from(toolRegistry.values()).map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.input_schema,
  }));
}

/**
 * Adapter 2: OpenAI Chat Completions API format
 * (shared by OpenAI, OpenRouter, Groq, and OpenAI-compatible local servers)
 */
export function getToolsForOpenAI() {
  return Array.from(toolRegistry.values()).map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema,
    },
  }));
}

/**
 * Recursively converts a JSON Schema object into Google Gemini's
 * OpenAPI Schema subset (uppercase types, whitelisted keys).
 */
function sanitizeSchemaForGemini(schema) {
  if (!schema || typeof schema !== 'object') return undefined;

  const result = {};

  if (schema.type) {
    result.type = String(schema.type).toUpperCase();
  }
  if (schema.description) {
    result.description = schema.description;
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    result.enum = schema.enum;
  }
  if (schema.properties && typeof schema.properties === 'object') {
    const props = {};
    for (const [key, val] of Object.entries(schema.properties)) {
      props[key] = sanitizeSchemaForGemini(val);
    }
    if (Object.keys(props).length > 0) {
      result.properties = props;
    }
  }
  if (Array.isArray(schema.required) && schema.required.length > 0) {
    result.required = schema.required;
  }
  if (schema.items) {
    result.items = sanitizeSchemaForGemini(schema.items);
  }

  return result;
}

/**
 * Adapter 3: Google Gemini generateContent API format
 */
export function getToolsForGemini() {
  const declarations = Array.from(toolRegistry.values()).map((tool) => {
    const decl = {
      name: tool.name,
      description: tool.description,
    };

    const props = tool.input_schema?.properties;
    if (props && Object.keys(props).length > 0) {
      decl.parameters = sanitizeSchemaForGemini(tool.input_schema);
    }

    return decl;
  });

  return declarations.length > 0 ? [{ functionDeclarations: declarations }] : [];
}

/**
 * Executes a registered tool call and returns a normalized envelope so the
 * agent loop can feed either results or structured errors back to the model.
 */
export async function executeTool(toolName, parameters = {}) {
  const tool = toolRegistry.get(toolName);

  if (!tool) {
    throw new Error(`Tool "${toolName}" is not registered`);
  }

  try {
    const result = await tool.handler(parameters);
    return { success: true, result, toolName };
  } catch (error) {
    return {
      success: false,
      error: error.message || 'Unknown error occurred during tool execution',
      toolName,
    };
  }
}
