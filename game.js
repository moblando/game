/**
 * Zoo Nights — Game Engine v4
 * - Start goes straight to current night (no night select screen)
 * - Main menu centered buttons
 * - Power out: office still pannable, no text
 * - Cameras use getRoomImage() from animatronics.js
 * - No sprites shown in office view
 */

// ── Progress ───────────────────────────────────────────────────────
const Progress = {
  get()           { try { return parseInt(localStorage.getItem('zn_unlocked') || '1'); } catch(e) { return 1; } },
  unlock(night)   { try { if (night >= Progress.get()) localStorage.setItem('zn_unlocked', String(night + 1)); } catch(e) {} },
  hasStar(n)      { try { return localStorage.getItem(`zn_star_${n}`) === '1'; } catch(e) { return false; } },
  earnStar(n)     { try { localStorage.setItem(`zn_star_${n}`, '1'); } catch(e) {} },
  hasNightmare()  { try { return localStorage.getItem('zn_nightmare') === '1'; } catch(e) { return false; } },
  unlockNightmare(){ try { localStorage.setItem('zn_nightmare', '1'); } catch(e) {} },
};

// ── Game state ─────────────────────────────────────────────────────
const G = {
  night: 1, power: 100,
  doorClosed: false, ventClosed: false,
  camsOpen: false, currentCam: 'plaza',
  running: false, paused: false, dead: false, won: false,
  powerOut: false,
  hour: 0,
  panPos: 0,
  clockTimer: null, powerTimer: null, zoneTimer: null, circusTimer: null,
  animatronics: null,
  shockDoorCooldown: false, shockVentCooldown: false,
  HOUR_MS: 50000,
  SHOCK_CD_MS: 3000,
};

const HOURS    = ['12 AM','1 AM','2 AM','3 AM','4 AM','5 AM','6 AM'];
const $ = id => document.getElementById(id);

const DRAIN = { base: 0.018, door: 0, vent: 0.018, cam: 0.010, shock: 15 };

// ── System degradation ─────────────────────────────────────────────
// Cameras: fail after 90s of cumulative watch time
// Doors:   fail after 60s of cumulative door-closed time
// Shock:   fail after 3 uses
const SYS = {
  failed:  { cameras: false, doors: false, shock: false },
  camWatchMs:  0,   // ms spent watching cameras
  doorHeldMs:  0,   // ms spent with door closed
  shockCount:  0,   // times shocked
  CAM_FAIL_MS:  90000,  // 1.5 minutes
  DOOR_FAIL_MS: 60000,  // 1 minute
  SHOCK_FAIL_N: 3,
  _camTimer: null,
  _doorTimer: null,
};

// ── Night intro audio ──────────────────────────────────────────────
// Replaces phone call text — plays nightN.mp3 then starts gameplay

// ── Extras data ────────────────────────────────────────────────────
const EXTRAS_CHARS = [
  { name: 'Leo the Lion',      imgs: [{ src:'sprites/leolionjump.png',     label:'Leo — Jumpscare' }] },
  { name: 'Zara the Zebra',    imgs: [{ src:'sprites/zarazebrajump.png',   label:'Zara — Jumpscare' }] },
  { name: 'Gerral the Giraffe',imgs: [{ src:'sprites/geralgiraffejump.png',label:'Gerral — Jumpscare' }] },
  { name: 'Hippa the Hippo',   imgs: [{ src:'sprites/hippahippojump.png',  label:'Hippa — Jumpscare' }] },
];
// Built after DOM ready so ROOMS/getRoomImage are guaranteed loaded
let EXTRAS_LOCS = [];

// ══ BOOT ════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  // Build extras locations now that animatronics.js is loaded
  try {
    EXTRAS_LOCS = Object.entries(ROOMS).map(([id]) => ({
      src:   getRoomImage(id, []),
      label: ROOMS[id].name,
    }));
  } catch(e) { console.warn('EXTRAS_LOCS build failed:', e); }

  try { buildExtras(); } catch(e) { console.warn('buildExtras failed:', e); }
  try { bindMenuButtons(); } catch(e) { console.warn('bindMenuButtons failed:', e); }
  try { bindOptions(); } catch(e) { console.warn('bindOptions failed:', e); }
  try { applyOptions(); } catch(e) { console.warn('applyOptions failed:', e); }
  try { updateStars(); } catch(e) {}
  try { updateNightmareTab(); } catch(e) {}

  // Always run loading sequence last — guaranteed to show menu
  loadingSequence();
});

function showMenu() {
  $('screen-loading').classList.add('hidden');
  ['screen-extras','screen-readme','screen-game',
   'win-screen','gameover-screen'].forEach(id => {
    const el = $(id);
    if (el) el.classList.add('hidden');
  });
  $('screen-menu').classList.remove('hidden');
}

// Start menu audio on the very first user interaction (browser autoplay policy)
(function() {
  let _started = false;
  function _tryStart() {
    if (_started) return;
    _started = true;
    try { AudioEngine.init(); AudioEngine.resume(); AudioEngine.startMainMenu(); } catch(e) {}
    document.removeEventListener('click',   _tryStart);
    document.removeEventListener('keydown', _tryStart);
    document.removeEventListener('touchstart', _tryStart);
  }
  document.addEventListener('click',      _tryStart, { once: true });
  document.addEventListener('keydown',    _tryStart, { once: true });
  document.addEventListener('touchstart', _tryStart, { once: true });
})();

