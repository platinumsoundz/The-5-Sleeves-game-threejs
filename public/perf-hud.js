/**
 * Sleeves Perf HUD (2026-12-16) — optional nerdy overlay for Guild + games.
 * Honest metrics only: anything the platform cannot measure shows "n/a"
 * or is labelled "est". No fake ping/throughput/GPU numbers.
 * Settings persist in localStorage; F3 cycles off -> compact -> detailed.
 * Every stat toggles individually (SleevesPerfHud.toggleStat); Compact /
 * Detailed presets restore defaults, any individual toggle = Custom.
 * Games may feed real net stats via window.SleevesNetStats =
 * { pingMs, downBps, upBps, server, region } and build info via
 * window.SleevesBuild = { version, build }. Connection strength comes
 * from the APK native plugin (GuildConnection) or window.SleevesConnection;
 * browsers cannot read WiFi/mobile signal, so they show type/effectiveType
 * and an honest "signal n/a (browser)".
 */
(function () {
  'use strict';
  var KEY = 'sleeves-perf-hud-v1';
  var MODES = ['off', 'compact', 'detailed'];
  // Bottom corners are reserved for touch joystick/action controls
  // (GTA-style HUD, platinum 2026-12-17): the perf readout is top-only.
  var CORNERS = ['top-left', 'top-right'];
  var PRESETS = ['compact', 'detailed', 'custom'];
  // Individual stat toggles. `compact: true` = in the Compact preset;
  // Detailed preset = every stat on. Toggling any stat makes it Custom.
  var STATS = [
    { id: 'fps', label: 'FPS + 1% low', group: 'Performance', compact: true },
    { id: 'frametime', label: 'Frametime avg/p95/max', group: 'Performance' },
    { id: 'graph', label: 'Frametime graph', group: 'Performance' },
    { id: 'ping', label: 'Ping', group: 'Network', compact: true },
    { id: 'jitter', label: 'Jitter', group: 'Network' },
    { id: 'download', label: 'Download speed', group: 'Network', compact: true },
    { id: 'upload', label: 'Upload speed', group: 'Network', compact: true },
    { id: 'connection', label: 'Connection / signal', group: 'Network', compact: true },
    { id: 'display', label: 'Resolution / DPR / render scale', group: 'Display' },
    { id: 'refresh', label: 'Refresh rate (est)', group: 'Display' },
    { id: 'hardware', label: 'CPU / RAM / heap', group: 'Device' },
    { id: 'gpu', label: 'GPU', group: 'Device' },
    { id: 'input', label: 'Input latency', group: 'Device' },
    { id: 'controller', label: 'Controller', group: 'Device' },
    { id: 'battery', label: 'Battery', group: 'Device' },
    { id: 'build', label: 'Build / server', group: 'Device' },
  ];
  function presetStats(preset) {
    var out = {};
    STATS.forEach(function (st) { out[st.id] = preset === 'detailed' ? true : !!st.compact; });
    return out;
  }
  function statsPreset(stats) {
    var compact = presetStats('compact'), detailed = presetStats('detailed');
    var isCompact = true, isDetailed = true;
    STATS.forEach(function (st) {
      if (!!stats[st.id] !== compact[st.id]) isCompact = false;
      if (!!stats[st.id] !== detailed[st.id]) isDetailed = false;
    });
    return isDetailed ? 'detailed' : isCompact ? 'compact' : 'custom';
  }
  function parseStats(rawStats, legacyGraph) {
    if (!rawStats || typeof rawStats !== 'object') {
      var d = presetStats('detailed');
      if (typeof legacyGraph === 'boolean') d.graph = legacyGraph;
      return d;
    }
    var out = {};
    STATS.forEach(function (st) {
      out[st.id] = typeof rawStats[st.id] === 'boolean' ? rawStats[st.id] : !!st.compact;
    });
    return out;
  }

  function parseSettings(raw) {
    var s = { mode: 'off', corner: 'top-left', opacity: 0.85, scale: 1, graph: true,
      preset: 'detailed', stats: presetStats('detailed') };
    try {
      var p = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (p && typeof p === 'object') {
        if (MODES.indexOf(p.mode) >= 0) s.mode = p.mode;
        if (CORNERS.indexOf(p.corner) >= 0) s.corner = p.corner;
        else if (p.corner === 'bottom-left') s.corner = 'top-left';
        else if (p.corner === 'bottom-right') s.corner = 'top-right';
        if (Number.isFinite(p.opacity)) s.opacity = Math.min(1, Math.max(0.3, p.opacity));
        if (Number.isFinite(p.scale)) s.scale = Math.min(2, Math.max(0.7, p.scale));
        s.stats = parseStats(p.stats, p.graph);
        s.graph = s.stats.graph;
        // Preset is derived from the actual stat set, never trusted blindly.
        s.preset = statsPreset(s.stats);
      }
    } catch (e) { /* defaults */ }
    return s;
  }
  function percentile(sorted, q) {
    if (!sorted.length) return null;
    var i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
    return sorted[i];
  }
  /** frameTimes: ms deltas. Returns avg fps, 1% low fps, avg/p95 frametime. */
  function fpsStats(frameTimes) {
    var clean = frameTimes.filter(function (t) { return Number.isFinite(t) && t > 0 && t < 1000; });
    if (clean.length < 10) return null;
    var sorted = clean.slice().sort(function (a, b) { return a - b; });
    var avg = clean.reduce(function (a, b) { return a + b; }, 0) / clean.length;
    var worstCount = Math.max(1, Math.floor(clean.length * 0.01));
    var worst = sorted.slice(-worstCount);
    var worstAvg = worst.reduce(function (a, b) { return a + b; }, 0) / worst.length;
    return {
      fps: Math.round(1000 / avg),
      low1: Math.round(1000 / worstAvg),
      frameAvg: avg,
      frameP95: percentile(sorted, 0.95),
      frameMax: sorted[sorted.length - 1],
    };
  }
  function jitter(samples) {
    if (!samples || samples.length < 3) return null;
    var mean = samples.reduce(function (a, b) { return a + b; }, 0) / samples.length;
    var v = samples.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / samples.length;
    return Math.sqrt(v);
  }
  function formatBps(bps) {
    if (!Number.isFinite(bps) || bps < 0) return 'n/a';
    if (bps < 1000) return Math.round(bps) + ' b/s';
    if (bps < 1e6) return (bps / 1e3).toFixed(1) + ' Kb/s';
    if (bps < 1e9) return (bps / 1e6).toFixed(2) + ' Mb/s';
    return (bps / 1e9).toFixed(2) + ' Gb/s';
  }
  /** Refresh estimate from median frame delta, snapped to common rates. */
  function refreshEstimate(frameTimes) {
    var clean = frameTimes.filter(function (t) { return Number.isFinite(t) && t > 2 && t < 100; })
      .sort(function (a, b) { return a - b; });
    if (clean.length < 30) return null;
    var median = clean[Math.floor(clean.length / 2)];
    var hz = 1000 / median;
    var common = [30, 60, 75, 90, 120, 144, 165, 240];
    for (var i = 0; i < common.length; i++) {
      if (Math.abs(hz - common[i]) / common[i] < 0.06) return common[i];
    }
    return Math.round(hz);
  }


  /** Signal bars 0-4 from dBm. WiFi RSSI and cellular dBm differ. */
  function barsFromDbm(dbm, kind) {
    if (!Number.isFinite(dbm)) return null;
    var t = kind === 'cellular' ? [-80, -90, -100, -110] : [-50, -60, -70, -80];
    for (var i = 0; i < 4; i++) if (dbm >= t[i]) return 4 - i;
    return 0;
  }
  function barsText(bars) {
    if (bars === null || bars === undefined) return '';
    var glyphs = ['▂', '▄', '▆', '█'], out = '';
    for (var i = 0; i < 4; i++) out += i < bars ? glyphs[i] : '·';
    return out;
  }
  /**
   * info: native-fed { transport, wifi:{rssiDbm,linkSpeedMbps,frequencyMhz},
   * cellular:{generation,dbm,bars}, metered, validated } or null.
   * conn: navigator.connection or null. Returns {icon,label,detail}.
   */
  function formatConnection(info, conn) {
    if (info && info.transport) {
      var w = info.wifi || {}, c = info.cellular || {};
      if (info.transport === 'ethernet') {
        return { icon: '🔌', label: 'Wired',
          detail: '🔌 Wired (ethernet)' + (info.validated === false ? ' · no internet' : '') };
      }
      if (info.transport === 'wifi') {
        var wb = barsFromDbm(w.rssiDbm, 'wifi');
        return { icon: '📶', label: 'WiFi ' + barsText(wb),
          detail: '📶 WiFi ' + barsText(wb) +
            (Number.isFinite(w.rssiDbm) ? ' ' + Math.round(w.rssiDbm) + ' dBm' : ' signal n/a') +
            (Number.isFinite(w.linkSpeedMbps) ? ' · link ' + w.linkSpeedMbps + ' Mb/s' : '') +
            (Number.isFinite(w.frequencyMhz) ? ' · ' + (w.frequencyMhz >= 4900 ? '5GHz' : '2.4GHz') : '') +
            (info.metered ? ' · metered' : '') };
      }
      if (info.transport === 'cellular') {
        var cb = Number.isFinite(c.bars) ? Math.max(0, Math.min(4, Math.round(c.bars)))
          : barsFromDbm(c.dbm, 'cellular');
        var gen = c.generation || 'Mobile';
        return { icon: '📱', label: gen + ' ' + barsText(cb),
          detail: '📱 ' + gen + ' ' + barsText(cb) +
            (Number.isFinite(c.dbm) ? ' ' + Math.round(c.dbm) + ' dBm' : ' signal n/a (permission?)') +
            (info.metered ? ' · metered' : '') };
      }
      if (info.transport === 'none') return { icon: '🚫', label: 'Offline', detail: '🚫 Offline' };
      return { icon: '🌐', label: info.transport, detail: '🌐 ' + info.transport };
    }
    if (conn && (conn.type || conn.effectiveType)) {
      var type = conn.type && conn.type !== 'unknown' ? conn.type : null;
      var icon = type === 'ethernet' ? '🔌' : type === 'wifi' ? '📶' : type === 'cellular' ? '📱' : '🌐';
      var name = type === 'ethernet' ? 'Wired' : type === 'wifi' ? 'WiFi'
        : type === 'cellular' ? 'Mobile' : 'Connection';
      return { icon: icon, label: name,
        detail: icon + ' ' + name + (conn.effectiveType ? ' · ' + conn.effectiveType + ' est' : '') +
          ' · signal n/a (browser)' };
    }
    return { icon: '🌐', label: 'Connection n/a', detail: '🌐 connection n/a' };
  }

  var api = { parseSettings: parseSettings, fpsStats: fpsStats, jitter: jitter,
    formatBps: formatBps, refreshEstimate: refreshEstimate,
    barsFromDbm: barsFromDbm, barsText: barsText, formatConnection: formatConnection,
    presetStats: presetStats, statsPreset: statsPreset, parseStats: parseStats,
    MODES: MODES, CORNERS: CORNERS, PRESETS: PRESETS, STATS: STATS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var settings = parseSettings(window.localStorage && localStorage.getItem(KEY));
  var frames = [], pingSamples = [], lastPing = null, inputLatency = null;
  var el = null, canvas = null, rafId = 0, lastT = 0, lastPaint = 0, pingTimer = 0;
  var resBytes = 0, resWindowStart = performance.now(), downBps = null;
  var gpuName = undefined, battery = null, connInfo = null, connTimer = 0;

  function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} }
  function netStats() { return window.SleevesNetStats || null; }

  function measurePing() {
    var ns = netStats();
    if (ns && Number.isFinite(ns.pingMs)) { lastPing = ns.pingMs; pushPing(ns.pingMs); return; }
    var t0 = performance.now();
    fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })
      .then(function () { lastPing = performance.now() - t0; pushPing(lastPing); })
      .catch(function () { lastPing = null; });
  }
  function pushPing(v) { pingSamples.push(v); if (pingSamples.length > 20) pingSamples.shift(); }


  function pollConnection() {
    if (window.SleevesConnection) { connInfo = window.SleevesConnection; return; }
    try {
      var plugin = window.Capacitor && window.Capacitor.Plugins &&
        window.Capacitor.Plugins.GuildConnection;
      if (plugin && plugin.getConnection) {
        plugin.getConnection().then(function (r) { connInfo = r || null; })
          .catch(function () { connInfo = null; });
      }
    } catch (e) { connInfo = null; }
  }

  function observedThroughput() {
    try {
      var entries = performance.getEntriesByType('resource');
      var total = 0;
      for (var i = 0; i < entries.length; i++) total += entries[i].transferSize || 0;
      var now = performance.now();
      if (resBytes > 0 && now - resWindowStart >= 2000) {
        downBps = Math.max(0, (total - resBytes) * 8 / ((now - resWindowStart) / 1000));
        resBytes = total; resWindowStart = now;
      } else if (resBytes === 0) { resBytes = total; resWindowStart = now; }
    } catch (e) { /* n/a */ }
    return downBps;
  }

  function gpu() {
    if (gpuName !== undefined) return gpuName;
    gpuName = null;
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl');
      if (gl) {
        var ext = gl.getExtension('WEBGL_debug_renderer_info');
        gpuName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'WebGL (name hidden)';
      }
    } catch (e) { /* n/a */ }
    return gpuName;
  }

  function lines() {
    var on = settings.stats;
    var st = fpsStats(frames);
    var ns = netStats();
    var conn = navigator.connection || null;
    var ping = ns && Number.isFinite(ns.pingMs) ? ns.pingMs : lastPing;
    var jit = jitter(pingSamples);
    var down = ns && Number.isFinite(ns.downBps) ? ns.downBps : observedThroughput();
    var up = ns && Number.isFinite(ns.upBps) ? ns.upBps : null;
    var fpsTxt = st ? st.fps + ' FPS \u00b7 1% ' + st.low1 : '\u2026 FPS';
    var pingTxt = 'ping ' + (ping === null ? 'n/a' : Math.round(ping) + 'ms') +
      (on.jitter && jit !== null ? ' \u00b1' + jit.toFixed(1) : '');
    if (settings.mode === 'compact') {
      var parts = [];
      if (on.fps) parts.push(fpsTxt);
      if (on.frametime && st) parts.push(st.frameAvg.toFixed(1) + 'ms');
      if (on.ping || on.jitter) parts.push(on.ping ? pingTxt : 'jitter ' + (jit === null ? 'n/a' : jit.toFixed(1) + 'ms'));
      if (on.download) parts.push('\u2193' + formatBps(down));
      if (on.upload) parts.push('\u2191' + formatBps(up));
      if (on.connection) { var c0 = formatConnection(connInfo, conn); parts.push(c0.icon + ' ' + c0.label); }
      if (on.refresh) { var r0 = refreshEstimate(frames); parts.push(r0 ? '~' + r0 + 'Hz' : 'Hz n/a'); }
      if (on.battery && battery) parts.push('batt ' + Math.round(battery.level * 100) + '%');
      return [parts.length ? parts.join(' \u00b7 ') : 'Perf HUD (all stats off)'];
    }
    var refresh = refreshEstimate(frames);
    var mem = performance.memory
      ? Math.round(performance.memory.usedJSHeapSize / 1048576) + '/' +
        Math.round(performance.memory.jsHeapSizeLimit / 1048576) + ' MB heap'
      : 'n/a';
    var pad = null;
    try {
      var pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (var i = 0; i < pads.length; i++) if (pads[i]) { pad = pads[i]; break; }
    } catch (e) {}
    var build = window.SleevesBuild || {};
    var out = [];
    if (on.fps || on.frametime) {
      var perf = [];
      if (on.fps) perf.push(fpsTxt);
      if (on.frametime) perf.push(st ? 'frame ' + st.frameAvg.toFixed(1) + 'ms p95 ' +
        st.frameP95.toFixed(1) + ' max ' + st.frameMax.toFixed(1) : 'frame n/a');
      out.push(perf.join(' \u00b7 '));
    }
    if (on.ping || on.jitter) {
      out.push((on.ping ? pingTxt : 'jitter ' + (jit === null ? 'n/a' : jit.toFixed(1) + 'ms')) +
        (ns ? ' (game)' : ' (same-origin)'));
    }
    if (on.connection) out.push(formatConnection(connInfo, conn).detail);
    if (on.download || on.upload) {
      var thr = [];
      if (on.download) thr.push('\u2193 ' + formatBps(down) + (ns ? '' : ' observed'));
      if (on.upload) thr.push('\u2191 ' + formatBps(up));
      out.push(thr.join(' \u00b7 ') +
        (conn ? ' \u00b7 ' + (conn.effectiveType || '?') + (conn.downlink ? ' ~' + conn.downlink + ' Mb/s est' : '') +
          (conn.type ? ' \u00b7 ' + conn.type : '') : ''));
    }
    if (on.display || on.refresh) {
      var disp = [];
      if (on.display) disp.push('view ' + window.innerWidth + '\u00d7' + window.innerHeight +
        ' \u00b7 screen ' + screen.width + '\u00d7' + screen.height +
        ' \u00b7 DPR ' + (window.devicePixelRatio || 1).toFixed(2) +
        (window.SleevesRenderScale ? ' \u00b7 render ' + window.SleevesRenderScale : ''));
      if (on.refresh) disp.push(refresh ? '~' + refresh + 'Hz est' : 'Hz n/a');
      out.push(disp.join(' \u00b7 '));
    }
    if (on.hardware) out.push('CPU ' + (navigator.hardwareConcurrency || 'n/a') + ' threads' +
      (navigator.deviceMemory ? ' \u00b7 RAM ~' + navigator.deviceMemory + 'GB est' : '') +
      ' \u00b7 ' + mem);
    if (on.gpu) out.push('GPU ' + (gpu() || 'n/a'));
    if (on.input || on.controller || on.battery) {
      var dev = [];
      if (on.input) dev.push('input ' + (inputLatency === null ? 'n/a' : inputLatency.toFixed(1) + 'ms'));
      if (on.controller) dev.push('pad ' + (pad ? pad.id.slice(0, 28) : 'none'));
      if (on.battery) dev.push('batt ' + (battery ? Math.round(battery.level * 100) + '%' +
        (battery.charging ? ' \u26a1' : '') : 'n/a'));
      out.push(dev.join(' \u00b7 '));
    }
    if (on.build) out.push('build ' + (build.version || 'n/a') + (build.build ? ' (' + build.build + ')' : '') +
      (ns && (ns.server || ns.region) ? ' \u00b7 ' + [ns.server, ns.region].filter(Boolean).join(' ') : ''));
    return out.length ? out : ['Perf HUD (all stats off)'];
  }

  function paint(now) {
    if (!el) return;
    el.textContent = '';
    lines().forEach(function (line) {
      var d = document.createElement('div'); d.textContent = line; el.appendChild(d);
    });
    if (settings.stats.graph && settings.mode === 'detailed') {
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = 180; canvas.height = 36;
        canvas.style.cssText = 'display:block;margin-top:2px';
      }
      el.appendChild(canvas);
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 180, 36);
      ctx.strokeStyle = 'rgba(120,255,170,.9)'; ctx.beginPath();
      var data = frames.slice(-90);
      data.forEach(function (t, i) {
        var x = i * 2, y = 36 - Math.min(34, t * 1.2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,90,90,.7)'; ctx.beginPath();
      ctx.moveTo(0, 36 - 16.7 * 1.2); ctx.lineTo(180, 36 - 16.7 * 1.2); ctx.stroke();
    }
  }

  function loop(t) {
    rafId = requestAnimationFrame(loop);
    if (lastT) { frames.push(t - lastT); if (frames.length > 300) frames.shift(); }
    lastT = t;
    if (t - lastPaint >= 500) { lastPaint = t; paint(t); }
  }

  function startPolling() {
    clearInterval(pingTimer); clearInterval(connTimer);
    if (settings.stats.ping || settings.stats.jitter) {
      measurePing();
      pingTimer = setInterval(measurePing, 2000);
    }
    if (settings.stats.connection) {
      pollConnection();
      connTimer = setInterval(pollConnection, 2000);
    }
  }

  function apply() {
    save();
    if (settings.mode === 'off') {
      if (el) { el.remove(); el = null; canvas = null; }
      cancelAnimationFrame(rafId); clearInterval(pingTimer); clearInterval(connTimer);
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('aria-hidden', 'true');
      el.dataset.sleevesPerfHud = '1';
      document.body.appendChild(el);
      frames = []; lastT = 0; lastPaint = 0;
      rafId = requestAnimationFrame(loop);
      if (navigator.getBattery && !battery) {
        navigator.getBattery().then(function (b) { battery = b; }).catch(function () {});
      }
    }
    startPolling();
    var pos = {
      'top-left': 'top:calc(8px + env(safe-area-inset-top));left:calc(8px + env(safe-area-inset-left))',
      'top-right': 'top:calc(8px + env(safe-area-inset-top));right:calc(8px + env(safe-area-inset-right))',
    }[settings.corner];
    el.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;' + pos +
      ';background:rgba(8,10,16,' + settings.opacity + ');color:#c8ffd8;' +
      'font:' + Math.round(11 * settings.scale) + 'px/1.45 ui-monospace,Menlo,Consolas,monospace;' +
      'padding:6px 8px;border-radius:8px;border:1px solid rgba(140,255,180,.35);' +
      'white-space:nowrap;max-width:92vw;overflow:hidden';
    paint(performance.now());
  }

  ['keydown', 'pointerdown'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      var t0 = e.timeStamp;
      requestAnimationFrame(function (t) { inputLatency = Math.max(0, t - t0); });
    }, { passive: true, capture: true });
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'F3') {
      e.preventDefault();
      var i = MODES.indexOf(settings.mode);
      settings.mode = MODES[(i + 1) % MODES.length];
      apply();
    }
  });

  window.SleevesPerfHud = {
    STATS: STATS, PRESETS: PRESETS,
    get: function () {
      var copy = Object.assign({}, settings);
      copy.stats = Object.assign({}, settings.stats);
      return copy;
    },
    toggleStat: function (id) {
      if (!Object.prototype.hasOwnProperty.call(settings.stats, id)) return this.get();
      settings.stats[id] = !settings.stats[id];
      settings.graph = settings.stats.graph;
      settings.preset = statsPreset(settings.stats);
      apply(); return this.get();
    },
    setStat: function (id, value) {
      if (!Object.prototype.hasOwnProperty.call(settings.stats, id)) return this.get();
      settings.stats[id] = !!value;
      settings.graph = settings.stats.graph;
      settings.preset = statsPreset(settings.stats);
      apply(); return this.get();
    },
    applyPreset: function (preset) {
      if (preset !== 'compact' && preset !== 'detailed') return this.get();
      settings.stats = presetStats(preset);
      settings.graph = settings.stats.graph;
      settings.preset = preset;
      settings.mode = preset;
      apply(); return this.get();
    },
    set: function (patch) { settings = parseSettings(Object.assign({}, settings, patch)); apply(); return this.get(); },
    cycleMode: function () {
      settings.mode = MODES[(MODES.indexOf(settings.mode) + 1) % MODES.length];
      apply(); return settings.mode;
    },
    cycleCorner: function () {
      settings.corner = CORNERS[(CORNERS.indexOf(settings.corner) + 1) % CORNERS.length];
      apply(); return settings.corner;
    },
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else apply();
})();
