/* =====================================================================
   STRATEGY GYM — графічний рушій «поле»
   Одне повноекранне полотно, яке живе під (або над) усіма екранами:
   - структурована сітка-дошка, що з'являється, деформується, реагує;
   - піксельний шаховий кінь, що збирається з фрагментів, реагує на
     курсор/дотик/скрол і виконує хід конем у формі «Г»;
   - піксельний вогонь стріку (сходження фрагментів → імпульс → стабілізація);
   - «розв'язка»: хаос вишиковується в рядки й відкриває розбір.
   Публічне API — SG.field. Також SG.art.gridSVG для фінального блоку.
   ===================================================================== */
(function () {
  "use strict";
  var SG = window.SG = window.SG || {};
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return RM.matches; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  var E = SG.motion.E;

  var ORANGE = "255,72,31", PAPER = "240,238,233", INK = "10,10,10";

  /* ---------------- Силует коня (система координат 100 × 140) ---------------- */
  function knightPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(56, 4); ctx.lineTo(63, 20);
    ctx.quadraticCurveTo(80, 26, 85, 48);
    ctx.quadraticCurveTo(90, 72, 80, 96);
    ctx.lineTo(76, 108); ctx.lineTo(26, 108);
    ctx.quadraticCurveTo(28, 92, 42, 78);
    ctx.quadraticCurveTo(48, 72, 44, 64);
    ctx.lineTo(30, 64);
    ctx.quadraticCurveTo(18, 70, 11, 64);
    ctx.quadraticCurveTo(6, 58, 12, 50);
    ctx.quadraticCurveTo(26, 34, 40, 20);
    ctx.quadraticCurveTo(46, 14, 50, 15);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(22, 109.5, 56, 5.5);
    ctx.beginPath();
    ctx.moveTo(17, 117.5); ctx.lineTo(83, 117.5); ctx.lineTo(88, 131); ctx.lineTo(12, 131);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(8, 133, 84, 5);
  }

  function knightMask(cols, rows) {
    var m = document.createElement("canvas"); m.width = cols; m.height = rows;
    var mc = m.getContext("2d");
    mc.setTransform(cols / 100, 0, 0, rows / 140, 0, 0);
    mc.fillStyle = "#000"; knightPath(mc);
    mc.globalCompositeOperation = "destination-out";
    mc.beginPath(); mc.arc(34, 39, 3.6, 0, Math.PI * 2); mc.fill();
    var d = mc.getImageData(0, 0, cols, rows).data, out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (d[(r * cols + c) * 4 + 3] > 110) out.push({ c: c, r: r, nx: c / cols, ny: r / rows });
    }
    out.push({ c: Math.round(0.34 * cols), r: Math.round(39 / 140 * rows), nx: 0.34, ny: 0.28, eye: true });
    return out;
  }

  /* Геометричний піксельний вогонь: краплина з язиками, ядро, іскри */
  function flameMask(cols, rows) {
    var out = [];
    for (var r = 0; r < rows; r++) {
      var t = r / (rows - 1);
      var w = Math.pow(Math.sin(Math.PI * Math.pow(t, 1.55)), 0.8) * cols * 0.48;
      var cx = cols / 2 + Math.pow(1 - t, 2.2) * cols * 0.14;
      for (var c = 0; c < cols; c++) {
        var dx = c + 0.5 - cx;
        var inside = Math.abs(dx) < w;
        var lt = (t - 0.12) / 0.38;
        if (!inside && lt > 0 && lt < 1) {
          var lw = Math.sin(Math.PI * lt) * cols * 0.1, lcx = cols * 0.3 + lt * cols * 0.06;
          if (Math.abs(c + 0.5 - lcx) < lw) inside = true;
        }
        if (inside && t < 0.2 && dx > -w * 0.05 && dx < w * 0.32) inside = false;
        if (!inside) continue;
        var core = t > 0.48 && Math.abs(dx) < w * (0.42 - (1 - t) * 0.1);
        out.push({ c: c, r: r, nx: c / cols, ny: t, core: core });
      }
    }
    [[0.62, -0.06], [0.74, -0.14], [0.4, -0.1], [0.56, -0.2]].forEach(function (s, i) {
      out.push({ c: Math.round(s[0] * cols), r: Math.round(s[1] * rows), nx: s[0], ny: s[1], spark: true, si: i });
    });
    return out;
  }

  /* ---------------- Стан ---------------- */
  var cv, ctx, W = 0, H = 0, dpr = 1, mobile = false;
  var S = 96, gx0 = 0, gy0 = 0, gcols = 0, grows = 0;
  var scene = "off", sceneT0 = 0, now = 0;
  var last = 0, looping = false;
  var ink = PAPER, gridAlpha = 0.09, gridIn = 1;
  var ptr = { x: -9999, y: -9999, sx: -9999, sy: -9999, on: false, touchT: 0 };
  var parts = [], sparks = [];
  var KC = 52, KR = 72, KMASK = null;
  var anchors = [], box = null, disp = 1, dispT = 1;
  var chk = 0, dest = null, ripple = null, pulse = null, wave = { next: 0, t0: -1 };
  var move = null, flame = null, lines = null, readoutFn = null;
  var ambient = [];

  function geometry() {
    W = window.innerWidth; H = window.innerHeight;
    mobile = W < 720;
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.round(mobile ? W / 4.4 : clamp(Math.min(W, H) / 6.4, 80, 150));
    gcols = Math.floor(W / S); grows = Math.floor(H / S);
    gx0 = (W - gcols * S) / 2; gy0 = (H - grows * S) / 2;
    var ds = document.documentElement.style;
    ds.setProperty("--S", S + "px"); ds.setProperty("--gx", gx0 + "px"); ds.setProperty("--gy", gy0 + "px");
    ambient = [];
    for (var i = 0; i < 26; i++) {
      ambient.push({ c: Math.floor(hash(i * 3.1) * (gcols + 1)), r: Math.floor(hash(i * 7.7) * (grows + 1)), k: hash(i * 1.3) });
    }
  }

  function makeKnightParticles() {
    var cols = mobile ? 38 : 46, rows = mobile ? 52 : 64;
    if (!KMASK || KC !== cols) { KC = cols; KR = rows; KMASK = knightMask(cols, rows); }
    var q = Math.max(16, S / 4);
    parts = KMASK.map(function (m, i) {
      var r1 = hash(i * 1.13 + 0.3), r2 = hash(i * 2.71 + 1.9), r3 = hash(i * 0.57 + 4.2);
      var sx = Math.round((r2 * W) / q) * q, sy = Math.round((r3 * H) / q) * q;
      return {
        c: m.c, r: m.r, nx: m.nx, ny: m.ny, eye: !!m.eye,
        x: sx, y: sy, vx: 0, vy: 0, sz: 3, a: 0,
        sx: r2, sy: r3, r1: r1, r2: r2, r3: r3,
        k: 0.055 + r1 * 0.05, delay: 120 + (r1 * 0.55 + (1 - m.ny) * 0.25 + m.nx * 0.2) * 1250,
        gl: 0
      };
    });
  }

  /* ---------------- Цикл ---------------- */
  function wantLoop() {
    if (reduced()) return false;
    return scene === "landing" || scene === "reward" || !!move || !!lines || sparks.length > 0 || !!pulse;
  }
  function kick() {
    if (looping || !wantLoop()) return;
    looping = true; last = performance.now();
    requestAnimationFrame(loop);
  }
  function loop(t) {
    if (!wantLoop()) { looping = false; render(t); return; }
    requestAnimationFrame(loop);
    if (document.hidden) { last = t; return; }
    var dt = Math.min(40, Math.max(1, t - last)); last = t;
    step(t, dt);
    render(t);
  }

  /* ---------------- Цілі частинок ---------------- */
  function anchorBox() {
    var best = null, bestV = 0;
    anchors.forEach(function (a) {
      if (!a || !a.isConnected) return;
      var r = a.getBoundingClientRect();
      if (r.height < 10) return;
      var vis = (Math.min(r.bottom, H) - Math.max(r.top, 0)) / Math.min(r.height, H);
      if (vis > bestV) { bestV = vis; best = r; }
    });
    if (!best || bestV < 0.34) return null;
    var h = best.height * 0.94, w = h * 100 / 140;
    if (w > best.width * 0.96) { w = best.width * 0.96; h = w * 140 / 100; }
    return { x: best.left + (best.width - w) / 2, y: best.top + (best.height - h) / 2, w: w, h: h, vis: bestV };
  }

  function waveBand(t) {
    if (wave.t0 < 0 && t > wave.next) wave.t0 = t;
    if (wave.t0 >= 0) {
      var p = (t - wave.t0) / 760;
      if (p >= 1) { wave.t0 = -1; wave.next = t + 4200 + Math.random() * 3200; return null; }
      return -0.08 + p * 1.16;
    }
    return null;
  }

  function step(t, dt) {
    now = t;
    var f = dt / 16.67;
    var st = t - sceneT0;

    var touchAlive = ptr.touchT && t - ptr.touchT < 700;
    if (ptr.on || touchAlive) {
      if (ptr.sx < -999) { ptr.sx = ptr.x; ptr.sy = ptr.y; }
      ptr.sx += (ptr.x - ptr.sx) * Math.min(1, 0.2 * f); ptr.sy += (ptr.y - ptr.sy) * Math.min(1, 0.2 * f);
    } else { ptr.sx = -9999; ptr.sy = -9999; }

    if (scene === "landing" && !move) {
      var ab = anchorBox();
      if (ab) {
        dispT = 0;
        if (!box) box = { x: ab.x, y: ab.y, w: ab.w, h: ab.h };
        var kk = Math.abs(ab.y - box.y) > H * 0.5 ? 1 : 0.35;
        box.x = lerp(box.x, ab.x, kk); box.y = lerp(box.y, ab.y, kk); box.w = lerp(box.w, ab.w, kk); box.h = lerp(box.h, ab.h, kk);
      } else { dispT = 1; }
      disp += (dispT - disp) * Math.min(1, 0.035 * f);
      gridIn = Math.min(1, st / 1100);
    }

    var band = scene === "landing" && !move ? waveBand(t) : null;
    var B = box, cw = B ? B.h / KR : 4;

    if (scene === "landing" || move) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!move && st < p.delay) { p.a = Math.min(1, p.a + 0.04 * f); continue; }
        var tx, ty, gl = 0;
        if (B) {
          tx = B.x + p.c * cw; ty = B.y + p.r * cw;
          if (!move) {
            if (p.r3 > 0.86 && p.nx > 0.58) {
              var ph = (t * 0.00021 + p.r1) % 1;
              var e = ph < 0.42 ? E.outCubic(ph / 0.42) : 1 - E.inOutCubic(Math.min(1, (ph - 0.42) / 0.4));
              tx += e * cw * (3 + p.r2 * 11); ty += e * (p.r1 - 0.5) * cw * 5; gl = e;
            }
            if (band !== null && Math.abs(p.ny - band) < 0.05) {
              var bk = 1 - Math.abs(p.ny - band) / 0.05;
              tx += Math.sin(p.r * 1.7 + t * 0.02) * cw * 3.2 * bk; gl = Math.max(gl, bk);
            }
            if (ptr.sx > -999) {
              var dx = tx - ptr.sx, dy = ty - ptr.sy, d = Math.sqrt(dx * dx + dy * dy) || 1;
              var R = Math.max(90, B.h * 0.24);
              if (d < R) {
                var fk = Math.sin(Math.PI * d / R) * (1 - d / R * 0.4);
                tx += dx / d * fk * R * 0.16; ty += dy / d * fk * R * 0.16;
                gl = Math.max(gl * (d / R), fk * 0.45);
              }
            }
          }
        } else { tx = p.x; ty = p.y; }
        if (disp > 0.001 && !move) {
          // «пил»: ледь помітний повільний дрейф
          var sx = p.sx * W + Math.sin(t * 0.00016 + p.r1 * 9) * 12 + Math.sin(t * 0.00043 + p.r3 * 7) * 4;
          var sy = p.sy * H + Math.cos(t * 0.00013 + p.r2 * 9) * 12 + Math.cos(t * 0.00037 + p.r1 * 5) * 4;
          var dk = clamp(disp * (0.7 + p.r1 * 0.6), 0, 1);
          tx = lerp(tx, sx, dk); ty = lerp(ty, sy, dk);
        }
        var k = move ? (move.k || 0.14) * (0.55 + p.r1 * 0.9) : p.k;
        var damp = move ? 0.74 : 0.8;
        var n = f > 1.2 ? 2 : 1, ff = f / n;
        for (var s = 0; s < n; s++) {
          p.vx = (p.vx + (tx - p.x) * k * ff) * Math.pow(damp, ff);
          p.vy = (p.vy + (ty - p.y) * k * ff) * Math.pow(damp, ff);
          p.x += p.vx * ff; p.y += p.vy * ff;
        }
        p.gl = gl * (1 - disp);
        var targetSz = lerp(Math.max(1.6, cw * 0.86), 1.4 + p.r2 * 1.1, move ? 0 : disp);
        p.sz += (targetSz - p.sz) * Math.min(1, 0.18 * f);
        // у розсіяному стані видно лише частину фрагментів — текст лишається читабельним
        var aT = move ? 1 : lerp(1, p.r1 < 0.2 ? 0.45 + p.r3 * 0.2 : 0, disp);
        p.a += (aT - p.a) * Math.min(1, 0.08 * f);
      }
      if (move) stepMove(t, f);
      if (readoutFn && B && !move) {
        if (ptr.sx > -999 && ptr.sy >= B.y - 40 && ptr.sy <= B.y + B.h + 40) {
          var cx = B.x + B.w / 2, cy = B.y + B.h / 2;
          readoutFn(ptr.sx / W, ptr.sy / H, clamp(Math.hypot(ptr.sx - cx, ptr.sy - cy) / (B.h * 0.6), 0, 1));
        } else readoutFn(null);
      }
    }

    if (flame) stepFlame(t, f);
    if (lines) stepLines(t, f);

    for (var j = sparks.length - 1; j >= 0; j--) {
      var sp = sparks[j];
      sp.x += sp.vx * f; sp.y += sp.vy * f; sp.vx *= 0.96; sp.vy = sp.vy * 0.96 + (sp.g || 0) * f; sp.life -= dt;
      if (sp.life <= 0) sparks.splice(j, 1);
    }
    if (pulse && t - pulse.t0 > pulse.dur) pulse = null;
    if (ripple && t - ripple.t0 > 900) ripple = null;
  }

  /* ---------------- Хід конем ---------------- */
  function squareRect(c, r) { return { left: gx0 + c * S, top: gy0 + r * S, right: gx0 + (c + 1) * S, bottom: gy0 + (r + 1) * S, width: S, height: S }; }

  function chessMove(opts) {
    opts = opts || {};
    var done = opts.onCovered || function () {};
    if (reduced() || !cv || move) { done(); return Promise.resolve(); }
    if (scene !== "landing" || !parts.length) setScene("landing");
    var click = opts.point || { x: W / 2, y: H / 2 };
    var origin = click;
    if (box && disp < 0.5) origin = { x: box.x + box.w / 2, y: box.y + box.h * 0.5 };
    var oc = clamp(Math.floor((origin.x - gx0) / S), 0, gcols - 1);
    var orr = clamp(Math.floor((origin.y - gy0) / S), 0, grows - 1);
    var moves = [[1, -2], [-1, -2], [2, -1], [-2, -1], [1, 2], [-1, 2], [2, 1], [-2, 1]];
    var best = null, bestD = 1e9;
    moves.forEach(function (m) {
      var c = oc + m[0], r = orr + m[1];
      if (c < 0 || r < 0 || c >= gcols || r >= grows) return;
      var cx = gx0 + (c + 0.5) * S, cy = gy0 + (r + 0.5) * S;
      var d = Math.hypot(cx - W / 2, cy - H / 2) + (m[1] < 0 ? -S * 0.3 : 0);
      if (d < bestD) { bestD = d; best = m; }
    });
    if (!best) {
      oc = clamp(oc, 0, Math.max(0, gcols - 2)); orr = clamp(orr, Math.min(2, grows - 1), grows - 1);
      best = [1, -Math.min(2, orr)];
    }
    var dc = oc + best[0], dr = orr + best[1];
    var corner = Math.abs(best[0]) === 2 ? [dc, orr] : [oc, dr];
    var t0 = performance.now();
    move = { t0: t0, oc: oc, or: orr, dc: dc, dr: dr, corner: corner, k: 0.12, landed: false };
    dest = { c: dc, r: dr, a: 0 };
    ripple = { x: click.x, y: click.y, t0: t0 };
    disp = 0; dispT = 0; gridIn = 1;
    if (!box) box = { x: origin.x - S * 0.35, y: origin.y - S / 2, w: S * 0.7, h: S };
    parts.forEach(function (p) { p.a = 1; p.delay = 0; });
    var pr = new Promise(function (res) { move.resolve = res; move.onCovered = done; });
    kick();
    return pr;
  }

  function compactBox(cx, cy) {
    var h = S * 0.82, w = h * 100 / 140;
    return { x: cx - w / 2, y: cy - h / 2 - S * 0.02, w: w, h: h };
  }

  function stepMove(t) {
    var m = move, e = t - m.t0;
    chk = clamp(e / 260, 0, 1);
    if (dest) dest.a = clamp((e - 80) / 260, 0, 1);
    var ox = gx0 + (m.oc + 0.5) * S, oy = gy0 + (m.or + 0.5) * S;
    var cx = gx0 + (m.corner[0] + 0.5) * S, cy = gy0 + (m.corner[1] + 0.5) * S;
    var dx = gx0 + (m.dc + 0.5) * S, dy = gy0 + (m.dr + 0.5) * S;
    var target = null;
    if (e < 200) {
      m.k = 0.06;
    } else if (e < 640) {
      m.k = 0.16; target = compactBox(ox, oy);
    } else if (e < 960) {
      var p1 = E.inOutCubic((e - 640) / 320);
      target = compactBox(lerp(ox, cx, p1), lerp(oy, cy, p1)); m.k = 0.2; trail(target, 3);
    } else if (e < 1180) {
      var p2 = E.inOutCubic((e - 960) / 220);
      target = compactBox(lerp(cx, dx, p2), lerp(cy, dy, p2)); m.k = 0.22; trail(target, 3);
    } else {
      target = compactBox(dx, dy); m.k = 0.24;
      if (!m.landed) {
        m.landed = true;
        pulse = { x: dx, y: dy, t0: t, dur: 620, color: ORANGE, r0: S * 0.5, r1: S * 2.6 };
        for (var i = 0; i < 26; i++) {
          var a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
          sparks.push({ x: dx, y: dy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 380 + Math.random() * 260, max: 640, size: 2 + Math.random() * 5, c: i % 4 === 0 ? ORANGE : ink });
        }
      }
    }
    if (target) box = target;
    if (e > 1260 && !m.portal) {
      m.portal = SG.motion.portal({ rect: squareRect(m.dc, m.dr), grid: true, gridSize: S, gridX: gx0, gridY: gy0, duration: 640 });
      m.portal.covered.then(function () {
        var pr = m.portal;
        move = null; dest = null; chk = 0; ripple = null;
        try { m.onCovered(); } catch (err) { console.error(err); }
        pr.release(80);
        if (m.resolve) m.resolve();
      });
    }
  }

  function trail(b, n) {
    for (var i = 0; i < n; i++) {
      sparks.push({
        x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h,
        vx: (Math.random() - 0.5) * 1.4, vy: (Math.random() - 0.5) * 1.4,
        life: 300 + Math.random() * 300, max: 600, size: 2 + Math.random() * 4,
        c: Math.random() < 0.18 ? ORANGE : ink, rgb: true
      });
    }
  }

  /* ---------------- Вогонь ---------------- */
  var FMASK = null;
  function flameRect() {
    if (!flame || !flame.el || !flame.el.isConnected) return null;
    var r = flame.el.getBoundingClientRect();
    var h = r.height * 0.96, w = h * flame.cols / flame.rows;
    if (w > r.width) { w = r.width; h = w * flame.rows / flame.cols; }
    return { x: r.left + (r.width - w) / 2, y: r.top + (r.height - h), w: w, h: h };
  }

  function reward(opts) {
    opts = opts || {};
    var cols = 18, rows = 26;
    if (!FMASK) FMASK = flameMask(cols, rows);
    setScene("reward");
    var animate = !!opts.animate && !reduced();
    flame = { el: opts.el, cols: cols, rows: rows, t0: performance.now(), animate: animate, newDay: !!opts.newDay, impact: false, onImpact: opts.onImpact, emberT: 0 };
    var R = flameRect() || { x: W / 2 - 60, y: H / 2 - 80, w: 120, h: 170 };
    var cw = R.h / rows;
    var count = Math.round(FMASK.length * 1.35);
    parts = [];
    for (var i = 0; i < count; i++) {
      var m = FMASK[i % FMASK.length];
      var r1 = hash(i * 3.17), r2 = hash(i * 1.91 + 2), r3 = hash(i * 0.77 + 5);
      var tx = R.x + m.c * cw, ty = R.y + m.r * cw, x, y;
      if (animate) {
        var side = Math.floor(r1 * 5);
        if (side === 0) { x = r2 * W; y = -20; }
        else if (side === 1) { x = W + 20; y = r2 * H; }
        else if (side === 2) { x = r2 * W; y = H + 20; }
        else if (side === 3) { x = -20; y = r2 * H; }
        else { x = W * (0.3 + r2 * 0.4); y = H * (0.7 + r3 * 0.3); }
      } else { x = tx; y = ty; }
      parts.push({ m: m, x: x, y: y, vx: 0, vy: 0, sz: animate ? 2 + r3 * 4 : cw * 0.9, a: animate ? 0 : 1, r1: r1, r2: r2, r3: r3, gl: 0, extra: i >= FMASK.length });
    }
    if (!animate) { flame.impact = true; if (opts.onImpact) opts.onImpact(); }
    render(performance.now());
    kick();
  }

  function stepFlame(t, f) {
    var fl = flame, e = t - fl.t0;
    var R = flameRect(); if (!R) return;
    var cw = R.h / fl.rows;
    var k, damp;
    if (!fl.animate || e > 1500) { k = 0.2; damp = 0.68; }
    else if (e < 380) { k = 0.004; damp = 0.96; }
    else if (e < 1060) { var q = (e - 380) / 680; k = 0.01 + E.inCubic(q) * 0.16; damp = 0.86 - q * 0.1; }
    else { k = 0.22; damp = 0.62; }
    if (fl.animate && !fl.impact && e >= 1060) {
      fl.impact = true;
      var cx = R.x + R.w / 2, cy = R.y + R.h * 0.62;
      if (fl.newDay) {
        pulse = { x: cx, y: cy, t0: t, dur: 1100, color: ORANGE, r0: R.h * 0.3, r1: Math.max(W, H) * 0.7, fill: true };
        for (var i = 0; i < 40; i++) {
          var a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 7;
          sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: 0.06, life: 500 + Math.random() * 500, max: 1000, size: 2 + Math.random() * 4, c: i % 3 ? ORANGE : PAPER });
        }
      }
      if (fl.onImpact) fl.onImpact();
    }
    var settled = !fl.animate || e > 1300;
    for (var j = 0; j < parts.length; j++) {
      var p = parts[j], m = p.m;
      var tx = R.x + m.c * cw, ty = R.y + m.r * cw;
      if (p.extra) { tx += (p.r1 - 0.5) * cw * 0.6; ty += (p.r2 - 0.5) * cw * 0.6; }
      if (settled) {
        var ny = clamp(m.ny, 0, 1);
        tx += Math.sin(t * 0.008 + m.r * 0.85 + p.r1 * 2) * cw * 0.45 * Math.pow(1 - ny, 1.4);
        ty -= Math.abs(Math.sin(t * 0.0042 + p.r1 * 6)) * cw * 0.35 * (1 - ny);
        if (m.spark) ty += Math.sin(t * 0.003 + m.si) * cw * 1.2 - ((t * 0.02 + m.si * 40) % (cw * 4));
        // Курсор розсуває вогник так само, як коня на головній: кругла «лінза» навколо вказівника
        if (ptr.sx > -999) {
          var pdx = tx - ptr.sx, pdy = ty - ptr.sy, pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
          var PR = Math.max(90, R.h * 0.3);
          if (pd < PR) {
            var pk = Math.sin(Math.PI * pd / PR) * (1 - pd / PR * 0.4);
            tx += pdx / pd * pk * PR * 0.18; ty += pdy / pd * pk * PR * 0.18;
          }
        }
      } else if (e < 380) {
        tx = p.x + (tx - p.x) * 0.02; ty = p.y + (ty - p.y) * 0.02;
      }
      p.vx = (p.vx + (tx - p.x) * k * f) * Math.pow(damp, f);
      p.vy = (p.vy + (ty - p.y) * k * f) * Math.pow(damp, f);
      p.x += p.vx * f; p.y += p.vy * f;
      p.sz += (cw * 0.9 - p.sz) * Math.min(1, 0.12 * f);
      p.a = Math.min(1, p.a + 0.035 * f);
      p.gl = clamp(Math.hypot(p.vx, p.vy) / 14, 0, 1);
    }
    if (settled && t - fl.emberT > 160) {
      fl.emberT = t;
      sparks.push({ x: R.x + R.w * (0.35 + Math.random() * 0.4), y: R.y + R.h * 0.2, vx: (Math.random() - 0.5) * 0.6, vy: -0.8 - Math.random() * 0.8, life: 700, max: 700, size: Math.max(2, cw * 0.4), c: ORANGE });
    }
  }

  /* ---------------- Розв'язка: хаос → рядки → розбір ---------------- */
  function resolve(opts) {
    opts = opts || {};
    var done = opts.onCovered || function () {};
    if (reduced() || !cv) { done(); return Promise.resolve(); }
    var pt = opts.point || { x: W / 2, y: H / 2 };
    if (!parts.length) {
      var pr0 = SG.motion.portal({ shape: "circle", point: pt, grid: true, gridSize: S, gridX: gx0, gridY: gy0, duration: 700 });
      return pr0.covered.then(function () { done(); pr0.release(60); });
    }
    flame = null;
    var rowsN = Math.max(6, Math.floor(H / (S / 2)) - 1);
    lines = { t0: performance.now(), rowsN: rowsN, perRow: Math.ceil(parts.length / rowsN) };
    parts.forEach(function (p, i) {
      var dx = p.x - pt.x, dy = p.y - pt.y, d = Math.hypot(dx, dy) || 1;
      var v = 6 + Math.random() * 10;
      p.vx += dx / d * v; p.vy += dy / d * v;
      p.lr = i % rowsN; p.li = Math.floor(i / rowsN);
    });
    kick();
    return SG.motion.wait(200).then(function () {
      var pr = SG.motion.portal({ shape: "circle", point: pt, grid: true, gridSize: S, gridX: gx0, gridY: gy0, duration: 760 });
      return pr.covered.then(function () {
        lines = null; parts = []; sparks = [];
        try { done(); } catch (err) { console.error(err); }
        pr.release(80);
      });
    });
  }

  function stepLines(t, f) {
    var L = lines, e = t - L.t0;
    var top = gy0 + S / 2, stepY = (H - top - S / 2) / L.rowsN;
    var x0 = W * 0.08, span = W * 0.84;
    var k = e < 160 ? 0.01 : 0.09;
    parts.forEach(function (p) {
      var tx = x0 + (p.li / L.perRow) * span, ty = top + p.lr * stepY;
      p.vx = (p.vx + (tx - p.x) * k * f) * Math.pow(0.82, f);
      p.vy = (p.vy + (ty - p.y) * k * f) * Math.pow(0.82, f);
      p.x += p.vx * f; p.y += p.vy * f;
      p.sz += (2.4 - p.sz) * Math.min(1, 0.1 * f);
      p.gl = clamp(Math.hypot(p.vx, p.vy) / 14, 0, 1);
    });
  }

  /* ---------------- Малювання ---------------- */
  function gridDeform(x, y, t) {
    var ox = 0, oy = 0;
    if ((scene === "landing" || scene === "reward") && ptr.sx > -999) {
      var dx = x - ptr.sx, dy = y - ptr.sy, d2 = dx * dx + dy * dy, sig = S * 1.25;
      var fk = Math.exp(-d2 / (2 * sig * sig)) * S * 0.32, d = Math.sqrt(d2) || 1;
      ox += dx / d * fk; oy += dy / d * fk;
    }
    if (ripple) {
      var rt = (t - ripple.t0) / 900, rr = rt * Math.max(W, H) * 0.9;
      var ddx = x - ripple.x, ddy = y - ripple.y, dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      var fr = Math.exp(-Math.pow(dd - rr, 2) / (2 * Math.pow(S * 0.45, 2))) * S * 0.22 * (1 - rt);
      ox += ddx / dd * fr; oy += ddy / dd * fr;
    }
    if (wave.t0 >= 0 && scene === "landing") {
      var wp = (t - wave.t0) / 760, wy = wp * H * 1.2 - H * 0.1;
      if (Math.abs(y - wy) < 40) ox += Math.sin(y * 0.3 + t * 0.03) * 7 * (1 - Math.abs(y - wy) / 40);
    }
    return [ox, oy];
  }

  function drawGrid(t) {
    if (gridAlpha <= 0) return;
    var live = (scene === "landing" || scene === "reward") && ptr.sx > -999;
    var px = live ? -(ptr.sx / W - 0.5) * 10 : 0;
    var py = live ? -(ptr.sy / H - 0.5) * 8 : 0;
    var seg = S / 5;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(" + ink + "," + gridAlpha + ")";
    ctx.beginPath();
    var i, x, y, len, o;
    for (i = 0; i <= gcols; i++) {
      x = gx0 + i * S + px;
      len = clamp(gridIn * 1.8 - (i / Math.max(1, gcols)) * 0.8, 0, 1) * H;
      if (len <= 0) continue;
      o = gridDeform(x, 0, t); ctx.moveTo(x + o[0] + 0.5, o[1]);
      for (y = seg; y <= len + 0.1; y += seg) { o = gridDeform(x, y, t); ctx.lineTo(x + o[0] + 0.5, y + o[1]); }
    }
    for (i = 0; i <= grows; i++) {
      y = gy0 + i * S + py;
      len = clamp(gridIn * 1.8 - (i / Math.max(1, grows)) * 0.8, 0, 1) * W;
      if (len <= 0) continue;
      o = gridDeform(0, y, t); ctx.moveTo(o[0], y + o[1] + 0.5);
      for (x = seg; x <= len + 0.1; x += seg) { o = gridDeform(x, y, t); ctx.lineTo(x + o[0], y + o[1] + 0.5); }
    }
    ctx.stroke();
    if (gridIn > 0.5) {
      ctx.fillStyle = "rgba(" + ink + "," + Math.min(0.6, gridAlpha * 4) * smooth(0.5, 1, gridIn) + ")";
      for (i = 0; i <= gcols; i++) for (var j = 0; j <= grows; j++) {
        x = gx0 + i * S + px; y = gy0 + j * S + py;
        o = gridDeform(x, y, t);
        ctx.fillRect(x + o[0] - 3, y + o[1], 7, 1);
        ctx.fillRect(x + o[0], y + o[1] - 3, 1, 7);
      }
    }
    if (chk > 0) {
      ctx.fillStyle = "rgba(" + ink + "," + (0.06 * chk) + ")";
      for (i = 0; i < gcols; i++) for (var r = 0; r < grows; r++) if ((i + r) % 2 === 0) ctx.fillRect(gx0 + i * S + 1, gy0 + r * S + 1, S - 1, S - 1);
    }
    if (dest && dest.a > 0) {
      var q = squareRect(dest.c, dest.r);
      var pul = 0.5 + 0.5 * Math.sin(t * 0.018);
      ctx.fillStyle = "rgba(" + ORANGE + "," + (0.14 + 0.16 * pul) * dest.a + ")";
      ctx.fillRect(q.left + 1, q.top + 1, S - 1, S - 1);
      ctx.strokeStyle = "rgba(" + ORANGE + "," + dest.a + ")"; ctx.lineWidth = 2;
      ctx.strokeRect(q.left + 1, q.top + 1, S - 2, S - 2);
      var cl = S * 0.18 * dest.a;
      ctx.beginPath();
      [[q.left, q.top, 1, 1], [q.right, q.top, -1, 1], [q.left, q.bottom, 1, -1], [q.right, q.bottom, -1, -1]].forEach(function (c) {
        ctx.moveTo(c[0] - c[2] * 6, c[1] + c[3] * cl); ctx.lineTo(c[0] - c[2] * 6, c[1] - c[3] * 6); ctx.lineTo(c[0] + c[2] * cl, c[1] - c[3] * 6);
      });
      ctx.stroke();
    }
    if (scene === "platform" || scene === "focus") {
      ambient.forEach(function (a, n) {
        var ax = gx0 + a.c * S, ay = gy0 + a.r * S, s = a.k > 0.7 ? S / 4 : S / 8;
        ctx.fillStyle = "rgba(" + ink + "," + (scene === "focus" ? 0.03 : (n % 9 === 0 ? 0.11 : 0.06)) + ")";
        ctx.fillRect(ax + 2, ay + 2, s, s);
      });
    }
  }

  function drawParts() {
    var col = scene === "platform" || scene === "focus" ? INK : PAPER;
    var i, p;
    ctx.globalCompositeOperation = "lighter";
    // три проходи за кольором — менше перемикань стану полотна
    var moving = [];
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      var sp = Math.abs(p.vx) + Math.abs(p.vy);
      var sep = Math.min(9, sp * 0.4 + p.gl * 6);
      if (sep < 0.7 || p.a < 0.05) continue;
      moving.push(p, sep, p.sz * (1 + Math.min(3, sp * 0.05)));
    }
    if (moving.length) {
      var k;
      ctx.fillStyle = "rgb(43,75,255)"; ctx.globalAlpha = 0.55;
      for (k = 0; k < moving.length; k += 3) ctx.fillRect(moving[k].x - moving[k + 1], moving[k].y, moving[k + 2], moving[k].sz);
      ctx.fillStyle = "rgb(255,43,214)"; ctx.globalAlpha = 0.45;
      for (k = 0; k < moving.length; k += 3) ctx.fillRect(moving[k].x + moving[k + 1], moving[k].y, moving[k + 2], moving[k].sz);
      ctx.fillStyle = "rgb(63,224,255)"; ctx.globalAlpha = 0.3;
      for (k = 0; k < moving.length; k += 3) if (moving[k + 1] > 3) ctx.fillRect(moving[k].x, moving[k].y + moving[k + 1] * 0.4, moving[k + 2], moving[k].sz);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = "source-over";
    var curC = null, curA = -1;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p.a < 0.02) continue;
      var c = col, al = Math.round(p.a * (0.82 + p.r1 * 0.18) * 10) / 10;
      if (flame && p.m) {
        c = p.m.core ? PAPER : ORANGE;
        if (flame.animate && !flame.impact) c = p.r1 > 0.5 ? ORANGE : PAPER;
        if (!flame.newDay && flame.impact && !p.m.core && p.r2 > 0.8) c = "255,120,80";
      }
      if (p.eye) c = ORANGE;
      if (c !== curC) { curC = c; ctx.fillStyle = "rgb(" + c + ")"; }
      if (al !== curA) { curA = al; ctx.globalAlpha = al; }
      ctx.fillRect(p.x, p.y, p.sz * (1 + Math.min(2.5, Math.abs(p.vx) * 0.05)), p.sz);
    }
    ctx.globalAlpha = 1;
    if (scene === "landing" && box && disp < 0.6 && !move) {
      var cw = box.h / KR;
      var bx = box.x + box.w * 0.98 + Math.sin(now * 0.0004) * cw * 3, by = box.y + box.h * 0.3;
      ctx.fillStyle = "rgba(" + ORANGE + "," + (1 - disp) + ")";
      ctx.fillRect(bx, by, cw * 2.2, cw * 2.2);
    }
  }

  function drawFx(t) {
    sparks.forEach(function (s) {
      var a = clamp(s.life / (s.max || 600), 0, 1);
      if (s.rgb) {
        ctx.fillStyle = "rgba(43,75,255," + 0.5 * a + ")"; ctx.fillRect(s.x - 3, s.y, s.size, s.size);
        ctx.fillStyle = "rgba(255,43,214," + 0.4 * a + ")"; ctx.fillRect(s.x + 3, s.y, s.size, s.size);
      }
      ctx.fillStyle = "rgba(" + s.c + "," + a + ")";
      ctx.fillRect(s.x, s.y, s.size, s.size);
    });
    if (pulse) {
      var e = clamp((t - pulse.t0) / pulse.dur, 0, 1), r = lerp(pulse.r0, pulse.r1, E.outExpo(e));
      if (pulse.fill) {
        var g = ctx.createRadialGradient(pulse.x, pulse.y, 0, pulse.x, pulse.y, r);
        g.addColorStop(0, "rgba(" + pulse.color + "," + 0.22 * (1 - e) + ")");
        g.addColorStop(1, "rgba(" + pulse.color + ",0)");
        ctx.fillStyle = g; ctx.fillRect(pulse.x - r, pulse.y - r, r * 2, r * 2);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(" + pulse.color + "," + 0.8 * (1 - e) + ")";
      ctx.strokeRect(pulse.x - r, pulse.y - r, r * 2, r * 2);
      ctx.strokeStyle = "rgba(" + pulse.color + "," + 0.4 * (1 - e) + ")";
      var r2 = r * 0.6; ctx.strokeRect(pulse.x - r2, pulse.y - r2, r2 * 2, r2 * 2);
    }
  }

  function render(t) {
    if (!ctx) return;
    t = t || performance.now();
    ctx.clearRect(0, 0, W, H);
    drawGrid(t);
    drawParts();
    drawFx(t);
  }

  /* ---------------- Сцени ---------------- */
  function setScene(name, opts) {
    opts = opts || {};
    scene = name; sceneT0 = performance.now();
    document.body.setAttribute("data-scene", name);
    readoutFn = null;
    if (name !== "reward") flame = null;
    if (name === "landing") {
      ink = PAPER; gridAlpha = 0.11; gridIn = reduced() ? 1 : 0;
      anchors = opts.anchors || [];
      readoutFn = opts.onReadout || null;
      box = null; disp = 1; dispT = 1;
      wave.next = sceneT0 + 2600; wave.t0 = -1;
      makeKnightParticles();
      if (anchorBox()) { disp = 0; dispT = 0; }
      if (reduced()) {
        var ab = anchorBox();
        if (ab) {
          box = ab; disp = 0; var cw = ab.h / KR;
          parts.forEach(function (p) { p.x = ab.x + p.c * cw; p.y = ab.y + p.r * cw; p.a = 1; p.sz = cw * 0.86; });
        }
      }
    } else if (name === "platform") {
      ink = INK; gridAlpha = 0.055; gridIn = 1; parts = []; anchors = [];
    } else if (name === "focus") {
      ink = INK; gridAlpha = 0.03; gridIn = 1; parts = []; anchors = [];
    } else if (name === "reward") {
      ink = PAPER; gridAlpha = 0.07; gridIn = 1; anchors = [];
    } else {
      gridAlpha = 0; parts = [];
    }
    render(performance.now());
    kick();
  }

  /* ---------------- Події ---------------- */
  function init() {
    cv = document.getElementById("field");
    if (!cv) return;
    ctx = cv.getContext("2d");
    geometry();
    var rt = 0;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        geometry();
        if (scene === "landing" && !move) {
          makeKnightParticles();
          parts.forEach(function (p) { p.delay = 0; });
          box = null;
        }
        render(performance.now());
        kick();
      }, 120);
    });
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", function () { ptr.on = false; });
    window.addEventListener("blur", function () { ptr.on = false; });
    window.addEventListener("touchstart", function (e) {
      var tt = e.touches[0]; if (!tt) return;
      ptr.x = tt.clientX; ptr.y = tt.clientY; ptr.touchT = performance.now(); ptr.sx = -9999;
    }, { passive: true });
    window.addEventListener("touchmove", function (e) {
      var tt = e.touches[0]; if (!tt) return;
      ptr.x = tt.clientX; ptr.y = tt.clientY; ptr.touchT = performance.now();
    }, { passive: true });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) kick(); });
    if (RM.addEventListener) RM.addEventListener("change", function () { setScene(scene); });
  }

  /* Деформована сітка «порядок → хаос» як SVG-шлях (фінальний блок лендингу) */
  function gridSVG(w, h, step, amt) {
    step = step || 24; amt = amt == null ? 1 : amt;
    var d = "", x, y, k, off;
    for (x = 0; x <= w; x += step) {
      d += "M" + x + " 0";
      for (y = step / 2; y <= h; y += step / 2) {
        k = Math.pow(x / w, 2.2) * amt;
        off = k * Math.sin(y * 0.03 + x * 0.05) * step * 1.6 + k * (hash(x * 3 + y) - 0.5) * step * 0.8;
        d += "L" + (x + off).toFixed(1) + " " + y;
      }
    }
    for (y = 0; y <= h; y += step) {
      d += "M0 " + y;
      for (x = step / 2; x <= w; x += step / 2) {
        k = Math.pow(x / w, 2.2) * amt;
        off = k * Math.sin(x * 0.04 + y * 0.06) * step * 1.2;
        d += "L" + x + " " + (y + off).toFixed(1);
      }
    }
    return d;
  }

  SG.field = {
    init: init,
    setScene: setScene,
    landing: function (opts) { setScene("landing", opts); },
    chessMove: chessMove,
    reward: reward,
    resolve: resolve,
    scene: function () { return scene; },
    grid: function () { return { S: S, gx0: gx0, gy0: gy0 }; }
  };
  SG.art = { gridSVG: gridSVG, knightMask: knightMask, flameMask: flameMask };
})();
