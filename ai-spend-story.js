/* Scroll-driven visuals for the AI Spend & Value case study. Each scene gets p (0 to 1, how far through it you are) and t (seconds). */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var V = "#9d6bff", C = "#22e4ff", B = "#4f8bff", G = "#2fe0b0", INK = "#6e6a9c", HOT = "#ff5fa2";
  var PAL = [V, C, B, G];
  var clamp = function (v, a, b) { return Math.max(a == null ? 0 : a, Math.min(b == null ? 1 : b, v)); };
  var seg = function (p, a, b) { return clamp((p - a) / (b - a)); };
  var ease = function (x) { return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
  function mk(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  var $ = function (s) { return document.querySelector(s); };
  var revealed = function (sel) { return document.querySelectorAll(sel + ".in").length; };


  var vis = {};
  var D = null;
  fetch("ai-spend-data.json").then(function (r) { return r.json(); }).then(function (d) { D = d; build(); }).catch(function () {});
  var gbp = function (v) { return "£" + Math.round(v).toLocaleString("en-GB"); };

  function build() {
    /* 01 departments feeding the model core */
    (function () {
      var g = $("#v1"), names = ["Claims", "Customer Service", "Underwriting", "Fraud & Compliance", "Broker Relations", "Finance", "HR & Internal"], pts = [], chips = [];
      mk("circle", { cx: 280, cy: 280, r: 70, fill: "url(#core)" }, g);
      mk("polygon", { points: hex(280, 280, 46), fill: "none", stroke: "#fff", "stroke-opacity": .7, "stroke-width": 1.5, class: "spin" }, g);
      mk("text", { x: 280, y: 284, "text-anchor": "middle", fill: "#fff", "font-size": 13, "font-weight": 800 }, g, "AI");
      names.forEach(function (n, i) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / names.length, x = 280 + Math.cos(a) * 205, y = 280 + Math.sin(a) * 205;
        mk("line", { x1: x, y1: y, x2: 280, y2: 280, stroke: PAL[i % 4], "stroke-opacity": .25 }, g);
        var nd = mk("g", { opacity: 0 }, g);
        mk("circle", { cx: x, cy: y, r: 22, fill: "rgba(17,15,31,.95)", stroke: PAL[i % 4], "stroke-width": 2, class: "glow-c" }, nd);
        mk("text", { x: x, y: y + (y > 280 ? 40 : -30), "text-anchor": "middle", class: "lbl-s" }, nd, n);
        pts.push({ x: x, y: y, nd: nd });
        for (var k = 0; k < 3; k++) chips.push({ i: i, off: k / 3, el: mk("rect", { width: 12, height: 8, rx: 2, fill: PAL[i % 4] }, g) });
      });
      mk("text", { x: 280, y: 540, "text-anchor": "middle", class: "lbl-s" }, g, "Aster Mutual · fictional UK insurer · 10 AI workflows");
      vis.s1 = function (p, t) {
        pts.forEach(function (q, i) { q.nd.setAttribute("opacity", seg(p, .05 + i * .05, .12 + i * .05)); });
        chips.forEach(function (c) {
          var q = pts[c.i], f = (t * .35 + c.off + c.i * .13) % 1;
          c.el.setAttribute("x", q.x + (280 - q.x) * f - 6); c.el.setAttribute("y", q.y + (280 - q.y) * f - 4);
          c.el.setAttribute("opacity", seg(p, .1 + c.i * .05, .2 + c.i * .05) * Math.sin(f * Math.PI));
        });
      };
    })();

    /* 02 tokens vs spend */
    (function () {
      var g = $("#v2"), t = D.findings.by_tier, T = t.reduce(function (s, r) { return s + r.tokens; }, 0), S = t.reduce(function (s, r) { return s + r.cost; }, 0);
      var col = { Frontier: V, Mid: B, Small: "#16a8c2" }, segs = [];
      mk("text", { x: 60, y: 120, class: "lbl" }, g, "Share of tokens");
      mk("text", { x: 60, y: 300, class: "lbl" }, g, "Share of spend");
      ["Frontier", "Mid", "Small"].forEach(function (k) {
        var r = t.filter(function (q) { return q.tier === k; })[0];
        segs.push({ k: k, a: r.tokens / T, b: r.cost / S, top: mk("rect", { y: 140, height: 70, rx: 8, fill: col[k] }, g), bot: mk("rect", { y: 320, height: 70, rx: 8, fill: col[k] }, g),
          lt: mk("text", { y: 182, fill: "#07070d", "font-size": 20, "font-weight": 800 }, g, ""), lb: mk("text", { y: 362, fill: "#07070d", "font-size": 20, "font-weight": 800 }, g, "") });
      });
      [["Frontier", V], ["Mid", B], ["Small", "#16a8c2"]].forEach(function (l, i) { mk("rect", { x: 60 + i * 120, y: 450, width: 14, height: 14, rx: 3, fill: l[1] }, g); mk("text", { x: 82 + i * 120, y: 462, class: "lbl-s" }, g, l[0]); });
      vis.s2 = function (p) {
        var k = ease(seg(p, .15, .55)), xa = 60, xb = 60;
        segs.forEach(function (s) {
          var wa = s.a * 440 * ease(seg(p, .05, .2)), wb = s.b * 440 * k;
          s.top.setAttribute("x", xa); s.top.setAttribute("width", Math.max(wa - 3, 0));
          s.bot.setAttribute("x", xb); s.bot.setAttribute("width", Math.max(wb - 3, 0));
          s.lt.setAttribute("x", xa + 12); s.lt.textContent = wa > 60 ? Math.round(s.a * 100) + "%" : "";
          s.lb.setAttribute("x", xb + 12); s.lb.textContent = wb > 60 ? Math.round(s.b * 100) + "%" : "";
          xa += wa; xb += wb;
        });
      };
    })();

    /* 03 budget vs actual, November */
    (function () {
      var g = $("#v3"), rows = D.budget_nov, max = Math.max.apply(null, rows.map(function (r) { return Math.max(r.actual, r.budget); })) * 1.08, els = [];
      mk("text", { x: 40, y: 70, class: "lbl-s" }, g, "November · white line = budget");
      rows.forEach(function (r, i) {
        var y = 100 + i * 60, xb = 200 + 300 * r.budget / max, over = r.actual > r.budget;
        mk("text", { x: 40, y: y + 20, class: "lbl", "font-size": 14 }, g, r.department);
        mk("rect", { x: 200, y: y + 4, width: 300, height: 22, rx: 5, fill: "#17142c" }, g);
        var bar = mk("rect", { x: 200, y: y + 8, width: 0, height: 14, rx: 4, fill: over ? HOT : "#16a8c2" }, g);
        mk("line", { x1: xb, x2: xb, y1: y, y2: y + 30, stroke: "#fff", "stroke-width": 2.5 }, g);
        var lab = mk("text", { x: 200, y: y + 46, class: "lbl-s", fill: over ? "#ff8fc0" : "#7fe3f2", opacity: 0 }, g, gbp(r.actual) + " vs " + gbp(r.budget) + " (" + (r.actual / r.budget > 3 ? Math.round(r.actual / r.budget) + "× budget" : (over ? "+" : "") + Math.round((r.actual / r.budget - 1) * 100) + "%") + ")");
        els.push({ bar: bar, lab: lab, w: 300 * r.actual / max });
      });
      vis.s3 = function (p) { els.forEach(function (e, i) { var k = ease(seg(p, .1 + i * .06, .3 + i * .06)); e.bar.setAttribute("width", e.w * k); e.lab.setAttribute("opacity", k); }); };
    })();

    /* 04 routing: chips leave the big core for the right-sized ones */
    (function () {
      var g = $("#v4"), cores = [[150, 190, 70, V, "Frontier"], [400, 150, 48, B, "Mid"], [420, 360, 32, "#16a8c2", "Small"]], chips = [];
      cores.forEach(function (c) { mk("circle", { cx: c[0], cy: c[1], r: c[2], fill: "rgba(17,15,31,.9)", stroke: c[3], "stroke-width": 2.5, class: "glow-c" }, g); mk("text", { x: c[0], y: c[1] + 5, "text-anchor": "middle", fill: "#fff", "font-size": 14, "font-weight": 700 }, g, c[4]); });
      for (var i = 0; i < 26; i++) {
        var dest = i < 12 ? 2 : i < 22 ? 1 : 0, a = Math.random() * 6.28, r = Math.random() * 40;
        chips.push({ sx: 150 + Math.cos(a) * r, sy: 190 + Math.sin(a) * r, dest: dest, d: Math.random() * .25, ox: (Math.random() - .5) * cores[dest][2], oy: (Math.random() - .5) * cores[dest][2],
          el: mk("rect", { width: 12, height: 8, rx: 2, fill: dest === 2 ? "#16a8c2" : dest === 1 ? B : V }, g) });
      }
      var sv = mk("text", { x: 280, y: 490, "text-anchor": "middle", fill: G, "font-size": 40, "font-weight": 800, class: "glow-c" }, g, "£0");
      mk("text", { x: 280, y: 520, "text-anchor": "middle", class: "lbl-s" }, g, "saved by sending each task to the model it needs");
      vis.s4 = function (p) {
        chips.forEach(function (c) {
          var k = ease(seg(p, .2 + c.d, .5 + c.d)), d = cores[c.dest], tx = d[0] + c.ox * .6, ty = d[1] + c.oy * .6;
          c.el.setAttribute("x", c.sx + (tx - c.sx) * k - 6); c.el.setAttribute("y", c.sy + (ty - c.sy) * k - 4);
        });
        sv.textContent = gbp(D.findings.routing.saving_gbp * ease(seg(p, .25, .8)));
      };
    })();

    /* 05 caching: repeated text vs what was cached */
    (function () {
      var g = $("#v5"), c = D.findings.caching;
      mk("text", { x: 60, y: 150, class: "lbl" }, g, "All text sent to the models");
      mk("rect", { x: 60, y: 170, width: 440, height: 80, rx: 10, fill: "#17142c", stroke: "#2b2548" }, g);
      var rep = mk("rect", { x: 60, y: 170, width: 0, height: 80, rx: 10, fill: V, "fill-opacity": .28, stroke: V, "stroke-width": 1.5 }, g);
      var cach = mk("rect", { x: 60, y: 185, width: 0, height: 50, rx: 8, fill: G, class: "glow-c" }, g);
      var l1 = mk("text", { x: 60, y: 290, class: "lbl", fill: "#cbb8ff" }, g, "");
      var l2 = mk("text", { x: 60, y: 320, class: "lbl", fill: G }, g, "");
      var sv = mk("text", { x: 280, y: 440, "text-anchor": "middle", fill: G, "font-size": 40, "font-weight": 800, class: "glow-c", opacity: 0 }, g, gbp(c.saving_gbp));
      mk("text", { x: 280, y: 470, "text-anchor": "middle", class: "lbl-s" }, g, "saved with caching switched on, same answers");
      vis.s5 = function (p) {
        var r = ease(seg(p, .08, .3)), share = c.billed_as_cached_share + (c.repeated_input_share * .9 - c.billed_as_cached_share) * ease(seg(p, .5, .8));
        rep.setAttribute("width", 440 * c.repeated_input_share * r);
        cach.setAttribute("width", 440 * share * seg(p, .2, .3));
        l1.textContent = "Repeats every time: " + Math.round(c.repeated_input_share * 100) + "%";
        l2.textContent = "Billed at the cached rate: " + Math.round(share * 100) + "%" + (p > .5 ? " (with caching on)" : "");
        sv.setAttribute("opacity", seg(p, .7, .8));
      };
    })();

    /* 06 runaway agent: daily cost with the spike */
    (function () {
      var g = $("#v6"), a = D.agent_daily, max = Math.max.apply(null, a.map(function (r) { return r.cost; })), n = a.length;
      var X = function (i) { return 50 + 460 * i / (n - 1); }, Y = function (v) { return 420 - 300 * v / max; };
      mk("line", { x1: 50, x2: 510, y1: 420, y2: 420, stroke: INK }, g);
      mk("text", { x: 50, y: 446, class: "lbl-s" }, g, "17 Aug");
      mk("text", { x: 510, y: 446, "text-anchor": "end", class: "lbl-s" }, g, "11 Oct");
      mk("text", { x: 50, y: 90, class: "lbl-s" }, g, "Claims investigation agent · daily cost (£)");
      var line = mk("polyline", { fill: "none", stroke: C, "stroke-width": 2.5 }, g), pts = a.map(function (r, i) { return X(i) + "," + Y(r.cost); });
      var spikeIdx = a.map(function (r, i) { return r.date >= D.findings.runaway.start && r.date <= D.findings.runaway.end ? i : -1; }).filter(function (i) { return i >= 0; });
      var band = mk("rect", { x: X(spikeIdx[0]) - 8, y: 100, width: X(spikeIdx[spikeIdx.length - 1]) - X(spikeIdx[0]) + 16, height: 320, fill: HOT, "fill-opacity": .12, opacity: 0 }, g);
      var lab = mk("text", { x: X(spikeIdx[0]) + 30, y: 130, class: "lbl", fill: HOT, opacity: 0 }, g, D.findings.runaway.peak_ratio + "× normal cost per task");
      var cap = mk("line", { x1: 50, x2: 510, y1: Y(60), y2: Y(60), stroke: G, "stroke-width": 1.5, "stroke-dasharray": "6 6", opacity: 0 }, g);
      var capl = mk("text", { x: 505, y: Y(60) - 8, "text-anchor": "end", class: "lbl-s", fill: G, opacity: 0 }, g, "a daily cap stops it on day one");
      vis.s6 = function (p) {
        var k = Math.max(2, Math.round(ease(seg(p, .05, .55)) * n));
        line.setAttribute("points", pts.slice(0, k).join(" "));
        var on = k > spikeIdx[0] ? 1 : 0;
        band.setAttribute("opacity", on); lab.setAttribute("opacity", on);
        cap.setAttribute("opacity", seg(p, .65, .75)); capl.setAttribute("opacity", seg(p, .65, .75));
      };
    })();

    /* 07 flip card: consumption -> value */
    (function () {
      var g = $("#v7"), vt = D.findings.value_nov_total, card = mk("g", {}, g), front = mk("g", {}, card), back = mk("g", { opacity: 0 }, card);
      mk("rect", { x: 60, y: 140, width: 440, height: 240, rx: 22, fill: "rgba(17,15,31,.95)", stroke: V, "stroke-width": 2, class: "glow-c" }, front);
      mk("text", { x: 280, y: 190, "text-anchor": "middle", class: "lbl-s" }, front, "NOVEMBER · CONSUMPTION");
      mk("text", { x: 280, y: 275, "text-anchor": "middle", fill: "#fff", "font-size": 54, "font-weight": 800, class: "glow-v" }, front, Math.round(D.nov_tokens / 1e6) + " million");
      mk("text", { x: 280, y: 320, "text-anchor": "middle", class: "lbl" }, front, "tokens used");
      mk("rect", { x: 60, y: 140, width: 440, height: 240, rx: 22, fill: "rgba(11,22,20,.95)", stroke: G, "stroke-width": 2, class: "glow-c" }, back);
      mk("text", { x: 280, y: 185, "text-anchor": "middle", class: "lbl-s" }, back, "NOVEMBER · VALUE");
      [[150, vt.outcomes.toLocaleString("en-GB"), "tasks done"], [280, vt.hours_freed.toLocaleString("en-GB"), "staff hours freed"], [410, gbp(vt.ai_cost), "spent on AI"]].forEach(function (c) {
        mk("text", { x: c[0], y: 270, "text-anchor": "middle", fill: "#fff", "font-size": 30, "font-weight": 800 }, back, c[1]);
        mk("text", { x: c[0], y: 300, "text-anchor": "middle", class: "lbl-s" }, back, c[2]);
      });
      mk("text", { x: 280, y: 350, "text-anchor": "middle", class: "lbl-s", fill: G }, back, "Customer chat: 4.6p per enquiry vs £3.61 by hand");
      var flip = 0;
      vis.s7 = function (p) {
        var target = p > .42 ? 1 : 0; flip += (target - flip) * (reduce ? 1 : .08);
        var sx = Math.abs(Math.cos(flip * Math.PI));
        card.setAttribute("transform", "translate(280 0) scale(" + Math.max(sx, .02) + " 1) translate(-280 0)");
        front.setAttribute("opacity", flip < .5 ? 1 : 0); back.setAttribute("opacity", flip >= .5 ? 1 : 0);
      };
    })();

    /* 08 forecast */
    (function () {
      var g = $("#v8"), mo = D.months.map(function (m) { var s = D.series.filter(function (r) { return r.month === m; }).reduce(function (a, r) { return a + r.cost; }, 0); return { m: m, v: s }; });
      var fc = D.findings.forecast.rows, n = mo.length, all = n + fc.length, max = 2800;
      var X = function (i) { return 50 + 470 * i / (all - 1); }, Y = function (v) { return 430 - 320 * v / max; };
      [0, 1000, 2000].forEach(function (v) { mk("line", { x1: 50, x2: 520, y1: Y(v), y2: Y(v), stroke: "#2b2548" }, g); mk("text", { x: 44, y: Y(v) + 4, "text-anchor": "end", class: "lbl-s" }, g, gbp(v)); });
      mo.forEach(function (r, i) { mk("rect", { x: X(i) - 12, y: Y(r.v), width: 24, height: 430 - Y(r.v), rx: 4, fill: V, "fill-opacity": .75 }, g); });
      mk("text", { x: X(0), y: 456, "text-anchor": "middle", class: "lbl-s" }, g, "Jan");
      mk("text", { x: X(n - 1), y: 456, "text-anchor": "middle", class: "lbl-s" }, g, "Nov");
      mk("text", { x: X(all - 1), y: 456, "text-anchor": "middle", class: "lbl-s" }, g, "Mar");
      var tr = mk("polyline", { fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-dasharray": "7 6" }, g), op = mk("polyline", { fill: "none", stroke: G, "stroke-width": 3, class: "glow-c" }, g);
      var pT = [[X(n - 1), Y(mo[n - 1].v)]].concat(fc.map(function (r, i) { return [X(n + i), Y(r.trend)]; })), pO = [[X(n - 1), Y(mo[n - 1].v)]].concat(fc.map(function (r, i) { return [X(n + i), Y(r.optimised)]; }));
      var lt = mk("text", { x: X(all - 1), y: Y(fc[3].trend) - 14, "text-anchor": "end", class: "lbl", opacity: 0 }, g, "on trend " + gbp(fc[3].trend));
      var lo = mk("text", { x: X(all - 1), y: Y(fc[3].optimised) + 28, "text-anchor": "end", class: "lbl", fill: G, opacity: 0 }, g, "fixed " + gbp(fc[3].optimised));
      vis.s8 = function (p) {
        var kt = Math.round(ease(seg(p, .15, .4)) * (pT.length - 1)), ko = Math.round(ease(seg(p, .45, .7)) * (pO.length - 1));
        tr.setAttribute("points", pT.slice(0, kt + 1).join(" ")); op.setAttribute("points", pO.slice(0, ko + 1).join(" "));
        lt.setAttribute("opacity", kt >= 4 ? 1 : 0); lo.setAttribute("opacity", ko >= 4 ? 1 : 0);
      };
    })();

    /* 09 pipeline */
    (function () {
      var g = $("#v9"), steps = [["Simulated usage", "Python generator"], ["Real prices", "list prices, FX, ONS pay"], ["SQLite", "SQL views price every row"], ["Python analysis", "routing, caching, anomalies"], ["Dashboard", "plain JavaScript"]], els = [];
      steps.forEach(function (s, i) {
        var y = 70 + i * 92, e = mk("g", { opacity: .15 }, g);
        mk("rect", { x: 120, y: y, width: 320, height: 64, rx: 14, fill: "rgba(17,15,31,.95)", stroke: PAL[i % 4], "stroke-width": 2, class: "glow-c" }, e);
        mk("text", { x: 280, y: y + 28, "text-anchor": "middle", class: "lbl" }, e, s[0]);
        mk("text", { x: 280, y: y + 48, "text-anchor": "middle", class: "lbl-s" }, e, s[1]);
        if (i < steps.length - 1) mk("line", { x1: 280, x2: 280, y1: y + 64, y2: y + 92, stroke: INK, "stroke-width": 2 }, e);
        els.push(e);
      });
      vis.s9 = function (p) { els.forEach(function (e, i) { e.setAttribute("opacity", .15 + .85 * seg(p, .05 + i * .1, .15 + i * .1)); }); };
    })();
  }
  function hex(cx, cy, r) { var s = []; for (var i = 0; i < 6; i++) { var a = Math.PI / 3 * i; s.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1)); } return s.join(" "); }

  /* ---------- hero: streaming token chips ---------- */
  var hero = $("#heroFx"), hctx = hero.getContext("2d"), frags = ["£", "tok", "en", " claims", " cost", " value", "Σ", " budget", " cache", " route", " model", " £0.05", " hours", "%", " spend"], chips = [];
  function sizeHero() { var r = hero.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); hero.width = r.width * d; hero.height = r.height * d; hctx.setTransform(d, 0, 0, d, 0, 0); hero.w = r.width; hero.h = r.height; }
  sizeHero();
  for (var i = 0; i < 60; i++) chips.push({ x: Math.random() * hero.w, y: Math.random() * hero.h, z: Math.random() * .8 + .2, s: frags[i % frags.length], c: PAL[i % 4] });
  function drawHero(t) {
    hctx.clearRect(0, 0, hero.w, hero.h);
    chips.forEach(function (k) {
      if (!reduce) k.x -= k.z * 0.9; if (k.x < -80) { k.x = hero.w + 20; k.y = Math.random() * hero.h; }
      hctx.globalAlpha = .12 + k.z * .35;
      hctx.font = (11 + k.z * 12) + "px ui-monospace, Menlo, Consolas, monospace";
      var w = hctx.measureText(k.s).width + 14, h = 10 + k.z * 16;
      hctx.strokeStyle = k.c; hctx.lineWidth = 1;
      hctx.beginPath(); hctx.roundRect ? hctx.roundRect(k.x, k.y, w, h, 5) : hctx.rect(k.x, k.y, w, h); hctx.stroke();
      hctx.fillStyle = k.c; hctx.fillText(k.s, k.x + 7, k.y + h * .72);
    });
    hctx.globalAlpha = 1;
  }

  /* ---------- scroll engine ---------- */
  var scenes = Array.prototype.slice.call(document.querySelectorAll(".scene"));
  var dots = $("#dots"), counter = $("#counter b"), prog = $("#prog");
  scenes.forEach(function (s, i) {
    var a = document.createElement("a"); a.href = "#" + s.id; a.innerHTML = "<span>" + String(i + 1).padStart(2, "0") + " · " + s.dataset.title + "</span>";
    a.setAttribute("aria-label", "Go to section " + (i + 1) + ": " + s.dataset.title); dots.appendChild(a);
  });
  var dotEls = dots.querySelectorAll("a");

  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -12% 0px", threshold: .12 });
  document.querySelectorAll(".reveal").forEach(function (el) { if (reduce) el.classList.add("in"); else io.observe(el); });

  var t0 = performance.now();
  function frame(now) {
    var t = reduce ? 2 : (now - t0) / 1000, vh = window.innerHeight, current = -1;
    var doc = document.documentElement, max = doc.scrollHeight - vh;
    prog.style.width = (max > 0 ? window.scrollY / max * 100 : 0) + "%";
    if (hero.getBoundingClientRect().bottom > 0) drawHero(t);
    scenes.forEach(function (s, i) {
      var r = s.getBoundingClientRect();
      if (r.top < vh * .5 && r.bottom > vh * .5) current = i;
      if (r.bottom < -50 || r.top > vh + 50) return;
      var p = clamp((vh * .5 - r.top) / r.height);
      var z = reduce ? 1 : ease(seg(p, 0, .08)) * (1 - .5 * seg(p, .94, 1));
      s.querySelector(".frame").style.setProperty("--z", z.toFixed(3));
      if (vis[s.id]) vis[s.id](p, t);
    });
    counter.textContent = String(current + 1).padStart(2, "0");
    dotEls.forEach(function (d, i) { d.classList.toggle("on", i === current); });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener("resize", sizeHero);
})();

