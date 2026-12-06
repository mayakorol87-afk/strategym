/* =====================================================================
   STRATEGY GYM — доступ до контенту кейсів
   Читає SG.CASES / SG.CATEGORIES з data/cases.js і перевіряє їх.
   ===================================================================== */
(function () {
  "use strict";
  var SG = window.SG = window.SG || {};
  var cases = Array.isArray(SG.CASES) ? SG.CASES : [];
  var cats = Array.isArray(SG.CATEGORIES) ? SG.CATEGORIES : [];

  var REQUIRED = ["title", "category", "businessContext", "problem", "tasks"];
  var seen = {};
  var problems = [];

  var slots = cases.filter(function (c) {
    if (!c || typeof c.id !== "string") { problems.push("Кейс без id пропущено"); return false; }
    if (seen[c.id]) { problems.push("Дубльований id «" + c.id + "» пропущено"); return false; }
    seen[c.id] = true;
    return true;
  }).map(function (c) {
    var ready = c.availabilityStatus === "available";
    if (ready) {
      var missing = REQUIRED.filter(function (f) { return !c[f] || (Array.isArray(c[f]) && !c[f].length); });
      if (missing.length) {
        problems.push("Кейс " + c.id + ": бракує полів " + missing.join(", ") + " — показано як недоступний");
        ready = false;
      }
      if (ready && !cats.some(function (k) { return k.id === c.category; })) {
        problems.push("Кейс " + c.id + ": невідома категорія «" + c.category + "»");
      }
    }
    return Object.assign({}, c, { isAvailable: ready });
  });

  if (problems.length && window.console) {
    console.warn("[Strategy Gym] Перевір data/cases.js:\n- " + problems.join("\n- "));
  }

  function byId(id) {
    for (var i = 0; i < slots.length; i++) if (slots[i].id === id) return slots[i];
    return null;
  }

  SG.content = {
    all: function () { return slots.slice(); },
    available: function () { return slots.filter(function (c) { return c.isAvailable; }); },
    slot: byId,
    /** Повертає лише доступний кейс (або null) */
    byId: function (id) { var c = byId(id); return c && c.isAvailable ? c : null; },
    totalPlanned: function () { return slots.length; },
    categories: function () { return cats.slice(); },
    category: function (id) {
      for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i];
      return null;
    },
    categoryOf: function (caseId) { var c = byId(caseId); return c && c.category ? c.category : null; },
    hasReview: function (c) {
      return !!(c && (c.strategyReview || (c.strongApproaches && c.strongApproaches.length) ||
        (c.commonMistakes && c.commonMistakes.length) || c.alternativeStrategy));
    },
    minutes: function (c) { return (c && c.estimatedMinutes) || SG.DEFAULT_MINUTES || 10; },
    difficulty: function (c) { return (SG.DIFFICULTY && c && SG.DIFFICULTY[c.difficulty]) || null; }
  };
})();
