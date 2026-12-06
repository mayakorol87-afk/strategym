/* =====================================================================
   STRATEGY GYM — локальне сховище, дати, стрік
   Усі дані живуть у localStorage цього браузера під одним ключем.
   Нічого не надсилається назовні.
   ===================================================================== */
(function () {
  "use strict";
  window.SG = window.SG || {};

  var KEY = "strategyGym.v1";
  var VERSION = 1;

  /* ---------------- Дати (локальний календар користувача) ---------------- */

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /** Ключ календарного дня у локальному часі: "2026-12-03" */
  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function parseKey(key) {
    var p = String(key).split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  /** Порядковий номер календарного дня. Рахується через UTC-полуночі,
      тому перехід на літній/зимовий час (23/25-годинні дні) не впливає. */
  function dayIndex(key) {
    var p = parseKey(key);
    return Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000);
  }

  function keyFromIndex(idx) {
    var d = new Date(idx * 86400000);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function isValidKey(k) { return typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k); }

  /** Сім днів поточного тижня (ПН–НД) як ключі */
  function currentWeekKeys(now) {
    var d = now || new Date();
    var offset = (d.getDay() + 6) % 7; // 0 = понеділок
    var keys = [];
    for (var i = 0; i < 7; i++) {
      keys.push(dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset + i)));
    }
    return keys;
  }

  /**
   * Стрік з набору активних днів.
   * current: кількість поспіль днів, що закінчуються сьогодні АБО вчора
   *          (незавершений сьогоднішній день не обнуляє стрік).
   * longest: найдовша серія за всю історію.
   */
  function computeStreak(activeKeys, todayKey) {
    var set = {};
    var idxs = [];
    activeKeys.forEach(function (k) {
      if (!isValidKey(k)) return;
      var i = dayIndex(k);
      if (!set[i]) { set[i] = true; idxs.push(i); }
    });
    idxs.sort(function (a, b) { return a - b; });

    var longest = 0, run = 0, prev = null;
    idxs.forEach(function (i) {
      run = (prev !== null && i === prev + 1) ? run + 1 : 1;
      if (run > longest) longest = run;
      prev = i;
    });

    var t = dayIndex(todayKey || dayKey());
    var start = set[t] ? t : (set[t - 1] ? t - 1 : null);
    var current = 0;
    if (start !== null) {
      var j = start;
      while (set[j]) { current++; j--; }
    }
    return {
      current: current,
      longest: Math.max(longest, current),
      lastActiveDay: idxs.length ? keyFromIndex(idxs[idxs.length - 1]) : null,
      activeToday: !!set[t]
    };
  }

  /* ---------------- Сховище ---------------- */

  function emptyState() {
    return {
      version: VERSION,
      attempts: [],          // історія завершених спроб
      drafts: {},            // { caseId: { text, updatedAt } }
      activeSession: null,   // { caseId, startedAt, durationMs }
      activity: {},          // { "YYYY-MM-DD": кількість завершених кейсів }
      completedIds: [],      // унікальні id завершених кейсів (похідне)
      categoryCoverage: {},  // { categoryId: { cases: [ids], attempts: n } } (похідне)
      streak: { current: 0, longest: 0, lastActiveDay: null }
    };
  }

  var lsAvailable = (function () {
    try {
      var k = "__sg_probe__";
      window.localStorage.setItem(k, "1");
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  })();

  var notices = [];   // повідомлення для UI про проблеми зі сховищем
  if (!lsAvailable) notices.push("unavailable");

  function isObj(v) { return v && typeof v === "object" && !Array.isArray(v); }
  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }

  /** Перевірка та «лікування» збережених даних поле за полем */
  function sanitize(raw) {
    var s = emptyState();
    if (!isObj(raw)) return s;

    if (Array.isArray(raw.attempts)) {
      s.attempts = raw.attempts.filter(function (a) {
        return isObj(a) && typeof a.caseId === "string" && typeof a.answer === "string" &&
          num(a.completedAt) !== null && isValidKey(a.dateKey);
      }).map(function (a) {
        return {
          id: typeof a.id === "string" ? a.id : ("a" + a.completedAt),
          caseId: a.caseId,
          category: typeof a.category === "string" ? a.category : null,
          title: typeof a.title === "string" ? a.title : null,
          answer: a.answer,
          startedAt: num(a.startedAt) || a.completedAt,
          completedAt: a.completedAt,
          durationMs: Math.max(0, num(a.durationMs) || 0),
          dateKey: a.dateKey,
          expired: !!a.expired
        };
      });
    }

    if (isObj(raw.drafts)) {
      Object.keys(raw.drafts).forEach(function (id) {
        var d = raw.drafts[id];
        if (isObj(d) && typeof d.text === "string") {
          s.drafts[id] = { text: d.text, updatedAt: num(d.updatedAt) || 0 };
        }
      });
    }

    var as = raw.activeSession;
    if (isObj(as) && typeof as.caseId === "string" && num(as.startedAt) && num(as.durationMs)) {
      // Захист від некоректного часу старту в майбутньому
      if (as.startedAt <= Date.now() + 60000) {
        s.activeSession = { caseId: as.caseId, startedAt: as.startedAt, durationMs: as.durationMs };
      }
    }

    // Активність відновлюємо з історії спроб — це джерело правди
    s.activity = {};
    s.attempts.forEach(function (a) { s.activity[a.dateKey] = (s.activity[a.dateKey] || 0) + 1; });

    var prevLongest = isObj(raw.streak) ? (num(raw.streak.longest) || 0) : 0;
    derive(s, prevLongest);
    return s;
  }

  /** Перераховує похідні поля (виконані id, покриття категорій, стрік) */
  function derive(s, prevLongest) {
    var ids = [];
    var cov = {};
    s.attempts.forEach(function (a) {
      if (ids.indexOf(a.caseId) === -1) ids.push(a.caseId);
      var c = SG.content ? SG.content.categoryOf(a.caseId) : null;
      var cat = c || a.category;
      if (!cat) return;
      if (!cov[cat]) cov[cat] = { cases: [], attempts: 0 };
      cov[cat].attempts++;
      if (cov[cat].cases.indexOf(a.caseId) === -1) cov[cat].cases.push(a.caseId);
    });
    s.completedIds = ids;
    s.categoryCoverage = cov;
    var st = computeStreak(Object.keys(s.activity), dayKey());
    s.streak = {
      current: st.current,
      longest: Math.max(st.longest, prevLongest || 0, (s.streak && s.streak.longest) || 0),
      lastActiveDay: st.lastActiveDay
    };
    // Якщо історії немає (після скидання) — найдовший стрік теж 0
    if (!s.attempts.length) s.streak.longest = 0;
    return s;
  }

  var memoryState = null;

  function read() {
    if (!lsAvailable) return memoryState || (memoryState = emptyState());
    var raw;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { return memoryState || (memoryState = emptyState()); }
    if (!raw) return emptyState();
    try {
      return sanitize(JSON.parse(raw));
    } catch (e) {
      // Пошкоджені дані: зберігаємо копію для ручного відновлення і стартуємо з нуля
      try { window.localStorage.setItem(KEY + ".corrupt." + Date.now(), raw); } catch (e2) { /* ignore */ }
      if (notices.indexOf("corrupt") === -1) notices.push("corrupt");
      return emptyState();
    }
  }

  var state = read();

  function write() {
    derive(state);
    if (!lsAvailable) { memoryState = state; return true; }
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      if (notices.indexOf("quota") === -1) notices.push("quota");
      return false;
    }
  }

  /* Синхронізація між вкладками */
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) {
      state = read();
      if (typeof SG.onExternalChange === "function") SG.onExternalChange();
    }
  });

  /* ---------------- Публічне API ---------------- */

  SG.dates = {
    dayKey: dayKey,
    dayIndex: dayIndex,
    keyFromIndex: keyFromIndex,
    currentWeekKeys: currentWeekKeys,
    computeStreak: computeStreak,
    parseKey: parseKey
  };

  SG.store = {
    available: function () { return lsAvailable; },
    notices: function () { return notices.slice(); },
    get: function () { return state; },

    /** Стрік завжди рахується відносно сьогоднішньої дати */
    streak: function () {
      var st = computeStreak(Object.keys(state.activity), dayKey());
      st.longest = Math.max(st.longest, state.streak.longest || 0);
      return st;
    },

    /* --- активна сесія / таймер --- */
    activeSession: function () { return state.activeSession; },

    startSession: function (caseId, minutes) {
      state.activeSession = {
        caseId: caseId,
        startedAt: Date.now(),
        durationMs: Math.round((minutes || SG.DEFAULT_MINUTES || 10) * 60000)
      };
      write();
      return state.activeSession;
    },

    abandonSession: function () {
      if (state.activeSession) delete state.drafts[state.activeSession.caseId];
      state.activeSession = null;
      write();
    },

    remainingMs: function (session) {
      var s = session || state.activeSession;
      if (!s) return 0;
      return Math.max(0, s.startedAt + s.durationMs - Date.now());
    },

    /* --- чернетки --- */
    draft: function (caseId) { return state.drafts[caseId] ? state.drafts[caseId].text : ""; },
    draftMeta: function (caseId) { return state.drafts[caseId] || null; },
    saveDraft: function (caseId, text) {
      state.drafts[caseId] = { text: String(text), updatedAt: Date.now() };
      return write();
    },

    /* --- завершення кейсу --- */
    complete: function (caseId, answer) {
      var session = state.activeSession && state.activeSession.caseId === caseId ? state.activeSession : null;
      var now = Date.now();
      var today = dayKey();
      var before = computeStreak(Object.keys(state.activity), today);
      var startedAt = session ? session.startedAt : now;
      var duration = session ? Math.min(now - startedAt, session.durationMs) : 0;
      var c = SG.content ? SG.content.byId(caseId) : null;

      var attempt = {
        id: "a" + now.toString(36) + Math.random().toString(36).slice(2, 6),
        caseId: caseId,
        category: c ? c.category : null,
        title: c ? c.title : null,
        answer: String(answer),
        startedAt: startedAt,
        completedAt: now,
        durationMs: Math.max(0, duration),
        dateKey: today,
        expired: session ? (now - startedAt) >= session.durationMs : false
      };
      state.attempts.push(attempt);
      state.activity[today] = (state.activity[today] || 0) + 1;
      delete state.drafts[caseId];
      state.activeSession = null;
      var saved = write();
      var after = computeStreak(Object.keys(state.activity), today);
      return {
        attempt: attempt,
        saved: saved,
        newDay: !before.activeToday,
        streakBefore: before.current,
        streakAfter: after.current
      };
    },

    attempts: function () { return state.attempts.slice(); },
    attemptsFor: function (caseId) {
      return state.attempts.filter(function (a) { return a.caseId === caseId; });
    },
    isCompleted: function (caseId) { return state.completedIds.indexOf(caseId) !== -1; },
    totalTrainingMs: function () {
      return state.attempts.reduce(function (s, a) { return s + (a.durationMs || 0); }, 0);
    },

    reset: function () {
      state = emptyState();
      if (lsAvailable) {
        try { window.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      } else {
        memoryState = state;
      }
    },

    /** Перечитати сховище (наприклад, після повернення на вкладку) */
    reload: function () { state = read(); derive(state); }
  };
})();
