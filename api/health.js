const { getConfig } = require('./_lib');

module.exports = function handler(req, res) {
  const config = getConfig(req);
  res.status(200).json({
    ok: true,
    game: config.GAME_SHORT_NAME,
    botConfigured: Boolean(config.BOT_TOKEN),
    publicUrl: config.PUBLIC_URL,
  });
};
