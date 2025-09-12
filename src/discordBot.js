/**
 * Discord bot manager for individual model instances
 */

import { Client, GatewayIntentBits, Events } from "discord.js";

export class DiscordBot {
  constructor(config, lmStudioClient) {
    this.config = config;
    this.lmStudio = lmStudioClient;
    this.client = null;
    this.lastActivity = new Map(); // Track last activity per channel
    this.messageCount = new Map(); // Track messages per hour per channel
    this.isInitialized = false;
  }

  /**
   * Initialize and start the Discord bot
   */
  async start() {
    try {
      this.client = new Client({
        intents: [
          GatewayIntentBits.Guilds,
          GatewayIntentBits.GuildMessages,
          GatewayIntentBits.MessageContent,
          GatewayIntentBits.GuildMembers,
        ],
      });

      this.setupEventHandlers();

      const token = process.env[this.config.tokenEnvVar];
      if (!token) {
        throw new Error(
          `No token found in environment variable: ${this.config.tokenEnvVar}`,
        );
      }

      await this.client.login(token);
      this.isInitialized = true;
      console.log(`✅ ${this.config.name} bot is online!`);
    } catch (error) {
      console.error(`❌ Failed to start ${this.config.name} bot:`, error);
      throw error;
    }
  }

  /**
   * Stop the Discord bot
   */
  async stop() {
    if (this.client) {
      await this.client.destroy();
      this.isInitialized = false;
      console.log(`🛑 ${this.config.name} bot stopped`);
    }
  }

  /**
   * Set up Discord event handlers
   */
  setupEventHandlers() {
    this.client.once(Events.Ready, () => {
      console.log(
        `🤖 ${this.config.name} is ready! Logged in as ${this.client.user.tag}`,
      );
    });

    this.client.on(Events.MessageCreate, async (message) => {
      try {
        await this.handleMessage(message);
      } catch (error) {
        console.error(`Error handling message for ${this.config.name}:`, error);
      }
    });

    this.client.on(Events.Error, (error) => {
      console.error(`Discord client error for ${this.config.name}:`, error);
    });
  }

  /**
   * Handle incoming Discord messages
   */
  async handleMessage(message) {
    // Ignore messages from bots (including ourselves)
    if (message.author.bot) return;

    // Ignore DMs for now
    if (!message.guild) return;

    // Check if bot is mentioned
    const isMentioned = message.mentions.has(this.client.user);

    // Update last activity for this channel
    this.lastActivity.set(message.channelId, Date.now());

    // Respond if mentioned
    if (isMentioned) {
      await this.respondToMessage(message, true);
      return;
    }

    // Check if we should pipe up based on conversation dying down
    await this.considerPipingUp(message);
  }

  /**
   * Generate a response to a message
   */
  async respondToMessage(message, isMentioned = false) {
    try {
      // Show typing indicator
      await message.channel.sendTyping();

      // Get chat history
      const chatHistory = await this.getChatHistory(message.channel);

      // Prepare the prompt
      let currentMessage = "";
      if (isMentioned) {
        // Remove the mention from the message content
        currentMessage = message.content
          .replace(`<@${this.client.user.id}>`, "")
          .trim();
        currentMessage = `${message.author.displayName}: ${currentMessage}`;
      }

      // Truncate history to fit context window (use 50% by default)
      const truncatedHistory = this.lmStudio.truncateHistory(
        chatHistory,
        "",
        currentMessage,
        8192,
        0.5,
      );

      // Format messages for the API (no system prompt)
      const messages = this.lmStudio.formatMessages(
        "",
        truncatedHistory,
        currentMessage,
      );

      // Generate response with vanilla settings
      const response = await this.lmStudio.generateCompletion(
        this.config.model,
        messages,
        {
          temperature: 1.0,
        },
      );

      // Format thinking tags and send response
      const formattedResponse = this.formatThinkingTags(response);
      await this.sendResponse(message.channel, formattedResponse);

      // Update activity tracking
      this.updateMessageCount(message.channelId);
    } catch (error) {
      console.error(
        `Error generating response for ${this.config.name}:`,
        error,
      );

      // Send a friendly error message
      const errorMessages = [
        "Hmm, I'm having trouble thinking right now. Give me a moment!",
        "Sorry, my brain is buffering. Try again in a sec?",
        "Oops, something went wrong on my end. Mind trying that again?",
      ];
      const randomError =
        errorMessages[Math.floor(Math.random() * errorMessages.length)];

      await message.channel.send(randomError);
    }
  }

  /**
   * Consider whether to pipe up in conversation
   */
  async considerPipingUp(message) {
    const channelId = message.channelId;
    const now = Date.now();
    const lastActivity = this.lastActivity.get(channelId) || 0;
    const timeSinceActivity = now - lastActivity;

    const conversationTimeout =
      (parseInt(process.env.CONVERSATION_TIMEOUT_MINUTES) || 3) * 60 * 1000;

    // Don't pipe up if conversation is still active
    if (timeSinceActivity < conversationTimeout) return;

    // Check rate limiting
    if (!this.canSendMessage(channelId)) return;

    // Random chance to pipe up
    const globalSettings = this.getGlobalSettings();
    if (Math.random() > globalSettings.responseChance) return;

    // Get recent context to see if we have something to add
    const chatHistory = await this.getChatHistory(message.channel, 5); // Last 5 messages

    if (chatHistory.length === 0) return;

    // Create a prompt for the bot to decide if it wants to contribute
    const contextSummary = chatHistory
      .map((msg) => `${msg.username}: ${msg.content}`)
      .join("\n");

    const pipeUpPrompt = `Based on this recent conversation:\n\n${contextSummary}\n\nWould you like to add something to this conversation? If yes, respond naturally. If no, respond with "SKIP".`;

    try {
      const messages = this.lmStudio.formatMessages(
        "You can choose to join conversations when you have something valuable to add.",
        [],
        pipeUpPrompt,
      );

      const response = await this.lmStudio.generateCompletion(
        this.config.model,
        messages,
        {
          temperature: 1.0,
        },
      );

      // If the model doesn't want to skip, send the response
      if (response && !response.toUpperCase().includes("SKIP")) {
        const formattedResponse = this.formatThinkingTags(response);
        await this.sendResponse(message.channel, formattedResponse);
        this.updateMessageCount(channelId);
      }
    } catch (error) {
      console.error(
        `Error considering pipe-up for ${this.config.name}:`,
        error,
      );
    }
  }

