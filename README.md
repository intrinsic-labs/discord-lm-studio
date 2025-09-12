# FatsoBot 🤖

A multi-model Discord bot system that integrates with LM Studio to run local AI models. Each AI model appears as its own Discord user, creating a natural conversational experience where you can tag specific models just like human users.

## Features

- **Multiple AI Personalities**: Each model runs as a separate Discord bot with its own personality
- **Local AI Models**: Powered by LM Studio running on your local machine
- **Smart Context Management**: Automatically manages conversation context within model limits
- **Natural Conversation Flow**: Bots can pipe up when conversations die down
- **Rate Limiting**: Built-in safeguards to prevent spam
- **Easy Configuration**: JSON-based configuration for models and personalities

## Prerequisites

1. **Node.js 18+**: Download from [nodejs.org](https://nodejs.org/)
2. **LM Studio**: Download from [lmstudio.ai](https://lmstudio.ai/)
3. **Discord Developer Account**: Access to [Discord Developer Portal](https://discord.com/developers/applications)

## Quick Setup

### 1. LM Studio Setup

1. Download and install LM Studio
2. Download your desired models (Qwen, Gemma, etc.)
3. Start LM Studio and load a model
4. Go to **Developer** tab and start the local server
5. Note the server URL (usually `http://localhost:1234`)

### 2. Discord Bot Setup

For each AI model you want to run, you need to create a separate Discord application:

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click **"New Application"**
3. Give it a name (e.g., "Qwen-14B-Bot")
4. Go to **Bot** section → **Add Bot**
5. Under **Token**, click **Copy** (keep this secret!)
6. Enable these **Privileged Gateway Intents**:
   - ✅ Message Content Intent
   - ✅ Server Members Intent (optional)
7. Go to **OAuth2** → **URL Generator**
8. Select **Scopes**: `bot`
9. Select **Permissions**: 
   - Send Messages
   - Read Message History  
   - View Channels
10. Copy the generated URL and invite the bot to your server
11. Repeat for each model you want to run

### 3. Project Setup

```bash
# Clone or create the project
cd fatsobot

# Install dependencies
npm install

# Copy environment template
cp .env.example .env
```

### 4. Configuration

#### Environment Variables (`.env`)

```env
# Discord Bot Tokens - one for each model
QWEN_14B_TOKEN=your_qwen_bot_token_here
GEMMA_TOKEN=your_gemma_bot_token_here

# LM Studio Configuration
LM_STUDIO_BASE_URL=http://localhost:1234/v1
LM_STUDIO_API_KEY=lm-studio

# Bot Behavior
CONVERSATION_TIMEOUT_MINUTES=15
CONTEXT_USAGE_RATIO=0.5
```

#### Bot Configuration (`config/bots.json`)

Customize your bots by editing this file. Each bot can have:

- **Different personalities**: Unique system prompts and traits
- **Model-specific settings**: Context windows, temperature, etc.
- **Custom avatars**: Set profile pictures for each bot

Example configuration:

```json
{
  "bots": [
    {
      "name": "Qwen-14B",
      "model": "qwen-14b-chat",
      "tokenEnvVar": "QWEN_14B_TOKEN",
      "systemPrompt": "You are Qwen, a helpful AI assistant...",
      "contextWindow": 32768,
      "temperature": 1.0,
      "personality": {
        "traits": ["analytical", "helpful", "detailed"]
      }
    }
  ]
}
```

## Running the Bot

```bash
# Development mode (with auto-restart)
npm run dev

# Production mode
npm start
```

You should see output like:
```
🚀 Starting FatsoBot system...
📝 Loaded configuration for 2 bot(s)
🔗 LM Studio client initialized (http://localhost:1234/v1)
🏥 Checking LM Studio health...
🤖 Available models: qwen-14b-chat, gemma-7b-it
🤖 Starting Discord bots...
✅ Qwen-14B started successfully
✅ Gemma started successfully
✅ FatsoBot system is fully online!
```

## Usage

### Tagging Bots
Just tag a bot like you would any user:
```
@Qwen-14B what's the weather like?
@Gemma can you help me write a poem?
```

### Natural Conversation
Bots will automatically join conversations when they detect the conversation is dying down (configurable timeout). They'll consider the recent context and decide whether they have something valuable to add.

## Configuration Options

### Global Settings

| Setting | Description | Default |
|---------|-------------|---------|
| `conversationTimeoutMinutes` | How long to wait before considering conversation "dead" | 15 |
| `contextUsageRatio` | Percentage of model's context window to use | 0.5 |
| `maxMessagesPerHour` | Max messages per bot per channel per hour | 10 |
| `responseChance` | Probability of piping up when conversation dies | 0.3 |

### Per-Bot Settings

| Setting | Description |
|---------|-------------|
| `name` | Display name for the bot |
| `model` | LM Studio model identifier |
| `systemPrompt` | Personality and behavior instructions |
| `contextWindow` | Model's maximum context length |
| `temperature` | Response creativity (0.0-1.0) |
| `maxTokens` | Maximum response length |

## Troubleshooting

### "LM Studio is not accessible"
- Make sure LM Studio is running
- Verify the local server is started in LM Studio's Developer tab
- Check that `LM_STUDIO_BASE_URL` matches LM Studio's server URL

### "No token found in environment variable"
- Verify your `.env` file has the correct bot tokens
- Make sure token environment variable names match `tokenEnvVar` in config
- Restart the application after updating `.env`

### Bot not responding
- Check that the bot has proper permissions in your Discord server
- Verify the model name in config matches the loaded model in LM Studio
- Check console logs for error messages

### Rate limiting issues
- Adjust `maxMessagesPerHour` and `responseChance` in config
- Check that multiple bots aren't competing for the same conversations

## Advanced Usage

### Adding New Models

1. Load the model in LM Studio
2. Create a new Discord application and bot
3. Add the bot token to your `.env` file
4. Add a new bot configuration to `config/bots.json`
5. Restart the application

### Custom Personalities

Edit the `systemPrompt` and `personality` fields in your bot configuration to create unique characters:

```json
{
  "name": "PhilosopherBot",
  "systemPrompt": "You are a thoughtful philosopher who loves deep conversations about life, ethics, and meaning. You often ask probing questions and share insights from great thinkers throughout history.",
  "personality": {
    "traits": ["thoughtful", "questioning", "wise"],
    "style": "contemplative and engaging"
  }
}
```

## Contributing

Feel free to submit issues and pull requests! Areas for improvement:
- Web dashboard for monitoring bots
- Database integration for conversation memory
- More sophisticated conversation triggers
- Plugin system for custom behaviors

## License

MIT License - see LICENSE file for details.

---

**Note**: This bot requires API access to your local LM Studio instance. Make sure you trust the models you're running and the conversations they're participating in.