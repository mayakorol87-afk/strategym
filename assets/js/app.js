/* =====================================================================
   STRATEGYM — застосунок (роутер, екрани, взаємодії)
   Hash-роутинг: працює на GitHub Pages і при відкритті index.html з диска.
   ===================================================================== */
(function () {
  "use strict";
  var SG = window.SG;
  var store = SG.store, content = SG.content, dates = SG.dates;

  var motion = SG.motion, field = SG.field;

  var root = document.getElementById("app");
  var live = document.getElementById("live");
  var reduceMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return reduceMQ.matches; }

  var ui = {
    mode: null,             // "landing" | "platform"
    route: null,
    cleanup: [],            // функції очищення поточного екрана
    lastCompletion: null,   // результат щойно завершеного кейсу (лише в пам'яті)
    libraryFilter: "all",
    compare: true,
    reviewAttempt: {},
    enterThink: false,      // щойно запущений таймер → сцена входу в Think Mode
    arrival: null,          // "chess" | "portal" — як відкрився бриф
    navPrev: null,          // попереднє положення індикатора навігації
    skipHash: null
  };

  /* ------------------------------------------------------------------ */
  /* Утиліти                                                              */
  /* ------------------------------------------------------------------ */

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function plural(n, f) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return f[2];
    if (b > 1 && b < 5) return f[1];
    if (b === 1) return f[0];
    return f[2];
  }
  var DAYS = ["день", "дні", "днів"];
  var CASES_F = ["кейс", "кейси", "кейсів"];
  var MONTHS_GEN = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
  var MONTHS_SHORT = ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"];
  var WEEKDAYS = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "НД"];

  /** Зворотний відлік: секунди округлюються вгору, тож 00:00 = справжній кінець */
  function clock(ms) {
    var s = Math.ceil(Math.max(0, ms) / 1000);
    return pad(Math.floor(s / 60)) + ":" + pad(s % 60);
  }
  /** Тривалість: 06:42 */
  function dur(ms) {
    var s = Math.floor(Math.max(0, ms) / 1000);
    return pad(Math.floor(s / 60)) + ":" + pad(s % 60);
  }
  function totalTime(ms) {
    var m = Math.floor(Math.max(0, ms) / 60000);
    if (ms > 0 && m === 0) return { value: "<1", unit: "хв" };
    if (m < 60) return { value: String(m), unit: "хв" };
    return { value: Math.floor(m / 60) + ":" + pad(m % 60), unit: "год" };
  }
  function dateLabel(key) {
    var p = dates.parseKey(key);
    return p.d + " " + MONTHS_GEN[p.m - 1] + " " + p.y;
  }
  function timeLabel(ts) { var d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function words(t) { var m = String(t).trim().match(/\S+/g); return m ? m.length : 0; }
  var MIN_WORDS = 10; // мінімальна довжина відповіді, щоб завершити кейс
  function minWordsMsg(n) {
    return n === 0
      ? "Відповідь порожня. Напиши щонайменше " + MIN_WORDS + " слів, щоб завершити кейс."
      : "Поки що " + n + " " + plural(n, ["слово", "слова", "слів"]) + ". Напиши щонайменше " + MIN_WORDS + ", щоб завершити кейс.";
  }
  function wordsLabel(n) { return n < MIN_WORDS ? n + " / " + MIN_WORDS + " слів" : n + " " + plural(n, ["слово", "слова", "слів"]); }
  function catName(id) { var c = content.category(id); return c ? c.uk : "Без категорії"; }
  function catEn(id) { var c = content.category(id); return c ? c.en : "Uncategorised"; }

  function richText(v, cls) {
    if (v == null || v === "") return "";
    if (Array.isArray(v)) {
      return '<ul class="list ' + (cls || "") + '">' + v.map(function (x, i) { return '<li style="--i:' + i + '">' + motion.figures(esc(x)) + "</li>"; }).join("") + "</ul>";
    }
    return String(v).split(/\n\s*\n/).map(function (p) { return '<p class="' + (cls || "") + '">' + motion.figures(esc(p.trim())) + "</p>"; }).join("");
  }

  function announce(msg) {
    live.textContent = "";
    setTimeout(function () { live.textContent = msg; }, 30);
  }

  var toastTimer = 0;
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-on"); }, 3600);
  }

  /* ------------------------------------------------------------------ */
  /* Графічні фрагменти                                                   */
  /* ------------------------------------------------------------------ */

  /** Мала іконка полум'я з «сканлайнів» */
  function flameIcon(on) {
    var bars = [[7, 1, 2], [6, 4, 4], [5, 7, 6], [4, 10, 8], [3, 13, 10], [4, 16, 8], [6, 19, 4]];
    return '<svg class="ficon' + (on ? " is-on" : "") + '" viewBox="0 0 16 22" aria-hidden="true" focusable="false">' +
      bars.map(function (b) { return '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="2"/>'; }).join("") + "</svg>";
  }

  /** Велике полум'я: смуги збираються з хаосу в форму (ignite) і мерехтять */
  function flameSVG(opts) {
    opts = opts || {};
    var N = 20, H = 168, bh = H / N;
    var outer = "", core = "", ghost = "";
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1);
      var w = 4 + 102 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.75)), 0.85);
      var cx = 60 + Math.pow(1 - t, 2) * 14 + (t < 0.45 ? Math.sin(i * 1.9) * 7 * (0.45 - t) * 2 : 0);
      var y = i * bh;
      var sx = Math.round((Math.sin(i * 12.9898) * 43758.5453 % 1) * 160);
      var fd = (0.9 + (i % 5) * 0.17).toFixed(2), fdl = (-(i * 0.13)).toFixed(2);
      var rect = '<rect x="' + (cx - w / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) +
        '" height="' + (bh * 0.66).toFixed(1) + '"';
      outer += '<g class="fb" style="--i:' + (N - i) + ";--sx:" + sx + 'px">' + rect +
        ' class="fb__r" style="--fd:' + fd + "s;--fdl:" + fdl + 's"/></g>';
      ghost += rect + "/>";
      if (t > 0.5) {
        var k = Math.sin(Math.PI * Math.min(1, (t - 0.5) / 0.52));
        var cw = Math.max(0, w * 0.42 * k);
        if (cw > 2) {
          core += '<g class="fb" style="--i:' + (N - i + 3) + ";--sx:" + (-sx) + 'px"><rect x="' + (cx - cw / 2 + 4).toFixed(1) +
            '" y="' + y.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + (bh * 0.66).toFixed(1) +
            '" class="fb__r fb__core" style="--fd:' + (0.7 + (i % 3) * 0.2).toFixed(2) + "s;--fdl:" + (-(i * 0.21)).toFixed(2) + 's"/></g>';
        }
      }
    }
    var cls = "flame" + (opts.ignite ? " is-igniting" : "") + (opts.off ? " is-off" : "");
    return '<svg class="' + cls + '" viewBox="0 0 132 ' + H + '" role="img" aria-label="' + esc(opts.label || "Полум'я стріку") + '">' +
      '<g class="flame__ghost flame__ghost--b">' + ghost + "</g>" +
      '<g class="flame__ghost flame__ghost--m">' + ghost + "</g>" +
      '<g class="flame__outer">' + outer + "</g>" +
      '<g class="flame__corewrap">' + core + "</g></svg>";
  }

  function diffMarks(c) {
    var d = content.difficulty(c);
    if (!d) return "";
    var s = "";
    for (var i = 1; i <= 3; i++) s += '<i class="' + (i <= d.level ? "on" : "") + '"></i>';
    return '<span class="diff" aria-label="Складність: ' + esc(d.uk) + '"><span class="diff__marks" aria-hidden="true">' + s + "</span>" + esc(d.uk) + "</span>";
  }

  function demoBadge(c) {
    return c && c.isDemo ? '<span class="badge badge--demo" title="Тестові дані для перевірки сценарію">DEMO</span>' : "";
  }

  function arrow() { return '<span class="arr" aria-hidden="true">→</span>'; }

  /** Мініатюрний піксельний кінь для знака (графіка, без тексту) */
  var KNIGHT_ICON = null;
  function knightIcon(cls) {
    if (!KNIGHT_ICON) {
      var m = SG.art.knightMask(10, 14), d = "";
      m.forEach(function (p) { if (!p.eye) d += "M" + p.c + " " + p.r + "h1v1h-1z"; });
      var eye = m.filter(function (p) { return p.eye; })[0];
      KNIGHT_ICON = '<path d="' + d + '"/>' + (eye ? '<rect class="ki__eye" x="' + eye.c + '" y="' + eye.r + '" width="1" height="1"/>' : "");
    }
    return '<svg class="ki ' + (cls || "") + '" viewBox="0 0 10 14" aria-hidden="true" focusable="false" shape-rendering="crispEdges">' + KNIGHT_ICON + "</svg>";
  }

  /** Куди веде головний CTA лендингу: перший доступний кейс — онбординг */
  /* ------------------------------------------------------------------ */
  /* Дані для екранів                                                     */
  /* ------------------------------------------------------------------ */

  function pickDaily() {
    var av = content.available();
    if (!av.length) return null;
    var s = store.activeSession();
    if (s && content.byId(s.caseId)) return content.byId(s.caseId);
    for (var i = 0; i < av.length; i++) if (!store.isCompleted(av[i].id)) return av[i];
    return av[0];
  }

  /** Наступний кейс після поточного: спершу непройдені далі за списком, потім будь-який наступний */
  function nextCaseAfter(id) {
    var av = content.available();
    var i = av.findIndex(function (x) { return x.id === id; });
    if (av.length < 2) return null;
    for (var k = 1; k < av.length; k++) {
      var cand = av[(i + k) % av.length];
      if (!store.isCompleted(cand.id)) return cand;
    }
    return av[(i + 1) % av.length];
  }

  function caseStatus(c) {
    var s = store.activeSession();
    if (s && s.caseId === c.id) return { key: "active", label: "У процесі" };
    var n = store.attemptsFor(c.id).length;
    if (n) return { key: "done", label: "Виконано" + (n > 1 ? " · " + n + " " + plural(n, ["спроба", "спроби", "спроб"]) : "") };
    return { key: "new", label: "Не розпочато" };
  }

  /* ------------------------------------------------------------------ */
  /* LANDING                                                              */
  /* ------------------------------------------------------------------ */

  function viewLanding() {
    var how = [
      ["01", "READ", "Ознайомся з бізнес-кейсом: ситуація, ключові цифри, перешкоди, обмеження, бюджет.", "BRIEF", '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="6" width="28" height="36" fill="none" stroke="currentColor"/><path d="M15 14h18M15 19h18M15 24h12M15 29h16" stroke="currentColor"/><rect x="30" y="32" width="4" height="4" fill="#FF481F"/></svg>'],
      ["02", "THINK", "У тебе 10 хвилин. Придумай, як ти вийдеш із цієї ситуації.", "10:00", '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="15" fill="none" stroke="currentColor"/><path d="M24 26V15M24 26l7 4M20 6h8" stroke="currentColor"/><rect x="22" y="24" width="4" height="4" fill="#FF481F"/></svg>'],
      ["03", "COMPARE", "Порівняй свій підхід із підготовленим альтернативним рішенням до кожного кейсу.", "REFERENCE", '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="10" width="20" height="26" fill="none" stroke="currentColor"/><rect x="22" y="14" width="20" height="26" fill="none" stroke="currentColor" stroke-dasharray="2 2"/><rect x="22" y="14" width="4" height="4" fill="#FF481F"/></svg>'],
      ["04", "REPEAT", "Розвивай аналітичне мислення й навичку ухвалювати рішення: тренуйся щодня та підтримуй свій стрік.", "STREAK", '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 34h6v-6h6v-6h6v-6h6v-6h6" fill="none" stroke="currentColor"/><rect x="36" y="8" width="5" height="5" fill="#FF481F"/></svg>']
    ];

    var startHref = "#/challenges";   // CHOOSE YOUR FIRST CASE веде в бібліотеку кейсів
    var blocks = "";
    for (var bi = 0; bi < 22; bi++) {
      var hb = function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
      var bx = 720 * (0.58 + hb(bi * 7) * 0.4), by = 520 * hb(bi * 13 + 2), bs = 26 * (0.25 + hb(bi * 5) * 0.6);
      blocks += '<rect class="fa__b" style="--i:' + bi + '" x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bs.toFixed(1) + '" height="' + bs.toFixed(1) + '" fill="' + (bi === 3 ? "#FF481F" : (hb(bi * 9) > 0.5 ? "currentColor" : "none")) + '" stroke="currentColor" stroke-width="0.6"/>';
    }

    var html =
      '<div class="landing">' +
      '<header class="ltop">' +
      '  <a class="wordmark wordmark--light" href="#/" aria-label="STRATEGYM — головна">' + knightIcon("wordmark__ki") + "STRATEGYM</a>" +
      '  <a class="ltop__link mono" href="#/challenges" data-enter>Challenges ' + arrow() + "</a>" +
      "</header>" +

      '<section class="hero" aria-labelledby="hero-title">' +
      '  <figure class="hero__art" id="hero-art">' +
      '    <span class="cross cross--tl" aria-hidden="true"></span><span class="cross cross--tr" aria-hidden="true"></span>' +
      '    <span class="cross cross--bl" aria-hidden="true"></span><span class="cross cross--br" aria-hidden="true"></span>' +
      '    <div class="hero__readout mono" aria-hidden="true" id="hero-readout">HOVER OVER THE KNIGHT</div>' +
      "  </figure>" +
      '  <div class="hero__text">' +
      '    <h1 class="hero__title" id="hero-title">' +
      '      <span class="hero__line" style="--l:0"><span class="hero__li">Thinking is a</span></span><span class="hero__line" style="--l:1"><span class="hero__li">trainable skill<span class="dot">.</span></span></span></h1>' +
      '    <p class="hero__sub">10 minutes. One business challenge. Your decision.</p>' +
      '    <p class="hero__ua">«Тренуй стратегічне мислення на реальних за своєю логікою бізнес-ситуаціях. Аналізуй, приймай рішення та формуй звичку мислити стратегічно».</p>' +
      "  </div>" +
      '  <div class="hero__foot mono" aria-hidden="true"><span class="hero__scroll">SCROLL ↓</span></div>' +
      "</section>" +

      '<section class="how" aria-labelledby="how-title">' +
      '  <div class="drip" aria-hidden="true"><svg class="drip__edge" focusable="false"><path/></svg><div class="drip__drops"></div></div>' +
      '  <div class="sechead" data-reveal><h2 class="sechead__title" id="how-title" data-split>How it works</h2></div>' +
      '  <ol class="how__grid">' +
      how.map(function (s, i) {
        return '<li class="how__step" data-reveal style="--i:' + i + '"><span class="how__num">' + s[0] + '</span><span class="how__rule" aria-hidden="true"></span>' +
          '<h3 class="how__verb">' + s[1] + '</h3><p class="how__ua">' + s[2] + '</p><div class="how__glyph">' + s[4] + '</div><span class="how__tag mono">' + s[3] + "</span></li>";
      }).join("") +
      "  </ol>" +
      "</section>" +

      '<section class="final" aria-labelledby="final-title">' +
      '  <div class="drip drip--light" aria-hidden="true"><svg class="drip__edge" focusable="false"><path/></svg><div class="drip__drops"></div></div>' +
      '  <div class="final__art" aria-hidden="true"><svg viewBox="0 0 720 520" preserveAspectRatio="xMidYMid slice" focusable="false"><path data-finalgrid d="' + SG.art.gridSVG(720, 520, 26, 1) + '" fill="none" stroke="currentColor" stroke-width="0.7" opacity="0.55"/>' + blocks + "</svg></div>" +
      '  <div class="final__knight" id="final-knight" aria-hidden="true"></div>' +
      '  <div class="final__body" data-reveal>' +
      '    <h2 class="final__title" id="final-title" data-split>Your next decision starts here<span class="dot">.</span></h2>' +
      '    <a class="btn btn--primary btn--xl" href="' + startHref + '" data-chess data-magnetic><span>CHOOSE YOUR FIRST CASE</span>' + arrow() + "</a>" +
      "  </div>" +
      "</section>" +

      "</div>";

    return {
      mode: "landing", scene: "landing",
      title: "STRATEGYM — Thinking is a trainable skill",
      html: html,
      mount: function (el) {
        var readout = document.getElementById("hero-readout");
        var defaultText = readout.textContent;
        var shown = defaultText;
        field.landing({
          anchors: [document.getElementById("hero-art"), document.getElementById("final-knight")],
          onReadout: function (x, y, clarity) {
            var txt = (x === null || x === undefined) ? defaultText :
              "X " + x.toFixed(2) + " · Y " + y.toFixed(2) + " · CLARITY " + Math.max(0, Math.min(1, clarity)).toFixed(2);
            if (txt !== shown) { shown = txt; readout.textContent = txt; }
          }
        });
        el.querySelector(".landing").classList.add("is-in");

        // «Дошка обривається»: темний перший екран піксельно стікає у світлий блок «How it works»,
        // пікселі-краплі падають донизу, а заголовок наступного блоку вже визирає з-під краю екрана
        // Той самий прийом унизу «How it works»: світлий блок стікає пікселями у темний фінальний
        var drip = el.querySelector(".how > .drip");
        var drip2 = el.querySelector(".final > .drip");
        function buildDrip() { buildOne(drip, 7); if (drip2) buildOne(drip2, 29); }
        function buildOne(drip, seed0) {
          var w = drip.clientWidth;
          if (!w || w === drip._w) return;
          drip._w = w;
          var cell = w < 720 ? 10 : 16;
          var cols = Math.ceil(w / cell), rows = 9, seed = seed0;
          function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
          var d = "", tips = [];
          for (var c = 0; c < cols; c++) {
            // суцільна частина колонки: 1–2 клітинки, часом 3–4, зрідка довга «крапля» до 6
            var k = rnd(), solid = k < 0.5 ? 1 : 2;
            if (k > 0.8) solid = 3 + Math.floor(rnd() * 2);
            if (k > 0.93) solid = 5 + Math.floor(rnd() * 2);
            d += "M" + c * cell + " 0h" + cell + "v" + solid * cell + "h-" + cell + "z";
            // розсип під колоною: що нижче, то рідше
            for (var r = solid + 1; r < Math.min(rows, solid + 4); r++) {
              if (rnd() < [0, 0.3, 0.13, 0.05][r - solid]) d += "M" + c * cell + " " + r * cell + "h" + cell + "v" + cell + "h-" + cell + "z";
            }
            if (solid >= 3) tips.push([c * cell, solid * cell]);
          }
          drip.parentNode.style.setProperty("--cell", cell + "px");
          var svg = drip.querySelector(".drip__edge");
          svg.setAttribute("width", cols * cell); svg.setAttribute("height", rows * cell);
          svg.setAttribute("viewBox", "0 0 " + cols * cell + " " + rows * cell);
          svg.firstChild.setAttribute("d", d);
          // краплі: відриваються від найдовших колон і падають донизу, за край екрана
          var html = "", n = Math.min(tips.length, w < 720 ? 9 : 20);
          for (var i = 0; i < n; i++) {
            var t = tips[Math.floor(i * tips.length / n)];
            html += '<i style="left:' + t[0] + "px;top:" + t[1] + "px;--d:" + (rnd() * 3.2).toFixed(2) + "s;--t:" + (1.8 + rnd() * 1.6).toFixed(2) + "s;--h:" + Math.round(220 + rnd() * 320) + 'px"></i>';
          }
          drip.querySelector(".drip__drops").innerHTML = html;
        }
        buildDrip();
        window.addEventListener("resize", buildDrip);
        ui.cleanup.push(function () { window.removeEventListener("resize", buildDrip); });

        // Заголовок «How it works» уже визирає на першому екрані — піднімаємо його слова одразу після героя
        var howHead = el.querySelector(".how .sechead");
        setTimeout(function () {
          if (howHead.getBoundingClientRect().top < window.innerHeight && !howHead.classList.contains("is-in")) {
            howHead.classList.add("is-in");
            setTimeout(function () { howHead.classList.add("is-done"); }, 1900);
          }
        }, reduced() ? 0 : 900);

        // Скрол: паралакс тексту hero й «випрямлення» сітки фінального блоку (хаос → ясність)
        var path = el.querySelector("[data-finalgrid]");
        var finalSec = el.querySelector(".final");
        var heroText = el.querySelector(".hero__text");
        var lastAmt = -1, ticking = false;
        function onScroll() {
          if (ticking) return; ticking = true;
          requestAnimationFrame(function () {
            ticking = false;
            var y = window.scrollY, vh = window.innerHeight;
            if (!reduced()) heroText.style.transform = y < vh ? "translate3d(0," + (y * 0.18).toFixed(1) + "px,0)" : "";
            if (!reduced()) drip.style.setProperty("--pull", Math.min(1, y / vh).toFixed(3));
            var r = finalSec.getBoundingClientRect();
            var p = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9)));
            var amt = Math.round((1 - p) * 20) / 20;
            if (amt !== lastAmt && !reduced()) { lastAmt = amt; path.setAttribute("d", SG.art.gridSVG(720, 520, 26, 0.15 + amt * 0.85)); }
            finalSec.style.setProperty("--p", p.toFixed(3));
            if (drip2 && !reduced()) drip2.style.setProperty("--pull", p.toFixed(3));
          });
        }
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
        ui.cleanup.push(function () { window.removeEventListener("scroll", onScroll); });
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* PLATFORM SHELL                                                       */
  /* ------------------------------------------------------------------ */

  var NAV = [
    { id: "challenges", href: "#/challenges", num: "01", en: "CHALLENGES", uk: "Кейси" },
    { id: "progress", href: "#/progress", num: "02", en: "PROGRESS", uk: "Прогрес" }
  ];

  function storageBanner() {
    var n = store.notices();
    var msgs = [];
    if (n.indexOf("unavailable") !== -1) msgs.push("Браузер блокує локальне сховище (можливо, приватний режим). Прогрес не збережеться після закриття вкладки.");
    if (n.indexOf("corrupt") !== -1) msgs.push("Збережені дані виявилися пошкодженими, тому прогрес почато заново. Копію старих даних залишено в браузері.");
    if (n.indexOf("quota") !== -1) msgs.push("Не вдалося зберегти дані: сховище браузера переповнене.");
    return msgs.length ? '<div class="sysnote" role="status">' + msgs.map(esc).join("<br>") + "</div>" : "";
  }

  function shell(section, inner, opts) {
    opts = opts || {};
    var st = store.streak();
    var navLinks = function (cls) {
      return NAV.map(function (n) {
        var cur = n.id === section;
        return '<a class="' + cls + (cur ? " is-current" : "") + '" href="' + n.href + '"' + (cur ? ' aria-current="page"' : "") + ">" +
          '<span class="' + cls + '__num mono">' + n.num + '</span><span class="' + cls + '__uk">' + n.en + "</span></a>";
      }).join("");
    };
    return '<div class="app' + (opts.focus ? " app--focus" : "") + (opts.dark ? " app--dark" : "") + '">' +
      '<header class="topbar">' +
      '  <a class="wordmark" href="#/" data-home aria-label="На головну сторінку STRATEGYM">' + knightIcon("wordmark__ki") + "STRATEGYM</a>" +
      '  <nav class="mainnav" aria-label="Основна навігація">' + navLinks("navlink") + '<span class="mainnav__ind" aria-hidden="true"></span></nav>' +
      '  <div class="topbar__right">' +
      '    <a class="streakchip' + (st.current ? " is-on" : "") + '" href="#/progress" aria-label="Поточний стрік: ' + st.current + " " + plural(st.current, DAYS) + '">' +
      flameIcon(st.current > 0) + '<span class="streakchip__n">' + st.current + '</span><span class="streakchip__l mono">' + plural(st.current, DAYS) + "</span></a>" +
      '    <a class="homelink mono" href="#/" data-home><span aria-hidden="true">↖</span><span class="homelink__t">На головну</span></a>' +
      "  </div>" +
      "</header>" +
      storageBanner() +
      '<main id="main" class="main" tabindex="-1">' + inner + "</main>" +
      '<nav class="tabbar" aria-label="Навігація платформи">' + navLinks("tab") + '<span class="tabbar__ind" aria-hidden="true"></span></nav>' +
      "</div>";
  }

  /* ------------------------------------------------------------------ */
  /* TODAY                                                                */
  /* ------------------------------------------------------------------ */

  function weekStrip() {
    var activity = store.get().activity;
    var today = dates.dayKey();
    var keys = dates.currentWeekKeys();
    return '<ol class="week__days">' + keys.map(function (k, i) {
      var done = !!activity[k];
      var isToday = k === today;
      var future = dates.dayIndex(k) > dates.dayIndex(today);
      var p = dates.parseKey(k);
      var label = WEEKDAYS[i] + ", " + p.d + " " + MONTHS_GEN[p.m - 1] + (done ? " — тренування виконано" : (future ? "" : " — без тренування")) + (isToday ? " (сьогодні)" : "");
      return '<li class="wd' + (done ? " is-done" : "") + (isToday ? " is-today" : "") + (future ? " is-future" : "") + '" style="--i:' + i + '" aria-label="' + esc(label) + '">' +
        '<span class="wd__name mono" aria-hidden="true">' + WEEKDAYS[i] + "</span>" +
        '<span class="wd__cell" aria-hidden="true">' + (done ? flameIcon(true) : "") + "</span>" +
        '<span class="wd__date mono" aria-hidden="true">' + pad(p.d) + "</span></li>";
    }).join("") + "</ol>";
  }

  function weekMsgText() {
    var st = store.streak();
    if (st.current === 0) return store.get().attempts.length ? "Стрік обнулився. Заверши кейс сьогодні, щоб почати нову серію." : "Заверши перший кейс, щоб запалити стрік.";
    if (!st.activeToday) return "Стрік триває з учора. Заверши кейс сьогодні, щоб продовжити його.";
    return "Сьогодні зараховано. Повертайся завтра.";
  }

  /** Огляд прогресу: темна панель, п'ять плиток і тиждень стріку */
  function overview() {
    var s = store.get();
    var total = content.totalPlanned();
    var st = store.streak();
    var t = totalTime(store.totalTrainingMs());
    var cats = content.categories();
    var practised = cats.filter(function (c) { return s.categoryCoverage[c.id]; });
    var seg = "";
    content.all().forEach(function (c) {
      seg += '<i class="' + (store.isCompleted(c.id) ? "on" : (c.isAvailable ? "av" : "")) + '"></i>';
    });
    var num = function (v) { return /^\d+$/.test(String(v)) ? ' data-count="' + v + '"' : ""; };
    return '<section class="ovw" aria-labelledby="ovw-t" data-reveal>' +
      '<div class="ovw__top mono"><h2 class="ovw__t" id="ovw-t">YOUR PROGRESS</h2><span>' + s.completedIds.length + " / " + total + " CASES</span></div>" +
      '<div class="ovw__body"><div class="ovw__main">' +
      '<div class="stats" data-reveal>' +
      '<div class="stat stat--wide" style="--i:0"><span class="stat__label mono">CASES DONE</span><span class="stat__val"><b' + num(s.completedIds.length) + ">" + s.completedIds.length + '</b><span class="stat__of">/ ' + total + "</span></span>" +
      '<span class="segbar" aria-hidden="true">' + seg + "</span></div>" +
      '<div class="stat" style="--i:1"><span class="stat__label mono">TRAINING TIME</span><span class="stat__val"><b' + num(t.value) + ">" + esc(t.value) + '</b><span class="stat__of">' + t.unit + "</span></span></div>" +
      '<div class="stat" style="--i:2"><span class="stat__label mono">FIELDS</span><span class="stat__val"><b' + num(practised.length) + ">" + practised.length + '</b><span class="stat__of">/ ' + cats.length + "</span></span>" +
      '<span class="codes mono" aria-label="Практиковані напрями: ' + esc(practised.map(function (c) { return c.uk; }).join(", ") || "немає") + '">' +
      cats.map(function (c) { return '<i class="' + (s.categoryCoverage[c.id] ? "on" : "") + '">' + esc(c.code) + "</i>"; }).join("") + "</span></div>" +
      "</div>" +
      '<div class="ovw__week"><span class="ovw__wk mono">THIS WEEK</span>' + weekStrip() + "</div>" +
      "</div>" +
      '<div class="ovw__streak' + (st.current > 0 ? " is-lit" : "") + '">' +
      '<p class="ovw__sl mono">CURRENT STREAK</p>' +
      '<div class="ovw__flamebox"><canvas class="ovw__flame" data-mini-flame aria-hidden="true"></canvas></div>' +
      '<p class="ovw__sn"><b' + num(st.current) + ">" + st.current + '</b><span class="mono">' + plural(st.current, DAYS) + "</span></p>" +
      '<p class="ovw__msg mono">' + esc(weekMsgText()) + "</p>" +
      "</div>" +
      "</div>" +
      "</section>";
  }

  /** Маленький піксельний вогник стріку: розступається під курсором і хитається під час прокрутки.
      Та сама форма, що й на сторінці завершення; свій canvas, без впливу на фон сторінки. */
  function mountMiniFlame(cv, lit) {
    if (!cv || !cv.getContext || !SG.art || !SG.art.flameMask) return;
    var cx = cv.getContext("2d");
    var COLS = 18, ROWS = 26, MASK = SG.art.flameMask(COLS, ROWS);
    var W = 0, H = 0, cw = 1, ox = 0, oy = 0, parts = [], sparks = [];
    var ptr = { x: -9999, y: -9999 }, sway = 0, lastY = window.scrollY, raf = 0, visible = true, t0 = performance.now(), emberT = 0, last = 0;
    function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cw = Math.min(H * 0.9 / ROWS, W * 0.9 / COLS);
      ox = (W - cw * COLS) / 2; oy = H - cw * ROWS - cw * 0.5;
    }
    size();
    var anim = !reduced();
    var n = Math.round(MASK.length * 1.3);
    for (var i = 0; i < n; i++) {
      var m = MASK[i % MASK.length], r1 = hash(i * 3.17), r2 = hash(i * 1.91 + 2), r3 = hash(i * 0.77 + 5);
      var tx = ox + m.c * cw, ty = oy + m.r * cw;
      parts.push({ m: m, r1: r1, r2: r2, extra: i >= MASK.length,
        x: anim ? tx + (r1 - 0.5) * W * 1.4 : tx, y: anim ? ty + H * (0.6 + r2 * 0.8) : ty, vx: 0, vy: 0, a: anim ? 0 : 1 });
    }
    function step(t, f) {
      var e = t - t0, k = e < 260 ? 0.02 : 0.2, damp = e < 260 ? 0.92 : 0.66;
      var r = cv.getBoundingClientRect(), px = ptr.x - r.left, py = ptr.y - r.top, PR = Math.max(60, cw * ROWS * 0.36);
      sway *= Math.pow(0.9, f);
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j], m = p.m, ny = Math.max(0, Math.min(1, m.ny));
        var tx = ox + m.c * cw, ty = oy + m.r * cw;
        if (p.extra) { tx += (p.r1 - 0.5) * cw * 0.6; ty += (p.r2 - 0.5) * cw * 0.6; }
        if (lit) {
          tx += Math.sin(t * 0.008 + m.r * 0.85 + p.r1 * 2) * cw * 0.45 * Math.pow(1 - ny, 1.4);
          ty -= Math.abs(Math.sin(t * 0.0042 + p.r1 * 6)) * cw * 0.35 * (1 - ny);
          if (m.spark) ty += Math.sin(t * 0.003 + m.si) * cw * 1.2 - ((t * 0.02 + m.si * 40) % (cw * 4));
        } else if (m.spark) continue;
        // прокрутка: верх язика полум'я відхиляється, як від вітру
        tx += sway * Math.pow(1 - ny, 1.6) * cw * 0.9;
        // курсор: кругла лінза розсуває пікселі
        var dx = tx - px, dy = ty - py, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d < PR) { var pk = Math.sin(Math.PI * d / PR) * (1 - d / PR * 0.4); tx += dx / d * pk * PR * 0.22; ty += dy / d * pk * PR * 0.22; }
        p.vx = (p.vx + (tx - p.x) * k * f) * Math.pow(damp, f);
        p.vy = (p.vy + (ty - p.y) * k * f) * Math.pow(damp, f);
        p.x += p.vx * f; p.y += p.vy * f;
        p.a = Math.min(1, p.a + 0.05 * f);
      }
      if (lit && e > 600 && t - emberT > 200) {
        emberT = t;
        sparks.push({ x: ox + cw * COLS * (0.35 + Math.random() * 0.4), y: oy + cw * ROWS * 0.2, vx: (Math.random() - 0.5) * 0.5, vy: -0.6 - Math.random() * 0.6, life: 700, max: 700 });
      }
      for (var q = sparks.length - 1; q >= 0; q--) {
        var sp = sparks[q]; sp.x += sp.vx * f + sway * 0.15; sp.y += sp.vy * f; sp.life -= f * 16.7;
        if (sp.life <= 0 || sp.y < -10) sparks.splice(q, 1);
      }
    }
    function draw() {
      cx.clearRect(0, 0, W, H);
      var sz = cw * 0.9, j, p;
      if (lit) {
        for (j = 0; j < parts.length; j++) {
          p = parts[j]; var sep = Math.min(6, (Math.abs(p.vx) + Math.abs(p.vy)) * 0.4);
          if (sep < 0.8) continue;
          cx.globalAlpha = 0.5 * p.a; cx.fillStyle = "rgb(43,75,255)"; cx.fillRect(p.x - sep, p.y, sz, sz);
          cx.globalAlpha = 0.4 * p.a; cx.fillStyle = "rgb(255,43,214)"; cx.fillRect(p.x + sep, p.y, sz, sz);
        }
      }
      for (j = 0; j < parts.length; j++) {
        p = parts[j]; if (!lit && p.m.spark) continue;
        cx.globalAlpha = p.a * (lit ? 0.85 + p.r1 * 0.15 : 0.16 + p.r1 * 0.08);
        cx.fillStyle = lit ? (p.m.core ? "rgb(240,238,233)" : (p.r2 > 0.86 ? "rgb(255,120,80)" : "rgb(255,72,31)")) : "rgb(240,238,233)";
        cx.fillRect(p.x, p.y, sz, sz);
      }
      cx.fillStyle = "rgb(255,72,31)";
      for (j = 0; j < sparks.length; j++) { var s2 = sparks[j]; cx.globalAlpha = s2.life / s2.max; cx.fillRect(s2.x, s2.y, Math.max(2, cw * 0.4), Math.max(2, cw * 0.4)); }
      cx.globalAlpha = 1;
    }
    function frame(t) {
      raf = 0;
      if (!visible) return;
      var f = last ? Math.min(3, (t - last) / 16.7) : 1; last = t;
      step(t, f); draw();
      raf = requestAnimationFrame(frame);
    }
    function onScroll() {
      var y = window.scrollY, dy = y - lastY; lastY = y;
      sway = Math.max(-6, Math.min(6, sway + dy * 0.06));
    }
    function onMove(e) { ptr.x = e.clientX; ptr.y = e.clientY; }
    function onLeave() { ptr.x = ptr.y = -9999; }
    function onResize() { size(); }
    if (!anim) { draw(); window.addEventListener("resize", function () { size(); draw(); }); return; }
    var io = "IntersectionObserver" in window ? new IntersectionObserver(function (en) {
      visible = en[0].isIntersecting;
      if (visible && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    }) : null;
    if (io) io.observe(cv);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    raf = requestAnimationFrame(frame);
    ui.cleanup.push(function () {
      visible = false; if (raf) cancelAnimationFrame(raf); if (io) io.disconnect();
      window.removeEventListener("scroll", onScroll); window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave); window.removeEventListener("resize", onResize);
    });
  }

  /** Незавершений кейс — банер угорі «Прогресу» */
  function activeBanner() {
    var s = store.activeSession();
    var activeBanner = "";
    if (s) {
      var ac = content.byId(s.caseId);
      if (ac) {
        activeBanner = '<a class="activebar" href="#/case/' + ac.id + '/think">' +
          '<span class="activebar__dot" aria-hidden="true"></span><span class="mono">Незавершений кейс №' + ac.id + "</span>" +
          '<span class="activebar__t">' + esc(ac.title) + "</span>" +
          '<span class="activebar__time mono" data-countdown="' + (s.startedAt + s.durationMs) + '">' + clock(store.remainingMs(s)) + "</span>" +
          '<span class="activebar__go">Продовжити ' + arrow() + "</span></a>";
      }
    }
    return activeBanner;
  }

  /** Наступний кейс — картка в кінці «Прогресу» */
  function nextChallenge() {
    var c = pickDaily();
    var st = store.streak();
    var daily;
    if (!c) {
      daily = '<article class="daily daily--empty"><p class="mono">NEXT CHALLENGE</p><h2 class="daily__title">Кейси готуються</h2><p>Доступних кейсів поки немає. Вони з\'являться в наступній фазі.</p></article>';
    } else {
      var status = caseStatus(c);
      var doneToday = st.activeToday;
      var allDone = content.available().every(function (x) { return store.isCompleted(x.id); });
      var cat = content.category(c.category);
      daily =
        '<article class="daily" aria-labelledby="daily-title" data-reveal>' +
        '  <div class="daily__top mono"><span>NEXT CHALLENGE</span><span>№' + c.id + " / " + content.totalPlanned() + "</span></div>" +
        '  <div class="daily__body">' +
        '    <span class="daily__num" aria-hidden="true" data-portal-rect>' + c.id + "</span>" +
        '    <div class="daily__main">' +
        "      " + demoBadge(c) +
        '      <h2 class="daily__title" id="daily-title" data-split>' + esc(c.title) + "</h2>" +
        '      <ul class="meta mono" aria-label="Параметри кейсу">' +
        '        <li><span class="meta__k">Категорія</span>' + esc(cat ? cat.uk : "—") + "</li>" +
        '        <li><span class="meta__k">Складність</span>' + diffMarks(c) + "</li>" +
        '        <li><span class="meta__k">Час</span>' + content.minutes(c) + " хв</li>" +
        "      </ul>" +
        '      <p class="daily__intro">' + esc(c.introduction || "") + "</p>" +
        '      <div class="daily__actions">' +
        (status.key === "active"
          ? '<a class="btn btn--primary" href="#/case/' + c.id + '/think" data-portal data-magnetic><span>CONTINUE</span>' + arrow() + "</a>"
          : '<a class="btn btn--primary" href="#/case/' + c.id + '" data-portal data-magnetic><span>START CHALLENGE</span>' + arrow() + "</a>") +
        (store.isCompleted(c.id) ? '<a class="btn btn--ghost-light" href="#/case/' + c.id + '/review">Alternative strategy</a>' : "") +
        "      </div>" +
        '      <p class="daily__status mono">' +
        (doneToday ? '<span class="ok">✓</span> Сьогоднішнє тренування зараховано.' : "Заверши кейс сьогодні, щоб зарахувати тренувальний день.") +
        (allDone && status.key !== "active" ? " Усі доступні кейси виконано — можна пройти повторно. Нові з'являться в наступній фазі." : "") +
        "</p>" +
        "    </div>" +
        "  </div>" +
        "</article>";
    }

    return daily;
  }

  /* ------------------------------------------------------------------ */
  /* CHALLENGES                                                           */
  /* ------------------------------------------------------------------ */

  // Блок під сіткою: шашка стрибає по клітинках — нові кейси в розробці
  function soonBlock() {
    var sq = "";
    for (var i = 0; i < 8; i++) sq += '<span class="soon__sq"></span>';
    return '<section class="soon" data-reveal aria-label="New cases in development">' +
      '<div class="soon__board" aria-hidden="true">' + sq +
      '<span class="soon__hop"><span class="soon__shadow"></span><span class="soon__piece"></span></span></div>' +
      '<div class="soon__txt">' +
      '<p class="soon__k mono">CASE №16+ · IN DEVELOPMENT</p>' +
      '<p class="soon__t">Next move loading<span class="soon__dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></p>' +
      '<p class="soon__s mono">New cases are being prepared. Stay tuned.</p>' +
      "</div></section>";
  }

  function viewChallenges() {
    var all = content.all();
    var avail = content.available();
    var cats = content.categories().filter(function (c) { return avail.some(function (x) { return x.category === c.id; }); });
    if (ui.libraryFilter !== "all" && !cats.some(function (c) { return c.id === ui.libraryFilter; })) ui.libraryFilter = "all";
    var f = ui.libraryFilter;

    var filters = '<div class="filters" role="group" aria-label="Фільтр за напрямом">' +
      '<button type="button" class="chip" data-filter="all" aria-pressed="' + (f === "all") + '">Усі <span class="mono">' + all.length + "</span></button>" +
      cats.map(function (c) {
        var n = avail.filter(function (x) { return x.category === c.id; }).length;
        return '<button type="button" class="chip" data-filter="' + c.id + '" aria-pressed="' + (f === c.id) + '">' + esc(c.uk) + ' <span class="mono">' + n + "</span></button>";
      }).join("") +
      (cats.length < content.categories().length ? '<span class="filters__note mono">Інші напрями з\'являться разом із новими кейсами</span>' : "") +
      "</div>";

    var list = all.filter(function (c) { return f === "all" || (c.isAvailable && c.category === f); });

    var tiles = list.map(function (c, ti) {
      var pos = ' style="--i:' + ti + ";--r:" + Math.floor(ti / 5) + ";--c:" + (ti % 5) + '" data-id="' + c.id + '"';
      if (!c.isAvailable) {
        return '<li class="tile tile--slot"' + pos + ' aria-label="Слот ' + c.id + ': кейс у розробці, поки недоступний">' +
          '<div class="tile__top mono"><span>CASE №' + c.id + '</span><span>SLOT</span></div>' +
          '<span class="tile__num" aria-hidden="true">' + c.id + "</span>" +
          '<div class="tile__body"><p class="tile__title">Кейс у розробці</p><p class="tile__meta mono">З\'явиться в наступній фазі</p></div>' +
          '<div class="tile__foot mono"><span class="lock" aria-hidden="true"></span>Недоступно</div></li>';
      }
      var s = caseStatus(c);
      var target = s.key === "active" ? "#/case/" + c.id + "/think" : "#/case/" + c.id;
      return '<li class="tile tile--live is-' + s.key + '"' + pos + ">" +
        '<a class="tile__link" href="' + target + '" data-portal>' +
        '<div class="tile__top mono"><span>CASE №' + c.id + '</span><span class="tile__code">' + esc(content.category(c.category) ? content.category(c.category).code : "") + "</span></div>" +
        '<span class="tile__num" aria-hidden="true" data-portal-rect>' + c.id + "</span>" +
        '<div class="tile__body">' + (c.isDemo ? '<span class="badge badge--demo">DEMO</span>' : "") +
        '<p class="tile__title">' + esc(c.title) + "</p>" +
        '<p class="tile__meta mono">' + esc(catName(c.category)) + "</p>" +
        '<p class="tile__meta mono">' + (content.difficulty(c) ? esc(content.difficulty(c).uk) + " · " : "") + content.minutes(c) + " хв</p></div>" +
        '<div class="tile__foot mono"><span class="status status--' + s.key + '">' + esc(s.label) + "</span>" + arrow() + "</div>" +
        "</a>" +
        (s.key === "done" ? '<a class="tile__review mono" href="#/case/' + c.id + '/review">Alternative strategy ' + arrow() + "</a>" : "") +
        "</li>";
    }).join("");

    var html = '<div class="page page--library">' +
      '<div class="phead" data-reveal><h1 class="phead__t" tabindex="-1" data-split>Challenges</h1></div>' +
      filters + '<ol class="tiles" data-reveal>' + tiles + "</ol>" + soonBlock() + "</div>";

    return {
      mode: "platform", scene: "platform", section: "challenges", title: "Challenges — STRATEGYM", html: shell("challenges", html),
      mount: function (el) {
        el.querySelectorAll("[data-filter]").forEach(function (b) {
          b.addEventListener("click", function () {
            // FLIP: запам'ятати положення плиток → перебудувати → анімувати перехід
            var before = {};
            el.querySelectorAll(".tile").forEach(function (t) { before[t.getAttribute("data-id")] = t.getBoundingClientRect(); });
            ui.libraryFilter = b.getAttribute("data-filter");
            render({ instant: true, keepScroll: true, focusSelector: '[data-filter="' + ui.libraryFilter + '"]' });
            if (reduced()) return;
            root.querySelectorAll(".tile").forEach(function (t, i) {
              var r0 = before[t.getAttribute("data-id")], r1 = t.getBoundingClientRect();
              t.classList.add("is-flip");
              if (r0 && t.animate) {
                t.animate([{ transform: "translate(" + (r0.left - r1.left) + "px," + (r0.top - r1.top) + "px)" }, { transform: "none" }],
                  { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)", delay: i * 12 });
              } else if (t.animate) {
                t.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)", delay: 120 + i * 20 });
              }
            });
          });
        });
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* BRIEF (бриф кейсу)                                                   */
  /* ------------------------------------------------------------------ */

  function briefSections(c) {
    var out = [];
    function add(key, en, uk, body) { if (body) out.push({ key: key, en: en, uk: uk, body: body }); }
    add("context", "CONTEXT", "Бізнес-контекст", contextText(c.businessContext));
    add("situation", "SITUATION", "Поточна ситуація", richText(c.currentSituation));
    add("problem", "QUESTION", "Ключове питання", c.problem ? '<p class="pull">' + esc(Array.isArray(c.problem) ? c.problem.join(" ") : c.problem) + "</p>" : "");
    add("goals", "OBJECTIVES", "Бізнес-цілі", richText(c.businessGoals));
    add("resources", "RESOURCES", "Доступні ресурси", richText(c.resources));
    if (c.budget) {
      var b = c.budget;
      var bh = typeof b === "string" ? '<p class="budget__amt">' + esc(b) + "</p>" :
        '<p class="budget__amt">' + esc(b.amount || "") + (b.period ? ' <span class="budget__per mono">' + esc(b.period) + "</span>" : "") + "</p>" +
        (b.note ? '<p class="budget__note">' + esc(b.note) + "</p>" : "");
      add("budget", "BUDGET", "Бюджет", '<div class="budget">' + bh + "</div>");
    }
    add("constraints", "CONSTRAINTS", "Обмеження", richText(c.constraints));
    add("tasks", "TASKS", "Завдання", Array.isArray(c.tasks)
      ? '<ol class="tasks">' + c.tasks.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>"
      : richText(c.tasks));
    out.forEach(function (s, i) { s.num = pad(i + 1); });
    return out;
  }

  /** Абзаци контексту: службові рядки («Навчальна бізнес-симуляція…», «Компетенції…») — дрібною смужкою */
  function contextText(v) {
    if (v == null || v === "" || Array.isArray(v)) return richText(v);
    var meta = [], story = [];
    String(v).split(/\n\s*\n/).forEach(function (p) {
      p = p.trim();
      if (/^(Навчальна бізнес-симуляція|Компетенції)\s*·/.test(p)) meta.push(p); else if (p) story.push(p);
    });
    return (meta.length ? '<div class="ctxmeta">' + meta.map(function (m) { return '<p class="ctxmeta__p mono">' + esc(m) + "</p>"; }).join("") + "</div>" : "") +
      story.map(function (p) { return "<p>" + motion.figures(esc(p)) + "</p>"; }).join("");
  }

  function secHtml(s, compact, extra) {
    return '<section class="dsec dsec--' + s.key + '" id="' + (compact ? "t-" : "b-") + s.key + '" aria-labelledby="' + (compact ? "th-" : "bh-") + s.key + '"' + (compact ? "" : " data-reveal") + ">" +
      '<header class="dsec__h"><span class="dsec__n mono"' + (compact ? "" : " data-scramble") + ">" + s.num + '</span><h2 class="dsec__t" id="' + (compact ? "th-" : "bh-") + s.key + '">' + esc(s.en) +
      "</h2></header>" +
      '<div class="dsec__b">' + s.body + "</div></section>" + (extra || "");
  }

  function briefDoc(c, compact, part) {
    var secs = briefSections(c);
    var pi = -1;
    secs.forEach(function (s, i) { if (s.key === "problem") pi = i; });
    if (part === "pre") secs = pi < 0 ? secs : secs.slice(0, pi);
    else if (part === "problem") secs = pi < 0 ? [] : [secs[pi]];
    else if (part === "post") secs = pi < 0 ? [] : secs.slice(pi + 1);
    if (compact || !part) return secs.map(function (s) { return secHtml(s, compact); }).join("");
    // Повний бриф: графіки — одразу після «Поточної ситуації»; цілі, ресурси, бюджет і обмеження — картками «умов»
    var COND = { goals: 1, resources: 1, budget: 1, constraints: 1 };
    var conds = secs.filter(function (s) { return COND[s.key]; });
    var out = "", condsDone = false;
    secs.forEach(function (s) {
      if (COND[s.key]) {
        if (!condsDone) { condsDone = true; out += '<div class="conds conds--' + conds.length + '">' + conds.map(function (x) { return secHtml(x, false); }).join("") + "</div>"; }
        return;
      }
      out += secHtml(s, false, s.key === "situation" && SG.viz ? SG.viz.charts(c.id) : "");
    });
    return out;
  }

  /** Назва кейсу — завжди в один рядок: зменшуємо кегль, доки рядок не вміститься */
  function fitTitle(h) {
    if (!h) return;
    h.style.fontSize = "";
    var max = parseFloat(getComputedStyle(h).fontSize) || 96;
    var w = h.clientWidth, sw = h.scrollWidth;
    if (sw > w + 1) h.style.fontSize = Math.max(22, Math.floor(max * (w / sw) * 0.985)) + "px";
  }

  function viewBrief(id) {
    var c = content.byId(id);
    if (!c) return redirectUnavailable(id);
    var s = store.activeSession();
    var mine = s && s.caseId === c.id;
    var other = s && s.caseId !== c.id ? content.byId(s.caseId) : null;
    var cat = content.category(c.category);
    var secs = briefSections(c);

    var startBlock;
    if (mine) {
      startBlock = '<p class="start__ua">Таймер уже запущено. Чернетка збережена.</p>' +
        '<a class="btn btn--primary btn--xl" href="#/case/' + c.id + '/think"><span>CONTINUE</span><span class="btn__ua"><span data-countdown="' + (s.startedAt + s.durationMs) + '">' + clock(store.remainingMs(s)) + "</span></span>" + arrow() + "</a>";
    } else {
      startBlock = '<p class="start__ua">«Ознайомся з кейсом. Коли будеш готовий, запускай таймер».</p>' +
        '<button type="button" class="btn btn--primary btn--xl" data-start><span>START ' + content.minutes(c) + '-MINUTE CHALLENGE</span>' + arrow() + "</button>" +
        (other ? '<div class="start__warn" data-warn hidden><p>Є незавершений кейс №' + other.id + " «" + esc(other.title) + "». Якщо почати новий, його чернетку буде видалено.</p>" +
          '<div class="start__warnbtns"><button type="button" class="btn btn--dark" data-confirm-start>Почати новий</button><a class="btn btn--ghost" href="#/case/' + other.id + '/think">Повернутися до №' + other.id + "</a></div></div>" : "") +
        '<p class="start__note mono">Таймер стартує лише після натискання. Бриф буде доступний під час роботи.</p>';
    }

    var html = '<div class="page page--doc' + (ui.arrival ? " is-arrival-" + ui.arrival : "") + '">' +
      '<a class="back mono" href="#/challenges"><span aria-hidden="true">←</span> Усі кейси</a>' +
      '<article class="doc">' +
      '  <header class="doc__head" data-reveal>' +
      '    <p class="doc__file mono"><span>CASE FILE №' + c.id + " / " + content.totalPlanned() + "</span><span>" + esc(cat ? cat.en.toUpperCase() : "") + "</span></p>" +
      "    " + demoBadge(c) +
      '    <h1 class="doc__title" tabindex="-1" data-split data-fit>' + esc(c.title) + "</h1>" +
      '    <div class="doc__intro">' +
      '      <div class="doc__introtext">' +
      (c.introduction ? '<p class="doc__lead">' + esc(c.introduction) + "</p>" : "") +
      '        <dl class="docmeta">' +
      '          <div><dt class="mono">Галузь</dt><dd>' + esc(c.industry || "—") + "</dd></div>" +
      '          <div><dt class="mono">Складність</dt><dd>' + (diffMarks(c) || "—") + "</dd></div>" +
      '          <div><dt class="mono">Час</dt><dd>' + content.minutes(c) + " хв</dd></div>" +
      "        </dl>" +
      "      </div>" +
      (SG.viz && SG.viz.scene(c.id) ? '      <div class="scene scene--' + c.id + '" aria-hidden="true">' + SG.viz.scene(c.id) + "</div>" : "") +
      "    </div>" +
      "  </header>" +
      '  <aside class="doc__side" data-reveal>' +
      '    <nav class="toc" aria-label="Розділи брифу"><p class="mono toc__h">CONTENTS</p><ol>' +
      secs.map(function (s) { return '<li><a href="#b-' + s.key + '" data-anchor><span class="mono">' + s.num + "</span>" + esc(s.en) + "</a></li>"; }).join("") +
      '      <li><a href="#start" data-anchor><span class="mono">→</span>Старт</a></li></ol></nav>' +
      "  </aside>" +
      '  <div class="doc__body doc__body--pre">' + briefDoc(c, false, "pre") + "</div>" +
      '  <div class="doc__dilemma">' + briefDoc(c, false, "problem") + "</div>" +
      '  <div class="doc__body doc__body--post">' + briefDoc(c, false, "post") +
      '    <section class="start" id="start" aria-label="Старт таймера" data-reveal>' + startBlock + "</section>" +
      "  </div>" +
      "</article></div>";

    var arrival = ui.arrival;
    ui.arrival = null;
    return {
      mode: "platform", scene: "platform", section: "challenges", title: c.title + " — бриф", html: shell("challenges", html),
      mount: function (el) {
        bindAnchors(el);
        var title = el.querySelector("[data-fit]");
        fitTitle(title);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitTitle(title); });
        var onFit = function () { fitTitle(title); };
        window.addEventListener("resize", onFit);
        ui.cleanup.push(function () { window.removeEventListener("resize", onFit); });
        el.querySelectorAll("[data-scramble]").forEach(function (n) {
          motion.onReveal(n.closest("[data-reveal]"), function () { motion.scramble(n, 460, 120); });
        });
        if (arrival === "chess" || arrival === "portal") reorganiseGrid(el.querySelector(".doc"));
        var btn = el.querySelector("[data-start]");
        if (!btn) return;
        btn.addEventListener("click", function () {
          var cur = store.activeSession();
          if (cur && cur.caseId !== c.id) {
            var w = el.querySelector("[data-warn]");
            if (w) { w.hidden = false; w.querySelector("button").focus(); }
            return;
          }
          enterThink(c, el);
        });
        var conf = el.querySelector("[data-confirm-start]");
        if (conf) conf.addEventListener("click", function () { store.abandonSession(); enterThink(c, el); });
      }
    };
  }

  /** Сітка поля «перебудовується» в колонки редакційного макета брифу */
  function reorganiseGrid(doc) {
    if (reduced() || !doc || !document.body.animate) return;
    var g = field.grid();
    var W = window.innerWidth;
    var targets = [];
    [".doc__side", ".doc__body--pre", ".doc__head"].forEach(function (sel) {
      var n = doc.querySelector(sel); if (!n) return;
      var r = n.getBoundingClientRect(); targets.push(r.left, r.right);
    });
    if (!targets.length) return;
    var layer = document.createElement("div");
    layer.className = "reorg"; layer.setAttribute("aria-hidden", "true");
    var lines = [];
    for (var x = g.gx0; x <= W + 1; x += g.S) {
      var l = document.createElement("span"); l.className = "reorg__l"; l.style.left = x + "px";
      var tx = targets.reduce(function (b, t) { return Math.abs(t - x) < Math.abs(b - x) ? t : b; }, targets[0]);
      layer.appendChild(l); lines.push([l, tx - x]);
    }
    document.body.appendChild(layer);
    lines.forEach(function (p, i) {
      p[0].animate([{ transform: "translateX(0)", opacity: 1 }, { transform: "translateX(" + p[1] + "px)", opacity: 1, offset: 0.7 }, { transform: "translateX(" + p[1] + "px)", opacity: 0 }],
        { duration: 900, delay: i * 18, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" });
    });
    setTimeout(function () { layer.remove(); }, 1300);
  }

  /** Вхід у Think Mode: макет стискається, декор зникає, потім стартує таймер */
  function enterThink(c, el) {
    var page = el && el.querySelector(".page--doc");
    var start = function () {
      var cur = store.activeSession();
      if (!cur || cur.caseId !== c.id) store.startSession(c.id, content.minutes(c));
      ui.enterThink = true;
      navigate("#/case/" + c.id + "/think");
    };
    if (reduced() || !page) { start(); return; }
    page.classList.add("is-contracting");
    field.setScene("focus");
    motion.wait(520).then(start);
  }

  function beginSession(c) {
    var cur = store.activeSession();
    if (!cur || cur.caseId !== c.id) store.startSession(c.id, content.minutes(c));
    go("#/case/" + c.id + "/think");
  }

  function bindAnchors(el) {
    el.querySelectorAll("[data-anchor]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var t = document.getElementById(a.getAttribute("href").slice(1));
        if (t) {
          t.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
          t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true });
        }
      });
    });
  }

  function redirectUnavailable(id) {
    var slot = content.slot(id);
    toast(slot ? "Кейс №" + id + " ще в розробці." : "Такого кейсу немає.");
    return { redirect: "#/challenges" };
  }

  /* ------------------------------------------------------------------ */
  /* THINK MODE                                                           */
  /* ------------------------------------------------------------------ */

  function viewThink(id) {
    var c = content.byId(id);
    if (!c) return redirectUnavailable(id);
    var s = store.activeSession();
    if (!s || s.caseId !== c.id) return { redirect: "#/case/" + c.id };

    var draft = store.draft(c.id);
    var meta = store.draftMeta(c.id);

    var entering = ui.enterThink && !reduced();
    ui.enterThink = false;
    var html =
      '<div class="think' + (entering ? " is-entering" : "") + '">' +
      '  <div class="thinkbar" data-thinkbar>' +
      '    <div class="thinkbar__case"><span class="mono">THINK MODE · №' + c.id + '</span><span class="thinkbar__title">' + esc(c.title) + "</span></div>" +
      '    <div class="timer" role="timer" aria-label="Залишок часу">' +
      '      <span class="timer__v" data-timer>' + clock(store.remainingMs(s)) + "</span>" +
      '      <span class="timer__l mono" data-timer-label>залишилось</span>' +
      "    </div>" +
      '    <a class="thinkbar__exit mono" href="#/case/' + c.id + '" title="Таймер продовжить іти, чернетка збережеться"><span aria-hidden="true">←</span> До брифу</a>' +
      '    <span class="timer__track" aria-hidden="true"><span class="timer__fill" data-timer-fill></span></span>' +
      "  </div>" +
      '  <div class="think__grid">' +
      '    <details class="think__brief" data-brief>' +
      '      <summary class="mono"><span>BRIEF · №' + c.id + '</span><span class="think__toggle" aria-hidden="true"></span></summary>' +
      '      <div class="think__briefbody">' +
      '        <p class="doc__lead doc__lead--s">' + esc(c.introduction || "") + "</p>" + briefDoc(c, true) +
      "      </div>" +
      "    </details>" +
      '    <div class="think__resizer" data-resizer role="separator" aria-orientation="vertical" aria-label="Ширина брифу: тягни або стрілками ліворуч і праворуч" tabindex="0"><span aria-hidden="true"></span></div>' +
      '    <div class="work">' +
      '      <div class="expired" data-expired hidden role="status"><b>Час вийшов.</b> Відповідь збережена — можеш дописати думку й завершити кейс.</div>' +
      '      <textarea id="answer" class="editor" data-editor aria-label="Твоє рішення" spellcheck="true" autocomplete="off" placeholder="Опиши своє рішення. Як ти бачиш ситуацію, що зробиш у першу чергу та чому?">' + esc(draft) + "</textarea>" +
      '      <div class="work__meta mono"><span data-words>' + wordsLabel(words(draft)) + "</span>" +
      '        <span class="saved" data-saved aria-live="polite">' + (meta && meta.text ? "Чернетку збережено · " + timeLabel(meta.updatedAt) : "Чернетка зберігається автоматично") + "</span>" +
      '        <button type="button" class="sktoggle mono" data-sketch-toggle aria-expanded="false" aria-controls="sketch"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14l1-4 8-8 3 3-8 8-4 1z" fill="none" stroke="currentColor"/><path d="M9 4l3 3" stroke="currentColor"/></svg><span>SKETCH</span><i class="sktoggle__chev" aria-hidden="true"></i></button></div>' +
      '      <section class="sketch" id="sketch" data-sketch aria-label="Чернетка для малювання"><div class="sketch__in">' +
      '        <div class="sketch__bar"><span class="sketch__t mono">SKETCH · рахуй і малюй тут</span>' +
      '          <div class="sketch__tools" role="toolbar" aria-label="Інструменти чернетки">' +
      [["#0A0A0A", "Чорний"], ["#FF481F", "Червоний"], ["#2B4BFF", "Синій"], ["#1E9E5A", "Зелений"]].map(function (k, i) {
        return '<button type="button" class="skc' + (i === 0 ? " is-on" : "") + '" data-sk-color="' + k[0] + '" style="--c:' + k[0] + '" aria-label="' + k[1] + '" aria-pressed="' + (i === 0) + '"></button>';
      }).join("") +
      '<button type="button" class="skc skc--marker" data-sk-marker style="--c:#FFD000" aria-label="Жовтий маркер" aria-pressed="false"></button>' +
      '<span class="sketch__sep" aria-hidden="true"></span>' +
      '<button type="button" class="skt mono" data-sk-eraser aria-pressed="false">Гумка</button>' +
      '<button type="button" class="skt mono" data-sk-undo aria-label="Крок назад">↶</button>' +
      '<button type="button" class="skt mono" data-sk-clear>Очистити</button>' +
      "</div></div>" +
      '        <div class="sketch__pad"><canvas class="sketch__cv" data-sk-canvas role="img" aria-label="Полотно: малюй мишкою або пальцем"></canvas></div>' +
      "      </div></section>" +
      '      <p class="formerr" data-err role="alert" hidden></p>' +
      '      <div class="work__actions">' +
      '        <button type="button" class="btn btn--primary btn--xl" data-submit><span>SUBMIT SOLUTION</span>' + arrow() + "</button>" +
      '        <button type="button" class="linkbtn mono" data-abandon>Скасувати спробу</button>' +
      "      </div>" +
      '      <div class="abandon" data-abandon-box hidden><p>Скасувати спробу? Чернетку буде видалено, таймер зупиниться. Тренування не зарахується.</p>' +
      '        <div class="abandon__btns"><button type="button" class="btn btn--dark" data-abandon-yes>Так, скасувати</button><button type="button" class="btn btn--ghost" data-abandon-no>Ні, працювати далі</button></div></div>' +
      "    </div>" +
      "  </div>" +
      "</div>";

    return {
      mode: "platform", scene: "focus", section: "challenges", focusMode: true, title: "Think Mode — " + c.title,
      html: shell("challenges", html, { focus: true }),
      mount: function (el) { mountThink(el, c, entering); }
    };
  }

  /* Чернетка для малювання: висувний аркуш під полем відповіді.
     Штрихи зберігаються окремо від основного стану (лише для поточної спроби). */
  var SKETCH_KEY = "strategyGym.sketch.v1";
  var SKETCH_MAX_POINTS = 40000;
  function mountSketch(el, c) {
    var work = el.querySelector(".work");
    var tg = el.querySelector("[data-sketch-toggle]");
    var sk = el.querySelector("[data-sketch]");
    var cv = el.querySelector("[data-sk-canvas]");
    var cx = cv.getContext("2d");
    var strokes = [];
    try { var saved = JSON.parse(localStorage.getItem(SKETCH_KEY) || "null"); if (saved && saved.caseId === c.id && Array.isArray(saved.strokes)) strokes = saved.strokes; } catch (e) { strokes = []; }
    var tool = { m: "pen", c: "#0A0A0A", w: 2.5 };
    var cur = null, cleared = null, W = 0, H = 0, saveT;

    function points() { return strokes.reduce(function (n, st) { return n + st.p.length / 2; }, 0); }
    function persist() {
      clearTimeout(saveT);
      saveT = setTimeout(function () {
        try {
          if (strokes.length) localStorage.setItem(SKETCH_KEY, JSON.stringify({ caseId: c.id, strokes: strokes }));
          else localStorage.removeItem(SKETCH_KEY);
        } catch (e) { /* місця в браузері не вистачило — малюнок лишиться до перезавантаження */ }
      }, 300);
      tg.classList.toggle("has-ink", strokes.length > 0);
    }
    function apply(st) {
      cx.globalCompositeOperation = st.m === "erase" ? "destination-out" : (st.m === "marker" ? "multiply" : "source-over");
      cx.globalAlpha = st.m === "marker" ? 0.45 : 1;
      cx.strokeStyle = st.c; cx.lineWidth = st.w; cx.lineCap = "round"; cx.lineJoin = "round";
    }
    function drawStroke(st) {
      var p = st.p; if (!p.length) return;
      cx.save(); apply(st); cx.beginPath(); cx.moveTo(p[0], p[1]);
      if (p.length === 2) cx.lineTo(p[0] + 0.01, p[1]);
      for (var i = 2; i < p.length; i += 2) cx.lineTo(p[i], p[i + 1]);
      cx.stroke(); cx.restore();
    }
    function redraw() { cx.clearRect(0, 0, W, H); strokes.forEach(drawStroke); }
    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    }
    function pt(e) { var r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10]; }

    cv.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || points() > SKETCH_MAX_POINTS) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ок */ }
      var q = pt(e);
      cur = { m: tool.m, c: tool.c, w: tool.w, p: [q[0], q[1]] };
      strokes.push(cur); cleared = null;
      drawStroke(cur);
    });
    cv.addEventListener("pointermove", function (e) {
      if (!cur) return;
      var q = pt(e), n = cur.p.length, dx = q[0] - cur.p[n - 2], dy = q[1] - cur.p[n - 1];
      if (dx * dx + dy * dy < 2.25) return;
      if (cur.m === "marker") { cur.p.push(q[0], q[1]); redraw(); return; }
      cx.save(); apply(cur); cx.beginPath(); cx.moveTo(cur.p[n - 2], cur.p[n - 1]); cx.lineTo(q[0], q[1]); cx.stroke(); cx.restore();
      cur.p.push(q[0], q[1]);
    });
    function end() { if (!cur) return; cur = null; persist(); }
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);

    function setTool(btn, t) {
      tool = t;
      sk.querySelectorAll("[data-sk-color], [data-sk-marker], [data-sk-eraser]").forEach(function (b) {
        var on = b === btn; b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", on);
      });
    }
    sk.querySelectorAll("[data-sk-color]").forEach(function (b) {
      b.addEventListener("click", function () { setTool(b, { m: "pen", c: b.getAttribute("data-sk-color"), w: 2.5 }); });
    });
    var mk = sk.querySelector("[data-sk-marker]");
    mk.addEventListener("click", function () { setTool(mk, { m: "marker", c: "#FFD000", w: 16 }); });
    var er = sk.querySelector("[data-sk-eraser]");
    er.addEventListener("click", function () { setTool(er, { m: "erase", c: "#000", w: 20 }); });
    sk.querySelector("[data-sk-undo]").addEventListener("click", function () {
      if (cleared) { strokes = cleared; cleared = null; } else strokes.pop();
      redraw(); persist();
    });
    sk.querySelector("[data-sk-clear]").addEventListener("click", function () {
      if (!strokes.length) return;
      cleared = strokes; strokes = []; redraw(); persist();
    });

    function setOpen(open) {
      work.classList.toggle("is-sketch", open);
      tg.setAttribute("aria-expanded", open);
      ui.sketchOpen = open;
      if (open) {
        requestAnimationFrame(size);
        setTimeout(function () { size(); sk.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" }); }, 480);
      }
    }
    tg.addEventListener("click", function () { setOpen(!work.classList.contains("is-sketch")); });
    var onResize = function () { size(); };
    window.addEventListener("resize", onResize);
    ui.cleanup.push(function () { window.removeEventListener("resize", onResize); clearTimeout(saveT); });

    tg.classList.toggle("has-ink", strokes.length > 0);
    size();
    if (ui.sketchOpen && ui.sketchCase === c.id) setOpen(true);
    ui.sketchCase = c.id;

    return {
      clear: function () {
        strokes = []; cleared = null; clearTimeout(saveT);
        try { localStorage.removeItem(SKETCH_KEY); } catch (e) { /* ок */ }
        ui.sketchOpen = false;
      }
    };
  }

  /* Межа між брифом і блокнотом: тягни мишкою/пальцем або стрілками з клавіатури.
     Ширину брифу пам'ятаємо окремо від основних даних. */
  var BRIEF_W_KEY = "strategyGym.briefWidth.v1";
  function mountResizer(el) {
    var grid = el.querySelector(".think__grid"), h = el.querySelector("[data-resizer]");
    if (!grid || !h) return;
    var MIN = 22, MAX = 62, DEF = 35, cur = DEF;
    try { var sv = parseFloat(localStorage.getItem(BRIEF_W_KEY)); if (sv >= MIN && sv <= MAX) cur = sv; } catch (e) { /* ок */ }
    var rafId = 0;
    function apply(v, save) {
      cur = Math.max(MIN, Math.min(MAX, v));
      grid.style.setProperty("--brief-w", cur.toFixed(1) + "%");
      h.setAttribute("aria-valuenow", Math.round(cur));
      if (!rafId) rafId = requestAnimationFrame(function () { rafId = 0; window.dispatchEvent(new Event("resize")); });
      if (save) { try { localStorage.setItem(BRIEF_W_KEY, cur.toFixed(1)); } catch (e) { /* ок */ } }
    }
    h.setAttribute("aria-valuemin", MIN); h.setAttribute("aria-valuemax", MAX);
    apply(cur, false);
    var drag = false;
    function fromX(x) { var r = grid.getBoundingClientRect(); return (x - r.left) / r.width * 100; }
    h.addEventListener("pointerdown", function (e) {
      if (e.button > 0) return;
      e.preventDefault(); drag = true;
      try { h.setPointerCapture(e.pointerId); } catch (err) { /* ок */ }
      grid.classList.add("is-resizing"); document.body.classList.add("is-col-resize");
    });
    h.addEventListener("pointermove", function (e) { if (drag) apply(fromX(e.clientX), false); });
    function end() {
      if (!drag) return; drag = false;
      grid.classList.remove("is-resizing"); document.body.classList.remove("is-col-resize");
      apply(cur, true);
    }
    h.addEventListener("pointerup", end);
    h.addEventListener("pointercancel", end);
    h.addEventListener("dblclick", function () { apply(DEF, true); });
    h.addEventListener("keydown", function (e) {
      var st = e.shiftKey ? 8 : 3;
      if (e.key === "ArrowLeft") { e.preventDefault(); apply(cur - st, true); }
      else if (e.key === "ArrowRight") { e.preventDefault(); apply(cur + st, true); }
      else if (e.key === "Home") { e.preventDefault(); apply(MIN, true); }
      else if (e.key === "End") { e.preventDefault(); apply(MAX, true); }
    });
    ui.cleanup.push(function () { document.body.classList.remove("is-col-resize"); if (rafId) cancelAnimationFrame(rafId); });
  }

  function mountThink(el, c, entering) {
    var ed = el.querySelector("[data-editor]");
    var tEl = el.querySelector("[data-timer]");
    var tLabel = el.querySelector("[data-timer-label]");
    var tFill = el.querySelector("[data-timer-fill]");
    var bar = el.querySelector("[data-thinkbar]");
    var expiredBox = el.querySelector("[data-expired]");
    var wEl = el.querySelector("[data-words]");
    var saved = el.querySelector("[data-saved]");
    var err = el.querySelector("[data-err]");
    var brief = el.querySelector("[data-brief]");
    var submit = el.querySelector("[data-submit]");
    var announced = {};
    var expired = false;
    var saveT = 0;
    var dirty = false;
    var scrambling = false;
    var thinkEl = el.querySelector(".think");

    // Бриф: на десктопі відкритий, на мобільному згорнутий
    var wide = window.matchMedia("(min-width: 960px)");
    function syncBrief() { brief.open = wide.matches; }
    syncBrief();
    var onWide = function () { syncBrief(); };
    wide.addEventListener ? wide.addEventListener("change", onWide) : wide.addListener(onWide);

    function tick() {
      var s = store.activeSession();
      if (!s || s.caseId !== c.id) return;
      var rem = store.remainingMs(s);
      if (!scrambling) tEl.textContent = clock(rem);
      tFill.style.transform = "scaleX(" + (rem / s.durationMs).toFixed(4) + ")";
      var secLeft = Math.ceil(rem / 1000);
      if (secLeft <= 300 && secLeft > 60 && !announced.five) { announced.five = true; if (secLeft > 295) announce("Залишилось 5 хвилин"); }
      if (secLeft <= 60 && secLeft > 0 && !announced.one) { announced.one = true; if (secLeft > 55) announce("Залишилась 1 хвилина"); }
      if (rem <= 0 && !expired) {
        expired = true;
        bar.classList.add("is-expired");
        tLabel.textContent = "час вийшов";
        expiredBox.hidden = false;
        saveNow();
        announce("Час вийшов. Відповідь збережена, можна завершити кейс.");
      }
    }
    tick();
    var iv = setInterval(tick, 250);

    // Сцена входу: цифри таймера збираються, робоча зона розкривається
    if (entering) {
      scrambling = true;
      motion.scramble(tEl, 640, 260).then(function () { scrambling = false; tick(); });
      setTimeout(function () { if (thinkEl) thinkEl.classList.remove("is-entering"); }, 1500);
    }

    function setWords() {
      var n = words(ed.value);
      wEl.textContent = wordsLabel(n);
    }

    function saveNow() {
      clearTimeout(saveT);
      if (!dirty) return;
      var ok = store.saveDraft(c.id, ed.value);
      dirty = false;
      saved.textContent = ok ? "Чернетку збережено · " + timeLabel(Date.now()) : "Не вдалося зберегти чернетку в браузері";
      saved.classList.toggle("is-err", !ok);
    }

    ed.addEventListener("input", function () {
      dirty = true;
      setWords();
      saved.textContent = "Зберігаю…";
      saved.classList.remove("is-err");
      if (!err.hidden) {
        var wn = words(ed.value);
        if (wn >= MIN_WORDS) err.hidden = true; else err.textContent = minWordsMsg(wn);
      }
      clearTimeout(saveT);
      saveT = setTimeout(saveNow, 450);
    });

    // Продовження списку по Enter
    ed.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      var pos = ed.selectionStart;
      if (pos !== ed.selectionEnd) return;
      var v = ed.value, ls = v.lastIndexOf("\n", pos - 1) + 1;
      var line = v.slice(ls, pos);
      var m = line.match(/^(\s*)(— |- |• |(\d+)\. )(.*)$/);
      if (!m) return;
      e.preventDefault();
      if (!m[4].trim()) {
        ed.setSelectionRange(ls, pos);
        insertText("");
        return;
      }
      var marker = m[3] ? (parseInt(m[3], 10) + 1) + ". " : m[2];
      insertText("\n" + m[1] + marker);
    });

    function insertText(text) {
      ed.focus();
      var ok = false;
      try { ok = document.execCommand("insertText", false, text); } catch (x) { ok = false; }
      if (!ok) {
        ed.setRangeText(text, ed.selectionStart, ed.selectionEnd, "end");
        ed.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }

    el.querySelectorAll("[data-fmt]").forEach(function (b) {
      b.addEventListener("mousedown", function (e) { e.preventDefault(); });
      b.addEventListener("click", function () {
        var kind = b.getAttribute("data-fmt");
        var v = ed.value, pos = ed.selectionStart;
        var ls = v.lastIndexOf("\n", pos - 1) + 1;
        var line = v.slice(ls, v.indexOf("\n", ls) === -1 ? v.length : v.indexOf("\n", ls));
        if (/^(— |- |• |\d+\. )/.test(line)) { ed.focus(); return; }
        var marker = "— ";
        if (kind === "number") {
          var prevStart = v.lastIndexOf("\n", ls - 2) + 1;
          var prev = ls > 0 ? v.slice(prevStart, ls - 1) : "";
          var pm = prev.match(/^\s*(\d+)\. /);
          marker = (pm ? parseInt(pm[1], 10) + 1 : 1) + ". ";
        }
        ed.focus();
        ed.setSelectionRange(ls, ls);
        insertText(marker);
        var np = pos + marker.length;
        ed.setSelectionRange(np, np);
      });
    });

    submit.addEventListener("click", function () {
      var text = ed.value;
      var n = words(text);
      if (n < MIN_WORDS) {
        err.textContent = minWordsMsg(n);
        err.hidden = false;
        ed.focus();
        return;
      }
      dirty = true; saveNow();
      submit.disabled = true;
      var res = store.complete(c.id, text);
      sketch.clear();
      ui.lastCompletion = res;
      // Інтерфейс реагує на відправку: текст стискається у фрагменти, потім — сцена нагороди
      if (reduced()) { navigate("#/case/" + c.id + "/done"); return; }
      thinkEl.classList.add("is-submitting");
      var r = submit.getBoundingClientRect();
      motion.dissolve({ color: "#0A0A0A", origin: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, inDur: 420, outDur: 260,
        swap: function () { navigate("#/case/" + c.id + "/done"); } });
    });

    var sketch = mountSketch(el, c);
    mountResizer(el);

    var abBox = el.querySelector("[data-abandon-box]");
    el.querySelector("[data-abandon]").addEventListener("click", function () { abBox.hidden = false; abBox.querySelector("[data-abandon-no]").focus(); });
    el.querySelector("[data-abandon-no]").addEventListener("click", function () { abBox.hidden = true; ed.focus(); });
    el.querySelector("[data-abandon-yes]").addEventListener("click", function () {
      dirty = false; clearTimeout(saveT);
      store.abandonSession();
      sketch.clear();
      toast("Спробу скасовано.");
      transitionTo("#/case/" + c.id);
    });

    function onHide() { if (document.visibilityState === "hidden") saveNow(); }
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", saveNow);

    // Курсор у кінець тексту, фокус на редактор (на десктопі)
    if (wide.matches) {
      ed.focus({ preventScroll: true });
      ed.setSelectionRange(ed.value.length, ed.value.length);
    }

    ui.cleanup.push(function () {
      clearInterval(iv);
      saveNow();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", saveNow);
      wide.removeEventListener ? wide.removeEventListener("change", onWide) : wide.removeListener(onWide);
    });
  }

  /* ------------------------------------------------------------------ */
  /* COMPLETION                                                           */
  /* ------------------------------------------------------------------ */

  function viewDone(id) {
    var c = content.byId(id);
    if (!c) return redirectUnavailable(id);
    var list = store.attemptsFor(c.id);
    if (!list.length) return { redirect: "#/case/" + c.id };
    var lc = ui.lastCompletion && ui.lastCompletion.attempt.caseId === c.id ? ui.lastCompletion : null;
    var a = lc ? lc.attempt : list[list.length - 1];
    var st = store.streak();
    var fresh = !!(lc && !lc.shown);
    if (lc) lc.shown = true;
    var ignite = fresh && lc.newDay;
    var completed = store.get().completedIds.length;

    var dayNote = !lc ? "Дані останньої спроби." :
      (lc.newDay ? (lc.streakAfter > lc.streakBefore ? "Новий тренувальний день зараховано. Стрік: +1." : "Новий тренувальний день зараховано.")
        : "Сьогоднішній день уже був зарахований — стрік не змінюється, але практика рахується.");

    var animate = fresh && !reduced();
    var html =
      '<div class="done' + (animate ? "" : " is-lit") + (ignite ? " is-newday" : "") + '">' +
      '  <div class="done__flame">' +
      '    <div class="done__stage" data-flame role="img" aria-label="' + esc("Стрік: " + st.current + " " + plural(st.current, DAYS)) + '"></div>' +
      '    <div class="done__streak"><b data-count-from="' + (ignite ? lc.streakBefore : st.current) + '" data-count-to="' + st.current + '">' + st.current + '</b><span class="mono">' + plural(st.current, DAYS) + " поспіль</span></div></div>" +
      '  <div class="done__text">' +
      '    <h1 class="done__title" tabindex="-1">Challenge completed<span class="dot">.</span></h1>' +
      '    <dl class="done__data">' +
      '      <div class="done__casecell"><dt class="mono">Кейс</dt><dd class="done__case" data-fit>№' + c.id + " · " + esc(c.title) + "</dd></div>" +
      '      <div><dt class="mono">Час тренування</dt><dd>' + dur(a.durationMs) + (a.expired ? ' <span class="mono dim">таймер вичерпано</span>' : "") + "</dd></div>" +
      '      <div><dt class="mono">Виконано кейсів</dt><dd>' + completed + " / " + content.totalPlanned() + "</dd></div>" +
      '      <div><dt class="mono">Поточний стрік</dt><dd>' + st.current + " " + plural(st.current, DAYS) + "</dd></div>" +
      "    </dl>" +
      '    <p class="done__note mono">' + esc(dayNote) + "</p>" +
      '    <div class="done__actions">' +
      '      <a class="btn btn--primary" href="#/case/' + c.id + '/review" data-resolve data-magnetic><span>ALTERNATIVE STRATEGY</span>' + arrow() + "</a>" +
      '      <a class="btn btn--ghost-light" href="#/challenges">ALL CASES</a>' +
      '      <a class="btn btn--ghost-light" href="#/progress">VIEW MY PROGRESS</a>' +
      "    </div>" +
      "  </div>" +
      "</div>";

    return {
      mode: "platform", scene: "reward", section: "progress", title: "Кейс завершено — STRATEGYM", html: shell("progress", html, { dark: true }),
      mount: function (el) {
        var b = el.querySelector("[data-count-to]");
        var doneEl = el.querySelector(".done");
        // Назва кейсу — в один рядок
        var caseName = el.querySelector(".done__case");
        fitTitle(caseName);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitTitle(caseName); });
        var onFitCase = function () { fitTitle(caseName); };
        window.addEventListener("resize", onFitCase);
        ui.cleanup.push(function () { window.removeEventListener("resize", onFitCase); });
        var from = +b.getAttribute("data-count-from"), to = +b.getAttribute("data-count-to");
        if (animate && from !== to) b.textContent = from;
        field.reward({
          el: el.querySelector("[data-flame]"), animate: animate, newDay: !!(lc && lc.newDay),
          onImpact: function () {
            doneEl.classList.add("is-lit");
            if (animate && from !== to) motion.countUp(b, from, to, 520, 80).then(function () { b.classList.add("bump"); });
            else b.textContent = to;
          }
        });
        // запобіжник: текст з'являється навіть якщо анімацію перервано
        setTimeout(function () { doneEl.classList.add("is-lit"); b.textContent = to; }, 2600);
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* ALTERNATIVE STRATEGY (сторінка розбору)                              */
  /* ------------------------------------------------------------------ */

  function viewReview(id) {
    var c = content.byId(id);
    if (!c) return redirectUnavailable(id);
    var attempts = store.attemptsFor(c.id).slice().reverse();
    var has = content.hasReview(c);
    var html = '<div class="page page--review">' +
      '<span class="rprog" aria-hidden="true"><span class="rprog__f" data-rprog></span></span>' +
      '<a class="back mono" href="#/challenges"><span aria-hidden="true">←</span> Усі кейси</a>' +
      '<header class="rhead rhead--compact" data-reveal>' +
      '  <p class="rhead__k mono"><span>CASE №' + c.id + "</span><span>" + esc(c.title) + "</span></p>" + demoBadge(c) +
      '  <h1 class="sr-only" tabindex="-1">Alternative strategy — ' + esc(c.title) + "</h1>" +
      "</header>";

    if (!attempts.length) {
      html += '<section class="empty"><p class="empty__k mono">LOCKED</p><h2 class="empty__t">Альтернативна стратегія відкривається після завершення кейсу</h2>' +
        "<p>Спершу сформулюй власне рішення — так порівняння буде чесним і корисним.</p>" +
        '<a class="btn btn--primary" href="#/case/' + c.id + '"><span>До брифу</span>' + arrow() + "</a></section>";
    } else {
      var selId = ui.reviewAttempt[c.id] && attempts.some(function (a) { return a.id === ui.reviewAttempt[c.id]; }) ? ui.reviewAttempt[c.id] : attempts[0].id;
      var sel = attempts.filter(function (a) { return a.id === selId; })[0];

      var yours = '<section class="rsec rsec--yours" aria-labelledby="r-yours" data-reveal>' +
        '<header class="rsec__h"><span class="mono rsec__n">' + (has ? "05" : "01") + '</span><h2 class="rsec__t" id="r-yours">Your solution</h2></header>' +
        (attempts.length > 1 ? '<div class="attsel"><label class="mono" for="attsel">Спроба</label><select id="attsel" data-attsel>' +
          attempts.map(function (a, i) {
            return '<option value="' + a.id + '"' + (a.id === selId ? " selected" : "") + ">" + dateLabel(a.dateKey) + ", " + timeLabel(a.completedAt) + (i === 0 ? " — остання" : "") + "</option>";
          }).join("") + "</select></div>" : "") +
        '<p class="mono rsec__meta">' + dateLabel(sel.dateKey) + " · " + timeLabel(sel.completedAt) + " · " + dur(sel.durationMs) + " · " + words(sel.answer) + " " + plural(words(sel.answer), ["слово", "слова", "слів"]) + "</p>" +
        '<div class="answer">' + esc(sel.answer) + "</div></section>";

      if (!has) {
        html += '<section class="empty empty--inline"><p class="empty__k mono">IN PREPARATION</p><h2 class="empty__t">Альтернативна стратегія для цього кейсу ще готується</h2>' +
          "<p>Тут з'явиться альтернативна стратегія й сильний підхід. Поки можна переглянути власне рішення.</p></section>" + yours;
      } else {
        var alt = c.alternativeStrategy;
        var altHtml = "";
        if (alt) {
          if (typeof alt === "string") altHtml = richText(alt);
          else {
            altHtml = (alt.summary ? '<p class="lead">' + esc(alt.summary) + "</p>" : "") +
              (alt.priorities && alt.priorities.length ? '<h3 class="rsub mono">PRIORITIES</h3><ol class="tasks">' + alt.priorities.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ol>" : "") +
              (alt.reasoning ? '<h3 class="rsub mono">REASONING</h3>' + richText(alt.reasoning) : "") +
              (alt.tradeoffs && alt.tradeoffs.length ? '<h3 class="rsub mono">TRADE-OFFS</h3>' + richText(alt.tradeoffs, "list--tradeoff") : "");
          }
        }
        var sec = function (key, n, title, body) {
          return '<section class="rsec rsec--' + key + '" aria-labelledby="r-' + key + '" data-reveal><header class="rsec__h"><span class="mono rsec__n" data-scramble>' + pad(n) +
            '</span><h2 class="rsec__t" id="r-' + key + '" data-split>' + esc(title) + "</h2></header>" +
            '<div class="rsec__b">' + body + "</div></section>";
        };
        var strongHtml = richText(c.strongApproaches, "list--plus");
        if (altHtml) {
          yours = yours.replace('rsec__n">05', 'rsec__n" data-scramble>02');
          html += '<div class="cmp is-on" data-cmp>' + sec("alt", 1, "Alternative strategy", altHtml) + '<span class="cmp__axis" aria-hidden="true"></span>' + yours + "</div>";
        } else {
          yours = yours.replace('rsec__n">05', 'rsec__n" data-scramble>01');
          html += yours;
        }
        if (strongHtml) html += sec("strong", altHtml ? 3 : 2, "Strong approach", strongHtml);
      }
    }
    var nx = nextCaseAfter(c.id);
    html += '<nav class="rnav" aria-label="Подальші дії">' +
      (nx ? '<a class="btn btn--primary" href="#/case/' + nx.id + '" data-magnetic><span>NEXT CASE · №' + nx.id + "</span>" + arrow() + "</a>" : "") +
      '<a class="btn btn--dark" href="#/challenges">ALL CASES</a><a class="btn btn--ghost" href="#/progress">VIEW MY PROGRESS</a></nav></div>';

    return {
      mode: "platform", scene: "platform", section: "challenges", title: "Alternative Strategy — " + c.title, html: shell("challenges", html),
      mount: function (el) {
        el.querySelectorAll("[data-scramble]").forEach(function (n) {
          motion.onReveal(n.closest("[data-reveal]"), function () { motion.scramble(n, 460, 120); });
        });
        var bar = el.querySelector("[data-rprog]");
        var onScroll = function () {
          var h = document.documentElement.scrollHeight - window.innerHeight;
          bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, window.scrollY / h) : 1).toFixed(4) + ")";
        };
        window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
        ui.cleanup.push(function () { window.removeEventListener("scroll", onScroll); });
        var t = el.querySelector("[data-compare]");
        if (t) t.addEventListener("click", function () {
          ui.compare = !ui.compare;
          t.setAttribute("aria-pressed", ui.compare);
          el.querySelector("[data-cmp]").classList.toggle("is-on", ui.compare);
        });
        var s = el.querySelector("[data-attsel]");
        if (s) s.addEventListener("change", function () {
          ui.reviewAttempt[c.id] = s.value;
          render({ keepScroll: true, focusSelector: "[data-attsel]" });
        });
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* PROGRESS                                                             */
  /* ------------------------------------------------------------------ */

  function coverageMap() {
    var s = store.get();
    var avail = content.available();
    var rows = content.categories().map(function (cat) {
      var inCat = avail.filter(function (c) { return c.category === cat.id; });
      var cov = s.categoryCoverage[cat.id] || { cases: [], attempts: 0 };
      var cases = inCat.map(function (c) {
        var on = cov.cases.indexOf(c.id) !== -1;
        return '<a class="pm__case' + (on ? " is-on" : "") + '" href="#/case/' + c.id + '" title="№' + c.id + " " + esc(c.title) + '" aria-label="Кейс №' + c.id + " " + esc(c.title) + (on ? ", пройдено" : ", ще не пройдено") + '">' + c.id + "</a>";
      }).join("");
      return '<li class="pm__row' + (cov.cases.length ? " is-practised" : "") + '">' +
        '<span class="pm__code mono">' + esc(cat.code) + "</span>" +
        '<span class="pm__name">' + esc(cat.en) + "</span>" +
        '<span class="pm__cases">' + (cases || '<span class="mono dim">кейси готуються</span>') + "</span>" +
        '<span class="pm__lbl mono">' + cov.cases.length + " / " + inCat.length + "</span></li>";
    }).join("");
    return '<p class="pm__key mono"><span><i class="is-on"></i>пройдено</span><span><i></i>ще ні — натисни номер, щоб відкрити кейс</span></p>' +
      '<ol class="pm" data-reveal>' + rows + "</ol>";
  }

  function history() {
    var list = store.attempts().slice().reverse();
    if (!list.length) return '<p class="hist__empty">Історія порожня. Тут з\'являться завершені кейси з твоїми відповідями.</p>';
    return '<ol class="hist">' + list.map(function (a) {
      var c = content.byId(a.caseId);
      var title = c ? c.title : (a.title || "Кейс №" + a.caseId);
      var review = c && content.hasReview(c)
        ? '<a class="btn btn--ghost btn--s" href="#/case/' + a.caseId + '/review">Alternative strategy ' + arrow() + "</a>"
        : '<span class="mono dim">Альтернативна стратегія ще готується</span>';
      return '<li class="hist__item" data-reveal><details><summary>' +
        '<span class="hist__date mono">' + dateLabel(a.dateKey) + " · " + timeLabel(a.completedAt) + "</span>" +
        '<span class="hist__title">№' + esc(a.caseId) + " · " + esc(title) + "</span>" +
        '<span class="hist__dur mono">' + dur(a.durationMs) + "</span>" +
        '<span class="hist__chev" aria-hidden="true"></span></summary>' +
        '<div class="hist__body"><p class="mono rsec__meta">YOUR ANSWER</p><div class="answer">' + esc(a.answer) + "</div>" + review + "</div></details></li>";
    }).join("") + "</ol>";
  }

  function viewProgress() {
    var html = '<div class="page page--progress">' +
      '<div class="phead" data-reveal><h1 class="phead__t" tabindex="-1" data-split>Progress</h1></div>' +
      activeBanner() + overview() +
      '<section class="psec" aria-labelledby="p-cov"><div class="subhead"><h2 class="subhead__t mono" id="p-cov">PRACTICE MAP</h2></div>' + coverageMap() + "</section>" +
      '<section class="psec" aria-labelledby="p-hist"><div class="subhead"><h2 class="subhead__t mono" id="p-hist">COMPLETION HISTORY</h2></div>' +
      (store.attempts().length ? '<p class="psec__lead">Тут зберігаються твої відповіді. Повертайся до них згодом: перечитай свої рішення й звір їх з альтернативною стратегією.</p>' : "") + history() + "</section>" +
      '<section class="psec psec--next" aria-label="Наступний кейс">' + nextChallenge() + "</section>" +
      '<section class="psec psec--data" aria-label="Скидання прогресу">' +
      '<button type="button" class="linkbtn mono" data-reset>Скинути прогрес</button>' +
      '<div class="abandon" data-reset-box hidden><p>Видалити весь прогрес, історію відповідей і чернетки? Це не можна скасувати.</p>' +
      '<div class="abandon__btns"><button type="button" class="btn btn--dark" data-reset-yes>Так, видалити все</button><button type="button" class="btn btn--ghost" data-reset-no>Скасувати</button></div></div>' +
      "</section></div>";

    return {
      mode: "platform", scene: "platform", section: "progress", title: "Progress — STRATEGYM", html: shell("progress", html),
      mount: function (el) {
        mountMiniFlame(el.querySelector("[data-mini-flame]"), store.streak().current > 0);
        var box = el.querySelector("[data-reset-box]");
        el.querySelector("[data-reset]").addEventListener("click", function () { box.hidden = false; box.querySelector("[data-reset-no]").focus(); });
        el.querySelector("[data-reset-no]").addEventListener("click", function () { box.hidden = true; });
        el.querySelector("[data-reset-yes]").addEventListener("click", function () {
          store.reset();
          try { localStorage.removeItem(SKETCH_KEY); } catch (e) { /* ігноруємо */ }
          ui.lastCompletion = null;
          toast("Прогрес скинуто.");
          render({ instant: true });
        });
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* ROUTER                                                               */
  /* ------------------------------------------------------------------ */

  function resolve(hash) {
    var h = (hash || "").replace(/^#/, "");
    if (!h || h === "/") return viewLanding();
    var parts = h.replace(/^\//, "").split("/");
    switch (parts[0]) {
      case "today": return { redirect: "#/progress" };   // стару сторінку «Сьогодні» об'єднано з «Прогресом»
      case "challenges": return viewChallenges();
      case "progress": return viewProgress();
      case "case":
        var id = parts[1];
        if (!id) return { redirect: "#/challenges" };
        if (!parts[2]) return viewBrief(id);
        if (parts[2] === "think") return viewThink(id);
        if (parts[2] === "done") return viewDone(id);
        if (parts[2] === "review") return viewReview(id);
        return { redirect: "#/case/" + id };
      default: return { redirect: "#/challenges" };
    }
  }

  /** Миттєвий показ маршруту (покриття екрана вже забезпечив перехід) */
  function navigate(hash, opts) {
    if (location.hash !== hash) { ui.skipHash = hash; location.hash = hash; }
    render(Object.assign({ instant: true }, opts || {}));
  }
  function go(hash) { transitionTo(hash); }

  function bgFor(hash) {
    var h = (hash || "").replace(/^#\/?/, "");
    if (!h || /\/done$/.test(h)) return "#0A0A0A";
    return "#F0EEE9";
  }

  /** Стандартний перехід: піксельне розчинення від точки дії */
  function transitionTo(hash, point) {
    if (reduced()) { navigate(hash); return; }
    motion.dissolve({ origin: point, color: bgFor(hash), swap: function () { navigate(hash); } });
  }

  /** Квадрат-портал: картка/плитка розкривається в новий екран */
  function portalTo(hash, el) {
    if (reduced() || !el) { navigate(hash); return; }
    var g = field.grid();
    var r = el.getBoundingClientRect();
    var p = motion.portal({ rect: r, grid: true, gridSize: g.S, gridX: g.gx0, gridY: g.gy0, duration: 600 });
    p.covered.then(function () { ui.arrival = "portal"; navigate(hash); p.release(60); });
  }

  /** Перехоплення внутрішніх посилань: кожен тип дії має свою хореографію */
  root.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#/"], a[href="#/"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.hasAttribute("data-anchor")) return;
    var href = a.getAttribute("href");
    e.preventDefault();
    if (motion.isBusy()) return;
    var pt = (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null;
    if (!pt) { var rr = a.getBoundingClientRect(); pt = { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2 }; }
    if (href === location.hash) { render({ keepScroll: false, instant: true }); return; }
    if (a.hasAttribute("data-chess")) {
      field.chessMove({ point: pt, onCovered: function () { ui.arrival = /^#\/case\//.test(href) ? "chess" : null; navigate(href); } });
      return;
    }
    if (a.hasAttribute("data-portal")) {
      var host = a.closest("li, article");
      portalTo(href, (host && host.querySelector("[data-portal-rect]")) || a);
      return;
    }
    if (a.hasAttribute("data-resolve")) {
      var stage = document.querySelector("[data-flame]");
      var sp = pt;
      if (stage) { var sr = stage.getBoundingClientRect(); sp = { x: sr.left + sr.width / 2, y: sr.top + sr.height * 0.6 }; }
      field.resolve({ point: sp, onCovered: function () { navigate(href); } });
      return;
    }
    transitionTo(href, pt);
  });

  /** Індикатор активного пункту навігації переїжджає з попереднього місця */
  function moveIndicator() {
    [["mainnav", ".navlink"], ["tabbar", ".tab"]].forEach(function (pair) {
      var nav = root.querySelector("." + pair[0]); if (!nav) return;
      var ind = nav.querySelector("." + pair[0] + "__ind");
      var cur = nav.querySelector(pair[1] + ".is-current");
      if (!ind) return;
      if (!cur) { ind.style.opacity = "0"; return; }
      var nr = nav.getBoundingClientRect(), cr = cur.getBoundingClientRect();
      var to = { x: cr.left - nr.left, w: cr.width };
      ind.style.transform = "translateX(" + to.x + "px)"; ind.style.width = to.w + "px"; ind.style.opacity = "1";
      var prev = ui.navPrev && ui.navPrev[pair[0]];
      if (prev && !reduced() && ind.animate && (prev.x !== to.x)) {
        ind.animate([{ transform: "translateX(" + prev.x + "px)", width: prev.w + "px" }, { transform: "translateX(" + to.x + "px)", width: to.w + "px" }],
          { duration: 520, easing: "cubic-bezier(.7,0,.2,1)" });
      }
      ui.navPrev = ui.navPrev || {};
      ui.navPrev[pair[0]] = to;
    });
  }

  function runCleanup() {
    var fns = ui.cleanup; ui.cleanup = [];
    fns.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
  }

  var liveTimer = 0;
  function startLiveCountdowns() {
    clearInterval(liveTimer);
    liveTimer = setInterval(function () {
      document.querySelectorAll("[data-countdown]").forEach(function (n) {
        var end = +n.getAttribute("data-countdown");
        var rem = end - Date.now();
        n.textContent = rem > 0 ? clock(rem) : "час вийшов";
      });
    }, 1000);
  }

  function render(opts) {
    opts = opts || {};
    var view = resolve(location.hash);
    if (view.redirect) { location.replace(view.redirect); return; }

    var prevMode = ui.mode;
    var swap = function () {
      runCleanup();
      motion.resetObserver();
      if (!opts.keepScroll) window.scrollTo(0, 0);
      root.innerHTML = view.html;
      document.title = view.title || "STRATEGYM";
      document.body.setAttribute("data-mode", view.mode);
      ui.mode = view.mode;
      ui.route = location.hash;
      if (view.scene === "platform" || view.scene === "focus") field.setScene(view.scene);
      if (view.mount) view.mount(root);
      motion.reveal(root);
      motion.magnetic(root);
      if (!reduced()) {
        root.querySelectorAll("[data-count]").forEach(function (b) {
          var to = +b.getAttribute("data-count");
          if (to > 0) motion.onReveal(b.closest("[data-reveal]") || b, function () { motion.countUp(b, 0, to, 700, 150); });
        });
      }
      moveIndicator();
      if (opts.focusSelector) {
        var f = root.querySelector(opts.focusSelector);
        if (f) f.focus({ preventScroll: true });
      } else if (prevMode && !opts.keepScroll) {
        var h1 = root.querySelector("h1[tabindex]") || root.querySelector("#main");
        if (h1) h1.focus({ preventScroll: true });
      }
    };

    // Повернення «назад/вперед» у браузері між лендингом і платформою — піксельний перехід
    if (!opts.instant && prevMode && prevMode !== view.mode && !reduced()) {
      motion.dissolve({ color: view.mode === "landing" ? "#0A0A0A" : "#F0EEE9", swap: swap });
    } else {
      swap();
    }
  }

  window.addEventListener("hashchange", function () {
    if (ui.skipHash && location.hash === ui.skipHash) { ui.skipHash = null; return; }
    ui.skipHash = null;
    render({});
  });
  window.addEventListener("resize", function () { moveIndicator(); });

  // Повернення на вкладку: могла змінитися дата або дані в іншій вкладці
  var lastDay = dates.dayKey();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;
    var today = dates.dayKey();
    var sec = location.hash.replace(/^#\/?/, "").split("/")[0];
    if (today !== lastDay || sec === "today" || sec === "progress") {
      lastDay = today;
      if (!/\/think$/.test(location.hash)) { store.reload(); render({ keepScroll: true }); }
    }
  });
  SG.onExternalChange = function () {
    if (!/\/think$/.test(location.hash)) render({ keepScroll: true });
  };

  field.init();
  startLiveCountdowns();
  render({ instant: true });

  // Для ручного тестування в консолі
  SG.app = { render: render, ui: ui, navigate: navigate };
})();