function loadingSequence() {
  // Hard fallback — show menu no matter what after 3 seconds
  setTimeout(showMenu, 3000);

  try {
    const bar = $('load-bar'), msg = $('load-msg');
    const steps = ['Connecting to zoo security...','Loading camera feeds...','Initializing animatronic tracking...','Calibrating power grid...','All systems ready.'];
    let pct = 0, s = 0;
    const iv = setInterval(() => {
      try {
        pct += 20;
        if (pct >= 100) { pct = 100; clearInterval(iv); }
        if (bar) bar.style.width = pct + '%';
        if (msg) msg.textContent = steps[Math.min(s++, steps.length - 1)];
        if (pct >= 100) setTimeout(showMenu, 500);
      } catch(e) { clearInterval(iv); showMenu(); }
    }, 400);
  } catch(e) { showMenu(); }
}

// Main menu music
function showMenuAudio() {
  AudioEngine.init();
  AudioEngine.startMainMenu();
}

function stopMenuAudio() {
  AudioEngine.stopMainMenu();
}

function bindMenuButtons() {
  const unlockAudio = () => {
    try { AudioEngine.resume(); } catch(e) {}
  };

  $('btn-start').onclick   = () => { unlockAudio(); startNight(Progress.get()); };
  $('btn-extras').onclick  = () => { unlockAudio(); showScreen('screen-extras'); };
  $('btn-readme').onclick  = () => { unlockAudio(); showScreen('screen-readme'); loadReadme(); };
  $('btn-options').onclick = () => { unlockAudio(); openOptions(); };
  $('btn-quit').onclick    = () => window.close();

  $('btn-back-extras').onclick = () => showScreen('screen-menu');
  $('btn-back-readme').onclick = () => showScreen('screen-menu');

  $('btn-win-menu').onclick       = goMenu;
  $('btn-next-night').onclick     = () => startNight(Math.min(G.night + 1, 7));
  $('btn-retry').onclick          = () => { if (_deathAudio) { _deathAudio.pause(); _deathAudio.currentTime = 0; _deathAudio = null; } startNight(G.night); };
  $('btn-lose-menu').onclick      = goMenu;
  $('btn-resume').onclick         = unpause;
  $('btn-pause-menu').onclick     = () => { unpause(); goMenu(); };
  $('btn-congrats-menu').onclick    = goMenu;
  $('btn-congrats-night6').onclick  = () => startNight(6);
  $('btn-nm-congrats-menu').onclick = goMenu;
  $('btn-start-nightmare').onclick  = () => { unlockAudio(); startNight(7); };

  document.querySelectorAll('.extras-tab').forEach(t => {
    t.onclick = () => {
      document.querySelectorAll('.extras-tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      $('extras-characters').classList.toggle('hidden', t.dataset.tab !== 'characters');
      $('extras-locations').classList.toggle('hidden',  t.dataset.tab !== 'locations');
      $('extras-nightmare').classList.toggle('hidden',  t.dataset.tab !== 'nightmare');
    };
  });
  $('lightbox-close').onclick = () => $('extras-lightbox').classList.add('hidden');
}

function showScreen(id) {
  ['screen-menu','screen-extras','screen-readme','screen-options'].forEach(s => $(s).classList.add('hidden'));
  $(id).classList.remove('hidden');
}

let _deathAudio = null;

function goMenu() {
  stopGame();
  if (_deathAudio) { _deathAudio.pause(); _deathAudio.currentTime = 0; _deathAudio = null; }
  ['screen-game','win-screen','gameover-screen','power-out',
   'congrats-screen','nightmare-congrats-screen'].forEach(id => $(id).classList.add('hidden'));
  $('screen-menu').classList.remove('hidden');
  showMenuAudio();
}

// ── Extras ──────────────────────────────────────────────────────────
function buildExtras() {
  const cGrid = $('extras-characters'), lGrid = $('extras-locations');
  EXTRAS_CHARS.forEach(char => {
    char.imgs.forEach(item => {
      const card = document.createElement('div');
      card.className = 'extras-card';
      card.innerHTML = `<img src="${item.src}" alt="${item.label}"><div class="card-label">${item.label}</div>`;
      card.onclick   = () => openLightbox(item.src, item.label);
      cGrid.appendChild(card);
    });
  });
  EXTRAS_LOCS.forEach(item => {
    if (!item.src) return;
    const card = document.createElement('div');
    card.className = 'extras-card';
    card.innerHTML = `<img src="${item.src}" alt="${item.label}"><div class="card-label">${item.label}</div>`;
    card.onclick   = () => openLightbox(item.src, item.label);
    lGrid.appendChild(card);
  });
}

function openLightbox(src, label) {
  $('lightbox-img').src = src;
  $('lightbox-label').textContent = label;
  $('extras-lightbox').classList.remove('hidden');
}

// ── Options ────────────────────────────────────────────────────────
const Options = {
  volume:     parseFloat(localStorage.getItem('zn_vol')  ?? '0.75'),
  brightness: parseFloat(localStorage.getItem('zn_bri')  ?? '1.0'),
  save() {
    try { localStorage.setItem('zn_vol', String(this.volume)); localStorage.setItem('zn_bri', String(this.brightness)); } catch(e) {}
  },
};

function applyOptions() {
  // Master volume via AudioEngine master gain
  try { AudioEngine.setMasterVolume(Options.volume); } catch(e) {}
  // Brightness overlay
  let ov = $('brightness-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'brightness-overlay';
    ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9997;background:#000;transition:opacity .3s;';
    document.body.appendChild(ov);
  }
  // brightness 0→1 maps overlay opacity 0.7→0 (darker = more opaque black)
  ov.style.opacity = Math.max(0, (1 - Options.brightness) * 0.75);
}

function openOptions() {
  showScreen('screen-options');
  $('opt-vol').value = Math.round(Options.volume * 100);
  $('opt-vol-val').textContent = Math.round(Options.volume * 100) + '%';
  $('opt-bri').value = Math.round(Options.brightness * 100);
  $('opt-bri-val').textContent = Math.round(Options.brightness * 100) + '%';
}

function bindOptions() {
  $('opt-vol').oninput = () => {
    Options.volume = parseInt($('opt-vol').value) / 100;
    $('opt-vol-val').textContent = Math.round(Options.volume * 100) + '%';
    applyOptions();
  };
  $('opt-bri').oninput = () => {
    Options.brightness = parseInt($('opt-bri').value) / 100;
    $('opt-bri-val').textContent = Math.round(Options.brightness * 100) + '%';
    applyOptions();
  };
  $('btn-options-save').onclick = () => { Options.save(); showScreen('screen-menu'); };
  $('btn-options-back').onclick = () => showScreen('screen-menu');
  $('btn-restart-progress').onclick = () => {
    if (confirm('Reset progress to Night 1?')) {
      try { localStorage.setItem('zn_unlocked','1'); } catch(e) {}
      showScreen('screen-menu');
    }
  };
  $('btn-fullscreen').onclick = toggleFullscreen;
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
    $('btn-fullscreen').textContent = 'EXIT FULLSCREEN';
  } else {
    document.exitFullscreen().catch(() => {});
    $('btn-fullscreen').textContent = 'FULLSCREEN';
  }
}
document.addEventListener('fullscreenchange', () => {
  const btn = $('btn-fullscreen');
  if (btn) btn.textContent = document.fullscreenElement ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
});


