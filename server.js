require('dotenv').config();
const path = require('path');
const express = require('express');
const { getConfig, handleTelegramUpdate } = require('./api/_lib');
const scoreHandler = require('./api/score');
const webhookHandler = require('./api/webhook');
const setupWebhookHandler = require('./api/setup-webhook');
const healthHandler = require('./api/health');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/score', scoreHandler);
app.all('/api/webhook', webhookHandler);
app.get('/api/setup-webhook', setupWebhookHandler);
app.get('/api/health', healthHandler);
app.get('/health', healthHandler);

const PORT = Number(process.env.PORT || 3000);
const config = getConfig();

let pollingOffset = 0;
async function pollUpdates() {
  if (!config.BOT_TOKEN) return;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${config.BOT_TOKEN}/getUpdates?timeout=25&offset=${pollingOffset}`
    );
    const data = await res.json();
    if (data.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        pollingOffset = update.update_id + 1;
        handleTelegramUpdate(update, config).catch((err) =>
          console.error('[Bot Update Error]:', err.message)
        );
      }
    }
  } catch (err) {
    console.error('[Polling Error]:', err.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
  setImmediate(pollUpdates);
}

app.listen(PORT, () => {
  console.log(`Dice Orbit local server running at http://localhost:${PORT}`);
  if (config.BOT_TOKEN) {
    console.log(`Telegram Bot polling started for game "${config.GAME_SHORT_NAME}"`);
    pollUpdates();
  } else {
    console.log('Running in Web preview mode (set BOT_TOKEN in .env to enable Telegram Bot).');
  }
});
