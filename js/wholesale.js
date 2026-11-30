/* ביוטי – אתר הסיטונאות.
   הלקוח העסקי בוחר מוצרים וכמויות, ממלא פרטי עסק ושולח הזמנה (בלי תשלום).
   בסיום: טופס הזמנה ב-PDF להורדה, ושליחה לחנות בוואטסאפ או במייל (מתוכנת המייל של הלקוח – בלי שירות חיצוני).
   שליחת מייל אוטומטית תתווסף כשהאתר יעבור לשרת שמריץ קוד (PHP וכד'). */
(function () {
  var S = BeautyStore, U = BeautyUtil, esc = U.esc;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var KEY_ORDER = "beauty_wholesale_order_v1", KEY_BIZ = "beauty_wholesale_biz_v1";
  var PDF_LIB = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
  var PAGE = 30;

  function read(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var settings = S.getSettings();
  var all = [], state = { cat: "", sub: "", brand: "", q: "", priced: false, limit: PAGE };
  var order = read(KEY_ORDER, []);          // [{id, size, color, qty}]
  var biz = read(KEY_BIZ, {});              // פרטי העסק נשמרים להזמנה הבאה
  var step = "lines";                       // lines | form

  function load() { all = S.getProducts().filter(function (p) { return !p.wholesaleHide; }); }
  function byId(id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  function src(path) { return !path ? "" : /^(https?:|data:|\/)/.test(path) ? path : "../" + path; }
  function img(p) {
    return p.image ? '<img src="' + esc(src(p.image)) + '" alt="' + esc(p.brand + " " + p.name) + '" loading="lazy">'
      : '<div class="ph"><div><b>' + esc(p.brand) + "</b></div></div>";
  }
  function minOf(p) { return Math.max(1, Math.round(Number(p.wholesaleMin) || 1)); }
  function hasVariants(p) { return (p.sizes && p.sizes.length > 1) || (p.colors && p.colors.length > 0); }
  function waLink(text) { return "https://wa.me/" + U.waNumber(settings.whatsapp) + (text ? "?text=" + encodeURIComponent(text) : ""); }
  var toastT;
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2400); }

  /* ---------- filters ---------- */
  function inCat(p) { return !state.cat || p.category === state.cat; }
  function visible() {
    var q = state.q.trim().toLowerCase();
    return all.filter(function (p) {
      if (!inCat(p)) return false;
      if (state.sub && p.type !== state.sub) return false;
      if (state.brand && p.brand !== state.brand) return false;
      if (state.priced && U.wholesaleFrom(p) === null) return false;
      if (q && (p.name + " " + p.brand + " " + (p.type || "")).toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) {
      return (U.wholesaleFrom(b) !== null) - (U.wholesaleFrom(a) !== null) || (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0) ||
        a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name);
    });
  }
  function renderSelects() {
    var sub = $("#fSub"), cats = state.cat ? [state.cat] : Object.keys(S.CATEGORIES);
    var html = '<option value="">כל הסוגים</option>';
    cats.forEach(function (c) {
      S.groupsOf(c).forEach(function (g) {
        var opts = g.subs.filter(function (t) { return all.some(function (p) { return p.category === c && p.type === t; }); });
        if (opts.length) html += '<optgroup label="' + esc((state.cat ? "" : S.CATEGORIES[c] + " · ") + g.group) + '">' +
          opts.map(function (t) { return '<option' + (t === state.sub ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("") + "</optgroup>";
      });
    });
    sub.innerHTML = html;
    var brands = {};
    all.forEach(function (p) { if (inCat(p) && (!state.sub || p.type === state.sub)) brands[p.brand] = 1; });
    if (state.brand && !brands[state.brand]) state.brand = "";
    $("#fBrand").innerHTML = '<option value="">כל המותגים</option>' + Object.keys(brands).sort().map(function (b) {
      return '<option' + (b === state.brand ? " selected" : "") + ">" + esc(b) + "</option>";
    }).join("");
  }
  function inOrder(id) { return order.filter(function (l) { return l.id === id; }).reduce(function (a, l) { return a + l.qty; }, 0); }
  function renderList() {
    var list = visible(), shown = list.slice(0, state.limit);
    $("#count").textContent = list.length + " מוצרים";
    $("#list").innerHTML = shown.map(function (p) {
      var w = U.wholesaleFrom(p), min = minOf(p), n = inOrder(p.id);
      var multi = (p.sizes || []).filter(function (s) { return s.wprice != null && s.wprice !== ""; }).length > 1;
      var meta = [p.type, p.sizes && p.sizes.length ? p.sizes.map(function (s) { return s.label; }).join(" / ") : "", p.colors && p.colors.length ? p.colors.length + " גוונים" : ""].filter(Boolean).join(" · ");
      return '<article class="ws-item' + (n ? " picked" : "") + (p.inStock ? "" : " out") + '">' +
        '<div class="ws-img">' + img(p) + (n ? '<span class="ws-in">' + n + " בהזמנה</span>" : "") + "</div>" +
        '<div class="ws-info"><div class="ws-brandname">' + esc(p.brand) + '</div><h3>' + esc(p.name) + "</h3>" +
        '<div class="ws-meta">' + esc(meta) + "</div></div>" +
        '<div class="ws-price">' + (w === null ? '<span class="tbd">מחיר לפי הצעה</span>' :
          "<b>" + (multi ? "<small>החל מ-</small>" : "") + U.money(w) + "</b><small>מחיר סיטונאי ליח׳</small>") +
        (min > 1 ? '<span class="ws-min">מינימום ' + min + " יח׳</span>" : "") + "</div>" +
        '<div class="ws-act">' + (!p.inStock ? '<span class="ws-oos">אזל מהמלאי</span>' : hasVariants(p) ?
          '<button class="btn btn-primary sm" data-var="' + esc(p.id) + '">בחירת ' + (p.colors && p.colors.length ? "גוונים" : "גדלים") + " וכמויות</button>" :
          '<div class="qty ws-qty" data-id="' + esc(p.id) + '"><button type="button" data-step="1" aria-label="הוספה">+</button>' +
          '<input type="number" inputmode="numeric" min="' + min + '" step="1" value="' + min + '" aria-label="כמות"><button type="button" data-step="-1" aria-label="הפחתה">−</button></div>' +
          '<button class="btn btn-primary sm" data-add="' + esc(p.id) + '">הוספה</button>') + "</div></article>";
    }).join("");
    $("#more").hidden = list.length <= shown.length;
    $("#more").textContent = "הצגת עוד מוצרים (" + (list.length - shown.length) + ")";
    $("#empty").hidden = list.length > 0;
  }
  function render() { renderSelects(); renderList(); }

  /* ---------- order ---------- */
  function key(l) { return l.id + "|" + (l.size || "") + "|" + (l.color || ""); }
  function lines() { return order.map(function (l) { return { l: l, p: byId(l.id) }; }).filter(function (x) { return x.p; }); }
  function unit(x) { return U.wholesaleOf(x.p, x.l.size); }
  function totals() {
    var sum = 0, missing = 0, units = 0;
    lines().forEach(function (x) { var u = unit(x); units += x.l.qty; if (u === null) missing++; else sum += u * x.l.qty; });
    return { sum: sum, missing: missing, units: units, count: lines().length };
  }
  function save() { write(KEY_ORDER, order); renderBadge(); }
  function renderBadge() {
    var t = totals();
    $("#orderCount").textContent = t.units; $("#orderCount").hidden = !t.units;
    $("#orderSum").textContent = t.sum ? U.money(t.sum) : "";
  }
  function add(id, size, color, qty) {
    var p = byId(id); if (!p || qty < 1) return;
    var line = { id: id, size: size || "", color: color || "", qty: qty };
    var ex = order.filter(function (l) { return key(l) === key(line); })[0];
    if (ex) ex.qty += qty; else order.push(line);
    save(); renderList();
  }

  /* variants dialog – a quantity per size / shade */
  var varId = null;
  function variants(p) {
    var sizes = p.sizes && p.sizes.length ? p.sizes.map(function (s) { return s.label; }) : [""];
    var colors = p.colors && p.colors.length ? p.colors : [null];
    var out = [];
    sizes.forEach(function (s) { colors.forEach(function (c) { out.push({ size: s, color: c ? c.name : "", hex: c ? c.hex : "" }); }); });
    return out;
  }
  function openVariants(id) {
    var p = byId(id); if (!p) return; varId = id;
    var min = minOf(p);
    $("#varBody").innerHTML = '<div class="ws-var-head"><div class="ws-var-img">' + img(p) + '</div><div><div class="ws-brandname">' + esc(p.brand) + "</div><h2 id=\"varTitle\">" + esc(p.name) + "</h2>" +
      (min > 1 ? '<p class="ws-min">מינימום ' + min + " יח׳ לכל גוון / גודל שמוזמן</p>" : '<p class="muted">רושמים כמות ליד כל מה שרוצים להזמין</p>') + "</div></div>" +
      '<div class="ws-var-rows">' + variants(p).map(function (v, i) {
        var u = U.wholesaleOf(p, v.size);
        return '<label class="ws-var-row">' + (v.hex ? '<span class="sw" style="background:' + esc(v.hex) + '"></span>' : "") +
          '<span class="nm">' + esc([v.size, v.color].filter(Boolean).join(" · ") || "יחידה") + "</span>" +
          '<span class="pr">' + (u === null ? "לפי הצעה" : U.money(u)) + "</span>" +
          '<input type="number" inputmode="numeric" min="0" step="1" placeholder="0" data-v="' + i + '" aria-label="כמות"></label>';
      }).join("") + "</div>" +
      '<div class="ws-var-foot"><span id="varSum" class="muted"></span><button class="btn btn-primary" type="button" id="varAdd">הוספה להזמנה</button></div>';
    $("#varModal").showModal();
    var first = $("#varBody input"); if (first) first.focus();
  }
  $("#varModal").addEventListener("input", function () {
    var n = $$("#varBody input[data-v]").reduce(function (a, i) { return a + (Math.max(0, parseInt(i.value, 10) || 0)); }, 0);
    $("#varSum").textContent = n ? "סה״כ " + n + " יח׳" : "";
  });
  $("#varModal").addEventListener("click", function (e) {
    if (e.target === this || e.target.closest("[data-close-var]")) { this.close(); return; }
    if (!e.target.closest("#varAdd")) return;
    var p = byId(varId), vs = variants(p), min = minOf(p), added = 0, low = [], picks = [];
    $$("#varBody input[data-v]").forEach(function (inp) {
      var q = Math.max(0, parseInt(inp.value, 10) || 0); inp.classList.remove("low"); if (!q) return;
      var v = vs[inp.dataset.v];
      if (q < min) { low.push([v.size, v.color].filter(Boolean).join(" · ") || "יחידה"); inp.classList.add("low"); return; }
      picks.push([v, q]);
    });
    if (low.length) { toast("מינימום " + min + " יח׳ – לתקן: " + low.join(", ")); return; }
    if (!picks.length) { toast("לא נבחרה כמות"); return; }
    picks.forEach(function (x) { add(p.id, x[0].size, x[0].color, x[1]); added += x[1]; });
    this.close(); toast("✓ נוספו " + added + " יח׳ להזמנה");
  });

  /* drawer */
  function renderDrawer() {
    var ls = lines(), t = totals();
    if (!ls.length) {
      step = "lines";
      $("#lines").innerHTML = '<div class="cart-empty"><b>ההזמנה ריקה</b>בוחרים מוצרים וכמויות מהקטלוג</div>';
      $("#checkout").innerHTML = '<button class="btn btn-primary" style="width:100%" data-close-order>לקטלוג</button>';
      return;
    }
    $("#lines").innerHTML = '<table class="ws-table"><thead><tr><th>מוצר</th><th>כמות</th><th>סה״כ</th><th></th></tr></thead><tbody>' + ls.map(function (x, i) {
      var u = unit(x), opt = [x.l.size, x.l.color].filter(Boolean).join(" · ");
      return "<tr><td><b>" + esc(x.p.name) + '</b><div class="muted">' + esc(x.p.brand) + (opt ? " · " + esc(opt) : "") + " · " + (u === null ? "מחיר לפי הצעה" : U.money(u) + " ליח׳") + "</div></td>" +
        '<td><input class="ws-lq" type="number" inputmode="numeric" min="' + minOf(x.p) + '" step="1" value="' + x.l.qty + '" data-i="' + i + '" aria-label="כמות"></td>' +
        "<td>" + (u === null ? "–" : U.money(u * x.l.qty)) + '</td><td><button class="line-del" data-del="' + i + '" aria-label="הסרה">✕</button></td></tr>';
    }).join("") + "</tbody></table>";
    var sumHtml = '<div class="totals"><span>סה״כ (' + t.units + " יח׳)</span><span>" + (t.sum ? U.money(t.sum) : "יתואם") + (t.sum && t.missing ? " +" : "") + "</span></div>" +
      (t.missing ? '<p class="totals-note">' + t.missing + " פריטים במחיר לפי הצעה – המחיר יתואם מולכם.</p>" : "");
    if (step === "lines") {
      $("#checkout").innerHTML = sumHtml + '<button class="btn btn-primary" style="width:100%" data-step-form>המשך – פרטי העסק</button>';
    } else {
      var f = function (name, label, attrs, req) {
        return '<label><span>' + label + (req ? ' <i class="req">*</i>' : "") + '</span><input name="' + name + '" ' + (attrs || "") + (req ? " required" : "") + ' value="' + esc(biz[name] || "") + '"></label>';
      };
      $("#checkout").innerHTML = sumHtml +
        '<form class="checkout ws-form" id="bizForm" novalidate>' +
        f("business", "שם העסק", 'autocomplete="organization"', true) +
        '<div class="two">' + f("bizId", "ח.פ / עוסק מורשה", 'inputmode="numeric"') + f("contact", "איש קשר", 'autocomplete="name"', true) + "</div>" +
        '<div class="two">' + f("phone", "טלפון", 'type="tel" inputmode="tel" autocomplete="tel"', true) + f("email", "מייל (לקבלת העתק)", 'type="email" dir="ltr" autocomplete="email"', true) + "</div>" +
        f("address", "כתובת לאספקה", 'autocomplete="street-address"') +
        '<label>הערות להזמנה<textarea name="notes" rows="2">' + esc(biz.notes || "") + "</textarea></label>" +
        '<p class="totals-note">' + esc(settings.wholesaleNote || "") + "</p>" +
        '<button class="btn btn-primary" type="submit" style="width:100%">שליחת ההזמנה</button>' +
        '<button class="btn-link" type="button" data-step-lines>← חזרה לרשימת המוצרים</button></form>';
    }
  }
  function openOrder() { renderDrawer(); $("#drawer").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); $("#scrim").hidden = false; document.body.style.overflow = "hidden"; }
  function closeOrder() { readBiz(); $("#drawer").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); $("#scrim").hidden = true; document.body.style.overflow = ""; }
  function readBiz() {
    var f = $("#bizForm"); if (!f) return;
    ["business", "bizId", "contact", "phone", "email", "address", "notes"].forEach(function (k) { if (f.elements[k]) biz[k] = f.elements[k].value.trim(); });
    write(KEY_BIZ, biz);
  }

  /* ---------- submit ---------- */
  function orderNo() {
    var d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    return "W" + String(d.getFullYear()).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + z(Math.floor(Math.random() * 100));
  }
  function snapshot() {
    var t = totals();
    return {
      no: orderNo(), date: new Date().toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }), biz: JSON.parse(JSON.stringify(biz)),
      items: lines().map(function (x) { var u = unit(x); return { name: x.p.name, brand: x.p.brand, opt: [x.l.size, x.l.color].filter(Boolean).join(" · "), qty: x.l.qty, unit: u, total: u === null ? null : u * x.l.qty }; }),
      sum: t.sum, missing: t.missing, units: t.units
    };
  }
  function orderText(o) {
    return "הזמנת סיטונאות " + o.no + " · " + o.date + "\n\n" +
      o.items.map(function (it, i) { return (i + 1) + ". " + it.brand + " – " + it.name + (it.opt ? " (" + it.opt + ")" : "") + " × " + it.qty + (it.unit !== null ? " = " + U.money(it.total) : " (מחיר לפי הצעה)"); }).join("\n") +
      "\n\nסה\"כ: " + (o.sum ? U.money(o.sum) : "יתואם") + (o.sum && o.missing ? " + פריטים במחיר לפי הצעה" : "") + " (" + o.units + " יח׳)" +
      "\n\nעסק: " + o.biz.business + (o.biz.bizId ? " (ח.פ " + o.biz.bizId + ")" : "") + "\nאיש קשר: " + o.biz.contact + "\nטלפון: " + o.biz.phone + "\nמייל: " + o.biz.email +
      (o.biz.address ? "\nכתובת לאספקה: " + o.biz.address : "") + (o.biz.notes ? "\nהערות: " + o.biz.notes : "");
  }
  function docHtml(o) {
    var b = o.biz, row = function (k, v) { return v ? "<tr><th>" + k + "</th><td>" + esc(v) + "</td></tr>" : ""; };
    return '<div class="od-head"><img src="../images/logo-order.png" alt="" width="101" height="50"><div><h1>טופס הזמנה – סיטונאות</h1><p>מס׳ הזמנה <b>' + esc(o.no) + "</b> · " + esc(o.date) + "</p></div></div>" +
      '<div class="od-cols"><table class="od-kv"><caption>פרטי הלקוח</caption>' + row("שם העסק", b.business) + row("ח.פ / עוסק", b.bizId) + row("איש קשר", b.contact) +
      row("טלפון", b.phone) + row("מייל", b.email) + row("כתובת לאספקה", b.address) + "</table>" +
      '<table class="od-kv"><caption>הספק</caption>' + row("שם", "ביוטי – איפור · בישום · טיפוח") + row("טלפון", settings.phoneDisplay || settings.whatsapp) +
      row("מייל", settings.orderEmail) + row("סניף ראשי", (window.BEAUTY_BRANCHES || [])[0] ? BEAUTY_BRANCHES[0].street + ", " + BEAUTY_BRANCHES[0].city : "") + "</table></div>" +
      '<table class="od-items"><thead><tr><th>#</th><th>מוצר</th><th>מותג</th><th>גודל / גוון</th><th>כמות</th><th>מחיר ליח׳</th><th>סה״כ</th></tr></thead><tbody>' +
      o.items.map(function (it, i) {
        return "<tr><td>" + (i + 1) + '</td><td class="nm">' + esc(it.name) + "</td><td>" + esc(it.brand) + "</td><td>" + esc(it.opt || "–") + "</td><td>" + it.qty + "</td><td>" +
          (it.unit === null ? "לפי הצעה" : U.money(it.unit)) + "</td><td>" + (it.total === null ? "–" : U.money(it.total)) + "</td></tr>";
      }).join("") + '</tbody><tfoot><tr><td colspan="4">סה״כ</td><td>' + o.units + "</td><td></td><td>" + (o.sum ? U.money(o.sum) : "יתואם") + (o.sum && o.missing ? " +" : "") + "</td></tr></tfoot></table>" +
      (o.missing ? '<p class="od-note">' + o.missing + " פריטים במחיר לפי הצעה – המחיר הסופי יתואם מול הלקוח.</p>" : "") +
      (b.notes ? '<p class="od-note"><b>הערות:</b> ' + esc(b.notes) + "</p>" : "") +
      '<p class="od-note">' + esc(settings.wholesaleNote || "") + "</p>" +
      '<div class="od-sign"><span>חתימת הלקוח: ____________________</span><span>אישור ביוטי: ____________________</span></div>';
  }

  var pdfLib;
  function loadPdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (!pdfLib) pdfLib = new Promise(function (ok, fail) {
      var s = document.createElement("script"); s.src = PDF_LIB;
      s.onload = function () { ok(window.html2pdf); }; s.onerror = function () { pdfLib = null; fail(); };
      document.head.appendChild(s);
    });
    return pdfLib;
  }
  function downloadPdf(o) {
    $("#orderDoc").innerHTML = docHtml(o);
    return loadPdf().then(function (h) {
      return h().set({ margin: [8, 8, 10, 8], filename: "הזמנה-" + o.no + ".pdf", image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }, pagebreak: { mode: ["css", "legacy"], avoid: "tr" } })
        .from($("#orderDoc")).save();
    });
  }
  function printDoc(o) { $("#orderDoc").innerHTML = docHtml(o); window.print(); }

  var last = null;
  function submit() {
    readBiz();
    var f = $("#bizForm"), need = ["business", "contact", "phone", "email"];
    for (var i = 0; i < need.length; i++) if (!biz[need[i]]) { f.elements[need[i]].focus(); toast("נא למלא " + f.elements[need[i]].closest("label").firstChild.textContent.replace("*", "").trim()); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(biz.email)) { f.elements.email.focus(); toast("כתובת המייל לא תקינה"); return; }
    var bad = lines().filter(function (x) { return x.l.qty < minOf(x.p); })[0];
    if (bad) { step = "lines"; renderDrawer(); toast("מינימום " + minOf(bad.p) + " יח׳ ל" + bad.p.name); return; }
    var btn = f.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "שולח…";
    last = snapshot();
    downloadPdf(last).then(function () { return "ok"; }, function () { return "fail"; }).then(function (pdf) {
      order = []; save(); step = "lines"; closeOrder(); renderList(); showDone(last, pdf);
    });
  }
  function mailLink(o) {
    var to = String(settings.orderEmail || "").trim(); if (!to) return "";
    return "mailto:" + encodeURIComponent(to) + "?cc=" + encodeURIComponent(o.biz.email) + "&subject=" + encodeURIComponent("הזמנת סיטונאות " + o.no + " – " + o.biz.business) +
      "&body=" + encodeURIComponent(orderText(o) + "\n\n(טופס ההזמנה ב-PDF מצורף)");
  }
  function showDone(o, pdf) {
    var ml = mailLink(o);
    var mailMsg = "<b>שלב אחרון:</b> שלחו את ההזמנה לביוטי" + (ml ? " בוואטסאפ או במייל." : " בוואטסאפ.") + (pdf === "ok" && ml ? " במייל – צרפו את קובץ ה-PDF שירד." : "");
    $("#doneBody").innerHTML = '<div class="ws-done-in"><div class="ok-ic" aria-hidden="true">✓</div><h2 id="doneTitle">טופס ההזמנה מוכן</h2>' +
      '<p>מספר הזמנה <b>' + esc(o.no) + "</b> · " + o.units + " יח׳" + (o.sum ? " · " + U.money(o.sum) : "") + "</p>" +
      "<p>" + (pdf === "ok" ? "טופס ההזמנה ירד למחשב שלכם כקובץ PDF. " : "") + mailMsg + "</p>" +
      '<div class="ws-done-btns"><a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink("שלום ביוטי, שולחים הזמנת סיטונאות:\n\n" + orderText(o)) + '">שליחת ההזמנה בוואטסאפ</a>' +
      (ml ? '<a class="btn btn-primary" href="' + ml + '">שליחת ההזמנה במייל</a>' : "") +
      '<button class="btn btn-ghost" type="button" data-pdf>הורדת טופס ההזמנה (PDF)</button>' +
      '<button class="btn btn-ghost" type="button" data-print>הדפסה</button>' +
      '<button class="btn-link" type="button" data-close-done>חזרה לקטלוג</button></div></div>';
    $("#doneModal").showModal();
  }
  $("#doneModal").addEventListener("click", function (e) {
    if (e.target.closest("[data-close-done]")) this.close();
    else if (e.target.closest("[data-pdf]")) downloadPdf(last).catch(function () { toast("לא הצלחנו ליצור PDF – נסו הדפסה ושמירה כ-PDF"); });
    else if (e.target.closest("[data-print]")) printDoc(last);
  });

  /* ---------- wiring ---------- */
  $(".ws-tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-cat]"); if (!b) return;
    state.cat = b.dataset.cat; state.sub = ""; state.brand = ""; state.limit = PAGE;
    $$(".ws-tabs button").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
    render();
  });
  $("#fSub").addEventListener("change", function () { state.sub = this.value; state.limit = PAGE; render(); });
  $("#fBrand").addEventListener("change", function () { state.brand = this.value; state.limit = PAGE; renderList(); });
  $("#fPriced").addEventListener("change", function () { state.priced = this.checked; state.limit = PAGE; renderList(); });
  $("#q").addEventListener("input", function () { state.q = this.value; state.limit = PAGE; renderList(); });
  $("#more").addEventListener("click", function () { state.limit += PAGE; renderList(); });
  $("#list").addEventListener("click", function (e) {
    var st = e.target.closest("[data-step]"), ad = e.target.closest("[data-add]"), vr = e.target.closest("[data-var]");
    if (st) {
      var box = st.closest(".ws-qty"), inp = box.querySelector("input"), min = Number(inp.min) || 1;
      inp.value = Math.max(min, (parseInt(inp.value, 10) || min) + Number(st.dataset.step));
    } else if (ad) {
      var p = byId(ad.dataset.add), q = parseInt(ad.parentNode.querySelector("input").value, 10) || 0;
      if (q < minOf(p)) { toast("מינימום " + minOf(p) + " יח׳"); return; }
      add(p.id, p.sizes && p.sizes[0] ? p.sizes[0].label : "", "", q); toast("✓ " + q + " יח׳ " + p.name + " נוספו להזמנה");
    } else if (vr) openVariants(vr.dataset.var);
  });
  $("#orderOpen").addEventListener("click", openOrder);
  $("#orderClose").addEventListener("click", closeOrder);
  $("#scrim").addEventListener("click", closeOrder);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#drawer").classList.contains("open")) closeOrder(); });
  $("#drawer").addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.del !== undefined) { var x = lines()[t.dataset.del]; if (x) { order.splice(order.indexOf(x.l), 1); save(); renderDrawer(); renderList(); } }
    else if (t.hasAttribute("data-step-form")) { step = "form"; renderDrawer(); var i = $("#bizForm input"); if (i && !i.value) i.focus(); }
    else if (t.hasAttribute("data-step-lines")) { readBiz(); step = "lines"; renderDrawer(); }
    else if (t.hasAttribute("data-close-order")) closeOrder();
  });
  $("#drawer").addEventListener("change", function (e) {
    if (!e.target.classList.contains("ws-lq")) return;
    var x = lines()[e.target.dataset.i]; if (!x) return;
    var q = parseInt(e.target.value, 10) || 0, min = minOf(x.p);
    if (q < 1) order.splice(order.indexOf(x.l), 1);
    else { if (q < min) { q = min; toast("מינימום " + min + " יח׳ למוצר זה"); } x.l.qty = q; }
    save(); renderDrawer(); renderList();
  });
  $("#drawer").addEventListener("submit", function (e) { e.preventDefault(); submit(); });
  window.addEventListener("storage", function (e) {
    if (e.key === S.KEYS.products || e.key === S.KEYS.settings || e.key === null) { settings = S.getSettings(); load(); applySettings(); render(); renderBadge(); }
  });

  function applySettings() {
    $("#wsNote").textContent = settings.wholesaleNote || "";
    var fp = $("#footPhone"); fp.textContent = settings.phoneDisplay || settings.whatsapp; fp.href = "tel:" + String(settings.whatsapp).replace(/\D/g, "");
  }
  $("#year").textContent = new Date().getFullYear();
  load(); applySettings(); render(); renderBadge();
})();