function loadReadme() {
  fetch('readme.txt')
    .then(r => r.text())
    .then(t => { $('readme-text').textContent = t; })
    .catch(() => { $('readme-text').textContent = 'readme.txt not found.\nPlace it in the game folder.'; });
}

// ══ NIGHT START ══════════════════════════════════════════════════════
function startNight(night) {
  stopMenuAudio();
  AudioEngine.init(); AudioEngine.resume();
  Object.assign(G, {
    night, power: 100,
    doorClosed: false, ventClosed: false,
    camsOpen: false, currentCam: 'plaza',
    running: false, paused: false, dead: false, won: false, powerOut: false, hour: 0,
    panPos: 0,
    shockDoorCooldown: false, shockVentCooldown: false,
    SHOCK_CD_MS: 9000,
  });
  // Reset system degradation
  resetSYS();

  ['win-screen','gameover-screen','screen-menu','power-out',
   'jumpscare-overlay','pause-overlay','camera-view','reboot-view',
   'congrats-screen','nightmare-congrats-screen'].forEach(id => {
    const el = $(id); if (el) el.classList.add('hidden');
  });
  $('screen-game').classList.remove('hidden');
  // Don't show phone screen — audio plays in background during gameplay

  // Reset office to normal image
  $('office-img').src = 'cameras/office/securityoffice.png';
  $('office-img').style.filter = '';
  $('door-anim').classList.add('hidden');
  $('vent-anim').classList.add('hidden');
  $('shock-flash').classList.add('hidden');
  setDoor(false, true);
  setVent(false, true);
  $('btn-shock-door').classList.remove('on-cooldown');
  $('btn-shock-vent').classList.remove('on-cooldown');
  $('shock-door-cd').classList.add('hidden');
  $('shock-vent-cd').classList.add('hidden');
  setPanPos(0, true);

  $('night-display').textContent = night;
  $('clock-display').textContent = HOURS[0];
  updatePowerUI();

  // Show night title card, then after 2s fade it out and begin
  const card = $('night-title-card');
  const txt  = $('night-title-text');
  txt.textContent = `NIGHT ${night}`;
  card.classList.remove('hidden', 'fading');
  void card.offsetWidth; // force reflow
  setTimeout(() => {
    card.classList.add('fading');
    card.addEventListener('animationend', () => card.classList.add('hidden'), { once: true });
  }, 2000);

  setTimeout(() => showPhoneCall(night), 2200);
}

