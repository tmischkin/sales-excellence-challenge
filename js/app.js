(function () {
  'use strict';
  var KEY = 'arthrex-sec-v1';
  var D = window.SEC_DEFAULTS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var uid = function () { return 'x' + Math.random().toString(36).slice(2, 8); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  /* ---------- state ---------- */
  var S = load();
  function load() {
    var base = { cfg: clone({ categories: D.categories, cards: D.cards, settings: D.settings }), players: D.players.map(function (n) { return { name: n, score: 0 }; }), current: 0, used: {} };
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.cfg && raw.cfg.categories && raw.cfg.cards) {
        raw.cfg.settings = Object.assign({}, D.settings, raw.cfg.settings);
        base.cfg = raw.cfg;
        if (Array.isArray(raw.players) && raw.players.length) base.players = raw.players;
        base.current = raw.current || 0; base.used = raw.used || {};
      }
    } catch (e) {}
    return base;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function cats() { return S.cfg.categories; }
  function cat(id) { return cats().filter(function (c) { return c.id === id; })[0]; }
  function setg() { return S.cfg.settings; }
  function nPlayers() { return clamp(setg().maxPlayers, 3, 5); }
  function players() { while (S.players.length < nPlayers()) S.players.push({ name: 'Participant ' + (S.players.length + 1), score: 0 }); return S.players.slice(0, nPlayers()); }
  function cur() { if (S.current >= nPlayers()) S.current = 0; return S.current; }

  /* ---------- audio ---------- */
  var actx = null;
  function ac() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); return actx; }
  function tone(f, t0, dur, type, vol) {
    var c = ac(); if (!c || !setg().sound) return;
    var o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    var s = c.currentTime + (t0 || 0); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol || 0.2, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + dur + 0.02);
  }
  var sfx = {
    tick: function () { tone(1400 + Math.random() * 100, 0, 0.04, 'square', 0.04); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.11, 0.4, 'triangle', 0.22); }); tone(1318, 0.5, 0.7, 'sine', 0.18); },
    beep: function () { tone(880, 0, 0.18, 'square', 0.1); },
    end: function () { [0, 0.28, 0.56].forEach(function (t) { tone(440, t, 0.22, 'sawtooth', 0.12); }); },
    good: function () { tone(660, 0, 0.12, 'sine', 0.2); tone(990, 0.1, 0.25, 'sine', 0.2); }
  };

  /* ---------- helpers ---------- */
  function mix(hex, other, t) {
    var a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16);
    var r = Math.round((a >> 16) * (1 - t) + (b >> 16) * t), g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t), bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }
  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2200); }

  /* ---------- screens ---------- */
  var screen = 'intro';
  function show(name) {
    screen = name;
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + name); });
    if (name === 'wheel') { renderWheelScreen(); }
  }

  /* ---------- wheel drawing ---------- */
  var rot = 0, spinning = false, raf = 0, lastIdx = -1;
  function drawWheel() {
    var c = $('#wheel'), size = 1400; c.width = c.height = size;
    var g = c.getContext('2d'), R = size / 2, list = cats(), n = list.length;
    g.clearRect(0, 0, size, size); g.save(); g.translate(R, R);
    if (!n) { g.fillStyle = '#e8f1fb'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore(); return; }
    var a = Math.PI * 2 / n, rim = R * 0.1, r = R - rim;
    // rim
    var rg = g.createLinearGradient(-R, -R, R, R); rg.addColorStop(0, '#fdfefe'); rg.addColorStop(.5, '#c9d8ec'); rg.addColorStop(1, '#f2f6fb');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    // segments
    for (var i = 0; i < n; i++) {
      var a0 = -Math.PI / 2 + i * a, a1 = a0 + a, col = list[i].color;
      var gr = g.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
      gr.addColorStop(0, mix(col, '#ffffff', .28)); gr.addColorStop(.55, col); gr.addColorStop(1, mix(col, '#000000', .22));
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a1); g.closePath(); g.fillStyle = gr; g.fill();
      g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
      // label
      g.save(); g.rotate(a0 + a / 2); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      var maxW = r * 0.56, fs = Math.min(112, 900 / Math.max(n, 3) * 0.55 + 36), txt = list[i].name;
      do { g.font = '800 ' + fs + 'px "Segoe UI",Arial,sans-serif'; fs -= 2; } while (g.measureText(txt).width > maxW && fs > 26);
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
      g.fillText(txt, r - 54, 0); g.restore();
    }
    // inner shadow ring + bulbs
    g.lineWidth = 10; g.strokeStyle = 'rgba(10,31,61,.5)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
    var bulbs = Math.max(24, n * 6);
    for (var k = 0; k < bulbs; k++) {
      var ang = k / bulbs * Math.PI * 2, rr = R - rim / 2;
      g.beginPath(); g.arc(Math.cos(ang) * rr, Math.sin(ang) * rr, rim * 0.19, 0, 7);
      g.fillStyle = k % 2 ? '#0B5CAD' : '#ffffff'; g.fill();
      g.strokeStyle = 'rgba(10,31,61,.35)'; g.lineWidth = 2; g.stroke();
    }
    g.restore();
  }
  function applyRot() { $('#wheel').style.transform = 'rotate(' + rot + 'deg)'; }
  function segIndexAt(deg) { var n = cats().length, seg = 360 / n; return Math.floor((((-deg) % 360) + 360) % 360 / seg) % n; }

  /* ---------- spin ---------- */
  function spin() {
    if (spinning || screen !== 'wheel') return;
    var n = cats().length; if (!n) { toast('Add at least one category in Settings'); return; }
    ac(); spinning = true; hideBanner();
    $('#wheelWrap').classList.add('spinning'); $('#spinBtn').disabled = true; $('#hub').disabled = true;
    var seg = 360 / n, idx = Math.floor(Math.random() * n), off = seg * (0.18 + Math.random() * 0.64);
    var curMod = ((rot % 360) + 360) % 360;
    var targetMod = ((-(idx * seg + off)) % 360 + 360) % 360;
    var delta = (((targetMod - curMod) % 360) + 360) % 360 + 360 * (6 + Math.floor(Math.random() * 3));
    var over = Math.min(2.2, seg * 0.1);
    var from = rot, total = delta + over, dur = 7000 + Math.random() * 1500, settle = 450, t0 = performance.now();
    lastIdx = segIndexAt(rot);
    function ease(t) { var o = 1 - Math.pow(1 - t, 4), r = Math.min(1, t / 0.07); return o * (r * r * (3 - 2 * r)); }
    (function frame(now) {
      var el = now - t0;
      if (el < dur) rot = from + total * ease(el / dur);
      else if (el < dur + settle) { var u = (el - dur) / settle; rot = from + total - over * (1 - Math.pow(1 - u, 3)); }
      else { rot = from + delta; applyRot(); finish(idx); return; }
      applyRot();
      var si = segIndexAt(rot);
      if (si !== lastIdx) { lastIdx = si; sfx.tick(); var p = $('#pointer'); p.classList.remove('flick'); void p.offsetWidth; p.classList.add('flick'); }
      raf = requestAnimationFrame(frame);
    })(t0);
  }
  var pending = null, pendingT = 0;
  function finish(idx) {
    spinning = false; rot = ((rot % 360) + 360) % 360; applyRot();
    $('#wheelWrap').classList.remove('spinning'); $('#spinBtn').disabled = false; $('#hub').disabled = false;
    var c = cats()[idx]; sfx.win(); confetti(); showBanner(c);
    pending = c; clearTimeout(pendingT);
    pendingT = setTimeout(function () { if (screen === 'wheel' && pending === c) openCard(c); }, 2300);
  }
  function showBanner(c) {
    var b = $('#resultBanner'); b.style.borderTopColor = c.color;
    b.innerHTML = '<small>Your challenge</small><strong style="color:' + c.color + '">' + esc(c.name) + '</strong>'; b.classList.add('show');
  }
  function hideBanner() { $('#resultBanner').classList.remove('show'); pending = null; clearTimeout(pendingT); }

  /* ---------- confetti ---------- */
  var cf = { parts: [], run: false };
  function confetti() {
    var c = $('#confetti'), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
    var colors = cats().map(function (x) { return x.color; }).concat(['#ffffff', '#E8A317', '#0B5CAD']);
    var r = $('#wheelWrap').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var i = 0; i < 220; i++) {
      var ang = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 16;
      cf.parts.push({ x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 8, w: 8 + Math.random() * 8, h: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, col: colors[i % colors.length], life: 1 });
    }
    if (cf.run) return; cf.run = true;
    (function loop() {
      g.clearRect(0, 0, c.width, c.height);
      cf.parts = cf.parts.filter(function (p) { return p.life > 0 && p.y < c.height + 40; });
      cf.parts.forEach(function (p) {
        p.vy += .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= .006;
        g.save(); g.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      });
      if (cf.parts.length) requestAnimationFrame(loop); else { cf.run = false; g.clearRect(0, 0, c.width, c.height); }
    })();
  }

  /* ---------- wheel screen & scoreboard ---------- */
  function renderWheelScreen() {
    drawWheel(); applyRot(); renderScoreboards();
    var p = players()[cur()];
    $('#nowPlaying').innerHTML = 'Current participant<b>' + esc(p.name) + '</b>';
  }
  function renderScoreboards() {
    var ps = players(), max = Math.max.apply(null, ps.map(function (p) { return p.score; }));
    var html = '<h3>Scoreboard</h3>' + ps.map(function (p, i) {
      var rank = 1 + ps.filter(function (q) { return q.score > p.score; }).length;
      return '<div class="player' + (i === cur() ? ' current' : '') + '" data-action="pick-player" data-i="' + i + '">' +
        '<span class="rank' + (rank === 1 && max > 0 ? ' first' : '') + '">' + rank + '</span>' +
        '<span class="pname">' + (i === cur() ? '<em>Now playing</em>' : '') + esc(p.name) + '</span>' +
        '<span class="pscore">' + p.score + '</span>' +
        '<span class="adj"><button data-action="score" data-i="' + i + '" data-d="1" aria-label="plus">+</button><button data-action="score" data-i="' + i + '" data-d="-1" aria-label="minus">−</button></span></div>';
    }).join('') + '<div class="sb-foot">Tap a name to select the participant. Use + / − for manual corrections.<button data-action="reset-comp">Reset competition</button></div>';
    $('#scoreboardWheel').innerHTML = html; $('#scoreboardCard').innerHTML = html;
  }
  function nextPlayer() { S.current = (cur() + 1) % nPlayers(); save(); }

  /* ---------- challenge card ---------- */
  var card = null, tm = { left: 45, total: 45, running: false, id: 0, end: 0 }, revealed = false, scored = false;
  function pickCard(c) {
    var pool = S.cfg.cards.filter(function (x) { return x.cat === c.id; }); if (!pool.length) return null;
    var used = S.used[c.id] || []; var fresh = pool.filter(function (x) { return used.indexOf(x.id) < 0; });
    if (!fresh.length) { used = []; fresh = pool; }
    var pick = fresh[Math.floor(Math.random() * fresh.length)]; used.push(pick.id); S.used[c.id] = used; save(); return pick;
  }
  function openCard(c, redraw) {
    hideBanner(); var k = pickCard(c);
    if (!k) { toast('No cards in "' + c.name + '" yet – add some in Settings'); return; }
    card = { cat: c, data: k }; revealed = false; scored = false;
    tm.total = clamp(k.time || setg().duration, 30, 60); resetTimer(); renderCard(); show('card');
  }
  function renderCard() {
    var c = card.cat, k = card.data, p = players()[cur()];
    var pts = setg();
    $('#cardZone').innerHTML =
      '<div class="card" style="--cc:' + c.color + '">' +
      '<div class="card-head"><h2>' + esc(c.name) + '</h2>' + (k.demo ? '<span class="demo-badge">DEMO CONTENT</span>' : '') + '<span class="turn-badge">▶ ' + esc(p.name) + '</span></div>' +
      '<div class="card-body"><div>' +
      '<p class="q">' + esc(k.q) + '</p>' +
      (k.info ? '<div class="info"><b>Context:</b> ' + esc(k.info) + '</div>' : '') +
      '<div id="answerBox">' + (revealed ? answerHtml() : '') + '</div></div>' +
      '<div class="timer-col"><div class="ring" id="ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="44" fill="none" stroke-width="7"/><circle class="fg" id="ringFg" cx="50" cy="50" r="44" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="276.46" stroke-dashoffset="0"/></svg><div class="num" id="timeNum">' + tm.left + '</div></div>' +
      '<div class="timer-btns"><button class="btn btn-primary" id="tStart" data-action="t-toggle">Start</button><button class="btn btn-ghost" data-action="t-reset">Reset</button></div>' +
      '<div class="hint" style="color:var(--muted);font-size:13px">' + tm.total + ' seconds · Space = start/pause</div></div></div>' +
      '<div class="card-foot"><div class="score-row">' +
      '<button class="btn btn-good" data-action="award" data-p="' + pts.pointsCorrect + '"' + (scored ? ' disabled' : '') + '>✓ Correct +' + pts.pointsCorrect + '</button>' +
      '<button class="btn btn-gold" data-action="award" data-p="' + pts.pointsPartial + '"' + (scored ? ' disabled' : '') + '>◐ Partial +' + pts.pointsPartial + '</button>' +
      '<button class="btn btn-bad" data-action="award" data-p="0"' + (scored ? ' disabled' : '') + '>✗ No points</button></div>' +
      (scored ? '<span class="scored-note">Score recorded</span>' : '') +
      '<span class="spacer"></span>' +
      '<button class="btn btn-ghost" data-action="reveal" id="revealBtn">' + (revealed ? 'Hide answer' : 'Reveal answer') + '</button>' +
      '<button class="btn btn-ghost" data-action="other-card">New card</button>' +
      '<button class="btn btn-primary" data-action="back">Return to wheel</button>' +
      '<button class="btn btn-ghost" data-action="spin-again">↻ Spin again</button></div></div>';
    updateTimerUI(); renderScoreboards();
  }
  function answerHtml() { return '<div class="answer"><b>Suggested answer</b>' + esc(card.data.answer || '–') + '</div>'; }
  function updateTimerUI() {
    var ring = $('#ring'); if (!ring) return;
    var secs = Math.ceil(tm.left - 0.0001); if (secs < 0) secs = 0;
    var done = tm.left <= 0;
    $('#timeNum').textContent = done ? "Time's up" : secs;
    ring.classList.toggle('done', done); ring.classList.toggle('warn', !done && tm.left <= 10 && (tm.running || tm.left < tm.total));
    $('#ringFg').style.strokeDashoffset = (276.46 * (1 - tm.left / tm.total)).toFixed(2);
    var b = $('#tStart'); if (b) { b.textContent = tm.running ? 'Pause' : (tm.left < tm.total && !done ? 'Resume' : 'Start'); b.disabled = done; }
  }
  function resetTimer() { clearInterval(tm.id); tm.running = false; tm.left = tm.total; updateTimerUI(); }
  function toggleTimer() {
    if (!card || tm.left <= 0) return; ac();
    if (tm.running) { clearInterval(tm.id); tm.running = false; updateTimerUI(); return; }
    tm.running = true; tm.end = performance.now() + tm.left * 1000; var lastSec = Math.ceil(tm.left);
    tm.id = setInterval(function () {
      tm.left = Math.max(0, (tm.end - performance.now()) / 1000);
      var s = Math.ceil(tm.left); if (s !== lastSec) { lastSec = s; if (s <= 10 && s > 0) sfx.beep(); }
      if (tm.left <= 0) { clearInterval(tm.id); tm.running = false; sfx.end(); if (!revealed) { var r = $('#revealBtn'); if (r) r.classList.add('btn-primary'); } }
      updateTimerUI();
    }, 100); updateTimerUI();
  }

  /* ---------- actions ---------- */
  var actions = {
    start: function () { ac(); show('wheel'); },
    home: function () { resetTimer(); hideBanner(); show('intro'); },
    spin: spin,
    'spin-again': function () { actions.back(true); setTimeout(spin, 650); },
    back: function (silent) {
      resetTimer();
      if (card && S.cfg.settings.autoNext && scored) nextPlayer();
      card = null; show('wheel'); if (silent !== true) hideBanner();
    },
    'other-card': function () { if (card) { var c = card.cat; resetTimer(); openCard(c); } },
    reveal: function () { revealed = !revealed; $('#answerBox').innerHTML = revealed ? answerHtml() : ''; $('#revealBtn').textContent = revealed ? 'Hide answer' : 'Reveal answer'; },
    award: function (el) {
      if (scored) return; var p = +el.dataset.p; players()[cur()].score += p; scored = true; save(); sfx.good();
      toast(p ? '+' + p + ' points for ' + players()[cur()].name : 'No points awarded');
      var was = revealed; renderCard(); if (!was) { revealed = true; $('#answerBox').innerHTML = answerHtml(); $('#revealBtn').textContent = 'Hide answer'; }
    },
    't-toggle': toggleTimer, 't-reset': resetTimer,
    'pick-player': function (el, e) { if (e.target.closest('.adj')) return; S.current = +el.dataset.i; save(); renderScoreboards(); var np = $('#nowPlaying'); if (np) np.innerHTML = 'Current participant<b>' + esc(players()[cur()].name) + '</b>'; if (card) { var t = $('.turn-badge'); if (t) t.textContent = '▶ ' + players()[cur()].name; } },
    score: function (el) { var p = players()[+el.dataset.i]; p.score = Math.max(0, p.score + +el.dataset.d); save(); renderScoreboards(); },
    'reset-comp': function () { if (!confirm('Reset all scores and start a new competition?')) return; S.players.forEach(function (p) { p.score = 0; }); S.current = 0; S.used = {}; save(); renderScoreboards(); if (screen === 'wheel') renderWheelScreen(); toast('Competition reset'); },
    'toggle-sound': function () { setg().sound = !setg().sound; save(); soundUI(); if (setg().sound) sfx.good(); },
    fullscreen: toggleFs,
    'open-settings': function () { openSettings('general'); },
    'open-players': function () { openSettings('comp'); }
  };
  function toggleFs() {
    var d = document;
    if (!d.fullscreenElement) { (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || function () { toast('Fullscreen not supported'); }).call(d.documentElement); }
    else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  }
  function soundUI() { var b = $('#soundBtn'); b.textContent = setg().sound ? '🔊 Sound' : '🔇 Muted'; b.classList.toggle('off', !setg().sound); }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]'); if (!el) return;
    var a = el.dataset.action;
    if (actions[a]) actions[a](el, e);
    else if (settingsActions[a]) settingsActions[a](el, e);
  });
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape' && !$('#settings').hidden) { closeSettings(); return; }
    if (!$('#settings').hidden) return;
    if (e.key === 'f' || e.key === 'F') toggleFs();
    if (e.code === 'Space') { e.preventDefault(); if (screen === 'wheel') spin(); else if (screen === 'card') toggleTimer(); else if (screen === 'intro') actions.start(); }
  });

  /* ---------- settings ---------- */
  var tab = 'general', cardFilter = 'all';
  function openSettings(t) { tab = t || 'general'; $('#settings').hidden = false; renderSettings(); }
  function closeSettings() {
    $('#settings').hidden = true; save(); soundUI();
    if (!cats().length) { S.cfg.categories = clone(D.categories); }
    drawWheel(); applyRot(); renderScoreboards(); if (screen === 'wheel') renderWheelScreen();
    var ip = $('#introWheel'); ip.style.background = conic();
  }
  function conic() { var l = cats(), n = l.length || 1; return 'conic-gradient(' + l.map(function (c, i) { return c.color + ' ' + (i / n * 360) + 'deg ' + ((i + 1) / n * 360) + 'deg'; }).join(',') + ')'; }
  var TABS = [['general', 'General'], ['comp', 'Competition'], ['cats', 'Categories'], ['cards', 'Challenge cards'], ['io', 'Import / Export']];
  function renderSettings() {
    var st = setg(), h = '<div class="panel"><div class="panel-head"><h2>Moderator settings</h2><button class="btn btn-primary" style="padding:10px 22px;font-size:16px" data-action="s-close">Done</button></div><div class="tabs">' +
      TABS.map(function (t) { return '<button class="tab' + (tab === t[0] ? ' on' : '') + '" data-action="s-tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div class="panel-body">';
    if (tab === 'general') {
      h += '<div class="field"><label>Challenge time</label><input type="range" min="30" max="60" step="5" value="' + st.duration + '" data-f="duration"><b id="durVal">' + st.duration + ' s</b></div><p class="hint">Default countdown for every card (30–60 seconds). Individual cards can override it.</p>' +
        '<div class="field"><label>Sound effects</label><input type="checkbox" data-f="sound"' + (st.sound ? ' checked' : '') + '></div>' +
        '<div class="field"><label>Next participant automatically</label><input type="checkbox" data-f="autoNext"' + (st.autoNext ? ' checked' : '') + '></div><p class="hint">After scoring a challenge, the turn passes to the next participant when returning to the wheel.</p>' +
        '<div class="field"><label>Points: correct answer</label><input type="number" min="0" max="100" value="' + st.pointsCorrect + '" data-f="pointsCorrect"></div>' +
        '<div class="field"><label>Points: partial answer</label><input type="number" min="0" max="100" value="' + st.pointsPartial + '" data-f="pointsPartial"></div>' +
        '<div class="field"><label>Local data</label><button class="sm del" data-action="s-factory">Restore demo content &amp; defaults</button></div>';
    } else if (tab === 'comp') {
      h += '<div class="field"><label>Number of participants</label><select data-f="maxPlayers">' + [3, 4, 5].map(function (n) { return '<option' + (n === nPlayers() ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>';
      players().forEach(function (p, i) { h += '<div class="row-item"><b style="width:30px">' + (i + 1) + '</b><input type="text" value="' + esc(p.name) + '" data-f="pname" data-i="' + i + '" placeholder="Participant name"><span>Score <b>' + p.score + '</b></span></div>'; });
      h += '<button class="sm del" data-action="reset-comp">Reset scores</button>';
    } else if (tab === 'cats') {
      cats().forEach(function (c, i) {
        var n = S.cfg.cards.filter(function (x) { return x.cat === c.id; }).length;
        h += '<div class="row-item"><input type="color" value="' + c.color + '" data-f="ccolor" data-i="' + i + '"><input type="text" value="' + esc(c.name) + '" data-f="cname" data-i="' + i + '"><span style="color:var(--muted)">' + n + ' cards</span><button class="sm del" data-action="s-delcat" data-i="' + i + '">Delete</button></div>';
      });
      h += '<button class="sm pri" data-action="s-addcat">+ Add category</button><p class="hint">The wheel supports 2–12 categories. Deleting a category also deletes its cards.</p>';
    } else if (tab === 'cards') {
      h += '<div class="field"><select data-f="filter"><option value="all">All categories</option>' + cats().map(function (c) { return '<option value="' + c.id + '"' + (cardFilter === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select><button class="sm pri" data-action="s-addcard">+ New card</button><span style="color:var(--muted)">' + S.cfg.cards.length + ' cards in total</span></div>';
      S.cfg.cards.filter(function (k) { return cardFilter === 'all' || k.cat === cardFilter; }).forEach(function (k) {
        h += '<div class="cardedit" data-id="' + k.id + '"><div class="top"><span class="dot" style="background:' + ((cat(k.cat) || {}).color || '#999') + '"></span><select data-f="kcat">' + cats().map(function (c) { return '<option value="' + c.id + '"' + (c.id === k.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>' +
          '<input type="number" min="30" max="60" placeholder="sec" title="Time limit (30–60 s, empty = default)" value="' + (k.time || '') + '" data-f="ktime"><label><input type="checkbox" data-f="kdemo"' + (k.demo ? ' checked' : '') + '> Demo content</label><span style="flex:1"></span><button class="sm del" data-action="s-delcard" data-id="' + k.id + '">Delete</button></div>' +
          '<label>Question / scenario</label><textarea rows="2" data-f="kq">' + esc(k.q) + '</textarea>' +
          '<label>Supporting information (optional)</label><input type="text" data-f="kinfo" value="' + esc(k.info) + '">' +
          '<label>Suggested answer</label><textarea rows="2" data-f="kanswer">' + esc(k.answer) + '</textarea></div>';
      });
    } else {
      h += '<p>Export all categories and challenge cards as a JSON file, or import a prepared file. Importing replaces the current categories and cards.</p>' +
        '<div class="field"><button class="btn btn-primary" data-action="s-export">Export JSON</button><button class="btn btn-ghost" data-action="s-import">Import JSON…</button><input type="file" id="fileIn" accept=".json,application/json" hidden></div>' +
        '<p class="hint">Format: { "categories":[{"id","name","color"}], "cards":[{"id","cat","q","info","answer","time","demo"}] }</p>';
    }
    $('#settings').innerHTML = h + '</div></div>';
  }
  var settingsActions = {
    's-close': closeSettings,
    's-tab': function (el) { tab = el.dataset.t; renderSettings(); },
    's-addcat': function () { if (cats().length >= 12) return toast('Maximum 12 categories'); var pal = ['#0B5CAD', '#13A6B5', '#E8A317', '#D1435B', '#7B57D1', '#2F9E62', '#E4702B', '#3C4A9E']; cats().push({ id: uid(), name: 'New category', color: pal[cats().length % pal.length] }); save(); renderSettings(); },
    's-delcat': function (el) {
      var c = cats()[+el.dataset.i]; if (cats().length <= 2) return toast('At least 2 categories are required');
      if (!confirm('Delete "' + c.name + '" and its cards?')) return;
      S.cfg.categories.splice(+el.dataset.i, 1); S.cfg.cards = S.cfg.cards.filter(function (k) { return k.cat !== c.id; }); save(); renderSettings();
    },
    's-addcard': function () { var c = cardFilter !== 'all' ? cardFilter : cats()[0].id; S.cfg.cards.unshift({ id: uid(), cat: c, q: '', info: '', answer: '', demo: false }); save(); renderSettings(); },
    's-delcard': function (el) { if (!confirm('Delete this card?')) return; S.cfg.cards = S.cfg.cards.filter(function (k) { return k.id !== el.dataset.id; }); save(); renderSettings(); },
    's-factory': function () { if (!confirm('Replace ALL settings, categories, cards and scores with the demo defaults?')) return; localStorage.removeItem(KEY); S = load(); save(); soundUI(); renderSettings(); },
    's-export': function () {
      var blob = new Blob([JSON.stringify({ categories: S.cfg.categories, cards: S.cfg.cards }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sales-excellence-challenge-cards.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Exported');
    },
    's-import': function () { $('#fileIn').click(); }
  };
  function onSetting(e) {
    var el = e.target, f = el.dataset && el.dataset.f; if (!f) return;
    var st = setg(), i = +el.dataset.i, k;
    switch (f) {
      case 'duration': st.duration = +el.value; $('#durVal').textContent = el.value + ' s'; break;
      case 'sound': st.sound = el.checked; break;
      case 'autoNext': st.autoNext = el.checked; break;
      case 'pointsCorrect': case 'pointsPartial': st[f] = clamp(parseInt(el.value, 10) || 0, 0, 100); break;
      case 'maxPlayers': st.maxPlayers = +el.value; players(); save(); if (e.type === 'change') renderSettings(); break;
      case 'pname': S.players[i].name = el.value || 'Participant ' + (i + 1); break;
      case 'cname': cats()[i].name = el.value || 'Category'; break;
      case 'ccolor': cats()[i].color = el.value; break;
      case 'filter': cardFilter = el.value; renderSettings(); return;
      default:
        k = S.cfg.cards.filter(function (x) { return x.id === el.closest('.cardedit').dataset.id; })[0]; if (!k) return;
        if (f === 'kcat') { k.cat = el.value; if (e.type === 'change') renderSettings(); }
        else if (f === 'ktime') k.time = el.value ? clamp(parseInt(el.value, 10) || 45, 30, 60) : undefined;
        else if (f === 'kdemo') k.demo = el.checked;
        else k[{ kq: 'q', kinfo: 'info', kanswer: 'answer' }[f]] = el.value;
    }
    save();
  }
  document.addEventListener('input', function (e) { if (e.target.closest('#settings')) onSetting(e); });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'fileIn') return importFile(e.target.files[0]);
    if (e.target.closest('#settings')) onSetting(e);
  });
  function importFile(file) {
    if (!file) return; var r = new FileReader();
    r.onload = function () {
      try {
        var j = JSON.parse(r.result);
        if (!Array.isArray(j.categories) || !Array.isArray(j.cards) || j.categories.length < 2) throw new Error('need at least 2 categories and a cards array');
        var ids = {};
        j.categories = j.categories.map(function (c) { var id = String(c.id || uid()); ids[id] = 1; return { id: id, name: String(c.name || 'Category'), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#0B5CAD' }; });
        j.cards = j.cards.filter(function (k) { return k && ids[k.cat] && k.q; }).map(function (k) { return { id: String(k.id || uid()), cat: k.cat, q: String(k.q), info: String(k.info || ''), answer: String(k.answer || ''), time: k.time ? clamp(+k.time, 30, 60) : undefined, demo: !!k.demo }; });
        S.cfg.categories = j.categories.slice(0, 12); S.cfg.cards = j.cards; S.used = {}; save(); toast('Imported ' + j.cards.length + ' cards'); renderSettings();
      } catch (err) { alert('Import failed: ' + err.message); }
    };
    r.readAsText(file);
  }

  /* ---------- init ---------- */
  soundUI(); players(); $('#introWheel').style.background = conic(); drawWheel(); renderScoreboards(); show('intro');
  window.addEventListener('resize', function () { var c = $('#confetti'); c.width = innerWidth; c.height = innerHeight; });
  window.__SEC = { spin: spin, state: function () { return S; }, rot: function () { return rot; }, open: function (i) { show('wheel'); openCard(cats()[i]); }, hasCard: function () { return !!card; } };
})();
