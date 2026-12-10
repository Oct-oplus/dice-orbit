const { getConfig, verifySignature, tgApi } = require('./_lib');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const config = getConfig(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { uid, cid = '', mid = '', imid = '', sig, score } = body;
    const numericScore = Math.floor(Number(score));

    if (!Number.isFinite(numericScore) || numericScore <= 0 || numericScore > 1000000) {
      return res.status(400).json({ ok: false, error: 'Invalid score' });
    }

    if (!verifySignature({ uid, cid, mid, imid, sig }, config.SCORE_SECRET)) {
      return res.status(403).json({ ok: false, error: 'Invalid session signature' });
    }

    const payload = {
      user_id: Number(uid),
      score: numericScore,
    };

    if (imid) {
      payload.inline_message_id = String(imid);
    } else if (cid && mid) {
      payload.chat_id = Number(cid);
      payload.message_id = Number(mid);
    } else {
      return res.status(400).json({ ok: false, error: 'Missing chat or inline message reference' });
    }

    const result = await tgApi(config.BOT_TOKEN, 'setGameScore', payload);
    return res.status(200).json({ ok: Boolean(result.ok), description: result.description || null });
  } catch (err) {
    console.error('[/api/score Error]:', err.message);
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
};
