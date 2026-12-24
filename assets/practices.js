(function () {
  "use strict";
  var PAGE = 50, NCOL = 15;
  var all = [], shown = PAGE, col = {};
  var sortKey = null, sortDir = null;
  var el = function (id) { return document.getElementById(id); };
  var q = el("q"), icbSel = el("icb"), szSel = el("szf"), rows = el("rows"), count = el("count"), more = el("more");
  var sizeCuts = [0, 0];   // list-size quarters, set when the data loads
  var FILTERS = [["bpf", "bp"], ["dmf", "hba1c"], ["ctf", "cont"], ["cff", "conf"]].map(function (f) { return { node: el(f[0]), p: f[1] }; });

  var MEASURES = {
    bp: { label: "Blood pressure control", what: "Controlled, 2023-24 to 2025-26", pct: "bp_control_pct" },
    hba1c: { label: "Diabetes control", what: "Controlled, 2023-24 to 2025-26", pct: "hba1c_control_pct" },
    cont: { label: "Continuity: sees their preferred professional", what: "Patients saying yes, 2024 to 2026", pct: "cont_pct" },
    conf: { label: "Confidence managing their health", what: "Patients saying yes, 2024 to 2026", pct: "conf_pct" },
    supp: { label: "Enough support from local services (shown, not counted)", what: "Patients saying yes, 2024 to 2026", pct: "supp_pct" }
  };

  var CONDITIONS = [
    ["found_high_blood_pressure", "High blood pressure"],
    ["found_diabetes", "Diabetes"],
    ["found_coronary_heart_disease", "Coronary heart disease"],
    ["found_stroke_tia", "Stroke and TIA"],
    ["found_atrial_fibrillation", "Atrial fibrillation"],
    ["found_copd", "COPD"],
    ["found_asthma", "Asthma"],
    ["found_dementia", "Dementia"]
  ];

  // Column sorts. "first" is the direction of the first click; empty values always go last.
  var SORTS = {
    name: { col: "practice_name", text: true, first: "asc", label: "practice name", asc: "A to Z", desc: "Z to A" },
    list: { col: "registered_patients", first: "desc", label: "registered patients", asc: "smallest first", desc: "largest first" },
    count: { summary: true, first: "desc", label: "summary", desc: "most measures above expected first", asc: "most measures below expected first" },
    bp: { col: "bp_gap_points", cat: "bp_category", first: "desc", label: "blood pressure control", asc: "lowest first", desc: "highest first" },
    hba1c: { col: "hba1c_gap_points", cat: "hba1c_category", first: "desc", label: "diabetes control", asc: "lowest first", desc: "highest first" },
    cont: { col: "cont_gap_points", cat: "cont_category", first: "desc", label: "continuity", asc: "lowest first", desc: "highest first" },
    conf: { col: "conf_gap_points", cat: "conf_category", first: "desc", label: "confidence", asc: "lowest first", desc: "highest first" },
    frailty: { frailty: true, first: "desc", label: "frailty measures", desc: "most above expected first", asc: "most below expected first" },
    frail_bp80: { fcol: "bp80", first: "desc", label: "blood pressure at 80 and over (frailty)", asc: "lowest first", desc: "highest first" },
    frail_dmf: { fcol: "dmf", first: "desc", label: "diabetes control with frailty (frailty)", asc: "lowest first", desc: "highest first" },
    frail_dem: { fcol: "dem", first: "desc", label: "dementia care plan reviewed (frailty)", asc: "lowest first", desc: "highest first" },
    frail_shing: { fcol: "shing", first: "desc", label: "shingles vaccine by 80 (frailty)", asc: "lowest first", desc: "highest first" },
    frail_cplan: { fcol: "cplan", first: "desc", label: "agreed a care plan (frailty)", asc: "lowest first", desc: "highest first" },
    frail_fasm: { fcol: "fasm", first: "desc", label: "frailty identified and recorded (frailty)", asc: "lowest first", desc: "highest first" }
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function v(r, name) { return r[col[name]]; }
  function signed(x) { return x == null ? "" : (x > 0 ? "+" : "") + x.toFixed(1); }
  function pct(x) { return x == null ? "" : x.toFixed(1) + "%"; }
  function KEY(r) { return v(r, "practice_code"); }
  // Frailty measures: shown beside the main four, not counted in the summary (data/frailty.json).
  var FRAIL = [
    ["bp80", "Blood pressure at 80 and over", "150/90 or less, 2023-24 to 2025-26"],
    ["dmf", "Diabetes control with moderate or severe frailty", "HbA1c 75 or less, 2023-24 to 2025-26"],
    ["dem", "Dementia care plan reviewed", "In the past year, 2023-24 to 2025-26"],
    ["shing", "Shingles vaccine by 80", "Turned 80 in the year, vaccinated at 70 to 79"],
    ["cplan", "Agreed a care plan", "Patients with conditions saying yes, 2024 to 2026"],
    ["fasm", "Frailty identified and recorded, 65 and over", "Frailty assessment done, 2023-24 to 2025-26"]
  ];
  // Care home residents: shown separately, not counted (network contract, average of 2022-23 to 2024-25; the series ended in March 2025).
  var FCARE = [
    ["chpd", "Preferred place of death recorded", "Care home residents, 2022-23 to 2024-25", true],
    ["chdr", "On the dementia register", "Care home residents, 2022-23 to 2024-25", false]
  ];
  var FCONTEXT = [
    ["frec", "Frailty recorded among people with diabetes, 2023-24 to 2025-26"],
    ["pall", "Palliative care register, share of the list, 2023-24 to 2025-26"]
  ];
  var frail = {}, fcol = {};
  function fv(r, name) { var x = frail[KEY(r)]; return x ? x[fcol[name]] : null; }
  function frailMeasureCell(r, p) {
    var g = fv(r, p + "_gap_points"), cat = fv(r, p + "_category");
    if (g == null) return '<span class="sub">' + esc(cat || "No result") + '</span>';
    return '<span class="num">' + signed(g) + '</span><br><span class="chip ' + chipClass(cat) + '">' + esc(cat) + '</span>';
  }
  function frailCell(r) {
    var n = fv(r, "frailty_measured"), a = fv(r, "frailty_above"), b = fv(r, "frailty_below");
    if (!n) return '<span class="sub">No results</span>';
    return '<span class="chip ' + (a ? "above" : "close") + '">' + a + ' above</span> <span class="chip ' + (b ? "below" : "close") + '">' + b + " below</span>" +
      '<br><span class="sub">of ' + n + " measured</span>";
  }
  function frailHtml(r) {
    if (!frail[KEY(r)]) return "<h4>Frailty measures (shown, not counted)</h4><p class='sub'>Not available.</p>";
    var rows = FRAIL.map(function (m) {
      var p = m[0], a = fv(r, p + "_pct"), cat = fv(r, p + "_category");
      if (a == null) return "<tr><td>" + m[1] + "<br><span class='sub'>" + m[2] + "</span></td><td class='num' colspan='4'>" + esc(cat || "Not available") + "</td></tr>";
      var ya = fv(r, p + "_years_above_of_3");
      return "<tr><td>" + m[1] + "<br><span class='sub'>" + m[2] + "</span></td><td class='num'>" + pct(a) + "</td><td class='num'>" + pct(fv(r, p + "_expected_pct")) + "</td>" +
        "<td class='num'>" + signed(fv(r, p + "_gap_points")) + " <span class='sub'>(" + signed(fv(r, p + "_gap_low")) + " to " + signed(fv(r, p + "_gap_high")) + ")</span>" +
        (ya == null ? "" : "<br><span class='sub'>" + ya + " of 3 years above</span>") + "</td>" +
        "<td class='num'><span class='chip " + chipClass(cat) + "'>" + esc(cat) + "</span></td></tr>";
    }).join("");
    var ctx = FCONTEXT.map(function (m) {
      var a = fv(r, m[0] + "_pct"), e = fv(r, m[0] + "_expected_pct");
      return "<tr><td>" + m[1] + "</td><td class='num'>" + (a == null ? "Not available" : pct(a)) + "</td><td class='num'>" + (e == null ? "" : pct(e)) + "</td><td class='num' colspan='2'><span class='sub'>Context, no label</span></td></tr>";
    }).join("");
    var care = FCARE.map(function (m) {
      var p = m[0], a = fv(r, p + "_pct"), cat = fv(r, p + "_category");
      if (a == null) return "<tr><td>" + m[1] + "<br><span class='sub'>" + m[2] + "</span></td><td class='num' colspan='4'>" + esc(cat || "Not available") + "</td></tr>";
      return "<tr><td>" + m[1] + "<br><span class='sub'>" + m[2] + "</span></td><td class='num'>" + pct(a) + "</td><td class='num'>" + pct(fv(r, p + "_expected_pct")) + "</td>" +
        "<td class='num'>" + signed(fv(r, p + "_gap_points")) + " <span class='sub'>(" + signed(fv(r, p + "_gap_low")) + " to " + signed(fv(r, p + "_gap_high")) + ")</span></td>" +
        "<td class='num'>" + (m[3] ? "<span class='chip " + chipClass(cat) + "'>" + esc(cat) + "</span>" : "<span class='sub'>Context, no label</span>") + "</td></tr>";
    }).join("");
    return "<h4>Frailty measures (shown, not counted in the summary)</h4><table class='frail'>" +
      "<tr><td></td><td class='num sub'>Actual</td><td class='num sub'>Expected</td><td class='num sub'>Difference (95% range)</td><td class='num sub'>Result</td></tr>" +
      rows + ctx + "</table><p class='sub'>Same rules as the main measures. The frailty count covers four of the six: blood pressure at 80 and over repeats blood pressure control, and the dementia review is the same activity as the dementia care plan on the Pathway page, reported in two publications (QOF DEM004 and the dementia publication), so neither is counted. Frailty identified and recorded is counted, but it partly reflects how much frailty a practice finds and codes, not only the care given. Frailty recorded and the palliative care register are recording measures, so higher is not simply better: coding frailty also allows the easier HbA1c target. See the <a href='method.html#frailty'>method</a>.</p>" +
      "<h4>Care home residents (shown separately, not counted)</h4><table class='frail'>" +
      "<tr><td></td><td class='num sub'>Actual</td><td class='num sub'>Expected</td><td class='num sub'>Difference (95% range)</td><td class='num sub'>Result</td></tr>" +
      care + "</table><p class='sub'>An average over 2022-23 to 2024-25 from the network contract, which stopped publishing these in March 2025, so these are the last figures there will be. The share on the dementia register reflects which care homes a practice looks after, not the quality of care, so it is context with no label. Only practices with 20 or more care home residents are shown. Labels allow for small numbers and need three years, so a range that sits below zero can still read close to expected.</p>";
  }
  function chipClass(cat) {
    if (cat === "Above expected") return "above";
    if (cat === "Below expected") return "below";
    if (cat && cat.indexOf("Uncertain") === 0) return "warn";
    return "close";
  }
  function band(x) {
    if (x == null) return "Not available";
    if (x < 0.75) return "Much lower than expected";
    if (x < 0.9) return "Lower than expected";
    if (x <= 1.1) return "About as expected";
    if (x <= 1.25) return "Higher than expected";
    return "Much higher than expected";
  }
  function summaryCell(r) {
    var n = v(r, "measures_with_result"), a = v(r, "measures_above"), b = v(r, "measures_below");
    if (!n) return '<span class="sub">No results</span>';
    return '<span class="chip ' + (a ? "above" : "close") + '">' + a + ' above</span> <span class="chip ' + (b ? "below" : "close") + '">' + b + " below</span>" +
      '<br><span class="sub">of ' + n + " measured</span>";
  }
  function actualLine(r, p) {   // recorded and expected beside the gap
    var a = v(r, MEASURES[p].pct), e = v(r, p + "_expected_pct");
    return a == null || e == null ? "" : '<br><span class="sub num">' + pct(a) + " against " + pct(e) + " expected</span>";
  }
  function measureCell(r, p) {
    var gap = v(r, p + "_gap_points"), cat = v(r, p + "_category");
    if (gap == null) return '<span class="chip close">' + esc(cat || "Not available") + "</span>";
    return '<span class="num">' + signed(gap) + '</span> <span class="sub num">(' + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) +
      ')</span>' + actualLine(r, p) + '<br><span class="chip ' + chipClass(cat) + '">' + esc(cat) + "</span>";
  }
  function measureTable(r, p) {
    var m = MEASURES[p], actual = v(r, m.pct);
    if (actual == null) return "<h4>" + m.label + "</h4><p class='sub'>Too few patients or responses to show.</p>";
    var ya = v(r, p + "_years_above_of_3");
    return "<h4>" + m.label + "</h4><table>" +
      "<tr><td>" + m.what + "</td><td class='num'>" + pct(actual) + "</td></tr>" +
      "<tr><td>Expected for its patients</td><td class='num'>" + pct(v(r, p + "_expected_pct")) + "</td></tr>" +
      "<tr><td>Difference (95% range)</td><td class='num'>" + signed(v(r, p + "_gap_points")) + " (" + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) + ")</td></tr>" +
      "<tr><td>Years above expected</td><td class='num'>" + (ya == null ? "" : ya + " of 3") + "</td></tr>" +
      "<tr><td>Result</td><td class='num'>" + esc(v(r, p + "_category")) + "</td></tr>" +
      "</table>";
  }
  function contextTable(r) {
    function row(label, a, e) {
      return "<tr><td>" + label + "</td><td class='num'>" + (a == null ? "Not available" : pct(a) + (e == null ? "" : " (expected " + pct(e) + ")")) + "</td></tr>";
    }
    return "<h4>Health and frailty, for context (not counted)</h4><table>" +
      row("Day-to-day activities limited a lot by a condition, 2024 to 2026", v(r, "limited_a_lot_pct"), v(r, "limited_a_lot_expected_pct")) +
      row("Living with frailty (two or more problems), 2026", v(r, "frailty_2026_pct"), v(r, "frailty_2026_expected_pct")) +
      "</table><p class='sub'>Shares of survey respondents. Higher than expected means patients report more ill health than similar populations do.</p>";
  }
  var cvd = {}, ccol = {}, CVDM = [], CVDR = [];
  function cv(r, name) { var x = cvd[KEY(r)]; return x ? x[ccol[name]] : null; }
  function cvdHtml(r) {
    if (!cvd[KEY(r)]) return "";
    var rows = CVDM.map(function (m) { var g = cv(r, m[0] + "_gap"), i = cv(r, m[0] + "_result"), c = i == null ? null : CVDR[i];
      return "<tr><td>" + esc(m[1]) + "</td><td class='num'>" + (g == null ? "" : signed(g)) + "</td><td>" + (c ? '<span class="chip ' + chipClass(c) + '">' + esc(c) + "</span>" : "Not available") + "</td></tr>"; }).join("");
    return "<h4>Statins and anticoagulation (shown, not counted)</h4><p class='sub'>CVDPREVENT audit, 2023-24 to 2025-26, points against what similar practices record. These are the same six measures shown for each neighbourhood. On the <a href='pathway.html?level=practice#" + esc(KEY(r)) + "'>Pathway page</a> they count as two families, statins and anticoagulation, with one vote each.</p>" +
      "<table class='simple'><thead><tr><th>Measure</th><th class='num'>Points against expected</th><th>Result</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }
  function detailHtml(r) {
    var reg = "<h4>Disease found: on the register against expected, 2025-26</h4><table>" + CONDITIONS.map(function (c) {
      var x = v(r, c[0]);
      return "<tr><td>" + c[1] + "</td><td class='num'>" + (x == null ? "" : x.toFixed(2) + " &middot; ") + band(x) + "</td></tr>";
    }).join("") + "</table><p class='sub'>Higher is not simply better: see the method.</p>";
    var lab = v(r, "lab_issue_flag") ? "<p class='sub'><strong>Note:</strong> this practice may use a laboratory affected by the HbA1c analyser issue, so its diabetes result is uncertain and not counted.</p>" : "";
    var conf = v(r, "conf_category") === "Close to expected" ? "<p class='sub'>Confidence rarely differs clearly at single-practice level: see the method.</p>" : "";
    return '<div class="detailgrid">' +
      "<div>" + measureTable(r, "bp") + "</div>" +
      "<div>" + measureTable(r, "hba1c") + lab + "</div>" +
      "<div>" + measureTable(r, "cont") + "</div>" +
      "<div>" + measureTable(r, "conf") + conf + "</div>" +
      "<div>" + measureTable(r, "supp") + "</div>" +
      "<div>" + contextTable(r) + "</div>" +
      "<div>" + reg + "</div>" +
      "<div class='wide'>" + frailHtml(r) + "</div>" +
      (cvd[KEY(r)] ? "<div class='wide'>" + cvdHtml(r) + "</div>" : "") + "</div>";
  }
  function sizeBand(r) { var x = v(r, "registered_patients") || 0; return x < sizeCuts[0] ? "small" : x > sizeCuts[1] ? "large" : "middle"; }
  var SIZE_LABEL = { small: "smaller quarter", middle: "middle half", large: "larger quarter" };
  function matches(r, terms, icb) {
    if (icb && v(r, "icb") !== icb) return false;
    if (szSel.value && sizeBand(r) !== szSel.value) return false;
    for (var i = 0; i < FILTERS.length; i++) {
      var f = FILTERS[i];
      if (f.node.value && v(r, f.p + "_category") !== f.node.value) return false;
    }
    if (!terms) return true;
    var hay = (v(r, "practice_name") + " " + v(r, "practice_code") + " " + v(r, "pcn") + " " + v(r, "icb")).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }
  function sortValue(r, s) {
    if (s.cat) {
      var c = v(r, s.cat);
      if (c && c.indexOf("Uncertain") === 0) return null;   // laboratory issue: shown, but sorted after reliable results
    }
    return v(r, s.col);
  }
  function compare(s, dir) {
    if (s.fcol) {
      var sg = dir === "asc" ? 1 : -1, k = s.fcol + "_gap_points";
      return function (a, b) { var x = fv(a, k), y = fv(b, k); if (x == null || y == null) return (x == null) - (y == null); return sg * (x - y); };
    }
    if (s.frailty) {
      var f1 = dir === "desc" ? "frailty_above" : "frailty_below", f2 = dir === "desc" ? "frailty_below" : "frailty_above";
      return function (a, b) {
        var x = fv(a, f1), y = fv(b, f1);
        if (x == null || y == null) return (x == null) - (y == null);
        return (y - x) || (fv(a, f2) - fv(b, f2));
      };
    }
    if (s.summary) {
      var first = dir === "desc" ? "measures_above" : "measures_below", then = dir === "desc" ? "measures_below" : "measures_above";
      return function (a, b) { return (v(b, first) - v(a, first)) || (v(a, then) - v(b, then)); };
    }
    var sign = dir === "asc" ? 1 : -1;
    return function (a, b) {
      var x = sortValue(a, s), y = sortValue(b, s);
      if (x == null || y == null) return (x == null) - (y == null);
      return sign * (s.text ? String(x).localeCompare(String(y), "en-GB") : x - y);
    };
  }
  function render() {
    var terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var list = all.filter(function (r) { return matches(r, terms.length ? terms : null, icbSel.value); });
    if (sortKey) list.sort(compare(SORTS[sortKey], sortDir));
    count.textContent = list.length.toLocaleString("en-GB") + " of " + all.length.toLocaleString("en-GB") + " practices" +
      (sortKey ? ", sorted by " + SORTS[sortKey].label + ", " + SORTS[sortKey][sortDir] : "");
    var html = list.slice(0, shown).map(function (r, i) {
      var id = "d" + i;
      return "<tr>" +
        '<td><div class="pname">' + esc(v(r, "practice_name")) + ' <a class="sub" href="pathway.html?level=practice#' + esc(v(r, "practice_code")) + '">pathway</a></div><div class="sub">' + esc(v(r, "practice_code")) + " &middot; " + (String(v(r, "pcn")).toLowerCase() === "unallocated" ? "Not in a PCN" : "<a href='neighbourhoods.html?q=" + encodeURIComponent(v(r, "pcn")) + "'>" + esc(v(r, "pcn")) + "</a>") + "<br>" + esc(v(r, "icb")) + "</div></td>" +
        '<td class="num">' + (v(r, "registered_patients") || 0).toLocaleString("en-GB") + '<div class="sub">' + SIZE_LABEL[sizeBand(r)] + "</div></td>" +
        "<td>" + summaryCell(r) + "</td>" +
        "<td>" + measureCell(r, "bp") + "</td>" +
        "<td>" + measureCell(r, "hba1c") + "</td>" +
        "<td>" + measureCell(r, "cont") + "</td>" +
        "<td>" + measureCell(r, "conf") + "</td>" +
        "<td>" + frailCell(r) + "</td>" +
        "<td>" + frailMeasureCell(r, "bp80") + "</td>" +
        "<td>" + frailMeasureCell(r, "dmf") + "</td>" +
        "<td>" + frailMeasureCell(r, "dem") + "</td>" +
        "<td>" + frailMeasureCell(r, "shing") + "</td>" +
        "<td>" + frailMeasureCell(r, "cplan") + "</td>" +
        "<td>" + frailMeasureCell(r, "fasm") + "</td>" +
        '<td><button class="details" aria-expanded="false" aria-controls="' + id + '">Show</button></td>' +
        "</tr>" +
        '<tr class="detail" id="' + id + '" hidden><td colspan="' + NCOL + '">' + detailHtml(r) + "</td></tr>";
    }).join("");
    rows.innerHTML = html || '<tr><td colspan="' + NCOL + '">No practices match. Try a shorter search.</td></tr>';
    more.hidden = list.length <= shown;
    snapPadding();
  }
  rows.addEventListener("click", function (e) {
    var b = e.target.closest("button.details");
    if (!b) return;
    var d = el(b.getAttribute("aria-controls"));
    var open = d.hidden;
    d.hidden = !open;
    b.setAttribute("aria-expanded", String(open));
    b.textContent = open ? "Hide" : "Show";
  });
  var sortButtons = Array.prototype.slice.call(document.querySelectorAll("button.sort"));
  function showSort() {
    sortButtons.forEach(function (b) {
      var on = b.getAttribute("data-sort") === sortKey;
      b.setAttribute("data-dir", on ? sortDir : "");
      if (on) b.parentNode.setAttribute("aria-sort", sortDir === "asc" ? "ascending" : "descending");
      else b.parentNode.removeAttribute("aria-sort");
    });
  }
  sortButtons.forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.getAttribute("data-sort"), s = SORTS[key], other = s.first === "asc" ? "desc" : "asc";
      if (sortKey !== key) { sortKey = key; sortDir = s.first; }
      else if (sortDir === s.first) sortDir = other;
      else { sortKey = null; sortDir = null; }
      showSort();
      reset();
    });
  });
  function snapPadding() {
    var w = document.querySelector(".tablewrap"), th = document.querySelector("table.practices thead th");
    if (w && th) w.style.scrollPaddingLeft = th.offsetWidth + "px";
  }
  window.addEventListener("resize", snapPadding);
  function reset() { shown = PAGE; render(); }
  q.addEventListener("input", reset);
  [icbSel, szSel].concat(FILTERS.map(function (f) { return f.node; })).forEach(function (x) { x.addEventListener("change", reset); });
  more.addEventListener("click", function () { shown += PAGE; render(); });

  function loadFrailty(F, part) {
    if (!F || !F[part]) return;
    F[part].columns.forEach(function (c, i) { fcol[c] = i; });
    F[part].rows.forEach(function (x) { frail[x[fcol.code]] = x; });
  }
  Promise.all([fetch("data/practices.json").then(function (r) { return r.json(); }),
    fetch("data/frailty.json").then(function (r) { return r.json(); }).catch(function () { return null; }),
    fetch("data/cvd_practices.json").then(function (r) { return r.json(); }).catch(function () { return null; })]).then(function (res) {
    var data = res[0]; loadFrailty(res[1], "practices");
    if (res[2]) { CVDM = res[2].measures; CVDR = res[2].results; res[2].practices.columns.forEach(function (c, i) { ccol[c] = i; }); res[2].practices.rows.forEach(function (x) { cvd[x[0]] = x; }); }
    data.columns.forEach(function (c, i) { col[c] = i; });
    all = data.rows;
    var sizes = all.map(function (r) { return v(r, "registered_patients") || 0; }).sort(function (a, b) { return a - b; });
    sizeCuts = [sizes[Math.floor(sizes.length / 4)], sizes[Math.floor(3 * sizes.length / 4)]];
    var r100 = function (x) { return (Math.round(x / 100) * 100).toLocaleString("en-GB"); };
    szSel.insertAdjacentHTML("beforeend", '<option value="small">Smaller quarter (under ' + r100(sizeCuts[0]) + ' patients)</option>' +
      '<option value="middle">Middle half (' + r100(sizeCuts[0]) + ' to ' + r100(sizeCuts[1]) + ')</option>' +
      '<option value="large">Larger quarter (over ' + r100(sizeCuts[1]) + ' patients)</option>');
    var icbs = Array.from(new Set(all.map(function (r) { return v(r, "icb"); }))).sort();
    icbSel.insertAdjacentHTML("beforeend", icbs.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join(""));
    var params = new URLSearchParams(location.search);
    if (params.get("icb")) icbSel.value = params.get("icb");
    if (params.get("q")) q.value = params.get("q");
    render();
  }).catch(function () {
    count.textContent = "The results could not be loaded. Please try refreshing the page.";
  });
})();
