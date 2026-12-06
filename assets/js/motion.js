/* =====================================================================
   STRATEGY GYM — motion system
   Твіни, поява при скролі, маски для типографіки, «скремблер» цифр,
   лічильники, магнітні кнопки, піксельний перехід (dissolve) і
   «портал» — квадрат, що розкривається в новий екран.
   Без сторонніх бібліотек. Поважає prefers-reduced-motion.
   ===================================================================== */
(function () {
  "use strict";
  var SG = window.SG = window.SG || {};
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return RM.matches; }

  var E = {
    linear: function (t) { return t; },
    inCubic: function (t) { return t * t * t; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    outExpo: function (t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); },
    inOutExpo: function (t) { return t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2; },
    outBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };

  function tween(dur, fn, ease) {
    ease = ease || E.outCubic;
    return new Promise(function (res) {
      if (reduced() || dur <= 0) { fn(1, 1); res(); return; }
      var t0 = performance.now();
      (function step(now) {
        var raw = Math.min(1, (now - t0) / dur);
        fn(ease(raw), raw);
        if (raw < 1) requestAnimationFrame(step); else res();
      })(t0);
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduced() ? 0 : ms); }); }

  /* ---------- Розбиття тексту на слова (textContent не змінюється) ---------- */
  function splitWords(el) {
    if (!el || el.__split) return;
    el.__split = true;
    var nodes = [];
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    while (w.nextNode()) nodes.push(w.currentNode);
    var i = 0;
    nodes.forEach(function (n) {
      if (!n.data.trim()) return;
      var frag = document.createDocumentFragment();
      n.data.split(/(\s+)/).forEach(function (tok) {
        if (!tok) return;
        if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(tok)); return; }
        var o = document.createElement("span"); o.className = "w"; o.style.setProperty("--wi", i++);
        var inner = document.createElement("span"); inner.className = "w__i"; inner.textContent = tok;
        o.appendChild(inner); frag.appendChild(o);
      });
      n.parentNode.replaceChild(frag, n);
    });
    el.style.setProperty("--wn", i);
  }

  /* ---------- Поява при скролі ---------- */
  var io = null;
  function reveal(root) {
    var els = (root || document).querySelectorAll("[data-split]");
    els.forEach(splitWords);
    var targets = (root || document).querySelectorAll("[data-reveal]:not(.is-in)");
    if (reduced() || !("IntersectionObserver" in window)) {
      targets.forEach(function (e) { e.classList.add("is-in", "is-done"); });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("is-in");
            io.unobserve(en.target);
            (function (t) { setTimeout(function () { t.classList.add("is-done"); }, 1900); })(en.target);
            var fns = en.target.__onReveal;
            if (fns) { en.target.__onReveal = null; fns.forEach(function (fn) { fn(en.target); }); }
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
    }
    targets.forEach(function (e) { io.observe(e); });
  }
  function onReveal(el, fn) {
    if (!el) return;
    if (reduced() || el.classList.contains("is-in")) { fn(el); return; }
    (el.__onReveal = el.__onReveal || []).push(fn);
  }
  function resetObserver() { if (io) { io.disconnect(); io = null; } }

  /* ---------- Цифри, що «збираються» ---------- */
  function scramble(el, dur, delay) {
    if (!el) return Promise.resolve();
    var final = el.textContent;
    if (reduced()) return Promise.resolve();
    dur = dur || 520;
    return wait(delay || 0).then(function () {
      var chars = final.split("");
      return tween(dur, function (e, raw) {
        if (raw >= 1) { el.textContent = final; return; }
        el.textContent = chars.map(function (ch, i) {
          if (!/\d/.test(ch)) return ch;
          var lock = (i + 1) / (chars.length + 1);
          return raw > lock * 0.9 + 0.1 ? ch : String(Math.floor(Math.random() * 10));
        }).join("");
      }, E.linear);
    });
  }

  function countUp(el, from, to, dur, delay) {
    if (!el) return Promise.resolve();
    if (reduced() || from === to) { el.textContent = String(to); return Promise.resolve(); }
    el.textContent = String(from);
    return wait(delay || 0).then(function () {
      return tween(dur || 700, function (e) {
        el.textContent = String(Math.round(from + (to - from) * e));
      }, E.outCubic);
    });
  }

  /* ---------- Магнітні кнопки (лише пристрої з курсором) ---------- */
  function magnetic(root) {
    if (reduced() || !window.matchMedia("(hover: hover)").matches) return;
    (root || document).querySelectorAll("[data-magnetic]").forEach(function (b) {
      if (b.__mag) return; b.__mag = true;
      b.addEventListener("pointermove", function (e) {
        var r = b.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        var dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        b.style.transform = "translate(" + (dx * 10).toFixed(1) + "px," + (dy * 8).toFixed(1) + "px)";
      });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
  }

  /* ---------- Піксельний перехід між екранами ---------- */
  var fx = null, fctx = null, busy = false;
  function fxCanvas() {
    if (!fx) {
      fx = document.getElementById("fx");
      fctx = fx.getContext("2d");
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fx.width = Math.round(innerWidth * dpr); fx.height = Math.round(innerHeight * dpr);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return fctx;
  }

  function dissolve(opts) {
    opts = opts || {};
    if (reduced() || busy) { if (opts.swap) opts.swap(); return Promise.resolve(); }
    busy = true;
    var ctx = fxCanvas();
    var W = innerWidth, H = innerHeight;
    var q = Math.round(Math.max(44, Math.min(96, Math.min(W, H) / 10)));
    var cols = Math.ceil(W / q), rows = Math.ceil(H / q);
    var ox = opts.origin ? opts.origin.x : W / 2, oy = opts.origin ? opts.origin.y : H / 2;
    var maxD = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
    var cells = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var cx = c * q + q / 2, cy = r * q + q / 2;
      var d = Math.hypot(cx - ox, cy - oy) / maxD;
      cells.push({ x: c * q, y: r * q, d: d * 0.72 + Math.random() * 0.18 });
    }
    var color = opts.color || "#0A0A0A";
    var accent = opts.accent || "#FF481F";
    fx.classList.add("is-on");
    function frame(p, phase) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < cells.length; i++) {
        var cl = cells[i];
        var local = phase === 0 ? (p - cl.d * 0.75) / 0.25 : 1 - (p - cl.d * 0.75) / 0.25;
        local = Math.max(0, Math.min(1, local));
        if (local <= 0) continue;
        var s = q * E.outCubic(local), off = (q - s) / 2;
        if (local < 1) {
          ctx.fillStyle = "rgba(43,75,255,.55)"; ctx.fillRect(cl.x + off - 3, cl.y + off, s, s);
          ctx.fillStyle = "rgba(255,43,214,.45)"; ctx.fillRect(cl.x + off + 3, cl.y + off, s, s);
        }
        ctx.fillStyle = (local < 1 && (i % 7 === 0)) ? accent : color;
        ctx.fillRect(cl.x + off, cl.y + off, s + 0.6, s + 0.6);
      }
    }
    return tween(opts.inDur || 300, function (p) { frame(p, 0); }, E.linear)
      .then(function () {
        if (opts.swap) opts.swap();
        return wait(40);
      })
      .then(function () { return tween(opts.outDur || 340, function (p) { frame(p, 1); }, E.linear); })
      .then(function () { ctx.clearRect(0, 0, W, H); fx.classList.remove("is-on"); busy = false; });
  }

  /* ---------- Портал: квадрат/коло розкривається на весь екран ---------- */
  function portal(opts) {
    var el = document.getElementById("portal");
    var W = innerWidth, H = innerHeight;
    el.className = "portal" + (opts.grid ? " portal--grid" : "") + (opts.dark ? " portal--dark" : "");
    el.style.setProperty("--S", (opts.gridSize || 96) + "px");
    el.style.setProperty("--gx", (opts.gridX || 0) + "px");
    el.style.setProperty("--gy", (opts.gridY || 0) + "px");
    el.hidden = false;
    el.style.opacity = "1";
    var from, to;
    if (opts.shape === "circle") {
      var p = opts.point || { x: W / 2, y: H / 2 };
      var R = Math.hypot(Math.max(p.x, W - p.x), Math.max(p.y, H - p.y));
      from = "circle(" + (opts.startRadius || 4) + "px at " + p.x + "px " + p.y + "px)";
      to = "circle(" + Math.ceil(R + 2) + "px at " + p.x + "px " + p.y + "px)";
    } else {
      var r = opts.rect;
      from = "inset(" + r.top + "px " + (W - r.right) + "px " + (H - r.bottom) + "px " + r.left + "px)";
      to = "inset(0px 0px 0px 0px)";
    }
    var covered;
    if (reduced() || !el.animate) {
      el.style.clipPath = to;
      covered = Promise.resolve();
    } else {
      el.style.clipPath = from;
      var anim = el.animate([{ clipPath: from }, { clipPath: to }], {
        duration: opts.duration || 620, easing: opts.easing || "cubic-bezier(.76,0,.18,1)", fill: "forwards"
      });
      covered = anim.finished.then(function () { el.style.clipPath = to; anim.cancel(); });
    }
    return {
      covered: covered,
      release: function (delay) {
        return wait(delay || 60).then(function () {
          if (reduced() || !el.animate) { el.hidden = true; return; }
          var a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-out", fill: "forwards" });
          return a.finished.then(function () { el.hidden = true; a.cancel(); el.style.clipPath = ""; });
        });
      }
    };
  }

  /* ---------- Підсвітка фінансових показників у тексті (без зміни тексту) ---------- */
  var FIG = /((?:€\s?)?\d{1,3}(?:[\s ]\d{3})*(?:,\d+)?(?:\s?(?:тис\.|млн))?\s?(?:грн|кг)|€\s?\d+(?:,\d+)?\s?тис\.|\d+(?:,\d+)?%)/g;
  function figures(escapedHtml) {
    return String(escapedHtml).replace(FIG, '<span class="fig">$1</span>');
  }

  SG.motion = {
    E: E, tween: tween, wait: wait, reduced: reduced,
    splitWords: splitWords, reveal: reveal, onReveal: onReveal, resetObserver: resetObserver,
    scramble: scramble, countUp: countUp, magnetic: magnetic,
    dissolve: dissolve, portal: portal, figures: figures,
    isBusy: function () { return busy; }
  };
})();