// ── Night intro audio ────────────────────────────────────────────────
let _introAudio = null;
function showPhoneCall(night) {
  startGameplay();

  if (night === 7) return; // nightmare — no intro, silence is scarier

  // Night 6: 3 rings then creepy synth instead of ranger dave
  // Nights 1-5: 3 rings then nightN.mp3
  let ringCount = 0;
  function playRing() {
    const ring = new Audio('audio/phoneringing.mp3');
    ring.volume = 0.8;
    ring.play().catch(() => {});
    ring.onended = () => {
      ringCount++;
      if (ringCount < 3) { playRing(); return; }
      if (night === 6) {
        AudioEngine.playCreepyNoise();
      } else {
        _introAudio = new Audio(`audio/night${night}.mp3`);
        _introAudio.volume = 0.9;
        _introAudio.play().catch(() => {});
      }
    };
    ring.onerror = () => {
      if (night < 6) {
        _introAudio = new Audio(`audio/night${night}.mp3`);
        _introAudio.volume = 0.9;
        _introAudio.play().catch(() => {});
      }
    };
  }
  playRing();
}

// ══ GAMEPLAY ══════════════════════════════════════════════════════════
function startGameplay() {
  G.running = true;

  // Nightmare mode (night 7) — harsher everything
  if (G.night === 7) {
    G.HOUR_MS     = 40000;
    G.SHOCK_CD_MS = 12000;
    DRAIN.base    = 0.040;
    DRAIN.vent    = 0.035;
    DRAIN.cam     = 0.025;
    DRAIN.shock   = 20;
    SYS.CAM_FAIL_MS  = 45000;  // 45s watching cams
    SYS.DOOR_FAIL_MS = 30000;  // 30s holding door
    SYS.SHOCK_FAIL_N = 2;      // 2 shocks
    document.body.style.filter = 'brightness(0.72)';
  } else {
    G.HOUR_MS     = 50000;
    G.SHOCK_CD_MS = 9000;
    DRAIN.base    = 0.018;
    DRAIN.vent    = 0.018;
    DRAIN.cam     = 0.010;
    DRAIN.shock   = 15;
    SYS.CAM_FAIL_MS  = 90000;  // 90s watching cams
    SYS.DOOR_FAIL_MS = 60000;  // 60s holding door
    SYS.SHOCK_FAIL_N = 3;      // 3 shocks
    document.body.style.filter = '';
  }

  AudioEngine.startOffice();
  bindGameControls();
  bindPanning();

  G.animatronics = buildAnimatronics(G.night);
  Object.values(G.animatronics).forEach(a => { a.setCallback(onAnimMove); a.activate(G.night); });
  AnimTick.start(G.animatronics, () => ({ doorClosed: G.doorClosed, ventClosed: G.ventClosed }));

  startClock(); startPower(); startZoneAudio(); startFlicker(); startCircusTimer();
  startCamWatchTimer(); startDoorHeldTimer();
}

function stopGame() {
  G.running = false;
  document.body.style.filter = '';
  if (_introAudio) { _introAudio.pause(); _introAudio = null; }
  stopCamWatchTimer(); stopDoorHeldTimer();
  _rebootTimers = {};
  AnimTick.stop();
  clearInterval(G.clockTimer); clearInterval(G.powerTimer);
  clearInterval(G.zoneTimer);  clearTimeout(G.circusTimer);
  AudioEngine.stopAll();
  if (G.animatronics) Object.values(G.animatronics).forEach(a => a.deactivate());
}

// ── Panning — mouse position on office-view div ───────────────────
function bindPanning() {
  const view = $('office-view');
  view.addEventListener('mousemove', e => {
    if (!G.running && !G.powerOut) return;
    if (G.paused || G.camsOpen) return;
    const rect = view.getBoundingClientRect();
    const norm = (e.clientX - rect.left) / rect.width;  // 0..1
    G.panPos   = (norm - 0.5) * 2;                       // -1..+1
    applyPan();
  });
  view.addEventListener('mouseleave', () => {
    G.panPos = 0; applyPan();
  });
}
function setPanPos(pos, instant = false) {
  G.panPos = pos; applyPan(instant);
}
function applyPan(instant = false) {
  // Panning disabled — office image stays centered at full view
  const c = $('office-pan-container');
  c.style.transition = 'none';
  c.style.left = '0%';
  $('left-controls').style.opacity  = 1;
  $('right-controls').style.opacity = 1;
}

// ── System Degradation ─────────────────────────────────────────────
function startCamWatchTimer() {
  if (SYS._camTimer || SYS.failed.cameras) return;
  SYS._camTimer = setInterval(() => {
    if (!G.running || G.paused || !G.camsOpen) return;
    SYS.camWatchMs += 500;
    if (SYS.camWatchMs >= SYS.CAM_FAIL_MS) failSystem('cameras');
  }, 500);
}
function stopCamWatchTimer() {
  if (SYS._camTimer) { clearInterval(SYS._camTimer); SYS._camTimer = null; }
}
function startDoorHeldTimer() {
  if (SYS._doorTimer || SYS.failed.doors) return;
  SYS._doorTimer = setInterval(() => {
    if (!G.running || G.paused) return;
    if (!G.doorClosed && !G.ventClosed) return;
    SYS.doorHeldMs += 500;
    if (SYS.doorHeldMs >= SYS.DOOR_FAIL_MS) failSystem('doors');
  }, 500);
}
function stopDoorHeldTimer() {
  if (SYS._doorTimer) { clearInterval(SYS._doorTimer); SYS._doorTimer = null; }
}
function trackShockUse() {
  if (SYS.failed.shock) return;
  SYS.shockCount++;
  if (SYS.shockCount >= SYS.SHOCK_FAIL_N) failSystem('shock');
}

