(function () {
  "use strict";
  var LEVEL = document.body.getAttribute("data-level");   // "pcn" or "icb"
  var IS_PCN = LEVEL === "pcn";
  var PAGE = 50, NCOL = IS_PCN ? 9 : 8;
  var all = [], members = {}, shown = PAGE, col = {};
  var sortKey = null, sortDir = null;
  var el = function (id) { return document.getElementById(id); };
  var q = el("q"), icbSel = el("icb"), rows = el("rows"), count = el("count"), more = el("more");
  var FILTERS = [["bpf", "bp"], ["dmf", "hba1c"], ["ctf", "cont"], ["cff", "conf"]].map(function (f) { return { node: el(f[0]), p: f[1] }; });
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
    conf: { col: "conf_gap_points", cat: "conf_category", first: "desc", label: "confidence", asc: "lowest first", desc: "highest first" }
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function v(r, name) { return r[col[name]]; }
  function signed(x) { return x == null ? "" : (x > 0 ? "+" : "") + x.toFixed(1); }
  function pct(x) { return x == null ? "" : x.toFixed(1) + "%"; }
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
  function measureCell(r, p) {
    var gap = v(r, p + "_gap_points"), cat = v(r, p + "_category");
    if (gap == null) return '<span class="chip ' + chipClass(cat) + '">' + esc(cat || "Not available") + "</span>";
    return '<span class="num">' + signed(gap) + '</span> <span class="sub num">(' + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) +
      ')</span><br><span class="chip ' + chipClass(cat) + '">' + esc(cat) + "</span>";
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
      "<div>" + contextTable(r) + "</div></div>";
  }
  function matches(r, terms, icb) {
    if (icb && v(r, "icb") !== icb) return false;
    for (var i = 0; i < FILTERS.length; i++) {
      var f = FILTERS[i];
      if (f.node.value && v(r, f.p + "_category") !== f.node.value) return false;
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
        ? '<td><div class="pname">' + esc(v(r, "name")) + '</div><div class="sub">' + esc(v(r, "code")) + "<br>" + esc(v(r, "icb")) + "</div></td>"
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

  fetch(IS_PCN ? "data/pcns.json" : "data/icbs.json").then(function (r) { return r.json(); }).then(function (data) {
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
