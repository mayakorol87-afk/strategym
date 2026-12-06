/* =====================================================================
   STRATEGYM — сцени й графіки до кейсів
   SG.viz.scene(id)   → мінімальна SVG-сцена (лінії + помаранчевий акцент)
   SG.viz.charts(id)  → HTML-графіки з SG.VISUALS (data/visuals.js)
   Анімації — CSS-класи .an-* у styles.css; вимикаються при reduced motion.
   ===================================================================== */
(function () {
  "use strict";
  var SG = window.SG = window.SG || {};

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pct(v, max) { return Math.max(0, Math.min(100, (v / max) * 100)).toFixed(2) + "%"; }
  function num(n) { return String(n).replace(".", ","); }

  /* ---------------- Сцени ---------------- */
  // Кожна сцена — 320×200, лінії кольору тексту, акценти класом .o (помаранчевий) / .k (чорний)
  var S = {
    // Міраж: «кабінет» показує високу колону, реальний внесок — нижчий; монети падають у коробку
    "01": '<path d="M16 172H304"/>' +
      '<rect x="44" y="44" width="46" height="128" class="d"/>' +
      '<g class="an-wave"><path d="M36 30q6-6 12 0t12 0t12 0t12 0t12 0"/><path d="M36 18q6-6 12 0t12 0t12 0t12 0t12 0"/></g>' +
      '<rect x="108" y="118" width="46" height="54" class="k"/>' +
      '<path d="M108 136h46M108 154h46" class="p-stroke"/>' +
      '<path d="M196 112h86v60h-86z"/><path d="M196 112l14-18h86l-14 18"/><path d="M296 94v60l-14 18"/><path d="M232 112v20h14v-20"/>' +
      '<rect class="o an-drop" x="232" y="30" width="12" height="12" style="--d:0s"/>' +
      '<rect class="o an-drop" x="252" y="30" width="12" height="12" style="--d:1.1s"/>' +
      '<rect class="o an-drop" x="212" y="30" width="12" height="12" style="--d:2.2s"/>',

    // Два годинники: повільний (довіра) і швидкий (8 тижнів пілоту) + ланч-бокс
    "02": '<circle cx="92" cy="92" r="58"/>' +
      '<path d="M92 40v8M92 136v8M40 92h8M136 92h8"/>' +
      '<path class="an-spin" style="--o:92px 92px;--t:30s" d="M92 92V52"/>' +
      '<path class="an-spin" style="--o:92px 92px;--t:240s" d="M92 92h26"/>' +
      '<circle cx="92" cy="92" r="4" class="k"/>' +
      '<circle cx="230" cy="58" r="30"/>' +
      '<path class="an-spin o-stroke" style="--o:230px 58px;--t:3s" d="M230 58V36"/>' +
      '<circle cx="230" cy="58" r="3" class="o"/>' +
      '<rect x="182" y="132" width="104" height="44" rx="6"/><path d="M176 132h116"/>' +
      '<rect x="198" y="146" width="30" height="16" class="o"/>' +
      '<g class="an-wave"><path d="M206 118q4-6 0-12t0-12"/><path d="M230 118q4-6 0-12t0-12"/><path d="M254 118q4-6 0-12t0-12"/></g>',

    // Годинник із ремінцем, що змінює колір
    "03": '<rect x="138" y="12" width="44" height="46"/><path d="M138 28h44M138 44h44"/>' +
      '<circle cx="160" cy="100" r="44"/><circle cx="160" cy="100" r="36" class="d"/>' +
      '<path class="an-spin" style="--o:160px 100px;--t:20s" d="M160 100V72"/>' +
      '<path class="an-spin" style="--o:160px 100px;--t:160s" d="M160 100h20"/>' +
      '<rect x="204" y="93" width="8" height="14"/>' +
      '<rect x="138" y="142" width="44" height="46"/>' +
      '<rect x="139" y="143" width="42" height="14" class="o an-blink" style="--d:0s"/>' +
      '<rect x="139" y="159" width="42" height="14" class="k an-blink" style="--d:1.2s"/>' +
      '<rect x="40" y="120" width="56" height="48"/><path d="M40 136h56M68 120v48"/><path d="M68 120c-8-14-22-12-18-2M68 120c8-14 22-12 18-2"/>' +
      '<rect x="244" y="60" width="14" height="40" class="o an-float" style="--d:0s"/><rect x="266" y="74" width="14" height="40" class="k an-float" style="--d:.8s"/><rect x="288" y="66" width="14" height="40" class="an-float" style="--d:1.6s"/>',

    // Лінія виробництва, сенсор сканує плівку
    "04": '<path d="M16 150H304M16 170H304"/>' +
      '<g>' + [40, 80, 120, 160, 200, 240, 280].map(function (x) { return '<circle cx="' + x + '" cy="160" r="7"/><path class="an-spin" style="--o:' + x + 'px 160px;--t:2s" d="M' + (x - 5) + ' 160h10"/>'; }).join("") + "</g>" +
      '<g class="an-slide"><rect x="-60" y="128" width="70" height="22"/><rect x="40" y="128" width="70" height="22"/><rect x="140" y="128" width="70" height="22"/><rect x="240" y="128" width="70" height="22"/><rect x="62" y="134" width="10" height="10" class="o"/></g>' +
      '<rect x="138" y="22" width="44" height="30"/><path d="M160 52v14"/><circle cx="160" cy="37" r="7"/>' +
      '<path class="o-fill an-sweep" style="--o:160px 66px" d="M160 66L136 128h48z"/>',

    // Ваги: підписка проти готелів
    "05": '<path d="M160 70v104M118 178h84"/>' +
      '<g class="an-tilt" style="--o:160px 70px">' +
      '<path d="M66 70h188"/><path d="M66 70l-24 44h48zM254 70l-24 44h48z"/>' +
      '<path d="M50 114c0 14 32 14 32 0"/>' +
      '<path d="M54 108v-24l8-8h16l8 8v24z" class="k"/><rect x="62" y="90" width="16" height="10" class="o"/>' +
      '<path d="M236 108a18 18 0 0 1 36 0z"/><path d="M230 108h48M254 90v-6"/><circle cx="254" cy="82" r="3" class="o"/>' +
      "</g>" +
      '<circle cx="160" cy="70" r="5" class="k"/>',

    // Календар клініки: вечірні слоти закреслено, телефон дзвонить
    "06": '<rect x="24" y="34" width="170" height="140"/><path d="M24 58h170"/><path d="M58 22v20M160 22v20"/>' +
      [0, 1, 2, 3].map(function (r) { return [0, 1, 2, 3, 4].map(function (c) {
        var x = 32 + c * 32, y = 66 + r * 26;
        return r === 3 ? '<rect x="' + x + '" y="' + y + '" width="26" height="20" class="o-soft"/><path class="o-stroke" d="M' + (x + 4) + " " + (y + 4) + "l18 12M" + (x + 22) + " " + (y + 4) + 'l-18 12"/>'
          : '<rect x="' + x + '" y="' + y + '" width="26" height="20"/>';
      }).join(""); }).join("") +
      '<g class="an-shake" style="--o:258px 104px"><rect x="230" y="56" width="56" height="96" rx="8"/><path d="M246 70h24M246 138h24"/><rect x="242" y="84" width="32" height="40" class="k"/></g>' +
      '<g class="an-blink" style="--d:0s"><path d="M296 74q10 14 0 28M306 66q16 22 0 44"/></g>',

    // Графік змін: двоє менеджерів погоджують ту саму заміну
    "07": '<path d="M24 30v150M24 180h272"/>' +
      '<rect x="40" y="44" width="110" height="20"/><rect x="120" y="76" width="140" height="20"/><rect x="60" y="108" width="120" height="20" class="o"/><rect x="150" y="140" width="110" height="20"/>' +
      '<g class="an-float" style="--d:0s"><path d="M80 170l10-26 8 10 12-2z" class="k"/></g>' +
      '<g class="an-float" style="--d:.9s"><path d="M196 170l-10-26-8 10-12-2z" class="k"/></g>' +
      '<g class="an-blink" style="--d:0s"><path class="o-stroke" d="M190 98l6 6 12-14"/></g>' +
      '<g class="an-blink" style="--d:.6s"><path class="o-stroke" d="M212 98l6 6 12-14"/></g>',

    // Курс: екран із записом, «цікаво» → контакт → оплата
    "08": '<rect x="24" y="26" width="160" height="104"/><path d="M84 168h40M104 130v38"/>' +
      '<path d="M90 58v40l32-20z" class="k"/>' +
      '<rect x="212" y="30" width="84" height="30"/><path d="M224 45h40"/>' +
      '<rect x="212" y="78" width="84" height="30"/><path d="M224 93h28"/>' +
      '<rect x="212" y="126" width="84" height="30" class="d"/><rect x="224" y="137" width="10" height="10" class="o"/>' +
      '<path d="M254 60v18M254 108v18" class="d"/>' +
      '<g class="an-pulse" style="--o:286px 45px"><circle cx="286" cy="45" r="12" class="o-stroke"/></g>' +
      '<path d="M282 50l8 22 4-9 9-3z" class="k"/>',

    // Підлога з модулів: одна плитка піднімається для заміни
    "09": [0, 1, 2, 3, 4].map(function (c) { return [0, 1, 2].map(function (r) {
        var x = 40 + c * 48, y = 70 + r * 36;
        return (c === 2 && r === 1) ? '<rect x="' + x + '" y="' + y + '" width="44" height="32" class="d"/>' : '<rect x="' + x + '" y="' + y + '" width="44" height="32"' + ((c + r) % 2 ? ' class="soft"' : "") + "/>";
      }).join(""); }).join("") +
      '<g class="an-lift"><rect x="136" y="106" width="44" height="32" class="o"/></g>' +
      '<path d="M40 186h240"/><path d="M150 40l8-12 8 12M158 28v26" class="o-stroke an-blink"/>',

    // Заголовки проти угод: газета, лупа, етапи угоди
    "10": '<rect x="22" y="30" width="130" height="150"/><path d="M36 48h102"/><rect x="36" y="58" width="102" height="14" class="k"/>' +
      '<path d="M36 86h46M36 98h46M36 110h46M36 122h46M96 86h42M96 98h42M96 110h42M36 140h102M36 152h80"/>' +
      '<g class="an-float" style="--d:0s"><circle cx="126" cy="118" r="20"/><path d="M140 132l18 18" stroke-width="5"/></g>' +
      '<rect x="190" y="40" width="98" height="28"/><rect x="190" y="88" width="98" height="28"/><rect x="190" y="136" width="98" height="28" class="o"/>' +
      '<path d="M239 68v20M239 116v20"/><path d="M200 54h40M200 102h52M200 150h30" />',

    // Звичка до знижок: цінник із відсотком гойдається, стопки монет тоншають
    "11": '<path d="M200 20v26"/><circle cx="200" cy="20" r="4" class="k"/>' +
      '<g class="an-swing" style="--o:200px 46px">' +
      '<path d="M200 46l-46 30v84h92V76z"/><circle cx="200" cy="74" r="6"/>' +
      '<circle cx="182" cy="108" r="9" class="o-stroke"/><circle cx="218" cy="140" r="9" class="o-stroke"/><path class="o-stroke" d="M222 100l-44 48"/></g>' +
      '<path d="M16 178h120"/>' +
      '<rect x="26" y="98" width="30" height="80" class="k"/><path d="M26 118h30M26 138h30M26 158h30" class="p-stroke"/>' +
      '<rect x="72" y="138" width="30" height="40"/><path d="M72 158h30"/>' +
      '<rect x="72" y="126" width="30" height="12" class="d an-blink" style="--d:0s"/>',

    // Лампа в коробці з двома логотипами й гайковий ключ
    "12": '<path d="M40 70h96v104H40z"/><path d="M40 70l18-20h96l-18 20M154 50v104l-18 20"/>' +
      '<rect x="54" y="88" width="20" height="20" class="k"/><rect x="80" y="88" width="20" height="20" class="o"/><path d="M54 132h68M54 146h50"/>' +
      '<g class="an-pulse" style="--o:212px 118px"><circle cx="212" cy="118" r="40" class="glow"/></g>' +
      '<path d="M196 72a16 16 0 0 1 32 0"/><rect x="194" y="72" width="36" height="10" class="k"/>' +
      '<rect x="198" y="82" width="28" height="64"/><rect x="204" y="96" width="16" height="36" class="o"/>' +
      '<rect x="192" y="146" width="40" height="14" class="k"/><path d="M180 174h64"/>' +
      '<g class="an-swing" style="--o:282px 76px"><path d="M282 92v70" stroke-width="6"/><path d="M270 80a14 14 0 1 0 24 0l-5 8h-14z"/></g>',
    // Технік на об'єкті: телефон зі звітом і слабкий сигнал
    "13": '<rect x="96" y="20" width="96" height="168" rx="12"/><path d="M130 30h28"/>' +
      '<rect x="110" y="46" width="68" height="44" class="k"/><path d="M118 80l14-16 10 10 8-8 12 14" class="p-stroke"/>' +
      '<path d="M110 102h68M110 116h52M110 130h60"/>' +
      '<rect x="110" y="146" width="68" height="24" class="o"/>' +
      '<rect x="222" y="150" width="10" height="16" class="k"/><rect x="238" y="138" width="10" height="28" class="k"/><rect x="254" y="124" width="10" height="42" class="d an-blink" style="--d:0s"/><rect x="270" y="110" width="10" height="56" class="d an-blink" style="--d:.5s"/>' +
      '<path d="M50 132c-16-18-24-30-24-44a24 24 0 0 1 48 0c0 14-8 26-24 44z"/><circle cx="50" cy="88" r="8" class="o"/><path d="M24 172h52"/>',
    // Три напрями й одна команда: розвилка
    "14": '<circle cx="160" cy="176" r="8" class="k"/>' +
      '<path class="an-dash o-stroke" d="M160 168C160 120 60 110 60 58"/>' +
      '<path class="d" d="M160 168V58"/>' +
      '<path class="d" d="M160 168C160 120 260 110 260 58"/>' +
      '<g class="an-spin" style="--o:60px 34px;--t:6s"><path d="M76 34a16 16 0 0 1-27 11.6M44 34a16 16 0 0 1 27-11.6"/><path d="M71 14v9h-9M49 54v-9h9"/></g>' +
      '<rect x="140" y="16" width="40" height="34"/><path d="M148 24h8M164 24h8M148 34h8M164 34h8"/>' +
      '<path d="M246 22h28v26h-28z"/><path d="M262 14l-8 8 8 8" class="o-stroke"/>',
    // Агенція: репліки замінює автоматизація
    "15": '<path d="M24 40h110v60H70l-18 18v-18H24z"/><path d="M38 58h80M38 74h56"/>' +
      '<g class="an-spin" style="--o:222px 112px;--t:10s"><circle cx="222" cy="112" r="34"/>' +
      [0, 45, 90, 135, 180, 225, 270, 315].map(function (a) { var r = a * Math.PI / 180; return '<path d="M' + (222 + Math.cos(r) * 34).toFixed(1) + " " + (112 + Math.sin(r) * 34).toFixed(1) + "L" + (222 + Math.cos(r) * 46).toFixed(1) + " " + (112 + Math.sin(r) * 46).toFixed(1) + '" stroke-width="8"/>'; }).join("") +
      '<circle cx="222" cy="112" r="12" class="o"/></g>' +
      '<g class="an-slide2"><rect x="70" y="130" width="40" height="50"/><path d="M78 144h24M78 154h24M78 164h16"/></g>' +
      '<rect x="24" y="146" width="22" height="22" class="o"/>'
  };

  function scene(id) {
    var body = S[id];
    if (!body) return "";
    return '<svg class="scene__svg" viewBox="0 0 320 200" focusable="false" aria-hidden="true">' + body + "</svg>";
  }

  /* ---------------- Графіки ---------------- */
  function head(c) { return '<figcaption class="chart__t">' + esc(c.title) + "</figcaption>"; }
  function note(c) { return c.note ? '<p class="chart__note">' + esc(c.note) + "</p>" : ""; }
  function tone(t) { return t ? " is-" + t : ""; }

  function pairs(c) {
    var rows = c.rows.map(function (r, i) {
      var max = Math.max(r.a, r.b) || 1;
      var ch = r.a ? (r.b - r.a) / r.a * 100 : 0;
      var chs = (ch > 0 ? "+" : ch < 0 ? "−" : "") + num(Math.abs(ch) >= 10 ? Math.round(Math.abs(ch)) : Math.round(Math.abs(ch) * 10) / 10) + "%";
      if (r.d) chs = r.d;   // власний підпис зміни, напр. «+3 п.п.» для часток
      return '<div class="pr" style="--i:' + i + '"><div class="pr__h"><span class="pr__l">' + esc(r.label) + '</span><span class="pr__d' + tone(r.tone) + '">' + chs + "</span></div>" +
        '<div class="pr__row"><span class="pr__k">' + esc(c.a) + '</span><span class="pr__track"><span class="pr__bar pr__bar--a" style="--w:' + pct(r.a, max) + '"></span></span><span class="pr__v">' + esc(r.av) + "</span></div>" +
        '<div class="pr__row"><span class="pr__k">' + esc(c.b) + '</span><span class="pr__track"><span class="pr__bar pr__bar--b' + tone(r.tone) + '" style="--w:' + pct(r.b, max) + '"></span></span><span class="pr__v"><b>' + esc(r.bv) + "</b></span></div></div>";
    }).join("");
    return rows;
  }

  function bars(c) {
    var max = c.max || Math.max.apply(null, c.items.map(function (x) { return x.value; }).concat(c.ref ? [c.ref.value] : []));
    var ref = c.ref ? ' style="--ref:' + pct(c.ref.value, max) + '"' : "";
    return '<div class="bars' + (c.ref ? " has-ref" : "") + '"' + ref + ">" +
      c.items.map(function (x, i) {
        return '<div class="br" style="--i:' + i + '"><div class="br__h"><span class="br__l">' + esc(x.label) + '</span><span class="br__v' + tone(x.tone) + '">' + esc(x.v) + "</span></div>" +
          '<span class="br__track"><span class="br__bar' + tone(x.tone) + '" style="--w:' + pct(x.value, max) + '"></span></span></div>';
      }).join("") +
      (c.ref ? '<div class="br__ref"><span class="br__refl">' + esc(c.ref.label) + "</span></div>" : "") +
      "</div>";
  }

  function funnel(c) {
    var max = Math.max.apply(null, c.steps.map(function (s) { return s.value; }).concat(c.target ? [c.target.value] : []));
    var out = c.steps.map(function (s, i) {
      var prev = i ? c.steps[i - 1].value : 0;
      var conv = i && prev ? Math.round(s.value / prev * 100) + "% від попереднього" : "";
      return '<div class="fn" style="--i:' + i + '"><div class="fn__h"><span class="fn__l">' + esc(s.label) + "</span>" + (conv ? '<span class="fn__c">' + conv + "</span>" : "") + "</div>" +
        '<div class="fn__row"><span class="fn__track"><span class="fn__bar' + (s.value === 0 ? " is-zero" : "") + '" style="--w:' + pct(s.value, max) + '"></span></span><b class="fn__v' + (s.value === 0 ? " is-bad" : "") + '">' + num(s.value) + "</b></div></div>";
    }).join("");
    if (c.target) {
      out += '<div class="fn fn--target" style="--i:' + c.steps.length + '"><div class="fn__h"><span class="fn__l">' + esc(c.target.label) + "</span></div>" +
        '<div class="fn__row"><span class="fn__track"><span class="fn__bar fn__bar--target" style="--w:' + pct(c.target.value, max) + '"></span></span><b class="fn__v">' + num(c.target.value) + "</b></div></div>";
    }
    return '<div class="funnel">' + out + "</div>";
  }

  function stack(c) {
    var total = c.segments.reduce(function (a, s) { return a + s.value; }, 0) || 1;
    return '<div class="stk">' +
      '<div class="stk__bar">' + c.segments.map(function (s, i) {
        return '<span class="stk__seg' + tone(s.tone) + ' s' + i + '" style="--w:' + pct(s.value, total) + ";--i:" + i + '"></span>';
      }).join("") +
      (c.cut ? '<span class="stk__cut" style="--x:' + pct(c.cut.value, total) + '"></span>' : "") + "</div>" +
      (c.cut ? '<p class="stk__cutl" style="--x:' + pct(c.cut.value, total) + '">' + esc(c.cut.label) + "</p>" : "") +
      '<ul class="stk__leg">' + c.segments.map(function (s, i) {
        return '<li><span class="stk__sw' + tone(s.tone) + ' s' + i + '"></span><span class="stk__l">' + esc(s.label) + '</span><b class="stk__v">' + esc(s.v) + "</b></li>";
      }).join("") + "</ul></div>";
  }

  function timeline(c) {
    var span = c.to - c.from;
    var ticks = '<div class="tl__axis">' + (c.ticks || []).map(function (t) {
      return '<span class="tl__tick" style="--x:' + pct(t - c.from, span) + '">' + num(t) + "</span>";
    }).join("") + "</div>";
    if (c.rows) {
      return '<div class="tl tl--rows">' + c.rows.map(function (r, i) {
        return '<div class="tlr" style="--i:' + i + '"><div class="tlr__h"><span class="tlr__l">' + esc(r.label) + '</span><b class="tlr__v' + tone(r.tone) + '">' + esc(r.v) + "</b></div>" +
          '<span class="tlr__track"><span class="tlr__bar' + tone(r.tone) + (r.unknown ? " is-unknown" : "") + '" style="--w:' + pct(r.to - c.from, span) + '"></span></span></div>';
      }).join("") + ticks + '<p class="tl__unit">' + esc(c.unitLabel) + (c.end ? " · " + esc(c.end) : "") + "</p></div>";
    }
    var marks = (c.marks || []);
    return '<div class="tl">' +
      '<div class="tl__line">' +
      (c.ranges || []).map(function (r) { return '<span class="tl__range" style="--x:' + pct(r.from - c.from, span) + ";--w:" + pct(r.to - r.from, span) + '"></span>'; }).join("") +
      marks.map(function (m, i) { return '<span class="tl__mark' + tone(m.tone) + '" style="--x:' + pct(m.at - c.from, span) + '">' + (i + 1) + "</span>"; }).join("") +
      "</div>" + ticks + '<p class="tl__unit">' + esc(c.unitLabel) + "</p>" +
      '<ol class="tl__leg">' + marks.map(function (m, i) {
        return '<li><span class="tl__n' + tone(m.tone) + '">' + (i + 1) + "</span>" + esc(m.label) + "</li>";
      }).join("") +
      (c.ranges || []).map(function (r) { return '<li><span class="tl__n tl__n--range"></span>' + esc(r.label) + "</li>"; }).join("") +
      "</ol></div>";
  }

  function kpis(c) {
    return '<ul class="kpis">' + c.items.map(function (k, i) {
      return '<li style="--i:' + i + '"><b class="kpi__v' + tone(k.tone) + '">' + esc(k.v) + '</b><span class="kpi__l">' + esc(k.label) + "</span></li>";
    }).join("") + "</ul>";
  }

  var R = { pairs: pairs, bars: bars, funnel: funnel, stack: stack, timeline: timeline, kpis: kpis };

  function chart(c) {
    var fn = R[c.type];
    if (!fn) return "";
    return '<figure class="chart chart--' + c.type + '" data-reveal>' + head(c) + fn(c) + note(c) + "</figure>";
  }

  function charts(id) {
    var v = SG.VISUALS && SG.VISUALS[id];
    if (!v || !v.charts || !v.charts.length) return "";
    return '<div class="charts charts--' + v.charts.length + '">' + v.charts.map(chart).join("") + "</div>";
  }

  SG.viz = { scene: scene, charts: charts, chart: chart };
})();
