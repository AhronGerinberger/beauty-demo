/* ביוטי – החנות */
(function () {
  var S = BeautyStore, U = BeautyUtil, esc = U.esc;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var PAGE = 24;
  var state = { products: S.getProducts(), settings: S.getSettings(), tab: "all", group: "", sub: "", brand: "", q: "", cart: S.getCart(), limit: PAGE };

  /* ---------- helpers ---------- */
  function byId(id) { for (var i = 0; i < state.products.length; i++) if (state.products[i].id === id) return state.products[i]; return null; }
  function waLink(text) { return "https://wa.me/" + U.waNumber(state.settings.whatsapp) + (text ? "?text=" + encodeURIComponent(text) : ""); }
  function imgOrPh(p) {
    return p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.brand + " " + p.name) + '" loading="lazy">'
      : '<div class="ph"><div><b>' + esc(p.brand) + '</b><i>' + esc(p.type || "") + '</i></div></div>';
  }
  function priceHtml(p) {
    var from = U.fromPrice(p);
    if (from === null) return '<span class="price tbd">המחיר יעודכן בקרוב</span>';
    var hasSale = p.salePrice !== null && p.salePrice !== undefined && p.salePrice !== "" && p.price;
    var multi = (p.sizes || []).filter(function (s) { return s.price !== null && s.price !== "" && s.price !== undefined; }).length > 1;
    return '<span class="price">' + (multi ? "<small>החל מ-</small>" : "") + U.money(from) + (hasSale && !multi ? "<s>" + U.money(p.price) + "</s>" : "") + "</span>";
  }
  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  /* ---------- settings-driven bits ---------- */
  function applySettings() {
    var s = state.settings;
    $("#announce").textContent = s.announcement || "";
    $("#announce").hidden = !s.announcement;
    $("#waFloat").href = waLink("שלום ביוטי, אשמח לעזרה 🙂");
    $("#bridesWa").href = waLink("שלום, אני כלה ואשמח לתאם הדרכת איפור VIP");
    var sp = $("#servicePhone"); sp.textContent = s.phoneDisplay || s.whatsapp; sp.href = "tel:" + String(s.whatsapp).replace(/\D/g, "");
  }

  /* ---------- brands ---------- */
  function renderBrandsMarquee() {
    var seen = {}, names = [];
    state.products.forEach(function (p) { if (p.brand && p.brand !== "Beauty" && !seen[p.brand]) { seen[p.brand] = 1; names.push(p.brand); } });
    var html = names.map(function (n) { return "<span>" + esc(n) + "</span>"; }).join("");
    $("#brandsTrack").innerHTML = html + html;
  }

  /* ---------- branches ---------- */
  function renderBranches() {
    $("#branchList").innerHTML = (window.BEAUTY_BRANCHES || []).map(function (b) {
      return '<article class="branch"><h3>' + esc(b.city) + '</h3><div class="street">' + esc(b.street) + "</div>" +
        (b.note ? '<p class="note">' + esc(b.note) + "</p>" : "") +
        "<ul>" + b.hours.map(function (h) { return "<li>" + esc(h).replace(/(\d{1,2}:\d{2}–\d{1,2}:\d{2})/g, '<span dir="ltr">$1</span>') + "</li>"; }).join("") + "</ul>" +
        '<div class="links"><a href="https://waze.com/ul?q=' + encodeURIComponent(b.waze) + '" target="_blank" rel="noopener">ניווט ב-Waze</a>' +
        (b.phone ? '<a href="tel:' + b.phone.replace(/\D/g, "") + '">' + esc(b.phone) + "</a>" : "") + "</div></article>";
    }).join("");
  }

  /* ---------- shop ---------- */
  function visible() {
    var q = state.q.trim().toLowerCase();
    return state.products.filter(function (p) {
      if (state.tab !== "all" && p.category !== state.tab) return false;
      if (state.sub && p.type !== state.sub) return false;
      if (state.group && S.groupOf(p.category, p.type) !== state.group) return false;
      if (state.brand && p.brand !== state.brand) return false;
      if (q && (p.name + " " + p.brand + " " + (p.type || "") + " " + (S.CATEGORIES[p.category] || "")).toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0); });
  }
  function renderChips() {
    var brands = {};
    state.products.forEach(function (p) {
      if (state.tab !== "all" && p.category !== state.tab) return;
      if (state.sub && p.type !== state.sub) return;
      if (state.group && S.groupOf(p.category, p.type) !== state.group) return;
      brands[p.brand] = 1;
    });
    var list = Object.keys(brands).sort();
    if (state.brand && !brands[state.brand]) state.brand = "";
    $("#brandChips").innerHTML = '<button class="' + (state.brand ? "" : "on") + '" data-brand="">כל המותגים</button>' +
      list.map(function (b) { return '<button class="' + (state.brand === b ? "on" : "") + '" data-brand="' + esc(b) + '">' + esc(b) + "</button>"; }).join("");
  }
  /* תתי קטגוריות: שורת קבוצות (פנים / עיניים…) ומתחתיה סוגי המוצר בקבוצה שנבחרה */
  function countIn(cat, test) { return state.products.filter(function (p) { return p.category === cat && test(p); }).length; }
  function isSingle(cat) { return S.groupsOf(cat).length === 1; }
  function renderSubs() {
    var gEl = $("#subGroups"), sEl = $("#subChips");
    if (state.tab === "all") { gEl.hidden = sEl.hidden = true; return; }
    var cat = state.tab;
    var groups = S.groupsOf(cat).filter(function (g) { return countIn(cat, function (p) { return g.subs.indexOf(p.type) > -1; }); });
    /* קטגוריה עם קבוצה אחת בלבד (בישום) – מציגים ישר את הסוגים */
    var single = isSingle(cat);
    if (single && groups.length && !state.group) state.group = groups[0].group;
    gEl.hidden = single || !groups.length;
    gEl.innerHTML = '<button class="' + (state.group ? "" : "on") + '" data-group="">כל ה' + esc(S.CATEGORIES[cat]) + "</button>" +
      groups.map(function (g) { return '<button class="' + (state.group === g.group ? "on" : "") + '" data-group="' + esc(g.group) + '">' + esc(g.group) + "</button>"; }).join("");
    var g = groups.filter(function (x) { return x.group === state.group; })[0];
    var subs = g ? g.subs.map(function (t) { return { t: t, n: countIn(cat, function (p) { return p.type === t; }) }; }).filter(function (x) { return x.n; }) : [];
    sEl.hidden = subs.length < 2;
    sEl.innerHTML = '<button class="' + (state.sub ? "" : "on") + '" data-sub="">הכל</button>' +
      subs.map(function (x) { return '<button class="' + (state.sub === x.t ? "on" : "") + '" data-sub="' + esc(x.t) + '">' + esc(x.t) + " <small>" + x.n + "</small></button>"; }).join("");
  }
  function renderGrid() {
    var all = visible(), list = all.slice(0, state.limit);
    var cat = state.tab === "all" ? "" : S.CATEGORIES[state.tab];
    var grp = state.tab !== "all" && !isSingle(state.tab) ? state.group : "";
    var title = state.sub || grp || cat || "כל המוצרים";
    $("#shopTitle").textContent = title;
    $("#shopCrumb").textContent = ["החנות", cat, grp].filter(function (x) { return x && x !== title; }).join(" · ");
    $("#shopCount").textContent = all.length + " מוצרים";
    $("#more").hidden = all.length <= list.length;
    $("#more").textContent = "הצגת עוד מוצרים (" + (all.length - list.length) + ")";
    $("#grid").innerHTML = list.map(function (p) {
      var sw = (p.colors || []).slice(0, 5).map(function (c) { return '<span style="background:' + esc(c.hex) + '" title="' + esc(c.name) + '"></span>'; }).join("");
      return '<article class="card">' +
        '<button class="card-img" data-open="' + esc(p.id) + '" aria-label="' + esc(p.name) + '">' + imgOrPh(p) +
        (!p.inStock ? '<span class="tag out">אזל מהמלאי</span>' : p.salePrice ? '<span class="tag">מבצע</span>' : "") + "</button>" +
        '<div class="card-body"><div class="card-brand">' + esc(p.brand) + "</div>" +
        '<h3 class="card-name"><button data-open="' + esc(p.id) + '">' + esc(p.name) + "</button></h3>" +
        (sw ? '<div class="swatches" aria-label="' + (p.colors.length) + ' גוונים">' + sw + "</div>" : "") +
        '<div class="card-foot">' + priceHtml(p) +
        (p.inStock ? '<button class="add" data-add="' + esc(p.id) + '">הוספה לסל</button>' : "") + "</div></div></article>";
    }).join("");
    $("#empty").hidden = all.length > 0;
  }
  function setTab(tab, group, sub) {
    state.tab = tab; state.group = group || ""; state.sub = sub || ""; state.brand = ""; state.limit = PAGE;
    $$(".tabs button").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.tab === tab)); });
    renderShop();
  }
  function renderShop() { renderSubs(); renderChips(); renderGrid(); }

  /* ---------- mega menu ---------- */
  var CAT_IMG = { makeup: "images/cat-makeup.jpg", perfume: "images/cat-perfume.jpg", skincare: "images/cat-skincare.jpg" };
  function renderMega() {
    Object.keys(S.CATEGORIES).forEach(function (cat) {
      var el = $("#mega-" + cat); if (!el) return;
      var cols = S.groupsOf(cat).map(function (g) {
        var subs = g.subs.filter(function (t) { return countIn(cat, function (p) { return p.type === t; }); });
        if (!subs.length) return "";
        return '<div class="mega-col"><a class="mega-h" href="#shop" data-go="' + cat + '" data-g="' + esc(g.group) + '">' + esc(g.group) + "</a>" +
          subs.map(function (t) { return '<a href="#shop" data-go="' + cat + '" data-g="' + esc(g.group) + '" data-s="' + esc(t) + '">' + esc(t) + "</a>"; }).join("") + "</div>";
      }).join("");
      var seen = {}, brands = [];
      state.products.forEach(function (p) { if (p.category === cat && p.brand !== "Beauty" && !seen[p.brand]) { seen[p.brand] = 1; brands.push(p.brand); } });
      brands.sort();
      cols += '<div class="mega-col mega-brands"><span class="mega-h">מותגים</span>' +
        brands.map(function (b) { return '<a href="#shop" data-go="' + cat + '" data-b="' + esc(b) + '">' + esc(b) + "</a>"; }).join("") + "</div>";
      el.innerHTML = '<div class="wrap mega-in"><div class="mega-cols">' + cols + "</div>" +
        '<a class="mega-feat" href="#shop" data-go="' + cat + '"><img src="' + CAT_IMG[cat] + '" alt="" loading="lazy"><span>לכל מוצרי ה' + esc(S.CATEGORIES[cat]) + " ←</span></a></div>";
    });
  }
  function closeMega() {
    $$(".nav-item").forEach(function (n) { n.classList.add("shut"); });
    if (document.activeElement && document.activeElement.closest(".nav-item")) document.activeElement.blur();
  }
  $$(".nav-item").forEach(function (n) { n.addEventListener("mouseleave", function () { n.classList.remove("shut"); }); });
  $(".nav").addEventListener("click", function (e) {
    var a = e.target.closest("[data-go]"); if (!a) return;
    setTab(a.dataset.go, a.dataset.g, a.dataset.s);
    if (a.dataset.b) { state.brand = a.dataset.b; renderChips(); renderGrid(); }
    closeMega();
  });

  /* ---------- product modal ---------- */
  var pmSel = {};
  function openProduct(id) {
    var p = byId(id); if (!p) return;
    pmSel = { id: id, size: p.sizes && p.sizes.length ? p.sizes[0].label : "", color: p.colors && p.colors.length ? p.colors[0].name : "", qty: 1, img: p.image };
    renderPm();
    var d = $("#productModal"); if (!d.open) d.showModal();
  }
  function renderPm() {
    var p = byId(pmSel.id); if (!p) return;
    var price = U.priceOf(p, pmSel.size);
    var imgs = [p.image].concat(p.gallery || []).filter(Boolean);
    var main = imgs.indexOf(pmSel.img) > -1 ? pmSel.img : imgs[0];
    var html = '<div class="pm-media"><div class="pm-img">' + (main ? '<img src="' + esc(main) + '" alt="' + esc(p.brand + " " + p.name) + '">' : imgOrPh(p)) + "</div>" +
      (imgs.length > 1 ? '<div class="thumbs">' + imgs.map(function (src) {
        return '<button type="button" data-img="' + esc(src) + '" aria-pressed="' + (src === main) + '" aria-label="תמונה נוספת"><img src="' + esc(src) + '" alt=""></button>';
      }).join("") + "</div>" : "") + "</div><div class=\"pm-info\">" +
      '<div class="card-brand">' + esc(p.brand) + "</div><h2 id=\"pmName\">" + esc(p.name) + "</h2>" +
      '<p class="pm-type">' + esc([S.CATEGORIES[p.category], isSingle(p.category) ? "" : S.groupOf(p.category, p.type), p.type].filter(Boolean).join(" · ")) + "</p>" +
      (p.desc ? '<p class="desc">' + esc(p.desc) + "</p>" : "");
    if (p.sizes && p.sizes.length) {
      html += '<p class="opt-label">גודל</p><div class="pills">' + p.sizes.map(function (s) {
        return '<button type="button" data-size="' + esc(s.label) + '" aria-pressed="' + (s.label === pmSel.size) + '">' + esc(s.label) + "</button>";
      }).join("") + "</div>";
    }
    if (p.colors && p.colors.length) {
      html += '<p class="opt-label">גוון: <span>' + esc(pmSel.color) + '</span></p><div class="colors">' + p.colors.map(function (c) {
        return '<button type="button" data-color="' + esc(c.name) + '" style="background:' + esc(c.hex) + '" aria-label="' + esc(c.name) + '" aria-pressed="' + (c.name === pmSel.color) + '"></button>';
      }).join("") + "</div>";
    }
    html += '<p class="opt-label">כמות</p><div class="qty"><button type="button" data-q="1" aria-label="הוספה">+</button><output>' + pmSel.qty + '</output><button type="button" data-q="-1" aria-label="הפחתה">−</button></div>';
    html += '<div class="pm-buy">' + (price === null ? '<span class="pm-price tbd">המחיר יעודכן בקרוב</span>' : '<span class="pm-price">' + U.money(price) + "</span>") +
      (p.inStock ? '<button class="btn btn-primary" type="button" data-pm-add>הוספה לסל</button>' : '<button class="btn btn-primary" disabled>אזל מהמלאי</button>') + "</div>";
    html += '<p class="pm-ask">יש שאלה על המוצר? <a target="_blank" rel="noopener" href="' + waLink("שלום, יש לי שאלה על " + p.brand + " " + p.name) + '">כתבי לנו בוואטסאפ</a></p></div>';
    $("#pmBody").innerHTML = html;
  }
  $("#pmBody").addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.dataset.img !== undefined) { pmSel.img = t.dataset.img; renderPm(); }
    else if (t.dataset.size !== undefined) { pmSel.size = t.dataset.size; renderPm(); }
    else if (t.dataset.color !== undefined) { pmSel.color = t.dataset.color; renderPm(); }
    else if (t.dataset.q) { pmSel.qty = Math.max(1, Math.min(20, pmSel.qty + Number(t.dataset.q))); renderPm(); }
    else if (t.hasAttribute("data-pm-add")) { addToCart(pmSel.id, pmSel.size, pmSel.color, pmSel.qty); $("#productModal").close(); }
  });
  $("#productModal").addEventListener("click", function (e) { if (e.target === this) this.close(); });

  /* ---------- cart ---------- */
  function key(l) { return l.id + "|" + (l.size || "") + "|" + (l.color || ""); }
  function saveCart() { S.saveCart(state.cart); renderCartCount(); renderCart(); }
  function addToCart(id, size, color, qty) {
    var line = { id: id, size: size || "", color: color || "", qty: qty || 1 };
    var ex = state.cart.filter(function (l) { return key(l) === key(line); })[0];
    if (ex) ex.qty = Math.min(20, ex.qty + line.qty); else state.cart.push(line);
    saveCart();
    var b = $("#cartCount"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
    var p = byId(id); toast("✓ " + (p ? p.name : "המוצר") + " נוסף לסל");
  }
  function cartLines() {
    return state.cart.map(function (l) { return { l: l, p: byId(l.id) }; }).filter(function (x) { return x.p; });
  }
  function renderCartCount() {
    var n = cartLines().reduce(function (a, x) { return a + x.l.qty; }, 0);
    var b = $("#cartCount"); b.textContent = n; b.hidden = n === 0;
  }
  var checkout = { name: "", phone: "", method: "pickup", branch: "", address: "", notes: "" };
  function renderCart() {
    var lines = cartLines();
    if (!lines.length) {
      $("#cartBody").innerHTML = '<div class="cart-empty"><b>הסל שלך ריק</b>זה הזמן לגלות את המבחר שלנו ✦</div>';
      $("#cartFoot").innerHTML = '<a href="#shop" class="btn btn-primary" style="width:100%" data-close-cart>לחנות</a>';
      return;
    }
    var total = 0, missing = 0;
    $("#cartBody").innerHTML = lines.map(function (x, i) {
      var price = U.priceOf(x.p, x.l.size);
      if (price === null) missing++; else total += price * x.l.qty;
      var meta = [x.l.size, x.l.color].filter(Boolean).join(" · ");
      return '<div class="line"><div class="line-img">' + imgOrPh(x.p) + "</div><div><h4>" + esc(x.p.brand + " – " + x.p.name) + "</h4>" +
        (meta ? '<div class="meta">' + esc(meta) + "</div>" : "") +
        '<div class="qty" style="margin-top:6px"><button data-lq="1" data-i="' + i + '" aria-label="הוספה">+</button><output>' + x.l.qty + '</output><button data-lq="-1" data-i="' + i + '" aria-label="הפחתה">−</button></div></div>' +
        '<div class="line-end"><b>' + (price === null ? '<span class="price tbd">טרם עודכן</span>' : U.money(price * x.l.qty)) + '</b><button class="line-del" data-del="' + i + '">הסרה</button></div></div>';
    }).join("");
    var branches = (window.BEAUTY_BRANCHES || []).map(function (b) { var v = b.city + " – " + b.street; return '<option' + (checkout.branch === v ? " selected" : "") + ">" + esc(v) + "</option>"; }).join("");
    $("#cartFoot").innerHTML =
      '<div class="totals"><span>סה״כ</span><span>' + (total ? U.money(total) + (missing ? " +" : "") : "יאושר בוואטסאפ") + "</span></div>" +
      '<p class="totals-note">' + (missing ? "חלק מהמחירים טרם עודכנו – נאשר איתך את הסכום הסופי בוואטסאפ." : "התשלום והמשלוח יתואמו איתך בוואטסאפ.") + "</p>" +
      '<form class="checkout" id="checkoutForm" novalidate>' +
      '<label>שם מלא<input name="name" required autocomplete="name" value="' + esc(checkout.name) + '"></label>' +
      '<label>טלפון<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" value="' + esc(checkout.phone) + '"></label>' +
      '<div class="seg" role="radiogroup" aria-label="אופן קבלה"><label><input type="radio" name="method" value="pickup"' + (checkout.method === "pickup" ? " checked" : "") + '>איסוף מסניף</label><label><input type="radio" name="method" value="delivery"' + (checkout.method === "delivery" ? " checked" : "") + ">משלוח</label></div>" +
      (checkout.method === "pickup" ? '<label>סניף לאיסוף<select name="branch">' + branches + "</select></label>"
        : '<label>כתובת למשלוח<input name="address" required autocomplete="street-address" value="' + esc(checkout.address) + '"></label>') +
      '<label>הערות (לא חובה)<textarea name="notes" rows="2">' + esc(checkout.notes) + "</textarea></label>" +
      '<button class="btn btn-wa" type="submit">שליחת ההזמנה בוואטסאפ</button></form>';
  }
  function readCheckout() {
    var f = $("#checkoutForm"); if (!f) return;
    ["name", "phone", "address", "notes", "branch"].forEach(function (k) { if (f.elements[k]) checkout[k] = f.elements[k].value; });
    var m = f.querySelector("input[name=method]:checked"); if (m) checkout.method = m.value;
  }
  function sendOrder() {
    readCheckout();
    var f = $("#checkoutForm");
    var need = ["name", "phone"].concat(checkout.method === "delivery" ? ["address"] : []);
    for (var i = 0; i < need.length; i++) {
      if (!String(checkout[need[i]]).trim()) { f.elements[need[i]].focus(); toast("נא למלא " + ({ name: "שם", phone: "טלפון", address: "כתובת" })[need[i]]); return; }
    }
    var total = 0, missing = 0;
    var rows = cartLines().map(function (x, i) {
      var price = U.priceOf(x.p, x.l.size);
      if (price === null) missing++; else total += price * x.l.qty;
      var opts = [x.l.size ? "גודל: " + x.l.size : "", x.l.color ? "גוון: " + x.l.color : ""].filter(Boolean).join(" | ");
      return (i + 1) + ". " + x.p.brand + " – " + x.p.name + (opts ? " (" + opts + ")" : "") + " × " + x.l.qty + (price !== null ? " = " + U.money(price * x.l.qty) : "");
    });
    var msg = "שלום ביוטי! הזמנה חדשה מהאתר 🛍️\n\n" + rows.join("\n") +
      "\n\nסה\"כ: " + (total ? U.money(total) + (missing ? " (+ מוצרים שמחירם יאושר)" : "") : "לאישור מול החנות") +
      "\n\nשם: " + checkout.name + "\nטלפון: " + checkout.phone +
      "\n" + (checkout.method === "pickup" ? "איסוף מסניף: " + (checkout.branch || (window.BEAUTY_BRANCHES[0].city + " – " + window.BEAUTY_BRANCHES[0].street)) : "משלוח לכתובת: " + checkout.address) +
      (checkout.notes.trim() ? "\nהערות: " + checkout.notes : "");
    window.open(waLink(msg), "_blank", "noopener");
  }
  function openCart() { renderCart(); $("#drawer").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); $("#scrim").hidden = false; document.body.style.overflow = "hidden"; setTimeout(function () { $("#cartClose").focus(); }, 50); }
  function closeCart() { readCheckout(); $("#drawer").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); $("#scrim").hidden = true; document.body.style.overflow = ""; }

  $("#cartOpen").addEventListener("click", openCart);
  $("#cartClose").addEventListener("click", closeCart);
  $("#scrim").addEventListener("click", closeCart);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#drawer").classList.contains("open")) closeCart(); });
  $("#drawer").addEventListener("click", function (e) {
    var t = e.target.closest("button, a"); if (!t) return;
    if (t.dataset.lq) { var y = cartLines()[t.dataset.i]; if (y) { readCheckout(); y.l.qty = Math.min(20, y.l.qty + Number(t.dataset.lq)); if (y.l.qty < 1) state.cart.splice(state.cart.indexOf(y.l), 1); saveCart(); } }
    else if (t.dataset.del !== undefined) { var x = cartLines()[t.dataset.del]; if (x) { readCheckout(); state.cart.splice(state.cart.indexOf(x.l), 1); saveCart(); } }
    else if (t.hasAttribute("data-close-cart")) closeCart();
  });
  $("#drawer").addEventListener("change", function (e) { if (e.target.name === "method") { readCheckout(); renderCart(); } });
  $("#drawer").addEventListener("submit", function (e) { e.preventDefault(); sendOrder(); });

  /* ---------- wiring ---------- */
  $(".tabs").addEventListener("click", function (e) { var b = e.target.closest("button[data-tab]"); if (b) setTab(b.dataset.tab); });
  $("#subGroups").addEventListener("click", function (e) { var b = e.target.closest("button[data-group]"); if (!b) return; state.group = b.dataset.group; state.sub = ""; state.brand = ""; state.limit = PAGE; renderShop(); });
  $("#subChips").addEventListener("click", function (e) { var b = e.target.closest("button[data-sub]"); if (!b) return; state.sub = b.dataset.sub; state.brand = ""; state.limit = PAGE; renderShop(); });
  $("#brandChips").addEventListener("click", function (e) { var b = e.target.closest("button[data-brand]"); if (!b) return; state.brand = b.dataset.brand; state.limit = PAGE; renderChips(); renderGrid(); });
  $("#search").addEventListener("input", function () { state.q = this.value; state.limit = PAGE; renderGrid(); });
  $("#more").addEventListener("click", function () { state.limit += PAGE; renderGrid(); });
  $("#searchToggle").addEventListener("click", function () { $("#shop").scrollIntoView(); setTimeout(function () { $("#search").focus({ preventScroll: true }); }, 400); });
  $("#grid").addEventListener("click", function (e) {
    var o = e.target.closest("[data-open]"), a = e.target.closest("[data-add]");
    if (o) openProduct(o.dataset.open);
    else if (a) {
      var p = byId(a.dataset.add);
      if ((p.sizes && p.sizes.length > 1) || (p.colors && p.colors.length)) openProduct(p.id);
      else addToCart(p.id, p.sizes && p.sizes[0] ? p.sizes[0].label : "", "", 1);
    }
  });
  $$("[data-cat]").forEach(function (a) { a.addEventListener("click", function () { setTab(a.dataset.cat); closeMega(); }); });
  $("#waAsk").addEventListener("click", function (e) { e.preventDefault(); window.open(waLink("שלום, אני מחפשת " + state.q), "_blank", "noopener"); });
  $("#year").textContent = new Date().getFullYear();

  /* כשהמנהל משנה מוצרים בלשונית אחרת – האתר מתעדכן מיד */
  window.addEventListener("storage", function (e) {
    if (e.key === S.KEYS.products || e.key === null) { state.products = S.getProducts(); renderMega(); renderShop(); renderCartCount(); }
    if (e.key === S.KEYS.settings || e.key === null) { state.settings = S.getSettings(); applySettings(); }
  });

  applySettings(); renderBrandsMarquee(); renderBranches(); renderMega(); renderShop(); renderCartCount();
  var h = location.hash.replace("#", "");
  if (S.CATEGORIES[h]) { setTab(h); setTimeout(function () { $("#shop").scrollIntoView(); }, 50); }
})();
