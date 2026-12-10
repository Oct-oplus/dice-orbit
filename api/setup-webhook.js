const { getConfig, tgApi } = require('./_lib');

module.exports = async function handler(req, res) {
  try {
    const config = getConfig(req);
    if (!config.BOT_TOKEN) {
      return res.status(400).json({
        ok: false,
        error: 'Set BOT_TOKEN in your Vercel Environment Variables first.',
      });
    }

    if (!config.PUBLIC_URL || !config.PUBLIC_URL.startsWith('https://')) {
      return res.status(400).json({
        ok: false,
        error: 'Open this endpoint over HTTPS on your deployed Vercel URL.',
      });
    }

    const webhookUrl = `${config.PUBLIC_URL}/api/webhook`;
    const result = await tgApi(config.BOT_TOKEN, 'setWebhook', {
      url: webhookUrl,
      allowed_updates: ['message', 'inline_query', 'callback_query'],
    });

    return res.status(200).json({
      ok: Boolean(result.ok),
      webhookUrl,
      gameShortName: config.GAME_SHORT_NAME,
      telegramResponse: result,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
