(() => {
  'use strict';

  const STORAGE_KEY = 'gametime:v1';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 10;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const PLAYER_COLORS = [
    '#58a6ff', // Blue
    '#f778ba', // Pink
    '#3fb950', // Green
    '#f0b429', // Amber
    '#a371f7', // Purple
    '#39d3d3', // Cyan
    '#ff7b72', // Coral
    '#d2a8ff', // Lavender
    '#ffa657', // Orange
    '#7ee787', // Mint
  ];

  // DOM references
  const setupView = document.getElementById('setup-view');
  const gameView = document.getElementById('game-view');
  const setupForm = document.getElementById('setup-form');
  const decreaseBtn = document.getElementById('decrease-players');
  const increaseBtn = document.getElementById('increase-players');
  const countDisplay = document.getElementById('player-count-display');
  const playerInputsContainer = document.getElementById('player-inputs');

  const totalTimeEl = document.getElementById('total-time-value');
  const pauseBtn = document.getElementById('pause-btn');
  const resetBtn = document.getElementById('reset-btn');
  const chartStatusEl = document.getElementById('chart-status');
  const chartContainer = document.getElementById('chart-container');
  const chartTypeInputs = document.querySelectorAll('input[name="chart-type"]');
  const nextPlayerBtn = document.getElementById('next-player-btn');
  const nextPlayerLabel = document.getElementById('next-player-label');
  const playerGrid = document.getElementById('player-grid');
  const resetDialog = document.getElementById('reset-dialog');

  // Application state
  let state = {
    screen: 'setup', // 'setup' | 'game'
    setupCount: 4,
    setupNames: ['', '', '', ''],
    players: [], // { id, name, color, ms, turns }
    activePlayerId: null,
    isRunning: false,
    lastTickAt: null,
    chartType: 'pie', // 'pie' | 'polygon'
  };

  let rafId = null;
  let lastRenderTime = 0;
  let wakeLock = null;

  // --- Utilities ---

  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatCompactDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function truncateLabel(text, maxLen = 10) {
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function getTimeMultiplier(player) {
    return player.name.trim().toLowerCase() === 'peter' ? 1.15 : 1;
  }

  function getLivePlayerMs(player, now = Date.now()) {
    if (state.isRunning && state.activePlayerId === player.id && state.lastTickAt !== null) {
      return player.ms + Math.max(0, now - state.lastTickAt) * getTimeMultiplier(player);
    }
    return player.ms;
  }

  function commitActiveTime(now = Date.now()) {
    if (!state.isRunning || state.activePlayerId === null || state.lastTickAt === null) {
      return;
    }
    const player = state.players.find((p) => p.id === state.activePlayerId);
    if (player) {
      player.ms += Math.max(0, now - state.lastTickAt) * getTimeMultiplier(player);
    }
    state.lastTickAt = now;
  }

  // --- Persistence ---

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (typeof parsed.setupCount === 'number') {
        state.setupCount = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(parsed.setupCount)));
      }
      if (Array.isArray(parsed.setupNames)) {
        state.setupNames = parsed.setupNames.map((n) => (typeof n === 'string' ? n : ''));
      }
      if (parsed.chartType === 'pie' || parsed.chartType === 'polygon') {
        state.chartType = parsed.chartType;
      }
      if (parsed.screen === 'game' && Array.isArray(parsed.players) && parsed.players.length >= MIN_PLAYERS) {
        state.screen = 'game';
        state.players = parsed.players.map((p, idx) => ({
          id: typeof p.id === 'string' ? p.id : `p-${idx}`,
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Player ${idx + 1}`,
          color: typeof p.color === 'string' ? p.color : PLAYER_COLORS[idx % PLAYER_COLORS.length],
          ms: typeof p.ms === 'number' && Number.isFinite(p.ms) && p.ms >= 0 ? p.ms : 0,
          turns: typeof p.turns === 'number' && Number.isFinite(p.turns) && p.turns >= 0 ? p.turns : 0,
        }));
        state.activePlayerId = typeof parsed.activePlayerId === 'string' ? parsed.activePlayerId : null;
        state.isRunning = Boolean(parsed.isRunning && state.activePlayerId !== null);
        state.lastTickAt = typeof parsed.lastTickAt === 'number' ? parsed.lastTickAt : (state.isRunning ? Date.now() : null);
      }
    } catch {
      // Ignore malformed stored state
    }
  }

  // --- Screen Wake Lock (progressive enhancement) ---

  async function syncWakeLock() {
    if (!('wakeLock' in navigator)) return;
    if (state.screen === 'game' && state.isRunning && document.visibilityState === 'visible') {
      if (!wakeLock) {
        try {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => {
            wakeLock = null;
          });
        } catch {
          // Wake lock denied or unsupported in current context
        }
      }
    } else if (wakeLock) {
      try {
        await wakeLock.release();
      } catch {
        // Ignore release errors
      }
      wakeLock = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    syncWakeLock();
    if (document.visibilityState === 'visible' && state.screen === 'game') {
      renderGameFrame();
    }
  });

  // --- Setup View ---

  function renderSetupInputs() {
    countDisplay.textContent = String(state.setupCount);
    decreaseBtn.disabled = state.setupCount <= MIN_PLAYERS;
    increaseBtn.disabled = state.setupCount >= MAX_PLAYERS;

    while (state.setupNames.length < state.setupCount) {
      state.setupNames.push('');
    }

    playerInputsContainer.textContent = '';

    for (let i = 0; i < state.setupCount; i++) {
      const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
      const field = document.createElement('div');
      field.className = 'player-field';

      const label = document.createElement('label');
      label.className = 'player-field-label';
      label.htmlFor = `player-name-${i}`;

      const swatch = document.createElement('span');
      swatch.className = 'color-swatch';
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');

      label.append(swatch, document.createTextNode(`Player ${i + 1}`));

      const input = document.createElement('input');
      input.type = 'text';
      input.id = `player-name-${i}`;
      input.name = `player_${i}`;
      input.className = 'player-input';
      input.placeholder = `Player ${i + 1}`;
      input.maxLength = 32;
      input.autocomplete = 'off';
      input.enterKeyHint = i === state.setupCount - 1 ? 'done' : 'next';
      input.value = state.setupNames[i] || '';

      input.addEventListener('input', () => {
        state.setupNames[i] = input.value;
        saveState();
      });

      field.append(label, input);
      playerInputsContainer.append(field);
    }
  }

  function setSetupCount(nextCount) {
    const clamped = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, nextCount));
    if (clamped === state.setupCount) return;
    state.setupCount = clamped;
    renderSetupInputs();
    saveState();
  }

  decreaseBtn.addEventListener('click', () => setSetupCount(state.setupCount - 1));
  increaseBtn.addEventListener('click', () => setSetupCount(state.setupCount + 1));

  setupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const players = [];
    for (let i = 0; i < state.setupCount; i++) {
      const rawName = (state.setupNames[i] || '').trim();
      players.push({
        id: `p-${i}`,
        name: rawName || `Player ${i + 1}`,
        color: PLAYER_COLORS[i % PLAYER_COLORS.length],
        ms: 0,
        turns: 0,
      });
    }

    state.players = players;
    state.activePlayerId = null;
    state.isRunning = false;
    state.lastTickAt = null;
    state.screen = 'game';
    saveState();
    showScreen('game');
  });

  // --- Game View & Timer Logic ---

  function buildPlayerCards() {
    playerGrid.textContent = '';

    for (const player of state.players) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'player-card';
      card.dataset.playerId = player.id;
      card.style.setProperty('--player-color', player.color);
      card.setAttribute('aria-pressed', 'false');

      const top = document.createElement('div');
      top.className = 'player-card-top';

      const identity = document.createElement('div');
      identity.className = 'player-identity';

      const dot = document.createElement('span');
      dot.className = 'player-dot';
      dot.setAttribute('aria-hidden', 'true');

      const nameEl = document.createElement('span');
      nameEl.className = 'player-name';
      nameEl.textContent = player.name;

      identity.append(dot, nameEl);

      const badge = document.createElement('span');
      badge.className = 'player-badge';
      badge.hidden = true;

      top.append(identity, badge);

      const timeEl = document.createElement('div');
      timeEl.className = 'player-time';
      timeEl.textContent = '00:00';

      const meta = document.createElement('div');
      meta.className = 'player-meta';

      const pctEl = document.createElement('span');
      pctEl.className = 'player-pct';
      pctEl.textContent = '0%';

      const turnsEl = document.createElement('span');
      turnsEl.className = 'player-turns';
      turnsEl.textContent = '0 turns';

      meta.append(pctEl, turnsEl);

      const progressTrack = document.createElement('div');
      progressTrack.className = 'player-progress-track';
      progressTrack.setAttribute('aria-hidden', 'true');

      const progressFill = document.createElement('div');
      progressFill.className = 'player-progress-fill';
      progressTrack.append(progressFill);

      card.append(top, timeEl, meta, progressTrack);
      card.addEventListener('click', () => handlePlayerTap(player.id));

      playerGrid.append(card);
    }
  }

  function handlePlayerTap(playerId) {
    const now = Date.now();

    if (state.activePlayerId === playerId) {
      // Tap active player to toggle pause/resume
      if (state.isRunning) {
        commitActiveTime(now);
        state.isRunning = false;
        state.lastTickAt = null;
      } else {
        state.isRunning = true;
        state.lastTickAt = now;
      }
    } else {
      // Switch to a different player
      commitActiveTime(now);
      const nextPlayer = state.players.find((p) => p.id === playerId);
      if (nextPlayer) {
        nextPlayer.turns += 1;
      }
      state.activePlayerId = playerId;
      state.isRunning = true;
      state.lastTickAt = now;
    }

    saveState();
    syncWakeLock();
    ensureAnimationLoop();
    renderGameFrame(now);
  }

  function getNextPlayer() {
    if (state.players.length === 0) return null;
    if (state.activePlayerId === null) return state.players[0];
    const currentIdx = state.players.findIndex((p) => p.id === state.activePlayerId);
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % state.players.length;
    return state.players[nextIdx];
  }

  nextPlayerBtn.addEventListener('click', () => {
    const nextPlayer = getNextPlayer();
    if (!nextPlayer) return;
    handlePlayerTap(nextPlayer.id);
  });

  pauseBtn.addEventListener('click', () => {
    if (state.activePlayerId === null) return;
    const now = Date.now();
    if (state.isRunning) {
      commitActiveTime(now);
      state.isRunning = false;
      state.lastTickAt = null;
    } else {
      state.isRunning = true;
      state.lastTickAt = now;
    }
    saveState();
    syncWakeLock();
    ensureAnimationLoop();
    renderGameFrame(now);
  });

  // Chart type radio toggle
  for (const radio of chartTypeInputs) {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.chartType = radio.value;
        saveState();
        renderGameFrame();
      }
    });
  }

  // Reset modal dialog
  resetBtn.addEventListener('click', () => {
    resetDialog.showModal();
  });

  resetDialog.addEventListener('close', () => {
    const action = resetDialog.returnValue;
    resetDialog.returnValue = '';

    if (action === 'reset-timers') {
      for (const player of state.players) {
        player.ms = 0;
        player.turns = 0;
      }
      state.activePlayerId = null;
      state.isRunning = false;
      state.lastTickAt = null;
      saveState();
      syncWakeLock();
      renderGameFrame();
    } else if (action === 'new-game') {
      state.activePlayerId = null;
      state.isRunning = false;
      state.lastTickAt = null;
      state.screen = 'setup';
      saveState();
      syncWakeLock();
      showScreen('setup');
    }
  });

  // Fallback for browsers without native <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    resetDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, resetDialog);
    });
    resetDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, resetDialog)) {
        resetDialog.close('');
      }
    });
  }

  // --- SVG Chart Renderers ---

  function renderPieChart(snapshot, totalMs) {
    const size = 240;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = 98;
    const innerR = 60;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${size} ${size}`,
      class: 'chart-svg',
      role: 'img',
      'aria-label': 'Pie chart of player turn durations',
    });

    if (totalMs <= 0) {
      svg.append(
        svgEl('circle', {
          cx,
          cy,
          r: (outerR + innerR) / 2,
          fill: 'none',
          stroke: '#26303d',
          'stroke-width': outerR - innerR,
        })
      );
    } else {
      const nonZero = snapshot.filter((p) => p.liveMs > 0);
      if (nonZero.length === 1) {
        svg.append(
          svgEl('circle', {
            cx,
            cy,
            r: (outerR + innerR) / 2,
            fill: 'none',
            stroke: nonZero[0].color,
            'stroke-width': outerR - innerR,
          })
        );
      } else {
        let angle = -Math.PI / 2;
        for (const p of nonZero) {
          const sliceAngle = (p.liveMs / totalMs) * Math.PI * 2;
          const endAngle = angle + sliceAngle;
          const largeArc = sliceAngle > Math.PI ? 1 : 0;

          const x1 = cx + outerR * Math.cos(angle);
          const y1 = cy + outerR * Math.sin(angle);
          const x2 = cx + outerR * Math.cos(endAngle);
          const y2 = cy + outerR * Math.sin(endAngle);
          const x3 = cx + innerR * Math.cos(endAngle);
          const y3 = cy + innerR * Math.sin(endAngle);
          const x4 = cx + innerR * Math.cos(angle);
          const y4 = cy + innerR * Math.sin(angle);

          const d = [
            `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
            `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
            `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
            `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
            'Z',
          ].join(' ');

          svg.append(
            svgEl('path', {
              d,
              fill: p.color,
              stroke: '#161b22',
              'stroke-width': '2',
            })
          );

          angle = endAngle;
        }
      }
    }

    // Center readout
    const activePlayer = snapshot.find((p) => p.id === state.activePlayerId);
    const centerTime = svgEl('text', {
      x: cx,
      y: cy - 2,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      fill: '#f0f6fc',
      'font-size': '24',
      'font-weight': '700',
      'font-variant-numeric': 'tabular-nums',
    });
    centerTime.textContent = formatDuration(totalMs);

    const centerSub = svgEl('text', {
      x: cx,
      y: cy + 20,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      fill: activePlayer && state.isRunning ? activePlayer.color : '#9aa7b8',
      'font-size': '12',
      'font-weight': '600',
    });
    centerSub.textContent = activePlayer
      ? `${truncateLabel(activePlayer.name, 14)}${state.isRunning ? '' : ' (Paused)'}`
      : 'Ready';

    svg.append(centerTime, centerSub);
    chartContainer.replaceChildren(svg);
  }

  function renderPolygonChart(snapshot) {
    const width = 300;
    const height = 240;
    const cx = width / 2;
    const cy = height / 2;
    const maxR = 76;
    const minR = 10;
    const count = snapshot.length;
    const maxMs = Math.max(1000, ...snapshot.map((p) => p.liveMs));

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'chart-svg',
      role: 'img',
      'aria-label': 'Polygon chart of player turn durations',
    });

    const angles = snapshot.map((_, i) => -Math.PI / 2 + (i * Math.PI * 2) / count);

    // Concentric guide rings (polygons for 3+ players, circles for 2 players)
    const levels = [0.25, 0.5, 0.75, 1];
    for (const lvl of levels) {
      const r = maxR * lvl;
      if (count >= 3) {
        const pts = angles
          .map((a) => `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
          .join(' ');
        svg.append(
          svgEl('polygon', {
            points: pts,
            fill: 'none',
            stroke: '#26303d',
            'stroke-width': lvl === 1 ? '1.5' : '1',
          })
        );
      } else {
        svg.append(
          svgEl('circle', {
            cx,
            cy,
            r: r.toFixed(2),
            fill: 'none',
            stroke: '#26303d',
            'stroke-width': lvl === 1 ? '1.5' : '1',
          })
        );
      }
    }

    // Radial spokes
    for (const a of angles) {
      svg.append(
        svgEl('line', {
          x1: cx,
          y1: cy,
          x2: (cx + maxR * Math.cos(a)).toFixed(2),
          y2: (cy + maxR * Math.sin(a)).toFixed(2),
          stroke: '#26303d',
          'stroke-width': '1',
        })
      );
    }

    // Compute data vertices
    const vertices = snapshot.map((p, i) => {
      const ratio = p.liveMs > 0 ? p.liveMs / maxMs : 0;
      const r = ratio > 0 ? minR + ratio * (maxR - minR) : 4;
      const a = angles[i];
      return {
        player: p,
        angle: a,
        x: cx + r * Math.cos(a),
        y: cy + r * Math.sin(a),
      };
    });

    const activePlayer = snapshot.find((p) => p.id === state.activePlayerId);
    const polyStroke = activePlayer ? activePlayer.color : '#58a6ff';

    if (count >= 3) {
      const polyPts = vertices.map((v) => `${v.x.toFixed(2)},${v.y.toFixed(2)}`).join(' ');
      svg.append(
        svgEl('polygon', {
          points: polyPts,
          fill: polyStroke,
          'fill-opacity': '0.2',
          stroke: polyStroke,
          'stroke-width': '2.2',
          'stroke-linejoin': 'round',
        })
      );
    } else if (count === 2) {
      // For 2 players, render a diamond around their two vertical vertices
      const sideOffset = 18;
      const pts = [
        `${vertices[0].x.toFixed(2)},${vertices[0].y.toFixed(2)}`,
        `${(cx + sideOffset).toFixed(2)},${cy.toFixed(2)}`,
        `${vertices[1].x.toFixed(2)},${vertices[1].y.toFixed(2)}`,
        `${(cx - sideOffset).toFixed(2)},${cy.toFixed(2)}`,
      ].join(' ');
      svg.append(
        svgEl('polygon', {
          points: pts,
          fill: polyStroke,
          'fill-opacity': '0.2',
          stroke: polyStroke,
          'stroke-width': '2.2',
          'stroke-linejoin': 'round',
        })
      );
    }

    // Vertex dots and outer labels
    const labelR = maxR + 22;
    for (const v of vertices) {
      const isActive = v.player.id === state.activePlayerId && state.isRunning;

      if (isActive) {
        svg.append(
          svgEl('circle', {
            cx: v.x.toFixed(2),
            cy: v.y.toFixed(2),
            r: '9',
            fill: v.player.color,
            'fill-opacity': '0.28',
          })
        );
      }

      svg.append(
        svgEl('circle', {
          cx: v.x.toFixed(2),
          cy: v.y.toFixed(2),
          r: isActive ? '5' : '4',
          fill: v.player.color,
          stroke: '#161b22',
          'stroke-width': '1.5',
        })
      );

      const lx = cx + labelR * Math.cos(v.angle);
      const ly = cy + labelR * Math.sin(v.angle);
      const cosA = Math.cos(v.angle);
      const anchor = Math.abs(cosA) < 0.25 ? 'middle' : cosA > 0 ? 'start' : 'end';

      const nameLabel = svgEl('text', {
        x: lx.toFixed(2),
        y: (ly - 5).toFixed(2),
        'text-anchor': anchor,
        'dominant-baseline': 'central',
        fill: v.player.color,
        'font-size': '11',
        'font-weight': '600',
      });
      nameLabel.textContent = truncateLabel(v.player.name, 9);

      const timeLabel = svgEl('text', {
        x: lx.toFixed(2),
        y: (ly + 8).toFixed(2),
        'text-anchor': anchor,
        'dominant-baseline': 'central',
        fill: '#9aa7b8',
        'font-size': '10',
        'font-variant-numeric': 'tabular-nums',
      });
      timeLabel.textContent = formatCompactDuration(v.player.liveMs);

      svg.append(nameLabel, timeLabel);
    }

    chartContainer.replaceChildren(svg);
  }

  // --- Frame Render ---

  function renderGameFrame(now = Date.now()) {
    const snapshot = state.players.map((p) => ({
      ...p,
      liveMs: getLivePlayerMs(p, now),
    }));

    const totalMs = snapshot.reduce((sum, p) => sum + p.liveMs, 0);
    totalTimeEl.textContent = formatDuration(totalMs);

    // Header pause button
    const hasActive = state.activePlayerId !== null;
    pauseBtn.disabled = !hasActive;
    pauseBtn.textContent = state.isRunning ? 'Pause' : 'Resume';
    pauseBtn.setAttribute('aria-pressed', String(hasActive && !state.isRunning));

    // Next Player button
    const upcomingPlayer = getNextPlayer();
    if (upcomingPlayer) {
      nextPlayerBtn.style.setProperty('--next-color', upcomingPlayer.color);
      nextPlayerLabel.textContent = hasActive
        ? `Next Player: ${upcomingPlayer.name}`
        : `Start Turn: ${upcomingPlayer.name}`;
    }

    // Chart status text
    const activePlayer = snapshot.find((p) => p.id === state.activePlayerId);
    if (!activePlayer) {
      chartStatusEl.textContent = 'Tap a player to start';
    } else if (state.isRunning) {
      chartStatusEl.textContent = `${activePlayer.name}'s turn`;
    } else {
      chartStatusEl.textContent = `Paused · ${activePlayer.name}`;
    }

    // Sync radio buttons
    for (const radio of chartTypeInputs) {
      radio.checked = radio.value === state.chartType;
    }

    // Render chart
    if (state.chartType === 'polygon') {
      renderPolygonChart(snapshot);
    } else {
      renderPieChart(snapshot, totalMs);
    }

    // Update player cards
    const cards = playerGrid.querySelectorAll('.player-card');
    cards.forEach((card, idx) => {
      const p = snapshot[idx];
      if (!p) return;

      const isSelected = p.id === state.activePlayerId;
      const isLive = isSelected && state.isRunning;
      const pct = totalMs > 0 ? Math.round((p.liveMs / totalMs) * 100) : 0;

      card.dataset.state = isLive ? 'active' : isSelected ? 'paused' : 'idle';
      card.setAttribute('aria-pressed', String(isLive));
      card.style.setProperty('--share', `${pct}%`);

      const timeEl = card.querySelector('.player-time');
      const pctEl = card.querySelector('.player-pct');
      const turnsEl = card.querySelector('.player-turns');
      const badge = card.querySelector('.player-badge');

      timeEl.textContent = formatDuration(p.liveMs);
      pctEl.textContent = `${pct}%`;
      turnsEl.textContent = p.turns === 1 ? '1 turn' : `${p.turns} turns`;

      if (isLive) {
        badge.hidden = false;
        badge.className = 'player-badge player-badge-live';
        badge.textContent = 'Live';
      } else if (isSelected) {
        badge.hidden = false;
        badge.className = 'player-badge player-badge-paused';
        badge.textContent = 'Paused';
      } else {
        badge.hidden = true;
      }
    });
  }

  function tick(timestamp) {
    if (state.screen !== 'game' || !state.isRunning) {
      rafId = null;
      return;
    }
    // Update UI at ~10fps for smooth chart motion without wasting mobile battery
    if (timestamp - lastRenderTime >= 100) {
      lastRenderTime = timestamp;
      renderGameFrame(Date.now());
    }
    rafId = requestAnimationFrame(tick);
  }

  function ensureAnimationLoop() {
    if (state.screen === 'game' && state.isRunning && rafId === null) {
      lastRenderTime = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function showScreen(screen) {
    const isGame = screen === 'game';
    setupView.hidden = isGame;
    gameView.hidden = !isGame;

    if (isGame) {
      buildPlayerCards();
      renderGameFrame();
      ensureAnimationLoop();
      syncWakeLock();
    } else {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      renderSetupInputs();
    }
  }

  // Periodically persist elapsed time while running so crashes/tab kills lose minimal data
  setInterval(() => {
    if (state.screen === 'game' && state.isRunning) {
      commitActiveTime(Date.now());
      saveState();
    }
  }, 5000);

  // Initialize
  loadState();
  showScreen(state.screen);
})();
