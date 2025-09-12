/**
 * FatsoBot - Multi-model Discord bot system with LM Studio integration
 * Main application entry point
 */

import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { LMStudioClient } from "./lmStudio.js";
import { DiscordBot } from "./discordBot.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class FatsoBotManager {
  constructor() {
    this.bots = new Map();
    this.lmStudio = null;
    this.config = null;
    this.isShuttingDown = false;
  }

  /**
   * Initialize the bot manager
   */
  async initialize() {
    try {
      console.log("🚀 Starting FatsoBot system...");

      // Load configuration
      await this.loadConfig();

      // Initialize LM Studio client
      this.initializeLMStudio();

      // Check LM Studio health
      await this.checkLMStudioHealth();

      // Start all configured bots
      await this.startAllBots();

      // Setup graceful shutdown
      this.setupGracefulShutdown();

      console.log("✅ FatsoBot system is fully online!");
      console.log(`📊 Running ${this.bots.size} bot(s)`);
    } catch (error) {
      console.error("❌ Failed to initialize FatsoBot system:", error);
      process.exit(1);
    }
  }

  /**
   * Load configuration from file
   */
  async loadConfig() {
    try {
      const configPath = path.join(__dirname, "..", "config", "bots.json");
      const configData = await fs.readFile(configPath, "utf-8");
      this.config = JSON.parse(configData);

      console.log(
        `📝 Loaded configuration for ${this.config.bots.length} bot(s)`,
      );

      // Validate configuration
      this.validateConfig();
    } catch (error) {
      throw new Error(`Failed to load config: ${error.message}`);
    }
  }

  /**
   * Validate the loaded configuration
   */
  validateConfig() {
    if (!this.config || !this.config.bots || !Array.isArray(this.config.bots)) {
      throw new Error("Invalid config: bots array is required");
    }

    for (const botConfig of this.config.bots) {
      if (!botConfig.name || !botConfig.model || !botConfig.tokenEnvVar) {
        throw new Error(
          `Invalid bot config: name, model, and tokenEnvVar are required`,
        );
      }

      if (!process.env[botConfig.tokenEnvVar]) {
        console.warn(
          `⚠️  Warning: Token not found for ${botConfig.name} (${botConfig.tokenEnvVar})`,
        );
      }
    }
  }

  /**
   * Initialize LM Studio client
   */
  initializeLMStudio() {
    const baseUrl =
      process.env.LM_STUDIO_BASE_URL || "http://localhost:1234/v1";
    const apiKey = process.env.LM_STUDIO_API_KEY || "lm-studio";

    this.lmStudio = new LMStudioClient(baseUrl, apiKey);
    console.log(`🔗 LM Studio client initialized (${baseUrl})`);
  }

  /**
   * Check if LM Studio is healthy and accessible
   */
  async checkLMStudioHealth() {
    console.log("🏥 Checking LM Studio health...");

    const isHealthy = await this.lmStudio.isHealthy();
    if (!isHealthy) {
      throw new Error(
        "LM Studio is not accessible. Make sure it's running and the API server is enabled.",
      );
    }

    // List available models
    const models = await this.lmStudio.getModels();
    console.log(`🤖 Available models: ${models.map((m) => m.id).join(", ")}`);

    // Check if configured models are available
    for (const botConfig of this.config.bots) {
      const modelExists = models.some((m) => m.id === botConfig.model);
      if (!modelExists) {
        console.warn(
          `⚠️  Model "${botConfig.model}" not found in LM Studio for bot "${botConfig.name}"`,
        );
      }
    }
  }

  /**
   * Start all configured bots
   */
  async startAllBots() {
    console.log("🤖 Starting Discord bots...");

    const startPromises = this.config.bots.map(async (botConfig) => {
      try {
        // Skip if token is not available
        if (!process.env[botConfig.tokenEnvVar]) {
          console.warn(`⏭️  Skipping ${botConfig.name}: no token found`);
          return;
        }

        const bot = new DiscordBot(botConfig, this.lmStudio);
        await bot.start();
        this.bots.set(botConfig.name, bot);

        console.log(`✅ ${botConfig.name} started successfully`);
      } catch (error) {
        console.error(`❌ Failed to start ${botConfig.name}:`, error.message);
        // Continue with other bots even if one fails
      }
    });

    await Promise.all(startPromises);

    if (this.bots.size === 0) {
      throw new Error("No bots were successfully started");
    }
  }

  /**
   * Stop all bots gracefully
   */
  async shutdown() {
    if (this.isShuttingDown) return;

    this.isShuttingDown = true;
    console.log("🛑 Shutting down FatsoBot system...");

    const shutdownPromises = Array.from(this.bots.values()).map(async (bot) => {
      try {
        await bot.stop();
      } catch (error) {
        console.error("Error stopping bot:", error);
      }
    });

    await Promise.all(shutdownPromises);
    console.log("👋 FatsoBot system shutdown complete");
    process.exit(0);
  }

  /**
   * Setup graceful shutdown handlers
   */
  setupGracefulShutdown() {
    const shutdownEvents = ["SIGINT", "SIGTERM", "SIGUSR2"];

    shutdownEvents.forEach((event) => {
      process.on(event, async () => {
        console.log(`\n📡 Received ${event}, shutting down gracefully...`);
        await this.shutdown();
      });
    });

    // Handle uncaught exceptions
    process.on("uncaughtException", (error) => {
      console.error("💥 Uncaught Exception:", error);
      this.shutdown();
    });

    process.on("unhandledRejection", (reason, promise) => {
      console.error("💥 Unhandled Rejection at:", promise, "reason:", reason);
      this.shutdown();
    });
  }

  /**
   * Get status information about running bots
   */
  getStatus() {
    const status = {
      botsRunning: this.bots.size,
      bots: Array.from(this.bots.entries()).map(([name, bot]) => ({
        name,
        isInitialized: bot.isInitialized,
        userId: bot.client?.user?.id,
        username: bot.client?.user?.username,
      })),
      lmStudioConnected: this.lmStudio !== null,
    };

    return status;
  }
}

// Create and start the bot manager
const manager = new FatsoBotManager();

// Handle immediate startup
manager.initialize().catch((error) => {
  console.error("💥 Fatal error during startup:", error);
  process.exit(1);
});

// Export for potential testing or external access
export default manager;