function failSystem(sys) {
  if (SYS.failed[sys]) return;
  SYS.failed[sys] = true;
  if (sys === 'cameras') {
    stopCamWatchTimer();
    if (G.camsOpen) {
      $('cam-feed-bg').style.backgroundImage = 'none';
      $('cam-feed-bg').style.background = '#000';
      $('cam-feed-anim').innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:monospace;font-size:2rem;color:#ff2020;letter-spacing:6px;font-weight:bold;">ERROR</div>';
    }
  }
  if (sys === 'doors') {
    stopDoorHeldTimer();
    ['btn-door','btn-vent'].forEach(id => $(id)?.classList.add('sys-failed'));
  }
  if (sys === 'shock') {
    ['btn-shock-door','btn-shock-vent'].forEach(id => $(id)?.classList.add('sys-failed'));
  }
  updateRebootUI();
}

function rebootSystem(sys) {
  SYS.failed[sys] = false;
  if (sys === 'cameras') {
    SYS.camWatchMs = 0;
    $('cam-feed-bg').style.background = '';
    $('cam-feed-anim').innerHTML = '';
    if (G.camsOpen) switchCam(G.currentCam);
    startCamWatchTimer();
  }
  if (sys === 'doors') {
    SYS.doorHeldMs = 0;
    ['btn-door','btn-vent'].forEach(id => $(id)?.classList.remove('sys-failed'));
    startDoorHeldTimer();
  }
  if (sys === 'shock') {
    SYS.shockCount = 0;
    ['btn-shock-door','btn-shock-vent'].forEach(id => $(id)?.classList.remove('sys-failed'));
  }
  updateRebootUI();
}

function updateRebootUI() {
  ['cameras','doors','shock'].forEach(sys => {
    const btn    = $(`reboot-btn-${sys}`);
    const status = $(`reboot-status-${sys}`);
    const failed = SYS.failed[sys];
    if (status) {
      status.textContent = failed ? 'FAILED' : 'OK';
      status.style.color = failed ? '#ff2020' : '#22cc22';
    }
    if (btn) btn.disabled = !failed;
  });
}

function resetSYS() {
  stopCamWatchTimer(); stopDoorHeldTimer();
  SYS.failed.cameras = false; SYS.failed.doors = false; SYS.failed.shock = false;
  SYS.camWatchMs = 0; SYS.doorHeldMs = 0; SYS.shockCount = 0;
  SYS._camTimer = null; SYS._doorTimer = null;
}

// ── Controls ──────────────────────────────────────────────────────────
let _ctrlsBound = false;
function bindGameControls() {
  $('btn-door').onclick       = () => toggleDoor();
  $('btn-vent').onclick       = () => toggleVent();
  $('btn-shock-door').onclick = () => shock('door');
  $('btn-shock-vent').onclick = () => shock('vent');
  $('cam-lift-btn').onclick   = toggleCams;
  $('lower-cam-btn').onclick  = closeCams;
  $('reboot-lift-btn').onclick = toggleRebootPanel;
  $('close-reboot-btn').onclick = toggleRebootPanel;
  document.querySelectorAll('.csb').forEach(b => b.onclick = () => switchCam(b.dataset.cam));
  ['cameras','doors','shock'].forEach(sys => {
    const btn = $(`reboot-btn-${sys}`);
    if (btn) btn.onclick = () => startReboot(sys);
  });

  if (!_ctrlsBound) {
    _ctrlsBound = true;
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); G.paused ? unpause() : pause(); return; }
      if (e.key === 'Shift')  { e.preventDefault(); toggleRebootPanel(); return; }
      if (G.powerOut) return;
      if (!G.running || G.paused) return;
      if (e.key === 'q' || e.key === 'Q') toggleDoor();
      if (e.key === 'e' || e.key === 'E') toggleVent();
      if (e.key === 'z' || e.key === 'Z') shock('door');
      if (e.key === 'x' || e.key === 'X') shock('vent');
      if (e.key === ' ') { e.preventDefault(); toggleCams(); }
    });
  }
}

// ── Reboot Panel ───────────────────────────────────────────────────
let _rebootTimers = {};
function toggleRebootPanel() {
  if (!G.running || G.paused) return;
  const panel = $('reboot-view');
  const isOpen = !panel.classList.contains('hidden');
  if (isOpen) { panel.classList.add('hidden'); return; }
  // Close cameras if open
  if (G.camsOpen) closeCams();
  updateRebootUI();
  panel.classList.remove('hidden');
}

function startReboot(sys) {
  if (_rebootTimers[sys]) return; // already rebooting
  const btn  = $(`reboot-btn-${sys}`);
  const wrap = $(`reboot-prog-${sys}`);
  const fill = wrap ? wrap.querySelector('.reboot-prog-fill') : null;
  if (btn)  { btn.textContent = 'REBOOTING...'; btn.disabled = true; }
  if (wrap) { wrap.classList.remove('hidden'); }
  if (fill) { fill.style.width = '0%'; }

  let pct = 0;
  const REBOOT_MS = 8000;
  const iv = setInterval(() => {
    pct += (100 / (REBOOT_MS / 100));
    if (fill) fill.style.width = Math.min(pct, 100) + '%';
    if (pct >= 100) {
      clearInterval(iv);
      delete _rebootTimers[sys];
      if (btn)  { btn.textContent = 'REBOOT'; btn.disabled = true; } // stays disabled until failed again
      if (wrap) wrap.classList.add('hidden');
      rebootSystem(sys);
    }
  }, 100);
  _rebootTimers[sys] = iv;
}

