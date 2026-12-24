(function () {
  "use strict";
  var LEVEL = document.body.getAttribute("data-level");   // "pcn" or "icb"
  var IS_PCN = LEVEL === "pcn";
  var PAGE = 50, NCOL = IS_PCN ? 16 : 15;
  var all = [], members = {}, shown = PAGE, col = {};
  var sortKey = null, sortDir = null;
  var el = function (id) { return document.getElementById(id); };
  var q = el("q"), icbSel = el("icb"), rows = el("rows"), count = el("count"), more = el("more");
  var FILTERS = [["bpf", "bp_category"], ["dmf", "hba1c_category"], ["ctf", "cont_category"], ["cff", "conf_category"], ["dmd", "hba1c_direction"], ["bpd", "bp_direction"]]
    .map(function (f) { return { node: el(f[0]), key: f[1] }; }).filter(function (f) { return f.node; });
  var UNIT = IS_PCN ? "neighbourhoods" : "ICBs";

  var MEASURES = {
    bp: { label: "Blood pressure control", what: "Controlled, 2023-24 to 2025-26", pct: "bp_control_pct" },
    hba1c: { label: "Diabetes control", what: "Controlled, 2023-24 to 2025-26", pct: "hba1c_control_pct" },
    cont: { label: "Continuity: sees their preferred professional", what: "Patients saying yes, 2024 to 2026", pct: "cont_pct" },
    conf: { label: "Confidence managing their health", what: "Patients saying yes, 2024 to 2026", pct: "conf_pct" },
    supp: { label: "Enough support from local services (shown, not counted)", what: "Patients saying yes, 2024 to 2026", pct: "supp_pct" }
  };
  var SORTS = {
    name: { col: "name", text: true, first: "asc", label: "name", asc: "A to Z", desc: "Z to A" },
    practices: { col: "practices", first: "desc", label: "number of practices", asc: "fewest first", desc: "most first" },
    pcns: { col: "pcns", first: "desc", label: "number of neighbourhoods", asc: "fewest first", desc: "most first" },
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
  function KEY(r) { return v(r, "code"); }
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
  var cvd = {}, ccol = {}, CVDM = [];
  function cv(r, name) { var x = cvd[KEY(r)]; return x ? x[ccol[name]] : null; }
  function cvdCell(r) {   // draft: statins and anticoagulation, six measures shown as one family, not counted
    var n = cv(r, "cvd_measured"), a = cv(r, "cvd_above"), b = cv(r, "cvd_below");
    if (!n) return '<span class="sub">No results</span>';
    return '<span class="chip ' + (a ? "above" : "close") + '">' + a + ' above</span> <span class="chip ' + (b ? "below" : "close") + '">' + b + " below</span>" +
      '<br><span class="sub">of ' + n + " measured</span>";
  }
  function cvdHtml(r) {
    if (!cvd[KEY(r)]) return "";
    var rows = CVDM.map(function (m) { var g = cv(r, m[0] + "_gap"), c = cv(r, m[0] + "_result");
      return "<tr><td>" + esc(m[1]) + "</td><td class='num'>" + (g == null ? "" : signed(g)) + "</td><td>" + (c ? '<span class="chip ' + chipClass(c) + '">' + esc(c) + "</span>" : "Not available") + "</td></tr>"; }).join("");
    return "<h4>Statins and anticoagulation (shown, not counted)</h4><p class='sub'>CVDPREVENT audit, 2023-24 to 2025-26, points against what similar neighbourhoods record. These six passed both stages: they are steady enough to show where a place stands, and real change shows up in them. On the <a href='pathway.html'>Pathway page</a> they count as two families, statins and anticoagulation, with one vote each.</p>" +
      "<table class='simple'><thead><tr><th>Measure</th><th class='num'>Points against expected</th><th>Result</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }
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
  function chips(a, b, n) {
    if (!n) return '<span class="sub">No results</span>';
    return '<span class="chip ' + (a ? "above" : "close") + '">' + a + ' above</span> <span class="chip ' + (b ? "below" : "close") + '">' + b + " below</span>" +
      '<br><span class="sub">of ' + n + " measured</span>";
  }
  function summaryCell(r) { return chips(v(r, "measures_above"), v(r, "measures_below"), v(r, "measures_with_result")); }
  // Direction of travel (change against expected, 2023-24 to 2025-26): neighbourhoods only, and only where the data file carries it.
  function direction(r, p) { return col[p + "_direction"] == null ? null : v(r, p + "_direction"); }
  function dirClass(d) { return d === "Rising" ? "above" : d === "Slipping" ? "below" : "close"; }
  function actualLine(r, p) {   // recorded and expected beside the gap
    var a = v(r, MEASURES[p].pct), e = v(r, p + "_expected_pct");
    return a == null || e == null ? "" : '<br><span class="sub num">' + pct(a) + " against " + pct(e) + " expected</span>";
  }
  function measureCell(r, p) {
    var gap = v(r, p + "_gap_points"), cat = v(r, p + "_category");
    if (gap == null) return '<span class="chip ' + chipClass(cat) + '">' + esc(cat || "Not available") + "</span>";
    var d = direction(r, p);
    return '<span class="num">' + signed(gap) + '</span> <span class="sub num">(' + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) +
      ')</span>' + actualLine(r, p) + '<br><span class="chip ' + chipClass(cat) + '">' + esc(cat) + "</span>" +
      (d === "Rising" || d === "Slipping" || d === "No clear change" ? '<br><span class="sub">' + (p === "bp" ? "Direction (provisional):" : "Direction:") + '</span> <span class="chip ' + dirClass(d) + '">' + d + "</span>" : "");
  }
  function directionRows(r, p) {
    var d = direction(r, p);
    if (!d || d === "Not available" || d.indexOf("Uncertain") === 0) return "";
    if (d === "Not comparable") return "<tr><td>Direction, 2023-24 to 2025-26</td><td class='num'>Not comparable (its practices changed)</td></tr>";
    return "<tr><td>Against expected in 2023-24, then 2025-26</td><td class='num'>" + signed(v(r, p + "_start_gap_points")) + ", then " + signed(v(r, p + "_end_gap_points")) + "</td></tr>" +
      "<tr><td>Change beyond what its starting point predicts (95% range)</td><td class='num'>" + signed(v(r, p + "_change_points")) + " (" + signed(v(r, p + "_change_low")) + " to " + signed(v(r, p + "_change_high")) + ")</td></tr>" +
      "<tr><td>" + (p === "bp" ? "Direction (provisional; clearest moves only)" : "Direction") + "</td><td class='num'>" + esc(d) + "</td></tr>";
  }
  function measureTable(r, p) {
    var m = MEASURES[p], actual = v(r, m.pct);
    if (actual == null) return "<h4>" + m.label + "</h4><p class='sub'>" + esc(v(r, p + "_category") || "Not available") + ".</p>";
    var ya = v(r, p + "_years_above_of_3");
    return "<h4>" + m.label + "</h4><table>" +
      "<tr><td>" + m.what + "</td><td class='num'>" + pct(actual) + "</td></tr>" +
      "<tr><td>Expected for its patients</td><td class='num'>" + pct(v(r, p + "_expected_pct")) + "</td></tr>" +
      "<tr><td>Difference (95% range)</td><td class='num'>" + signed(v(r, p + "_gap_points")) + " (" + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) + ")</td></tr>" +
      "<tr><td>Years above expected</td><td class='num'>" + (ya == null ? "" : ya + " of 3") + "</td></tr>" +
      "<tr><td>Result</td><td class='num'>" + esc(v(r, p + "_category")) + "</td></tr>" +
      directionRows(r, p) +
      "</table>";
  }
  function contextTable(r) {
    function row(label, a, e) {
      return "<tr><td>" + label + "</td><td class='num'>" + (a == null ? "Not available" : pct(a) + (e == null ? "" : " (expected " + pct(e) + ")")) + "</td></tr>";
    }
    return "<h4>Health and frailty, for context (not counted)</h4><table>" +
      row("Day-to-day activities limited a lot by a condition, 2024 to 2026", v(r, "limited_a_lot_pct"), v(r, "limited_a_lot_expected_pct")) +
      row("Living with frailty (two or more problems), 2026", v(r, "frailty_2026_pct"), v(r, "frailty_2026_expected_pct")) +
      "</table><p class='sub'>Shares of survey respondents.</p>";
  }
  function membersHtml(r) {
    if (!IS_PCN) {
      var n = encodeURIComponent(v(r, "name"));
      return "<h4>Inside this ICB</h4><p><a href='neighbourhoods.html?icb=" + n + "'>Its " + v(r, "pcns") + " neighbourhoods</a> &middot; <a href='practices.html?icb=" + n + "'>its " + v(r, "practices") + " practices</a></p>";
    }
    var list = members[v(r, "code")] || [];
    return "<h4>Practices in this neighbourhood</h4><table>" + list.map(function (m) {
      return "<tr><td><a href='practices.html?q=" + encodeURIComponent(m[0]) + "'>" + esc(m[1]) + "</a> <span class='sub'>" + esc(m[0]) + "</span></td><td class='num'>" +
        (m[4] ? m[2] + " above, " + m[3] + " below, of " + m[4] : "No results") + "</td></tr>";
    }).join("") + "</table><p class='sub'>Each practice's summary, from the practice results page.</p>";
  }
  function detailHtml(r) {
    var ls = v(r, "lab_issue_share");
    var lab = ls ? "<p class='sub'><strong>Note:</strong> practices that may use a laboratory affected by the HbA1c analyser issue hold " + ls + "% of the diabetes patients here. Their results are left out of diabetes control.</p>" : "";
    return '<div class="detailgrid">' +
      "<div>" + membersHtml(r) + "</div>" +
      "<div>" + measureTable(r, "bp") + "</div>" +
      "<div>" + measureTable(r, "hba1c") + lab + "</div>" +
      "<div>" + measureTable(r, "cont") + "</div>" +
      "<div>" + measureTable(r, "conf") + "</div>" +
      "<div>" + measureTable(r, "supp") + "</div>" +
      "<div>" + contextTable(r) + "</div>" +
      "<div class='wide'>" + frailHtml(r) + "</div>" +
      (IS_PCN && cvd[KEY(r)] ? "<div class='wide'>" + cvdHtml(r) + "</div>" : "") + "</div>";
  }
  function matches(r, terms, icb) {
    if (icb && v(r, "icb") !== icb) return false;
    for (var i = 0; i < FILTERS.length; i++) {
      var f = FILTERS[i];
      if (f.node.value && v(r, f.key) !== f.node.value) return false;
    }
    if (!terms) return true;
    var hay = (v(r, "name") + " " + v(r, "code") + " " + v(r, "icb")).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }
  function sortValue(r, s) {
    if (s.cat) {
      var c = v(r, s.cat);
      if (c && c.indexOf("Uncertain") === 0) return null;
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
    var list = all.filter(function (r) { return matches(r, terms.length ? terms : null, icbSel ? icbSel.value : ""); });
    if (sortKey) list.sort(compare(SORTS[sortKey], sortDir));
    count.textContent = list.length.toLocaleString("en-GB") + " of " + all.length.toLocaleString("en-GB") + " " + UNIT +
      (sortKey ? ", sorted by " + SORTS[sortKey].label + ", " + SORTS[sortKey][sortDir] : "");
    var html = list.slice(0, shown).map(function (r, i) {
      var id = "d" + i;
      var nameCell = IS_PCN
        ? '<td><div class="pname">' + esc(v(r, "name")) + ' <a class="sub" href="pathway.html#' + esc(v(r, "code")) + '">pathway</a></div><div class="sub">' + esc(v(r, "code")) + "<br>" + esc(v(r, "icb")) + "</div></td>"
        : '<td><div class="pname">' + esc(v(r, "name")) + "</div></td>";
      return "<tr>" + nameCell +
        (IS_PCN
          ? '<td class="num">' + v(r, "practices") + "</td>" + '<td class="num">' + (v(r, "registered_patients") || 0).toLocaleString("en-GB") + "</td>"
          : '<td class="num">' + (v(r, "registered_patients") || 0).toLocaleString("en-GB") + '<div class="sub">' + v(r, "practices") + " practices &middot; " + v(r, "pcns") + " neighbourhoods</div></td>") +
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
    rows.innerHTML = html || '<tr><td colspan="' + NCOL + '">Nothing matches. Try a shorter search.</td></tr>';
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
  (icbSel ? [icbSel] : []).concat(FILTERS.map(function (f) { return f.node; })).forEach(function (x) { x.addEventListener("change", reset); });
  more.addEventListener("click", function () { shown += PAGE; render(); });

  fetch("data/levels.json").then(function (r) { return r.json(); }).then(function (L) {
    el("levels").innerHTML = L.map(function (x) {
      return "<tr><td>" + esc(x.measure) + "</td><td class='num'>" + x.icb + "%</td><td class='num'>" + x.neighbourhood + "%</td><td class='num'>" + x.practice + "%</td></tr>";
    }).join("");
  }).catch(function () { el("levels").innerHTML = "<tr><td colspan='4'>Could not be loaded.</td></tr>"; });

  function loadFrailty(F, part) {
    if (!F || !F[part]) return;
    F[part].columns.forEach(function (c, i) { fcol[c] = i; });
    F[part].rows.forEach(function (x) { frail[x[fcol.code]] = x; });
  }
  Promise.all([fetch(IS_PCN ? "data/pcns.json" : "data/icbs.json").then(function (r) { return r.json(); }),
    fetch("data/frailty.json").then(function (r) { return r.json(); }).catch(function () { return null; }),
    fetch("data/cvd.json").then(function (r) { return r.json(); }).catch(function () { return null; })]).then(function (res) {
    var data = res[0]; loadFrailty(res[1], IS_PCN ? "pcns" : "icbs");
    if (res[2] && IS_PCN) { CVDM = res[2].measures; res[2].pcns.columns.forEach(function (c, i) { ccol[c] = i; }); res[2].pcns.rows.forEach(function (x) { cvd[x[0]] = x; }); }
    data.columns.forEach(function (c, i) { col[c] = i; });
    all = data.rows; members = data.members || {};
    if (icbSel) {
      var icbs = Array.from(new Set(all.map(function (r) { return v(r, "icb"); }))).sort();
      icbSel.insertAdjacentHTML("beforeend", icbs.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join(""));
    }
    var params = new URLSearchParams(location.search);
    if (icbSel && params.get("icb")) icbSel.value = params.get("icb");
    if (params.get("q")) q.value = params.get("q");
    render();
  }).catch(function () {
    count.textContent = "The results could not be loaded. Please try refreshing the page.";
  });
})();
