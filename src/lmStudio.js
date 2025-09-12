/**
 * LM Studio API client for interfacing with locally running models
 */

export class LMStudioClient {
  constructor(baseUrl = "http://localhost:1234/v1", apiKey = "lm-studio") {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
  }

  /**
   * Generate a completion using the specified model
   * @param {string} model - Model identifier in LM Studio
   * @param {Array} messages - Chat messages in OpenAI format
   * @param {Object} options - Generation options
   * @returns {Promise<string>} - Generated response
   */
  async generateCompletion(model, messages, options = {}) {
    const { temperature = 1.0, maxTokens = null, stream = false } = options;

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          ...(maxTokens ? { max_tokens: maxTokens } : {}),
          stream,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `LM Studio API error: ${response.status} ${response.statusText} - ${errorText}`,
        );
      }

      const data = await response.json();

      if (!data.choices || data.choices.length === 0) {
        throw new Error("No response generated from model");
      }

      return data.choices[0].message.content.trim();
    } catch (error) {
      console.error("Error calling LM Studio API:", error);
      throw error;
    }
  }

  /**
   * Get available models from LM Studio
   * @returns {Promise<Array>} - List of available models
   */
  async getModels() {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data = await response.json();
      return data.data || [];
    } catch (error) {
      console.error("Error fetching models:", error);
      return [];
    }
  }

  /**
   * Check if LM Studio is running and accessible
   * @returns {Promise<boolean>} - Whether LM Studio is accessible
   */
  async isHealthy() {
    try {
      const models = await this.getModels();
      return Array.isArray(models);
    } catch (error) {
      return false;
    }
  }

  /**
   * Prepare chat messages with proper formatting
   * @param {string} systemPrompt - System prompt for the model (can be empty)
   * @param {Array} chatHistory - Discord chat history
   * @param {string} currentMessage - Current user message
   * @returns {Array} - Formatted messages for the API
   */
  formatMessages(systemPrompt, chatHistory = [], currentMessage = null) {
    const messages = [];

    // Only add system prompt if provided
    if (systemPrompt && systemPrompt.trim()) {
      messages.push({
        role: "system",
        content: systemPrompt,
      });
    }

    // Add chat history as context
    for (const msg of chatHistory) {
      messages.push({
        role: msg.isBot ? "assistant" : "user",
        content: `${msg.username}: ${msg.content}`,
      });
    }

    // Add current message if provided
    if (currentMessage) {
      messages.push({
        role: "user",
        content: currentMessage,
      });
    }

    return messages;
  }

  /**
   * Estimate token count (rough approximation)
   * @param {string} text - Text to estimate tokens for
   * @returns {number} - Estimated token count
   */
  estimateTokens(text) {
    // Rough estimation: ~4 characters per token for most models
    return Math.ceil(text.length / 4);
  }

  /**
   * Truncate chat history to fit within context window
   * @param {Array} chatHistory - Chat history to truncate
   * @param {string} systemPrompt - System prompt
   * @param {string} currentMessage - Current message
   * @param {number} contextWindow - Model's context window size
   * @param {number} usageRatio - Percentage of context to use (0-1)
   * @returns {Array} - Truncated chat history
   */
  truncateHistory(
    chatHistory,
    systemPrompt,
    currentMessage,
    contextWindow,
    usageRatio = 0.5,
  ) {
    const maxTokens = Math.floor(contextWindow * usageRatio);

    // Reserve tokens for system prompt and current message
    const systemTokens = this.estimateTokens(systemPrompt);
    const currentTokens = currentMessage
      ? this.estimateTokens(currentMessage)
      : 0;
    const reservedTokens = systemTokens + currentTokens + 100; // Extra buffer

    const availableTokens = maxTokens - reservedTokens;

    if (availableTokens <= 0) {
      return [];
    }

    // Start from most recent messages and work backwards
    const truncatedHistory = [];
    let tokenCount = 0;

    for (let i = chatHistory.length - 1; i >= 0; i--) {
      const msg = chatHistory[i];
      const msgTokens = this.estimateTokens(`${msg.username}: ${msg.content}`);

      if (tokenCount + msgTokens > availableTokens) {
        break;
      }

      truncatedHistory.unshift(msg);
      tokenCount += msgTokens;
    }

    return truncatedHistory;
  }
}