// ── Door & Vent ───────────────────────────────────────────────────────
function toggleDoor() {
  if (!G.running || G.paused) return;
  if (SYS.failed.doors) { AudioEngine.playClickFail(); return; }
  setDoor(!G.doorClosed);
}
function toggleVent()  {
  if (!G.running || G.paused) return;
  if (SYS.failed.doors) { AudioEngine.playClickFail(); return; }
  setVent(!G.ventClosed);
}

function setDoor(closed, silent = false) {
  G.doorClosed = closed;
  const btn = $('btn-door');
  btn.querySelector('.ctrl-text').textContent = closed ? 'OPEN' : 'CLOSE';
  btn.classList.toggle('active-door', closed);
  $('ud-door').classList.toggle('on', closed);
  if (!silent) { closed ? AudioEngine.playDoorClose() : AudioEngine.playDoorOpen(); }
}
function setVent(closed, silent = false) {
  G.ventClosed = closed;
  const btn = $('btn-vent');
  btn.querySelector('.ctrl-text').textContent = closed ? 'OPEN' : 'CLOSE';
  btn.classList.toggle('active-vent', closed);
  $('ud-vent').classList.toggle('on', closed);
  if (!silent) { closed ? AudioEngine.playDoorClose() : AudioEngine.playDoorOpen(); }
}

// ── Shock ──────────────────────────────────────────────────────────────
function shock(side) {
  if (!G.running || G.paused || G.powerOut) return;
  if (SYS.failed.shock) { AudioEngine.playClickFail(); return; }
  if (side === 'door' && G.shockDoorCooldown) return;
  if (side === 'vent' && G.shockVentCooldown) return;
  if (G.power <= 0) return;

  trackShockUse();
  AudioEngine.resume();
  AudioEngine.playShock();
  G.power = Math.max(0, G.power - DRAIN.shock);
  updatePowerUI();

  $('shock-flash').classList.remove('hidden');
  setTimeout(() => $('shock-flash').classList.add('hidden'), 200);

  // Repel any animatronic at that entrance — back 2, or 3 if blocked, or to den
  const targetRoom = side === 'door' ? 'DOOR_LEFT'    : 'VENT_OFFICE';
  const bounceRoom = side === 'door' ? 'outside'      : 'vent';
  const occupancyMap = getOccupancyMap(G.animatronics);
  Object.values(G.animatronics).forEach(a => {
    if (a.room !== targetRoom && a.room !== bounceRoom) return;
    const path = a.activePath;
    if (!path) { a.room = a.homeRoom; return; }
    const idx = path.indexOf(a.room);
    if (idx < 0) { a.room = a.homeRoom; return; }

    // Try stepping back 2
    let dest2 = idx >= 2 ? path[idx - 2] : null;
    let dest3 = idx >= 3 ? path[idx - 3] : null;

    // Check if dest2 is free (excluding self)
    const isFree = (room) => {
      if (!room || room === 'DOOR_LEFT' || room === 'VENT_OFFICE') return false;
      const occ = (occupancyMap[room] || []).filter(id => id !== a.id);
      const maxOcc = MULTI_ROOM.has(room) ? 2 : 1;
      return occ.length < maxOcc;
    };

    if (dest2 && isFree(dest2)) {
      a.room = dest2;
    } else if (dest3 && isFree(dest3)) {
      a.room = dest3;
    } else {
      a.room = a.homeRoom;
    }
    a.stun(3); // 3 ticks (~24s) of slowdown after being zapped
  });

  // Cooldown
  const cdKey = side === 'door' ? 'shockDoorCooldown' : 'shockVentCooldown';
  const cdBtn = $(side === 'door' ? 'btn-shock-door' : 'btn-shock-vent');
  const cdBar = $(side === 'door' ? 'shock-door-cd'  : 'shock-vent-cd');
  G[cdKey] = true;
  cdBtn.classList.add('on-cooldown');
  cdBar.classList.remove('hidden');
  cdBar.style.display = 'none'; void cdBar.offsetWidth; cdBar.style.display = '';
  setTimeout(() => {
    G[cdKey] = false;
    cdBtn.classList.remove('on-cooldown');
    cdBar.classList.add('hidden');
  }, G.SHOCK_CD_MS);
}