/* Click ripple: neon rings and sparks wherever the visitor left-clicks */
(function () {
  "use strict";
  if (window.__ripple) return; window.__ripple = true;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var css = document.createElement("style");
  css.textContent =
    ".rp{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:9999}" +
    ".rp i{position:absolute;left:0;top:0;border-radius:50%;transform:translate(-50%,-50%) scale(0);}" +
    ".rp .r1{width:120px;height:120px;border:2px solid #22e4ff;box-shadow:0 0 18px #22e4ff,inset 0 0 12px rgba(34,228,255,.5);animation:rpRing .65s cubic-bezier(.2,.7,.3,1) forwards}" +
    ".rp .r2{width:120px;height:120px;border:1.5px solid #9d6bff;box-shadow:0 0 14px #9d6bff;animation:rpRing .8s .08s cubic-bezier(.2,.7,.3,1) forwards}" +
    ".rp .dot{width:10px;height:10px;background:radial-gradient(circle,#fff,#9d6bff 60%,transparent 70%);animation:rpDot .45s ease-out forwards}" +
    ".rp .s{width:4px;height:4px;background:#fff;box-shadow:0 0 6px var(--c);animation:rpSpark .55s ease-out forwards}" +
    "@keyframes rpRing{0%{transform:translate(-50%,-50%) scale(0);opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}" +
    "@keyframes rpDot{0%{transform:translate(-50%,-50%) scale(.4);opacity:1}100%{transform:translate(-50%,-50%) scale(2.4);opacity:0}}" +
    "@keyframes rpSpark{0%{transform:translate(-50%,-50%);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.3);opacity:0}}";
  document.head.appendChild(css);
  document.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    var w = document.createElement("div");
    w.className = "rp"; w.setAttribute("aria-hidden", "true");
    w.style.left = e.clientX + "px"; w.style.top = e.clientY + "px";
    var html = "<i class='r1'></i><i class='r2'></i><i class='dot'></i>";
    for (var k = 0; k < 8; k++) {
      var a = k / 8 * Math.PI * 2 + Math.random() * .4, d = 26 + Math.random() * 22;
      html += "<i class='s' style='--dx:" + (Math.cos(a) * d).toFixed(1) + "px;--dy:" + (Math.sin(a) * d).toFixed(1) + "px;--c:" + (k % 2 ? "#9d6bff" : "#22e4ff") + "'></i>";
    }
    w.innerHTML = html;
    document.body.appendChild(w);
    setTimeout(function () { w.remove(); }, 950);
  }, { passive: true });
})();
