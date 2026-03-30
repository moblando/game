/**
 * Zoo Nights — Audio Engine
 *
 * FILE MAP:
 *  audio/officesound.wav      — loops in office always
 *  audio/camerasound.wav      — loops while cameras open
 *  audio/cameraopen.wav       — one-shot when camera raised
 *  audio/metalsound1.wav      — loops when animatronic near (hallway/outside)
 *  audio/breathingsound.wav   — loops when animatronic at outside office / vent entrance
 *  audio/jumpscare.mp3        — one-shot jumpscare (replaced by deathsound sequence)
 *  audio/shocksound.wav       — one-shot on shock
 *  audio/powerdownsound.wav   — one-shot on power out
 *  audio/leorunsound.wav      — one-shot during power-out sequence (then Leo jumpscare)
 *  audio/deathsound.m4a       — one-shot after jumpscare, over game over screen
 *  audio/ventcrawl.wav        — loops when animatronic in vent (volume scales)
 *  audio/circusmusic.wav      — random cam distraction
 */

const AudioEngine = (() => {
  // Loop handles
  let _office  = null;
  let _mainmenu = null;
  let _camera  = null;
  let _metal   = null;
  let _breath  = null;
  let _vent    = null;
  // State flags to avoid re-triggering
  let _metalOn  = false;
  let _breathOn = false;
  let _ventOn   = false;
  // Synth context
  let _ctx = null, _master = null;
  const _cache = {};

  function init() {
    if (_ctx) return;
    _ctx = new (window.AudioContext || window.webkitAudioContext)();
    _master = _ctx.createGain();
    _master.gain.value = 0.75;
    _master.connect(_ctx.destination);
  }
  function resume() { if (_ctx?.state === 'suspended') _ctx.resume(); }

  // ── File helpers ─────────────────────────────────────────────
  function _el(path) {
    if (!_cache[path]) _cache[path] = new Audio(path);
    return _cache[path];
  }
  function _play(path, { loop=false, vol=0.8, restart=true }={}) {
    if (!path) return null;
    try {
      const a = _el(path);
      a.loop = loop; a.volume = Math.max(0, Math.min(1, vol * _masterVol));
      if (restart) a.currentTime = 0;
      a.play().catch(()=>{});
      return a;
    } catch(e) { console.warn('Audio:', path, e); return null; }
  }
  function _stop(a) {
    if (!a) return;
    try { a.pause(); a.currentTime = 0; } catch(e) {}
  }
  function _fade(a, toVol, ms=500) {
    if (!a) return;
    const steps=20, dt=ms/steps, dv=(toVol - a.volume)/steps;
    let s=0;
    const iv = setInterval(()=>{
      s++;
      a.volume = Math.max(0, Math.min(1, a.volume+dv));
      if (s>=steps) { clearInterval(iv); if (toVol<=0) _stop(a); }
    }, dt);
  }

  // ── Synth fallbacks ──────────────────────────────────────────
  function _tone({freq=440,type='sine',dur=0.3,vol=0.4,atk=0.01,rel=0.2,delay=0}) {
    if (!_ctx) return;
    const t=_ctx.currentTime+delay, o=_ctx.createOscillator(), g=_ctx.createGain();
    o.type=type; o.frequency.value=freq;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+atk);
    g.gain.setValueAtTime(vol*.7,t+dur-rel); g.gain.linearRampToValueAtTime(0,t+dur);
    o.connect(g); g.connect(_master); o.start(t); o.stop(t+dur+.05);
  }
  function _noise({dur=0.3,vol=0.3,freq=200,q=1,atk=0.01,delay=0}) {
    if (!_ctx) return;
    const t=_ctx.currentTime+delay;
    const buf=_ctx.createBuffer(1,Math.ceil(_ctx.sampleRate*dur),_ctx.sampleRate);
    const d=buf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    const src=_ctx.createBufferSource(); src.buffer=buf;
    const flt=_ctx.createBiquadFilter(); flt.type='bandpass'; flt.frequency.value=freq; flt.Q.value=q;
    const g=_ctx.createGain();
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+atk); g.gain.linearRampToValueAtTime(0,t+dur);
    src.connect(flt); flt.connect(g); g.connect(_master); src.start(t); src.stop(t+dur+.05);
  }

  // ══ PUBLIC ══════════════════════════════════════════════════

  function setMasterVolume(v) {
    // Scale all active HTML audio elements
    const vol = Math.max(0, Math.min(1, v));
    [_office, _mainmenu, _camera, _metal, _breath, _vent].forEach(a => { if (a) try { a.volume = vol * 0.9; } catch(e){} });
    // Also store for new sounds
    _masterVol = vol;
  }
  let _masterVol = 0.75;


  function startMainMenu() {
    if (_mainmenu && !_mainmenu.paused) return;
    _mainmenu = _play('audio/mainmenu.mp3', {loop:true, vol:0.7, restart:false});
  }
  function stopMainMenu() { _stop(_mainmenu); _mainmenu = null; }

  // Office base loop
  function startOffice() {
    if (_office && !_office.paused) return;
    _office = _play('audio/officesound.wav', {loop:true, vol:0.45, restart:false});
  }
  function stopOffice() { _stop(_office); _office=null; }

  // Camera sounds
  function playCameraOpen() {
    _play('audio/cameraopen.wav', {loop:false, vol:0.85});
    setTimeout(()=>{
      if (_camera && !_camera.paused) return;
      _camera = _play('audio/camerasound.wav', {loop:true, vol:0.4, restart:false});
    }, 250);
  }
  function playCameraClose() {
    _fade(_camera, 0, 400);
    setTimeout(()=>{ _stop(_camera); _camera=null; }, 420);
    _tone({freq:500, type:'square', dur:0.07, vol:0.1, atk:0.005});
  }
  function playCameraSwitch() {
    _noise({dur:0.05, vol:0.1, freq:2800, q:3, atk:0.005});
  }

  // Zone sounds — called every 500ms by game
  function setMetalSound(active) {
    if (active === _metalOn) return;
    _metalOn = active;
    if (active) {
      if (!_metal || _metal.paused)
        _metal = _play('audio/metalsound1.wav', {loop:true, vol:0.5, restart:false});
    } else {
      _fade(_metal, 0, 600);
      setTimeout(()=>{ _stop(_metal); _metal=null; }, 650);
    }
  }
  function setBreathingSound(active) {
    if (active === _breathOn) return;
    _breathOn = active;
    if (active) {
      if (!_breath || _breath.paused)
        _breath = _play('audio/breathingsound.wav', {loop:true, vol:0.7, restart:false});
    } else {
      _fade(_breath, 0, 500);
      setTimeout(()=>{ _stop(_breath); _breath=null; }, 550);
    }
  }
  // Vent crawl — volume scales with vent progress (0=far, 1=at office)
  function setVentSound(active, proximity=0) {
    if (!active) {
      if (_ventOn) {
        _ventOn = false;
        _fade(_vent, 0, 500);
        setTimeout(()=>{ _stop(_vent); _vent=null; }, 550);
      }
      return;
    }
    _ventOn = true;
    const vol = 0.15 + proximity * 0.65; // 0.15 → 0.8
    if (!_vent || _vent.paused) {
      _vent = _play('audio/metalsound1.wav', {loop:true, vol, restart:false});
    } else {
      _vent.volume = Math.max(0.1, Math.min(1, vol));
    }
  }

  // One-shots
  function playShock() {
    _play('audio/shocksound.wav', {loop:false, vol:0.9});
  }
  function playDoorClose() {
    _noise({dur:0.2, vol:0.55, freq:160, q:0.4, atk:0.005});
    _tone({freq:80, type:'triangle', dur:0.4, vol:0.28, atk:0.01});
    _tone({freq:60, type:'triangle', dur:0.5, vol:0.2, atk:0.02, delay:0.1});
  }
  function playDoorOpen() {
    _noise({dur:0.22, vol:0.4, freq:200, q:0.6, atk:0.01});
    _tone({freq:100, type:'triangle', dur:0.2, vol:0.18, atk:0.01});
  }
  function playPowerDown() {
    stopAll();
    _play('audio/powerdownsound.wav', {loop:false, vol:1.0});
  }
  function playLeoRun() {
    return _play('audio/leorunsound.wav', {loop:false, vol:1.0});
  }
  function playJumpscare() {
    _play('audio/jumpscare.mp3', {loop:false, vol:1.0});
  }
  function playDeathSound() {
    return _play('audio/deathsound.m4a', {loop:false, vol:1.0});
  }
  function play6AM() {
    [523,659,784,1047,784,659,523].forEach((f,i)=>
      _tone({freq:f, type:'triangle', dur:0.4, vol:0.3, atk:0.02, delay:i*0.22})
    );
  }
  function playCircusMusic() {
    _play('audio/circusmusic.wav', {loop:false, vol:0.35});
  }

  function playCreepyNoise() {
    if (!_ctx) return;
    const dur = 4.0;
    _tone({freq: 60,  type: 'sine',     dur, vol: 0.18, atk: 0.4, rel: 1.0});
    _tone({freq: 87,  type: 'sine',     dur, vol: 0.12, atk: 0.6, rel: 0.8, delay: 0.2});
    _tone({freq: 123, type: 'triangle', dur, vol: 0.08, atk: 0.3, rel: 1.2, delay: 0.5});
    _tone({freq: 41,  type: 'sine',     dur, vol: 0.15, atk: 0.8, rel: 0.6, delay: 0.1});
    _noise({dur, vol: 0.06, freq: 300, q: 0.3, atk: 0.5});
  }
  function playClickFail() {
    // Dry, dead click — like a button with no power
    _noise({dur:0.06, vol:0.3, freq:120, q:0.5, atk:0.002});
    _tone({freq:80, type:'square', dur:0.08, vol:0.15, atk:0.002});
  }
  function stopAll() {
    [_office, _mainmenu, _camera, _metal, _breath, _vent].forEach(_stop);
    _office=_mainmenu=_camera=_metal=_breath=_vent=null;
    _metalOn=_breathOn=_ventOn=false;
  }

  return {
    init, resume, stopAll, setMasterVolume,
    startMainMenu, stopMainMenu,
    startOffice, stopOffice,
    playCameraOpen, playCameraClose, playCameraSwitch,
    setMetalSound, setBreathingSound, setVentSound,
    playShock, playDoorClose, playDoorOpen, playClickFail, playCreepyNoise,
    playPowerDown, playLeoRun, playJumpscare, playDeathSound,
    play6AM, playCircusMusic,
  };
})();