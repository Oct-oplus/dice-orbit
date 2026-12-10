const { getConfig, handleTelegramUpdate } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({ ok: true, message: 'Dice Orbit Telegram Webhook is active' });
  }

  try {
    const config = getConfig(req);
    if (!config.BOT_TOKEN) {
      return res.status(500).json({ ok: false, error: 'BOT_TOKEN not configured' });
    }

    const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (update) {
      await handleTelegramUpdate(update, config);
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[Webhook Error]:', err.message);
    return res.status(200).json({ ok: false });
  }
};
