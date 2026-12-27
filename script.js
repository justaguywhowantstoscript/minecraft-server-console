/* ==========================================================================
   Minecraft Server Console — landing page behaviour
   Vanilla JS, no dependencies. Progressive enhancement only.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Password gate
     ------------------------------------------------------------------------
     Client-side only: the hashed password keeps it out of casual view-source
     reading, which is the most a static GitHub Pages site can do.
     ------------------------------------------------------------------------ */

  const root = document.documentElement;
  const GATE_KEY = 'msc-unlocked';
  const PASSWORD_SHA256 = 'ce904721cced7b66156d6ae0abaa11275eb2dc7314108da921581e133d61674a';
  const PASSWORD_FALLBACK = 'ed49338a';

  async function sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  // FNV-1a 32-bit, only used where Web Crypto is unavailable (e.g. plain http).
  function fnv1aHex(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  }

  async function verifyPassword(value) {
    if (window.crypto && window.crypto.subtle) {
      try {
        return (await sha256Hex(value)) === PASSWORD_SHA256;
      } catch (_) {
        /* fall through to FNV-1a */
      }
    }
    return fnv1aHex(value) === PASSWORD_FALLBACK;
  }

  function unlockPage() {
    root.classList.remove('locked');
    const gate = document.getElementById('gate');
    if (gate) gate.setAttribute('aria-hidden', 'true');
  }

  // The inline head check may already have unlocked the page for this visitor.
  if (root.classList.contains('locked')) {
    const gateForm = document.getElementById('gateForm');
    const gateInput = document.getElementById('gatePassword');
    const gateError = document.getElementById('gateError');
    const gateToggle = document.getElementById('gateToggle');
    const gateRemember = document.getElementById('gateRemember');
    const gateSubmit = document.getElementById('gateSubmit');
    const gateCard = gateForm ? gateForm.closest('.gate-card') : null;

    if (gateForm && gateInput && gateError && gateToggle && gateSubmit) {
      const showError = (message) => {
        gateError.textContent = message;
        if (!gateCard) return;
        gateCard.classList.remove('is-shaking');
        // Force a reflow so repeated wrong attempts restart the shake.
        void gateCard.offsetWidth;
        gateCard.classList.add('is-shaking');
      };

      gateForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const value = gateInput.value.trim();
        if (!value) {
          showError('Enter the password.');
          gateInput.focus();
          return;
        }

        gateSubmit.disabled = true;
        gateSubmit.textContent = 'Checking…';
        gateError.textContent = '';

        const ok = await verifyPassword(value);

        gateSubmit.disabled = false;
        gateSubmit.textContent = 'Unlock';

        if (!ok) {
          showError('Incorrect password. Try again.');
          gateInput.select();
          return;
        }

        try {
          sessionStorage.setItem(GATE_KEY, '1');
          if (gateRemember && gateRemember.checked) localStorage.setItem(GATE_KEY, '1');
          else localStorage.removeItem(GATE_KEY);
        } catch (_) {
          /* storage blocked — unlock still holds for this page view */
        }

        gateInput.value = '';
        unlockPage();
      });

      gateInput.addEventListener('input', () => {
        if (gateError.textContent) gateError.textContent = '';
        if (gateCard) gateCard.classList.remove('is-shaking');
      });

      gateToggle.addEventListener('click', () => {
        const showing = gateInput.type === 'text';
        gateInput.type = showing ? 'password' : 'text';
        gateToggle.textContent = showing ? 'Show' : 'Hide';
        gateToggle.setAttribute('aria-pressed', String(!showing));
        gateToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
        gateInput.focus({ preventScroll: true });
        const end = gateInput.value.length;
        try {
          gateInput.setSelectionRange(end, end);
        } catch (_) {
          /* selection ranges are best-effort */
        }
      });

      gateInput.focus({ preventScroll: true });
    }
  }

  // "Lock page" in the footer clears the saved unlock and reloads to the gate.
  const lockPageBtn = document.getElementById('lockPage');
  if (lockPageBtn) {
    lockPageBtn.addEventListener('click', () => {
      try {
        sessionStorage.removeItem(GATE_KEY);
        localStorage.removeItem(GATE_KEY);
      } catch (_) {
        /* nothing to clear */
      }
      root.classList.add('locked');
      window.location.reload();
    });
  }

  /* ------------------------------------------------------------------------
     Footer year
     ------------------------------------------------------------------------ */

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------------------
     Copy-to-clipboard for the Quick Start commands
     ------------------------------------------------------------------------ */

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        /* fall through to the legacy path below */
      }
    }

    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    document.body.appendChild(area);
    area.select();

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    const label = btn.querySelector('.copy-label') || btn;
    const original = label.textContent;
    let resetTimer = 0;

    btn.addEventListener('click', async () => {
      const wrap = btn.closest('.code-wrap');
      const source = wrap ? wrap.querySelector('code') : null;
      const text = source ? source.textContent : '';
      if (!text) return;

      const ok = await copyText(text);
      btn.classList.toggle('is-copied', ok);
      label.textContent = ok ? 'Copied!' : 'Copy failed';

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        btn.classList.remove('is-copied');
        label.textContent = original;
      }, 1800);
    });
  });

  /* ------------------------------------------------------------------------
     Interactive console preview
     ------------------------------------------------------------------------ */

  const logEl = document.getElementById('terminalLog');
  const form = document.getElementById('commandForm');
  const input = document.getElementById('commandInput');
  const statusEl = document.getElementById('serverStatus');
  const terminalEl = document.getElementById('terminal');
  if (!logEl || !form || !input || !statusEl || !terminalEl) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  const HISTORY_LIMIT = 50;
  const MAX_ONLINE = 9;
  const MIN_ONLINE = 3;

  const KNOWN_PLAYERS = ['Alex', 'Steve', 'Nova', 'Kira', 'Mika', 'Orion', 'Jules', 'Rin', 'Theo', 'Zara'];
  const CHAT_LINES = [
    'anyone got spare iron?',
    'found diamonds at y -58, brb',
    'who built the tower by spawn lol',
    'can we turn it to daytime?',
    'creeper blew up my door again',
    'tp to me pls',
    'server feels smooth today',
    'where is the nether portal?',
    "im farming wheat, need seeds",
    'gg',
    'brb, food',
  ];
  const ADVANCEMENTS = [
    '[Stone Age]',
    '[Acquire Hardware]',
    '[Getting an Upgrade]',
    '[Hot Stuff]',
    '[Diamonds!]',
    '[Sweet Dreams]',
    '[Bake Bread]',
  ];
  const DEATHS = [
    (p) => `${p} was blown up by a Creeper`,
    (p) => `${p} fell from a high place`,
    (p) => `${p} tried to swim in lava`,
    (p) => `${p} was slain by a Zombie`,
    (p) => `${p} was shot by a Skeleton`,
    (p) => `${p} drowned`,
  ];

  const BOOT_LINES = [
    'Starting minecraft server version 1.21.4',
    'Loading properties',
    'Default game type: SURVIVAL',
    'Starting Minecraft server on *:25565',
    'Preparing level "world"',
    'Preparing start region for dimension minecraft:overworld',
  ];

  const state = {
    running: true,
    busy: false,
    players: ['Alex', 'Steve', 'Nova', 'Kira'],
    maxPlayers: 20,
    history: [],
    historyIndex: 0,
    seed: '-4827391465219803371',
    worldTime: 1000,
    startedAt: Date.now() - (3 * 3600 + 42 * 60) * 1000,
  };

  let ambientTimer = 0;

  const pad2 = (n) => String(n).padStart(2, '0');

  function stamp() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function formatUptime(ms) {
    const totalMinutes = Math.max(0, Math.floor(ms / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${minutes}m`;
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */

  function pushLine({ level = 'INFO', text = '', parts = null, tone = 'info' }) {
    const line = document.createElement('div');
    line.className = `log-line tone-${tone}`;

    const ts = document.createElement('span');
    ts.className = 'log-ts';
    ts.textContent = `[${stamp()}] `;
    line.appendChild(ts);

    if (level) {
      const lv = document.createElement('span');
      lv.className = `log-level log-level-${level.toLowerCase()}`;
      lv.textContent = level;
      line.appendChild(lv);
      line.appendChild(document.createTextNode(': '));
    }

    if (parts) {
      for (const part of parts) {
        const span = document.createElement('span');
        if (part.cls) span.className = part.cls;
        span.textContent = part.text;
        line.appendChild(span);
      }
    } else {
      const msg = document.createElement('span');
      msg.className = 'log-msg';
      msg.textContent = text;
      line.appendChild(msg);
    }

    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
    return line;
  }

  const info = (text, tone = 'info') => pushLine({ level: 'INFO', text, tone });
  const warn = (text) => pushLine({ level: 'WARN', text, tone: 'warn' });
  const muted = (text) => pushLine({ level: null, text, tone: 'muted' });

  function chatLine(player, message) {
    pushLine({
      level: 'INFO',
      parts: [{ text: `<${player}>`, cls: 'log-player' }, { text: ` ${message}` }],
    });
  }

  /* ------------------------------------------------------------------------
     Server state
     ------------------------------------------------------------------------ */

  function setRunning(running) {
    state.running = running;
    statusEl.classList.toggle('is-offline', !running);
    terminalEl.classList.toggle('is-offline', !running);

    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    statusEl.replaceChildren(dot, document.createTextNode(running ? 'Online' : 'Offline'));

    input.placeholder = running ? 'Type a command… try /help' : 'Server stopped — type /start';
  }

  function scheduleAmbient() {
    window.clearTimeout(ambientTimer);
    if (!state.running || state.busy) return;

    const delay = reduceMotion ? 7000 : 2200 + Math.random() * 3200;
    ambientTimer = window.setTimeout(() => {
      if (!state.running || state.busy) return;
      emitAmbient();
      scheduleAmbient();
    }, delay);
  }

  function emitAmbient() {
    const online = state.players;
    const roll = Math.random();

    if (roll < 0.3) {
      chatLine(pick(online), pick(CHAT_LINES));
      return;
    }

    if (roll < 0.44) {
      const offline = KNOWN_PLAYERS.filter((name) => !online.includes(name));
      if (offline.length && online.length < MAX_ONLINE) {
        const player = pick(offline);
        online.push(player);
        pushLine({ level: 'INFO', text: `${player} joined the game`, tone: 'join' });
      } else {
        chatLine(pick(online), pick(CHAT_LINES));
      }
      return;
    }

    if (roll < 0.56) {
      if (online.length > MIN_ONLINE) {
        const player = pick(online);
        online.splice(online.indexOf(player), 1);
        pushLine({ level: 'INFO', text: `${player} left the game`, tone: 'join' });
      } else {
        chatLine(pick(online), pick(CHAT_LINES));
      }
      return;
    }

    if (roll < 0.7) {
      const player = pick(online);
      pushLine({
        level: 'INFO',
        text: `${player} has made the advancement ${pick(ADVANCEMENTS)}`,
        tone: 'good',
      });
      return;
    }

    if (roll < 0.8) {
      pushLine({ level: 'INFO', text: pick(DEATHS)(pick(online)) });
      return;
    }

    if (roll < 0.94) {
      const tps = (19.9 + Math.random() * 0.1).toFixed(1);
      const mspt = (2.1 + Math.random() * 3.2).toFixed(1);
      const mem = 380 + Math.floor(Math.random() * 160);
      muted(
        `TPS: ${tps} · MSPT: ${mspt} ms · Memory: ${mem}/2048 MB · Uptime: ${formatUptime(Date.now() - state.startedAt)}`
      );
      return;
    }

    info('Saving the game (this may take a moment!)');
    info('Saved the game');
  }

  /* ------------------------------------------------------------------------
     Stop / start sequences
     ------------------------------------------------------------------------ */

  function stopServer(after, announce = true) {
    state.busy = true;
    window.clearTimeout(ambientTimer);

    const steps = [
      'Stopping the server',
      'Saving players',
      'Saving worlds',
      'Saving chunks',
      'All dimensions are saved',
    ];

    let i = 0;
    const next = () => {
      if (i < steps.length) {
        info(steps[i], i === steps.length - 1 ? 'good' : 'info');
        i += 1;
        window.setTimeout(next, reduceMotion ? 20 : 185);
        return;
      }
      setRunning(false);
      state.busy = false;
      if (announce) warn('Server stopped. Type /start to bring it back online.');
      if (after) after();
    };
    next();
  }

  function startServer() {
    state.busy = true;

    let i = 0;
    const next = () => {
      if (i < BOOT_LINES.length) {
        info(BOOT_LINES[i]);
        i += 1;
        window.setTimeout(next, reduceMotion ? 20 : 170);
        return;
      }
      info('Done (2.316s)! For help, type "help"', 'good');
      state.startedAt = Date.now();
      setRunning(true);
      state.busy = false;
      scheduleAmbient();
    };
    next();
  }

  /* ------------------------------------------------------------------------
     Command handling
     ------------------------------------------------------------------------ */

  function showHelp() {
    info('Available console commands:');
    const rows = [
      ['/help', 'Show this list of commands'],
      ['/list', 'List the players currently online'],
      ['/say <message>', 'Broadcast a message to everyone on the server'],
      ['/tps', 'Show ticks per second and server load'],
      ['/seed', 'Show the world seed'],
      ['/time set <day|noon|night|midnight>', 'Change the world time'],
      ['/clear', 'Clear the console output'],
      ['/stop', 'Stop the server'],
      ['/start', 'Start the server again'],
    ];
    rows.forEach(([cmd, desc]) => {
      pushLine({
        level: null,
        parts: [
          { text: `  ${cmd}`, cls: 'log-cmd-name' },
          { text: `  ${desc}`, cls: 'log-muted' },
        ],
        tone: 'plain',
      });
    });
    muted('Tip: press the up and down arrows to browse command history.');
  }

  function runCommand(raw) {
    if (state.busy) return;

    const text = raw.trim();
    if (!text) return;

    if (state.history[state.history.length - 1] !== text) state.history.push(text);
    if (state.history.length > HISTORY_LIMIT) state.history.shift();
    state.historyIndex = state.history.length;

    // Echo the typed command the way a console shows input.
    pushLine({
      level: null,
      parts: [{ text: '> ', cls: 'log-prompt-inline' }, { text }],
      tone: 'cmd',
    });

    // Accept commands with or without the leading slash.
    const normalized = text.startsWith('/') ? text : `/${text}`;
    const withoutSlash = normalized.slice(1);
    const spaceIdx = withoutSlash.indexOf(' ');
    const command = (spaceIdx === -1 ? withoutSlash : withoutSlash.slice(0, spaceIdx)).toLowerCase();
    const argsText = spaceIdx === -1 ? '' : withoutSlash.slice(spaceIdx + 1).trim();
    const args = argsText ? argsText.split(/\s+/) : [];

    if (!state.running) {
      if (command === 'start' || command === 'restart') {
        startServer();
      } else {
        warn('The server is stopped. Type /start to bring it back online.');
      }
      return;
    }

    switch (command) {
      case 'help': {
        showHelp();
        break;
      }

      case 'list': {
        info(
          `There are ${state.players.length} of a max of ${state.maxPlayers} players online: ${state.players.join(', ')}`
        );
        break;
      }

      case 'say': {
        if (!argsText) {
          warn('Usage: /say <message>');
          break;
        }
        pushLine({
          level: 'INFO',
          parts: [{ text: '[Server]', cls: 'log-broadcast' }, { text: ` ${argsText}` }],
        });
        break;
      }

      case 'tps': {
        const tps = [
          '20.0',
          (19.9 + Math.random() * 0.1).toFixed(1),
          (19.8 + Math.random() * 0.2).toFixed(1),
        ];
        const mspt = (2.2 + Math.random() * 2.6).toFixed(1);
        const mem = 410 + Math.floor(Math.random() * 90);
        info(`TPS from last 1m, 5m, 15m: ${tps.join(', ')}`);
        muted(
          `MSPT: ${mspt} ms · Memory: ${mem}/2048 MB · Uptime: ${formatUptime(Date.now() - state.startedAt)}`
        );
        break;
      }

      case 'seed': {
        info(`Seed: [${state.seed}]`);
        break;
      }

      case 'time': {
        const first = (args[0] || '').toLowerCase();
        if (!first) {
          info(`The time is ${state.worldTime}`);
          break;
        }
        if (first === 'query') {
          info(`The time is ${state.worldTime}`);
          break;
        }
        if (first === 'set') {
          const presets = { day: 1000, noon: 6000, night: 13000, midnight: 18000 };
          const value = (args[1] || '').toLowerCase();
          if (Object.prototype.hasOwnProperty.call(presets, value)) {
            state.worldTime = presets[value];
            info(`Set the time to ${presets[value]}`);
          } else {
            warn('Unknown time preset. Use day, noon, night, or midnight.');
          }
          break;
        }
        warn('Usage: /time set <day|noon|night|midnight>');
        break;
      }

      case 'clear': {
        logEl.replaceChildren();
        muted('Console cleared. Type /help to see available commands.');
        break;
      }

      case 'stop': {
        stopServer();
        break;
      }

      case 'start': {
        info('The server is already running.');
        break;
      }

      case 'restart': {
        stopServer(() => startServer(), false);
        break;
      }

      default: {
        pushLine({ level: 'INFO', text: `Unknown command. Type "/help" for help.`, tone: 'error' });
      }
    }
  }

  /* ------------------------------------------------------------------------
     Input wiring
     ------------------------------------------------------------------------ */

  function moveCaretToEnd(field) {
    const end = field.value.length;
    try {
      field.setSelectionRange(end, end);
    } catch (_) {
      /* some input types do not support selection ranges */
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = '';
    runCommand(value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') {
      if (!state.history.length) return;
      event.preventDefault();
      state.historyIndex = Math.max(0, state.historyIndex - 1);
      input.value = state.history[state.historyIndex] || '';
      moveCaretToEnd(input);
      return;
    }

    if (event.key === 'ArrowDown') {
      if (!state.history.length) return;
      event.preventDefault();
      state.historyIndex = Math.min(state.history.length, state.historyIndex + 1);
      input.value = state.historyIndex >= state.history.length ? '' : state.history[state.historyIndex];
      moveCaretToEnd(input);
    }
  });

  document.querySelectorAll('[data-command]').forEach((chip) => {
    chip.addEventListener('click', () => {
      runCommand(chip.getAttribute('data-command') || '');
      input.focus({ preventScroll: true });
    });
  });

  // Clicking the log focuses the prompt on desktop, but never steals a text selection.
  if (finePointer) {
    logEl.addEventListener('click', () => {
      const selection = window.getSelection();
      if (selection && String(selection).length > 0) return;
      input.focus({ preventScroll: true });
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */

  function finishBoot() {
    pushLine({ level: 'INFO', text: 'Alex joined the game', tone: 'join' });
    pushLine({ level: 'INFO', text: 'Nova joined the game', tone: 'join' });
    chatLine('Alex', 'morning everyone');
    chatLine('Nova', "server's up, nice");
    muted('Preview ready. Type /help to see what this console can do.');
    state.busy = false;
    scheduleAmbient();
  }

  function boot() {
    state.busy = true;

    if (reduceMotion) {
      BOOT_LINES.forEach((line) => info(line));
      info('Done (2.418s)! For help, type "help"', 'good');
      finishBoot();
      return;
    }

    let i = 0;
    const next = () => {
      if (i < BOOT_LINES.length) {
        info(BOOT_LINES[i]);
        i += 1;
        window.setTimeout(next, 140);
        return;
      }
      info('Done (2.418s)! For help, type "help"', 'good');
      window.setTimeout(finishBoot, 160);
    };
    next();
  }

  boot();
})();
