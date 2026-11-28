(function () {
  "use strict";
  var PAGE = 50;
  var all = [], shown = PAGE, col = {};
  var sortKey = null, sortDir = null;
  var el = function (id) { return document.getElementById(id); };
  var q = el("q"), icbSel = el("icb"), bpf = el("bpf"), dmf = el("dmf"), rows = el("rows"), count = el("count"), more = el("more");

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
    bp: { col: "bp_gap_points", first: "desc", label: "blood pressure control", asc: "lowest first", desc: "highest first" },
    hba1c: { col: "hba1c_gap_points", first: "desc", label: "diabetes control", asc: "lowest first", desc: "highest first" }
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function v(r, name) { return r[col[name]]; }
  function signed(x) { return x == null ? "" : (x > 0 ? "+" : "") + x.toFixed(1); }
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
  function controlCell(r, p) {
    var gap = v(r, p + "_gap_points"), cat = v(r, p + "_category");
    if (gap == null) return '<span class="chip close">' + esc(cat || "Not available") + "</span>";
    return '<span class="num">' + signed(gap) + '</span> <span class="sub num">(' + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) +
      ')</span><br><span class="chip ' + chipClass(cat) + '">' + esc(cat) + "</span>";
  }
  function controlTable(r, p, label) {
    var actual = v(r, p + "_control_pct");
    if (actual == null) return "<h4>" + label + "</h4><p class='sub'>Too few eligible patients to show.</p>";
    return "<h4>" + label + "</h4><table>" +
      "<tr><td>Controlled, 2023-24 to 2025-26</td><td class='num'>" + actual.toFixed(1) + "%</td></tr>" +
      "<tr><td>Expected for its patients</td><td class='num'>" + v(r, p + "_expected_pct").toFixed(1) + "%</td></tr>" +
      "<tr><td>Difference (95% range)</td><td class='num'>" + signed(v(r, p + "_gap_points")) + " (" + signed(v(r, p + "_gap_low")) + " to " + signed(v(r, p + "_gap_high")) + ")</td></tr>" +
      "<tr><td>Years above expected</td><td class='num'>" + (v(r, p + "_years_above_of_3") == null ? "" : v(r, p + "_years_above_of_3") + " of 3") + "</td></tr>" +
      "</table>";
  }
  function detailHtml(r) {
    var reg = "<h4>Disease found: on the register against expected, 2025-26</h4><table>" + CONDITIONS.map(function (c) {
      var x = v(r, c[0]);
      return "<tr><td>" + c[1] + "</td><td class='num'>" + (x == null ? "" : x.toFixed(2) + " &middot; ") + band(x) + "</td></tr>";
    }).join("") + "</table><p class='sub'>Higher is not simply better: see the method.</p>";
    var lab = v(r, "lab_issue_flag") ? "<p class='sub'><strong>Note:</strong> this practice may use a laboratory affected by the HbA1c analyser issue, so its diabetes result is uncertain.</p>" : "";
    return '<div class="detailgrid"><div>' + controlTable(r, "bp", "Blood pressure control") + "</div><div>" +
      controlTable(r, "hba1c", "Diabetes control") + lab + "</div><div>" + reg + "</div></div>";
  }
  function matches(r, terms, icb, bp, dm) {
    if (icb && v(r, "icb") !== icb) return false;
    if (bp && v(r, "bp_category") !== bp) return false;
    if (dm && v(r, "hba1c_category") !== dm) return false;
    if (!terms) return true;
    var hay = (v(r, "practice_name") + " " + v(r, "practice_code") + " " + v(r, "pcn") + " " + v(r, "icb")).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }
  function render() {
    var terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var list = all.filter(function (r) { return matches(r, terms.length ? terms : null, icbSel.value, bpf.value, dmf.value); });
    if (sortKey) list.sort(compare(SORTS[sortKey], sortDir));
    count.textContent = list.length.toLocaleString("en-GB") + " of " + all.length.toLocaleString("en-GB") + " practices" +
      (sortKey ? ", sorted by " + SORTS[sortKey].label + ", " + SORTS[sortKey][sortDir] : "");
    var html = list.slice(0, shown).map(function (r, i) {
      var id = "d" + i;
      return "<tr>" +
        '<td><div class="pname">' + esc(v(r, "practice_name")) + '</div><div class="sub">' + esc(v(r, "practice_code")) + " &middot; " + esc(v(r, "pcn")) + "<br>" + esc(v(r, "icb")) + "</div></td>" +
        '<td class="num">' + (v(r, "registered_patients") || 0).toLocaleString("en-GB") + "</td>" +
        "<td>" + controlCell(r, "bp") + "</td>" +
        "<td>" + controlCell(r, "hba1c") + "</td>" +
        '<td><button class="details" aria-expanded="false" aria-controls="' + id + '">Show</button></td>' +
        "</tr>" +
        '<tr class="detail" id="' + id + '" hidden><td colspan="5">' + detailHtml(r) + "</td></tr>";
    }).join("");
    rows.innerHTML = html || '<tr><td colspan="5">No practices match. Try a shorter search.</td></tr>';
    more.hidden = list.length <= shown;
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
  function compare(s, dir) {
    var sign = dir === "asc" ? 1 : -1;
    return function (a, b) {
      var x = v(a, s.col), y = v(b, s.col);
      if (x == null || y == null) return (x == null) - (y == null);
      return sign * (s.text ? String(x).localeCompare(String(y), "en-GB") : x - y);
    };
  }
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
  function reset() { shown = PAGE; render(); }
  [q].forEach(function (x) { x.addEventListener("input", reset); });
  [icbSel, bpf, dmf].forEach(function (x) { x.addEventListener("change", reset); });
  more.addEventListener("click", function () { shown += PAGE; render(); });

  fetch("data/practices.json").then(function (r) { return r.json(); }).then(function (data) {
    data.columns.forEach(function (c, i) { col[c] = i; });
    all = data.rows;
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
