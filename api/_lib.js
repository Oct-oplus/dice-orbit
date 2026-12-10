const crypto = require('crypto');

function getConfig(req) {
  const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();
  const GAME_SHORT_NAME = (process.env.GAME_SHORT_NAME || 'dice_orbit').trim();
  const SCORE_SECRET = (process.env.SCORE_SECRET || 'dev_secret_change_me').trim();

  let PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (!PUBLIC_URL && req && req.headers && req.headers.host) {
    const proto = req.headers['x-forwarded-proto'] || 'https';
    PUBLIC_URL = `${proto}://${req.headers.host}`;
  }
  if (!PUBLIC_URL && process.env.VERCEL_URL) {
    PUBLIC_URL = `https://${process.env.VERCEL_URL}`;
  }

  return { BOT_TOKEN, GAME_SHORT_NAME, SCORE_SECRET, PUBLIC_URL };
}

function signSession({ uid, cid, mid, imid }, secret) {
  const payload = `${uid || ''}:${cid || ''}:${mid || ''}:${imid || ''}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function verifySignature({ uid, cid, mid, imid, sig }, secret) {
  if (!uid || !sig) return false;
  const expected = signSession({ uid, cid, mid, imid }, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(sig), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function tgApi(botToken, method, body = {}) {
  if (!botToken) {
    throw new Error('BOT_TOKEN is not configured');
  }
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) {
    console.warn(`[Telegram API] ${method} failed:`, data.description);
  }
  return data;
}

async function handleTelegramUpdate(update, config) {
  const { BOT_TOKEN, GAME_SHORT_NAME, SCORE_SECRET, PUBLIC_URL } = config;

  // 1. /start or /play command in private chats or groups
  if (update.message && update.message.text) {
    const text = update.message.text.trim();
    if (/^\/(start|play)(@\w+)?(\s|$)/i.test(text)) {
      await tgApi(BOT_TOKEN, 'sendGame', {
        chat_id: update.message.chat.id,
        game_short_name: GAME_SHORT_NAME,
      });
    }
    return;
  }

  // 2. Inline query: typing @BotUsername in any Telegram group
  if (update.inline_query) {
    await tgApi(BOT_TOKEN, 'answerInlineQuery', {
      inline_query_id: update.inline_query.id,
      cache_time: 60,
      results: [
        {
          type: 'game',
          id: 'dice_orbit_game',
          game_short_name: GAME_SHORT_NAME,
        },
      ],
    });
    return;
  }

  // 3. Callback query: player tapped "Play" on the game card
  if (update.callback_query && update.callback_query.game_short_name) {
    const cq = update.callback_query;
    const uid = String(cq.from.id);
    const name = cq.from.first_name || 'Player';
    const imid = cq.inline_message_id ? String(cq.inline_message_id) : '';
    const cid = cq.message ? String(cq.message.chat.id) : '';
    const mid = cq.message ? String(cq.message.message_id) : '';

    const sig = signSession({ uid, cid, mid, imid }, SCORE_SECRET);
    const urlParams = new URLSearchParams({ uid, name, sig });
    if (imid) {
      urlParams.set('imid', imid);
    } else if (cid && mid) {
      urlParams.set('cid', cid);
      urlParams.set('mid', mid);
    }

    const gameUrl = `${PUBLIC_URL}/?${urlParams.toString()}`;
    await tgApi(BOT_TOKEN, 'answerCallbackQuery', {
      callback_query_id: cq.id,
      url: gameUrl,
    });
  }
}

module.exports = {
  getConfig,
  signSession,
  verifySignature,
  tgApi,
  handleTelegramUpdate,
};