// ── Cameras ────────────────────────────────────────────────────────────
function toggleCams() {
  if (!G.running || G.paused || G.powerOut) return;
  AudioEngine.resume();
  G.camsOpen ? closeCams() : openCams();
}
function openCams() {
  if (SYS.failed.cameras) {
    // Show error state instead
    $('camera-view').classList.remove('hidden');
    G.camsOpen = true;
    $('ud-cam').classList.add('on');
    $('cam-feed-bg').style.backgroundImage = 'none';
    $('cam-feed-bg').style.background = '#000';
    $('cam-feed-anim').innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:monospace;font-size:2rem;color:#ff2020;letter-spacing:6px;font-weight:bold;">ERROR</div>';
    AudioEngine.playCameraOpen();
    return;
  }
  G.camsOpen = true;
  $('camera-view').classList.remove('hidden');
  if (G.animatronics?.lion) G.animatronics.lion.camsOpen = true;
  AudioEngine.playCameraOpen();
  $('ud-cam').classList.add('on');
  switchCam(G.currentCam);
  // TV static burst
  const s = $('cam-static');
  s.classList.remove('fading'); s.classList.add('visible');
  setTimeout(() => { s.classList.add('fading'); setTimeout(() => s.classList.remove('visible','fading'), 350); }, 400);
}
function closeCams() {
  G.camsOpen = false;
  // Quick static flash on close
  const s = $('cam-static');
  s.classList.remove('fading'); s.classList.add('visible');
  setTimeout(() => { s.classList.add('fading'); setTimeout(() => s.classList.remove('visible','fading'), 300); }, 120);
  setTimeout(() => {
    $('camera-view').classList.add('hidden');
  }, 150);
  if (G.animatronics?.lion) G.animatronics.lion.camsOpen = false;
  AudioEngine.playCameraClose();
  $('ud-cam').classList.remove('on');
}

function switchCam(camId) {
  if (!ROOMS[camId]) return;
  G.currentCam = camId;
  AudioEngine.playCameraSwitch();
  // Brief static flicker on channel switch
  const s = $('cam-static');
  s.classList.remove('fading'); s.classList.add('visible');
  setTimeout(() => { s.classList.add('fading'); setTimeout(() => s.classList.remove('visible','fading'), 200); }, 80);
  document.querySelectorAll('.csb').forEach(b => b.classList.toggle('active', b.dataset.cam === camId));
  $('cam-label').textContent = `CAM — ${ROOMS[camId].name.toUpperCase()}`;

  // Get current occupants of this room
  const occ = G.animatronics
    ? Object.values(G.animatronics).filter(a => a.room === camId).map(a => a.id)
    : [];
  const imgPath = getRoomImage(camId, occ);
  $('cam-feed-bg').style.backgroundImage = imgPath ? `url('${imgPath}')` : 'none';
  // No animatronic sprite overlay — image itself has the character baked in
  $('cam-feed-anim').innerHTML = '';
}

// ── Animatronic move callback ───────────────────────────────────────────
function onAnimMove(anim, from, to) {
  if (G.camsOpen && (G.currentCam === from || G.currentCam === to)) {
    switchCam(G.currentCam);
  }

  if (to === 'DOOR_LEFT') {
    if (G.doorClosed) {
      anim.room = 'outside';
      if (G.camsOpen && G.currentCam === 'outside') switchCam('outside');
    } else {
      doJumpscare(anim);
    }
  } else if (to === 'VENT_OFFICE') {
    if (G.ventClosed) {
      anim.room = 'vent';
      if (G.camsOpen && G.currentCam === 'vent') switchCam('vent');
    } else {
      doJumpscare(anim);
    }
  }
}

// ── Zone audio ─────────────────────────────────────────────────────────
function startZoneAudio() {
  G.zoneTimer = setInterval(() => {
    if (!G.running && !G.powerOut) return;
    if (!G.animatronics) return;
    const rooms   = Object.values(G.animatronics).map(a => a.room);
    const atDoor  = rooms.some(r => r === 'outside' || r === 'DOOR_LEFT');
    const atMetal = !atDoor && rooms.some(r => r === 'hallway');
    const inVent  = Object.values(G.animatronics).find(a => a.room === 'vent' || a.room === 'VENT_OFFICE');
    AudioEngine.setBreathingSound(atDoor);
    AudioEngine.setMetalSound(atMetal);
    AudioEngine.setVentSound(!!inVent, inVent ? 0.5 : 0);
  }, 500);
}

// ── Circus music ───────────────────────────────────────────────────────
function startCircusTimer() {
  function schedule() {
    G.circusTimer = setTimeout(() => {
      if (G.running && !G.paused) AudioEngine.playCircusMusic();
      schedule();
    }, 30000 + Math.random() * 60000);
  }
  schedule();
}

// ── Jumpscare sequence ─────────────────────────────────────────────────
function doJumpscare(anim) {
  if (G.dead) return;
  G.dead = true;
  stopGame();
  document.body.style.background = '#500000';
  setTimeout(() => document.body.style.background = '', 80);

  $('jumpscare-img').src = anim.getJumpscare();
  $('jumpscare-overlay').classList.remove('hidden');
  AudioEngine.playJumpscare();

  setTimeout(() => {
    $('jumpscare-overlay').classList.add('hidden');
    $('lose-name').textContent = anim.name;
    _deathAudio = AudioEngine.playDeathSound();
    $('gameover-screen').classList.remove('hidden');
  }, 2500);
}

// ── Power ──────────────────────────────────────────────────────────────
function startPower() {
  G.powerTimer = setInterval(() => {
    if (!G.running || G.paused) return;
    let d = DRAIN.base;
    if (G.doorClosed) d += DRAIN.door;
    if (G.ventClosed) d += DRAIN.vent;
    if (G.camsOpen)   d += DRAIN.cam;
    d *= (0.8 + G.night * 0.08);
    G.power = Math.max(0, G.power - d);
    updatePowerUI();
    if (G.power <= 0) doPowerOut();
  }, 200);
}

