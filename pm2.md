// Start the bot
pm2 start ecosystem.config.js

// Stop the bot
pm2 stop fatsobot

// Restart the bot
pm2 restart fatsobot

// View logs
pm2 logs fatsobot

// Monitor processes
pm2 monit

// View process status
pm2 status

// Auto-start on system boot
pm2 startup
pm2 save