  /**
   * Get chat history from a Discord channel
   */
  async getChatHistory(channel, limit = 50) {
    try {
      const messages = await channel.messages.fetch({ limit });
      const history = [];

      // Convert Discord messages to our format, newest first
      messages.reverse().forEach((msg) => {
        // Skip system messages but KEEP bot messages
        if (msg.system) return;

        // Skip empty messages
        if (!msg.content.trim()) return;

        history.push({
          username: msg.author.displayName || msg.author.username,
          content: msg.content,
          timestamp: msg.createdTimestamp,
          isBot: msg.author.bot,
        });
      });
      //console.log(history);
      return history;
    } catch (error) {
      console.error("Error fetching chat history:", error);
      return [];
    }
  }

  /**
   * Send response, splitting into multiple messages if needed
   */
  async sendResponse(channel, response) {
    const maxLength = 2000; // Discord message limit

    if (response.length <= maxLength) {
      await channel.send(response);
      return;
    }

    // Split into multiple messages
    const chunks = this.splitMessage(response, maxLength);
    for (const chunk of chunks) {
      await channel.send(chunk);
      // Small delay between chunks
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  /**
   * Split a long message into chunks, preserving code block formatting
   */
  splitMessage(text, maxLength) {
    const chunks = [];
    let currentChunk = "";

    // Check if we're inside a code block
    let inCodeBlock = false;
    const lines = text.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineWithNewline = line + (i < lines.length - 1 ? "\n" : "");

      // Check if this line starts or ends a code block
      if (line.trim() === "```") {
        inCodeBlock = !inCodeBlock;
      }

      // If adding this line would exceed the limit
      if ((currentChunk + lineWithNewline).length > maxLength) {
        if (currentChunk) {
          // If we're in a code block, close it properly
          if (inCodeBlock && !currentChunk.trim().endsWith("```")) {
            currentChunk += "\n```";
          }
          chunks.push(currentChunk.trim());

          // Start new chunk
          currentChunk = "";
          // If we were in a code block, start the new chunk with opening
          if (inCodeBlock && line.trim() !== "```") {
            currentChunk = "```\n";
          }
        }

        // If even a single line is too long, split by words
        if (lineWithNewline.length > maxLength) {
          const words = line.split(" ");
          for (const word of words) {
            const wordWithSpace =
              (currentChunk && !currentChunk.endsWith("\n") ? " " : "") + word;
            if ((currentChunk + wordWithSpace).length > maxLength) {
              if (currentChunk) {
                if (inCodeBlock && !currentChunk.trim().endsWith("```")) {
                  currentChunk += "\n```";
                }
                chunks.push(currentChunk.trim());
                currentChunk = inCodeBlock ? "```\n" + word : word;
              } else {
                chunks.push(word);
              }
            } else {
              currentChunk += wordWithSpace;
            }
          }
          if (i < lines.length - 1) currentChunk += "\n";
        } else {
          currentChunk += lineWithNewline;
        }
      } else {
        currentChunk += lineWithNewline;
      }
    }

    if (currentChunk) {
      // Close any open code blocks
      if (inCodeBlock && !currentChunk.trim().endsWith("```")) {
        currentChunk += "\n```";
      }
      chunks.push(currentChunk.trim());
    }

    return chunks;
  }

  /**
   * Check if bot can send a message based on rate limits
   */
  canSendMessage(channelId) {
    const now = Date.now();
    const hourAgo = now - 60 * 60 * 1000;

    if (!this.messageCount.has(channelId)) {
      this.messageCount.set(channelId, []);
    }

    const messages = this.messageCount.get(channelId);

    // Remove messages older than an hour
    const recentMessages = messages.filter((timestamp) => timestamp > hourAgo);
    this.messageCount.set(channelId, recentMessages);

    const globalSettings = this.getGlobalSettings();
    return recentMessages.length < globalSettings.maxMessagesPerHour;
  }

  /**
   * Update message count for rate limiting
   */
  updateMessageCount(channelId) {
    const now = Date.now();

    if (!this.messageCount.has(channelId)) {
      this.messageCount.set(channelId, []);
    }

    this.messageCount.get(channelId).push(now);
  }

  /**
   * Format thinking tags as Discord code blocks
   */
  formatThinkingTags(text) {
    if (!text) return text;

    // Replace <think>...</think> and <thinking>...</thinking> with code blocks
    let formatted = text.replace(
      /<think>([\s\S]*?)<\/think>/gi,
      (match, content) => {
        return "```\n" + content.trim() + "\n```";
      },
    );

    formatted = formatted.replace(
      /<thinking>([\s\S]*?)<\/thinking>/gi,
      (match, content) => {
        return "```\n" + content.trim() + "\n```";
      },
    );

    return formatted;
  }

  /**
   * Get global settings (hardcoded defaults)
   */
  getGlobalSettings() {
    return {
      conversationTimeoutMinutes: 3,
      maxMessagesPerHour: 10,
      responseChance: 0.3,
      minMessageGapMinutes: 2,
    };
  }
}