function updatePowerUI() {
  const pct = Math.round(G.power);
  $('power-bar').style.width     = pct + '%';
  $('power-pct').textContent     = pct + '%';
  $('power-bar').style.background = pct < 20 ? 'var(--red)' : pct < 50 ? 'var(--amber)' : '';
}

function doPowerOut() {
  if (G.dead || G.won || G.powerOut) return;
  G.powerOut = true;
  G.running  = false;

  AnimTick.stop();
  clearInterval(G.clockTimer);
  clearInterval(G.powerTimer);
  clearTimeout(G.circusTimer);
  // Keep zoneTimer running for audio

  // Force open door & vent
  setDoor(false, true);
  setVent(false, true);
  closeCams();
  AudioEngine.stopAll();
  AudioEngine.playPowerDown();

  // Switch office to dark image — panning still works (bindPanning checks powerOut)
  $('office-img').src         = 'cameras/office/securityofficedark.png';
  $('office-img').style.filter = 'brightness(0.6)';

  // After 10s, Leo runs, then jumpscare
  setTimeout(() => {
    const runAudio = AudioEngine.playLeoRun();
    const afterRun = () => {
      G.dead = true;
      G.powerOut = false;
      $('jumpscare-img').src = G.animatronics.lion.getJumpscare();
      $('jumpscare-overlay').classList.remove('hidden');
      AudioEngine.playJumpscare();
      setTimeout(() => {
        $('jumpscare-overlay').classList.add('hidden');
        $('lose-name').textContent = 'Leo the Lion';
        _deathAudio = AudioEngine.playDeathSound();
        $('gameover-screen').classList.remove('hidden');
        clearInterval(G.zoneTimer);
        AudioEngine.stopAll();
      }, 2500);
    };
    if (runAudio) {
      let fired = false;
      const once = () => { if (!fired) { fired = true; afterRun(); } };
      runAudio.onended = once;
      setTimeout(once, Math.max((runAudio.duration || 3) * 1000 + 500, 4000));
    } else {
      setTimeout(afterRun, 3000);
    }
  }, 10000);
}

// ── Clock ──────────────────────────────────────────────────────────────
function startClock() {
  $('clock-display').textContent = HOURS[0];
  G.clockTimer = setInterval(() => {
    if (!G.running || G.paused) return;
    G.hour++;
    $('clock-display').textContent = HOURS[Math.min(G.hour, 6)];
    if (G.hour >= 6) doWin();
  }, G.HOUR_MS);
}

// ── Win ────────────────────────────────────────────────────────────────
function doWin() {
  if (G.dead || G.won) return;
  G.won = true;
  stopGame();
  AudioEngine.play6AM();
  Progress.unlock(G.night);

  // Night 5 — earn first star, show congrats screen
  if (G.night === 5) {
    Progress.earnStar(1);
    updateStars();
    setTimeout(() => { $('congrats-screen').classList.remove('hidden'); }, 800);
    return;
  }

  // Night 6 — earn second star, unlock nightmare
  if (G.night === 6) {
    Progress.earnStar(2);
    Progress.unlockNightmare();
    updateStars();
    updateNightmareTab();
    setTimeout(() => {
      $('win-night').textContent = G.night;
      $('btn-next-night').classList.add('hidden'); // no night 7 from win screen — go to extras
      $('win-screen').classList.remove('hidden');
    }, 800);
    return;
  }

  // Night 7 (nightmare) — show special congrats
  if (G.night === 7) {
    setTimeout(() => { $('nightmare-congrats-screen').classList.remove('hidden'); }, 800);
    return;
  }

  // Default — nights 1–4
  setTimeout(() => {
    $('win-night').textContent = G.night;
    $('btn-next-night').classList.toggle('hidden', G.night >= 6);
    $('win-screen').classList.remove('hidden');
  }, 800);
}

function updateStars() {
  const s1 = $('menu-star-1'), s2 = $('menu-star-2');
  if (s1) s1.classList.toggle('hidden', !Progress.hasStar(1));
  if (s2) s2.classList.toggle('hidden', !Progress.hasStar(2));
}

function updateNightmareTab() {
  const tab = $('extras-tab-nightmare');
  const sec = $('extras-nightmare');
  if (!tab || !sec) return;
  if (Progress.hasNightmare()) {
    tab.classList.remove('hidden');
  } else {
    tab.classList.add('hidden');
    sec.classList.add('hidden');
  }
}

// ── Pause ──────────────────────────────────────────────────────────────
function pause() {
  if (!G.running || G.dead || G.won || G.powerOut) return;
  G.paused = true;
  AudioEngine.stopAll();
  $('pause-overlay').classList.remove('hidden');
}
function unpause() {
  if (!G.paused) return;
  G.paused = false;
  $('pause-overlay').classList.add('hidden');
  if (G.running) AudioEngine.startOffice();
}

// ── Camera flicker ─────────────────────────────────────────────────────
function startFlicker() {
  const el = $('cam-flicker');
  (function f() {
    if (G.camsOpen) { el.style.opacity = Math.random() * 0.1; setTimeout(() => el.style.opacity = 0, 80); }
    setTimeout(f, 2000 + Math.random() * 5000);
  })();
}