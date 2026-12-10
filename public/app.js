/* ============================================================
   Dice Orbit — Game Engine, Circular Math, Canvas FX & WAV Audio
   ============================================================ */

(() => {
  const TOTAL_NODES = 12;
  const START_INDEX = 0;  // Top of the circle (12 o'clock)
  const FINISH_INDEX = 6; // Bottom of the circle (6 o'clock)

  // 1. Configure Telegram WebApp dark chrome if opened inside Telegram
  if (window.Telegram && window.Telegram.WebApp) {
    try {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();
      if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor('#09081b');
      if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor('#09081b');
    } catch (_) {}
  }

  // 2. Read HMAC-signed Telegram session parameters from the URL query string
  const params = new URLSearchParams(window.location.search);
  const tgSession = {
    uid: params.get('uid') || '',
    cid: params.get('cid') || '',
    mid: params.get('mid') || '',
    imid: params.get('imid') || '',
    sig: params.get('sig') || '',
    name: params.get('name') || 'You',
  };
  const isTelegramLinked = Boolean(
    tgSession.uid && tgSession.sig && (tgSession.imid || (tgSession.cid && tgSession.mid))
  );

  // 3. Centralized Game State (Single Source of Truth)
  const state = {
    pos: START_INDEX,
    turn: 1,            // 1 = clockwise (+1), 2 = counter-clockwise (-1)
    vsBot: true,        // Locked to true in Telegram; toggleable on Web
    isAnimating: false, // Prevents double-clicks during dice roll / hop animation
    soundOn: true,
    p1Wins: 0,
    p2Wins: 0,
    streak: 0,
    sessionScore: 0,
    bestScore: Number(localStorage.getItem('dice_orbit_best_score') || 0),
    p1TurnsInRound: 0,
    finished: false,
  };

  // DOM References
  const stage = document.getElementById('gameStage');
  const modeSwitcher = document.getElementById('modeSwitcher');
  const modeBotBtn = document.getElementById('modeBotBtn');
  const modeFriendBtn = document.getElementById('modeFriendBtn');
  const boardNodesEl = document.getElementById('boardNodes');
  const tokenEl = document.getElementById('gameToken');
  const diceBtn = document.getElementById('diceBtn');
  const diceFace = document.getElementById('diceFace');
  const diceHint = document.getElementById('diceHint');
  const cardP1 = document.getElementById('cardP1');
  const cardP2 = document.getElementById('cardP2');
  const playerNameText = document.getElementById('playerNameText');
  const p2NameText = document.getElementById('p2NameText');
  const p1Meta = document.getElementById('p1Meta');
  const p2Meta = document.getElementById('p2Meta');
  const p1WinsEl = document.getElementById('p1Wins');
  const p2WinsEl = document.getElementById('p2Wins');
  const sessionScoreEl = document.getElementById('sessionScoreEl');
  const streakEl = document.getElementById('streakEl');
  const statusBar = document.getElementById('statusBar');
  const statusText = document.getElementById('statusText');
  const verticalStepsEl = document.getElementById('verticalSteps');
  const resultModal = document.getElementById('resultModal');
  const modalBadge = document.getElementById('modalBadge');
  const modalTitle = document.getElementById('modalTitle');
  const modalSub = document.getElementById('modalSub');
  const scoreBreakdown = document.getElementById('scoreBreakdown');
  const syncBadge = document.getElementById('syncBadge');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const shareScoreBtn = document.getElementById('shareScoreBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const resetBtn = document.getElementById('resetBtn');

  if (isTelegramLinked) {
    modeSwitcher.classList.add('is-hidden');
  }
  playerNameText.textContent = tgSession.name;

  const nodeCoords = [];
  const nodeElements = [];

  // ============================================================
  // Procedural PCM WAV Audio Engine (iOS & Android Compatible)
  // Generates binary RIFF/WAVE audio in memory as Base64 data URIs
  // so HTML5 <audio> plays reliably even on iPhone Silent Mode.
  // ============================================================
  if (navigator.audioSession) {
    try {
      navigator.audioSession.type = 'playback';
    } catch (_) {}
  }

  function buildWavDataUri(notes, sampleRate = 22050) {
    let totalSamples = 0;
    for (const n of notes) {
      const endSample = Math.ceil(((n.delay || 0) + n.dur) * sampleRate);
      if (endSample > totalSamples) totalSamples = endSample;
    }

    const numSamples = Math.max(1, totalSamples);
    const dataSize = numSamples * 2; // 16-bit PCM = 2 bytes per sample
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    // Standard 44-byte WAV header
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);          // Audio format: 1 = PCM
    view.setUint16(22, 1, true);          // Channels: 1 = Mono
    view.setUint32(24, sampleRate, true); // Sample rate
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);         // Bits per sample
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const mix = new Float32Array(numSamples);
    for (const n of notes) {
      const start = Math.floor((n.delay || 0) * sampleRate);
      const len = Math.floor(n.dur * sampleRate);
      const vol = n.vol ?? 0.35;
      const wave = n.type || 'sine';
      for (let i = 0; i < len && start + i < numSamples; i++) {
        const t = i / sampleRate;
        const env = Math.min(1, i / (sampleRate * 0.012)) * Math.pow(1 - i / len, 1.8);
        const phase = 2 * Math.PI * n.freq * t;
        const sample = wave === 'triangle'
          ? (2 / Math.PI) * Math.asin(Math.sin(phase))
          : Math.sin(phase);
        mix[start + i] += sample * vol * env;
      }
    }

    for (let i = 0; i < numSamples; i++) {
      const clamped = Math.max(-1, Math.min(1, mix[i]));
      view.setInt16(44 + i * 2, clamped * 32767, true);
    }

    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return `data:audio/wav;base64,${btoa(binary)}`;
  }

  const SFX = {
    tick: buildWavDataUri([{ freq: 480, dur: 0.055, type: 'triangle', vol: 0.25 }]),
    hops: [440, 493.88, 587.33, 659.25, 783.99, 880].map((freq) =>
      buildWavDataUri([
        { freq, dur: 0.18, type: 'sine', vol: 0.32 },
        { freq: freq * 2, dur: 0.12, type: 'sine', vol: 0.1 },
      ])
    ),
    blocked: buildWavDataUri([
      { freq: 290, dur: 0.14, type: 'triangle', vol: 0.32, delay: 0 },
      { freq: 210, dur: 0.22, type: 'triangle', vol: 0.32, delay: 0.11 },
    ]),
    victory: buildWavDataUri([
      { freq: 523.25, dur: 0.35, type: 'sine', vol: 0.32, delay: 0 },
      { freq: 659.25, dur: 0.35, type: 'sine', vol: 0.32, delay: 0.09 },
      { freq: 783.99, dur: 0.35, type: 'sine', vol: 0.32, delay: 0.18 },
      { freq: 1046.5, dur: 0.48, type: 'sine', vol: 0.36, delay: 0.27 },
    ]),
    defeat: buildWavDataUri([
      { freq: 392, dur: 0.22, type: 'triangle', vol: 0.3, delay: 0 },
      { freq: 349.23, dur: 0.22, type: 'triangle', vol: 0.3, delay: 0.12 },
      { freq: 293.66, dur: 0.3, type: 'triangle', vol: 0.3, delay: 0.24 },
    ]),
    silent: buildWavDataUri([{ freq: 440, dur: 0.02, vol: 0 }]),
  };

  // Reusable pool of 4 HTMLAudioElements (prevents overlapping sound cutoffs)
  const audioPool = Array.from({ length: 4 }, () => {
    const a = new Audio();
    a.preload = 'auto';
    a.playsInline = true;
    return a;
  });
  let poolIndex = 0;
  let audioUnlocked = false;

  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    for (const a of audioPool) {
      a.src = SFX.silent;
      a.play().then(() => {
        a.pause();
        a.currentTime = 0;
      }).catch(() => {});
    }
  }

  window.addEventListener('touchstart', unlockAudio, { passive: true, once: true });
  window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });

  function playWav(dataUri) {
    if (!state.soundOn) return;
    try {
      const a = audioPool[poolIndex];
      poolIndex = (poolIndex + 1) % audioPool.length;
      a.pause();
      a.src = dataUri;
      a.currentTime = 0;
      a.play().catch(() => {});
    } catch (_) {}
  }

  const playDiceTick = () => playWav(SFX.tick);
  const playHop = (stepIdx) => playWav(SFX.hops[stepIdx % SFX.hops.length]);
  const playBlocked = () => playWav(SFX.blocked);
  const playVictory = () => playWav(SFX.victory);
  const playDefeat = () => playWav(SFX.defeat);

  // ============================================================
  // Canvas 2D Bioluminescent Particle System (60fps Animation Loop)
  // ============================================================
  const canvas = document.getElementById('particleCanvas');
  const ctx = canvas.getContext('2d');
  const BLOOM_COLORS = ['#f5b8d9', '#b998ff', '#6ea8ff', '#ffffff'];
  let particles = [];
  let burstParticles = [];

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initAmbientParticles() {
    particles = [];
    const rect = stage.getBoundingClientRect();
    for (let i = 0; i < 34; i++) {
      particles.push({
        x: Math.random() * rect.width,
        y: Math.random() * rect.height,
        r: Math.random() * 2 + 0.6,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -Math.random() * 0.25 - 0.06,
        alpha: Math.random() * 0.55 + 0.15,
        phase: Math.random() * Math.PI * 2,
        color: BLOOM_COLORS[i % BLOOM_COLORS.length],
      });
    }
  }

  function spawnBurst(xPct, yPct, count = 14) {
    const stageRect = stage.getBoundingClientRect();
    const boardRect = document.getElementById('board').getBoundingClientRect();
    const cx = boardRect.left - stageRect.left + (xPct / 100) * boardRect.width;
    const cy = boardRect.top - stageRect.top + (yPct / 100) * boardRect.height;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = Math.random() * 2.2 + 0.9;
      burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: Math.random() * 2.4 + 1.1,
        life: 1,
        decay: Math.random() * 0.025 + 0.02,
        color: BLOOM_COLORS[i % BLOOM_COLORS.length],
      });
    }
  }

  function renderParticles() {
    const rect = stage.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.phase += 0.025;
      if (p.y < -10) { p.y = rect.height + 10; p.x = Math.random() * rect.width; }
      if (p.x < -10) p.x = rect.width + 10;
      if (p.x > rect.width + 10) p.x = -10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fill();
    }

    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const b = burstParticles[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.96;
      b.vy *= 0.96;
      b.life -= b.decay;
      if (b.life <= 0) {
        burstParticles.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * b.life, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = b.life;
      ctx.shadowBlur = 10;
      ctx.shadowColor = b.color;
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    requestAnimationFrame(renderParticles);
  }

  // ============================================================
  // Build 12-Node Circular Board Using Polar Coordinates
  // ============================================================
  function buildBoard() {
    boardNodesEl.innerHTML = '';
    nodeCoords.length = 0;
    nodeElements.length = 0;

    const radiusPct = 38.4;

    for (let i = 0; i < TOTAL_NODES; i++) {
      // Polar to Cartesian: start at -90deg (top) and step 30deg clockwise
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / TOTAL_NODES;
      const xPct = 50 + radiusPct * Math.cos(angle);
      const yPct = 50 + radiusPct * Math.sin(angle);
      nodeCoords.push({ xPct, yPct });

      const node = document.createElement('div');
      node.className = 'node';
      node.style.left = `${xPct}%`;
      node.style.top = `${yPct}%`;
      node.dataset.index = i;

      if (i === START_INDEX) {
        node.classList.add('node--start');
        node.innerHTML = `
          <span class="node__sublabel">START</span>
          <span class="node__start-icon">↔</span>
        `;
      } else if (i === FINISH_INDEX) {
        node.classList.add('node--finish');
        node.innerHTML = `
          <svg class="finish-portal-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle cx="32" cy="32" r="24" stroke="#f5b8d9" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.75"/>
            <path d="M32 10 L36.5 27.5 L54 32 L36.5 36.5 L32 54 L27.5 36.5 L10 32 L27.5 27.5 Z" fill="url(#portalStarGrad)" opacity="0.92"/>
            <circle cx="32" cy="32" r="6" fill="#fff6e6"/>
            <defs>
              <radialGradient id="portalStarGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#ffffff"/>
                <stop offset="55%" stop-color="#f5b8d9"/>
                <stop offset="100%" stop-color="#7ab6ff"/>
              </radialGradient>
            </defs>
          </svg>
          <span class="node__finish-label">FINISH</span>
        `;
      } else if (i >= 1 && i <= 5) {
        node.classList.add('node--p1-side');
        node.innerHTML = `<span class="node__num">${i}</span>`;
      } else {
        node.classList.add('node--p2-side');
        node.innerHTML = `<span class="node__num">${TOTAL_NODES - i}</span>`;
      }

      boardNodesEl.appendChild(node);
      nodeElements.push(node);
    }
  }

  // ============================================================
  // Submit Signed Score to Telegram Backend
  // ============================================================
  async function submitScoreToTelegram(score) {
    if (!isTelegramLinked) {
      syncBadge.textContent = `Personal Best saved locally: ${state.bestScore}`;
      syncBadge.classList.add('is-muted');
      return;
    }

    syncBadge.textContent = 'Syncing score to Telegram leaderboard...';
    syncBadge.classList.remove('is-muted');

    try {
      const res = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: tgSession.uid,
          cid: tgSession.cid,
          mid: tgSession.mid,
          imid: tgSession.imid,
          sig: tgSession.sig,
          score,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        syncBadge.textContent = 'Score updated on the Telegram group leaderboard!';
      } else if (data.description && /BOT_SCORE_NOT_MODIFIED/i.test(data.description)) {
        syncBadge.textContent = 'Score saved (your previous Telegram high score is higher)';
        syncBadge.classList.add('is-muted');
      } else {
        syncBadge.textContent = `Could not sync score: ${data.error || data.description || res.status}`;
        syncBadge.classList.add('is-muted');
      }
    } catch {
      syncBadge.textContent = 'Could not reach Telegram score server';
      syncBadge.classList.add('is-muted');
    }
  }

  // ============================================================
  // Circular Modulo Distance Math & HUD Sync
  // ============================================================
  function getDistToFinish(pos, player) {
    // Player 1 moves clockwise (+1), Player 2 moves counter-clockwise (-1)
    if (player === 1) {
      return (FINISH_INDEX - pos + TOTAL_NODES) % TOTAL_NODES;
    }
    return (pos - FINISH_INDEX + TOTAL_NODES) % TOTAL_NODES;
  }

  function positionToken(index, animateHop = false) {
    const coord = nodeCoords[index];
    tokenEl.style.left = `${coord.xPct}%`;
    tokenEl.style.top = `${coord.yPct}%`;

    nodeElements.forEach((el, idx) => {
      el.classList.toggle('is-current', idx === index);
    });

    if (animateHop) {
      tokenEl.classList.remove('is-hopping');
      void tokenEl.offsetWidth; // Force reflow so CSS keyframe replays cleanly
      tokenEl.classList.add('is-hopping');
      spawnBurst(coord.xPct, coord.yPct, 10);
    }
  }

  function getActiveName(player) {
    if (player === 1) return state.vsBot ? tgSession.name : 'Player 1';
    return state.vsBot ? 'Bot' : 'Player 2';
  }

  function updateHUD(customMessage = null, isAlert = false) {
    stage.dataset.turn = String(state.turn);
    cardP1.classList.toggle('is-active', state.turn === 1);
    cardP2.classList.toggle('is-active', state.turn === 2);

    const d1 = getDistToFinish(state.pos, 1);
    const d2 = getDistToFinish(state.pos, 2);

    playerNameText.textContent = getActiveName(1);
    p2NameText.textContent = getActiveName(2);
    p1Meta.textContent = d1 === 0 ? 'Finished!' : `${d1} ${d1 === 1 ? 'step' : 'steps'} left`;
    p2Meta.textContent = d2 === 0 ? 'Finished!' : `${d2} ${d2 === 1 ? 'step' : 'steps'} left`;
    p1WinsEl.textContent = state.p1Wins;
    p2WinsEl.textContent = state.p2Wins;
    sessionScoreEl.textContent = state.sessionScore;
    streakEl.textContent = String(state.streak);

    const activeDist = state.turn === 1 ? d1 : d2;
    verticalStepsEl.textContent = `${String(TOTAL_NODES).padStart(2, '0')} · ${String(activeDist).padStart(2, '0')}`;

    if (customMessage) {
      statusText.textContent = customMessage;
    } else if (state.turn === 1) {
      statusText.textContent = `${getActiveName(1)}'s turn — tap the dice to advance clockwise ↻`;
    } else if (state.vsBot) {
      statusText.textContent = 'Bot is rolling — advancing counter-clockwise ↺';
    } else {
      statusText.textContent = "Player 2's turn — tap the dice to advance counter-clockwise ↺";
    }

    statusBar.classList.toggle('is-alert', isAlert);
    if (isAlert) {
      setTimeout(() => statusBar.classList.remove('is-alert'), 550);
    }

    if (state.vsBot && state.turn === 2 && !state.finished) {
      diceHint.textContent = 'Bot rolling...';
      diceBtn.disabled = true;
    } else if (state.isAnimating || state.finished) {
      diceBtn.disabled = true;
    } else {
      diceHint.textContent = 'Tap to Roll';
      diceBtn.disabled = false;
    }
  }

  // ============================================================
  // Async Turn Execution & Exact-Finish Rule
  // ============================================================
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function rollDice() {
    if (state.isAnimating || state.finished) return;
    unlockAudio();
    state.isAnimating = true;
    if (state.turn === 1) state.p1TurnsInRound += 1;

    diceBtn.disabled = true;
    diceHint.textContent = 'Rolling...';
    diceFace.classList.add('is-rolling');

    for (let i = 0; i < 8; i++) {
      diceFace.dataset.value = String(Math.floor(Math.random() * 6) + 1);
      playDiceTick();
      await sleep(65);
    }

    const roll = Math.floor(Math.random() * 6) + 1;
    diceFace.dataset.value = String(roll);
    diceFace.classList.remove('is-rolling');
    spawnBurst(50, 50, 12);

    const activePlayer = state.turn;
    const activeName = getActiveName(activePlayer);
    const dist = getDistToFinish(state.pos, activePlayer);

    // Exact-Finish Rule: rolling higher than remaining distance overshoots (no move)
    if (roll > dist) {
      playBlocked();
      tokenEl.classList.remove('is-blocked');
      void tokenEl.offsetWidth;
      tokenEl.classList.add('is-blocked');
      updateHUD(`${activeName} rolled ${roll} (needed ${dist} or less) — blocked!`, true);
      await sleep(1100);
      tokenEl.classList.remove('is-blocked');
      endTurn();
      return;
    }

    const dirLabel = activePlayer === 1 ? 'clockwise ↻' : 'counter-clockwise ↺';
    updateHUD(`${activeName} rolled ${roll} — moving ${roll} ${roll === 1 ? 'step' : 'steps'} ${dirLabel}`);
    const stepDelta = activePlayer === 1 ? 1 : -1;

    for (let s = 0; s < roll; s++) {
      state.pos = (state.pos + stepDelta + TOTAL_NODES) % TOTAL_NODES;
      positionToken(state.pos, true);
      playHop(s);
      await sleep(250);
    }

    if (state.pos === FINISH_INDEX) {
      handleRoundEnd(activePlayer);
      return;
    }

    await sleep(200);
    endTurn();
  }

  function endTurn() {
    state.turn = state.turn === 1 ? 2 : 1;
    state.isAnimating = false;
    updateHUD();

    if (state.vsBot && state.turn === 2 && !state.finished) {
      setTimeout(() => {
        if (!state.finished && state.turn === 2 && state.vsBot) {
          rollDice();
        }
      }, 680);
    }
  }

  function handleRoundEnd(winner) {
    state.finished = true;
    state.isAnimating = false;

    const finishCoord = nodeCoords[FINISH_INDEX];

    if (!state.vsBot) {
      // Local 2-Player Pass & Play Mode
      if (winner === 1) state.p1Wins += 1;
      else state.p2Wins += 1;

      const winnerName = getActiveName(winner);
      updateHUD(`${winnerName} reached Finish and won the round!`);
      playVictory();
      spawnBurst(finishCoord.xPct, finishCoord.yPct, 36);

      modalBadge.textContent = '2-PLAYER DUEL';
      modalTitle.textContent = `${winnerName} Wins!`;
      modalSub.textContent = 'Exact landing on the Finish portal';
      scoreBreakdown.innerHTML = `
        <div class="score-row"><span>Player 1 Wins</span><strong>${state.p1Wins}</strong></div>
        <div class="score-row score-row--total"><span>Player 2 Wins</span><strong>${state.p2Wins}</strong></div>
      `;
      syncBadge.textContent = 'Switch to vs Bot mode to compete for a streak score';
      syncBadge.classList.add('is-muted');
      playAgainBtn.textContent = 'Play Another Round';
      shareScoreBtn.style.display = 'none';
    } else if (winner === 1) {
      // vs Bot: Player Victory
      state.p1Wins += 1;
      state.streak += 1;

      const basePoints = 100;
      const speedBonus = Math.max(10, 120 - state.p1TurnsInRound * 15);
      const streakBonus = (state.streak - 1) * 40;
      const roundTotal = basePoints + speedBonus + streakBonus;

      state.sessionScore += roundTotal;
      if (state.sessionScore > state.bestScore) {
        state.bestScore = state.sessionScore;
        localStorage.setItem('dice_orbit_best_score', String(state.bestScore));
      }

      updateHUD(`Victory! You earned +${roundTotal} points`);
      playVictory();
      spawnBurst(finishCoord.xPct, finishCoord.yPct, 36);
      setTimeout(() => spawnBurst(50, 50, 26), 220);

      modalBadge.textContent = `WIN STREAK · ${state.streak}`;
      modalTitle.textContent = 'You Won!';
      modalSub.textContent = `Reached Finish in ${state.p1TurnsInRound} rolls`;
      scoreBreakdown.innerHTML = `
        <div class="score-row"><span>Win Base</span><strong>+${basePoints}</strong></div>
        <div class="score-row"><span>Speed Bonus</span><strong>+${speedBonus}</strong></div>
        <div class="score-row"><span>Streak Bonus (×${state.streak})</span><strong>+${streakBonus}</strong></div>
        <div class="score-row score-row--total"><span>Total Score</span><strong>${state.sessionScore}</strong></div>
      `;
      playAgainBtn.textContent = 'Next Round (Keep Streak)';
      shareScoreBtn.style.display = isTelegramLinked ? 'block' : 'none';

      submitScoreToTelegram(state.sessionScore);
    } else {
      // vs Bot: Bot Victory (Streak Ends)
      state.p2Wins += 1;
      const finalSavedScore = state.sessionScore;
      const endedStreak = state.streak;

      updateHUD('Bot reached Finish first — streak ended');
      playDefeat();
      spawnBurst(finishCoord.xPct, finishCoord.yPct, 20);

      modalBadge.textContent = 'STREAK ENDED';
      modalTitle.textContent = 'Bot Wins!';
      modalSub.textContent = endedStreak > 0
        ? `You reached a ${endedStreak}-win streak`
        : 'Better luck next round';
      scoreBreakdown.innerHTML = `
        <div class="score-row"><span>Run Score</span><strong>${finalSavedScore}</strong></div>
        <div class="score-row score-row--total"><span>Personal Best</span><strong>${state.bestScore}</strong></div>
      `;
      syncBadge.textContent = finalSavedScore > 0
        ? 'Your highest streak score has been recorded'
        : 'Win a round to start your score streak';
      syncBadge.classList.add('is-muted');
      playAgainBtn.textContent = 'Start New Streak';
      shareScoreBtn.style.display = isTelegramLinked && finalSavedScore > 0 ? 'block' : 'none';

      state.streak = 0;
      state.sessionScore = 0;
      updateHUD('Bot reached Finish first');
    }

    setTimeout(() => {
      resultModal.classList.add('is-open');
      resultModal.setAttribute('aria-hidden', 'false');
    }, 520);
  }

  function resetRound() {
    state.pos = START_INDEX;
    state.turn = 1;
    state.p1TurnsInRound = 0;
    state.isAnimating = false;
    state.finished = false;

    resultModal.classList.remove('is-open');
    resultModal.setAttribute('aria-hidden', 'true');

    positionToken(START_INDEX, false);
    updateHUD();
  }

  function setMode(vsBot) {
    if (isTelegramLinked || state.vsBot === vsBot) return;
    state.vsBot = vsBot;
    modeBotBtn.classList.toggle('is-active', vsBot);
    modeBotBtn.setAttribute('aria-selected', String(vsBot));
    modeFriendBtn.classList.toggle('is-active', !vsBot);
    modeFriendBtn.setAttribute('aria-selected', String(!vsBot));
    state.p1Wins = 0;
    state.p2Wins = 0;
    state.streak = 0;
    state.sessionScore = 0;
    resetRound();
  }

  // ============================================================
  // Event Listeners
  // ============================================================
  diceBtn.addEventListener('click', rollDice);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !resultModal.classList.contains('is-open')) {
      e.preventDefault();
      rollDice();
    }
  });

  playAgainBtn.addEventListener('click', resetRound);
  resetBtn.addEventListener('click', resetRound);
  modeBotBtn.addEventListener('click', () => setMode(true));
  modeFriendBtn.addEventListener('click', () => setMode(false));

  shareScoreBtn.addEventListener('click', () => {
    if (window.TelegramGameProxy && typeof window.TelegramGameProxy.shareScore === 'function') {
      window.TelegramGameProxy.shareScore();
    }
  });

  soundToggleBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    soundToggleBtn.classList.toggle('is-muted', !state.soundOn);
    if (state.soundOn) {
      unlockAudio();
      playHop(2);
    }
  });

  // ============================================================
  // Initialize
  // ============================================================
  buildBoard();
  positionToken(START_INDEX, false);
  updateHUD();
  resizeCanvas();
  initAmbientParticles();
  renderParticles();
  window.addEventListener('resize', resizeCanvas);
})();
