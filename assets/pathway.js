(function () {
  var STEPS = [
    ["staff", "Staff", "PCN staff per patient."],
    ["activation", "Patient activation", "Confidence, continuity, experience and online access."],
    ["behaviour", "Behaviour", "Care that gets done: checks, tests, treatment, safe prescribing, access."],
    ["health", "Health", "Results of care: blood pressure and diabetes control."],
    ["demand", "Hospital use", "Emergency admissions, bed days and A&E, against expected."]
  ];
  var D, byName = {}, list = document.getElementById("pcnlist"), pick = document.getElementById("pick");
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]; }); }
  function chip(m, r) {
    var res = r[1], cls = "close", txt = "Close";
    if (res === "Close") return "<span class='chip close'>Close</span>";
    if (m.polarity === 0) return "<span class='chip close'>" + (res === "Higher" ? "More" : "Fewer") + "</span>";
    var good = (res === "Higher") === (m.polarity === 1);
    return good ? "<span class='chip above'>Better</span>" : "<span class='chip below'>Worse</span>";
  }
  function familyVotes(p) {
    var fam = {}, order = [];
    D.measures.forEach(function (m) {
      if (m.polarity === 0) return;
      var r = p.r[m.id]; if (!r) return;
      if (!fam[m.family]) { fam[m.family] = {step: m.step, b: 0, w: 0, n: 0}; order.push(m.family); }
      var f = fam[m.family]; f.n++;
      if (r[1] !== "Close") { if ((r[1] === "Higher") === (m.polarity === 1)) f.b++; else f.w++; }
    });
    var res = {better: 0, worse: 0, close: 0, total: 0, steps: {}};
    order.forEach(function (k) {
      var f = fam[k], v = f.b > f.w ? "better" : f.w > f.b ? "worse" : "close";
      res[v]++; res.total++;
      var s = res.steps[f.step] || (res.steps[f.step] = {better: 0, worse: 0, close: 0});
      s[v]++;
    });
    return res;
  }
  function show(code) {
    var p = D.pcns[code]; if (!p) return;
    document.getElementById("which").textContent = p.name + (p.icb ? " (" + p.icb + ")" : "");
    var fv = familyVotes(p);
    document.getElementById("summary").innerHTML = "<strong>" + fv.better + " of " + fv.total + " families better than expected, " + fv.worse + " worse.</strong> " +
      "<span class='sub'>Each family of measures (for example statins, or blood pressure control) gets one vote, so a family with many measures does not swamp the rest. A family is better when more of its measures are better than worse.</span>";
    var html = STEPS.map(function (s) {
      var ms = D.measures.filter(function (m) { return m.step === s[0]; });
      var b = 0, w = 0, n = 0;
      var items = ms.map(function (m) {
        var r = p.r[m.id]; if (!r) return "<li><span>" + esc(m.name) + "</span><span class='sub'>n/a</span></li>";
        n++; if (r[1] !== "Close" && m.polarity !== 0) { if ((r[1] === "Higher") === (m.polarity === 1)) b++; else w++; }
        return "<li title='" + esc(m.years) + "'><span>" + esc(m.name) + "</span>" + chip(m, r) + "</li>";
      }).join("");
      var tally = s[0] === "staff" ? "" : "<div class='tally'>" + b + " better, " + w + " worse, of " + n + " measured</div>";
      return "<section class='step'><h3>" + s[1] + "</h3><p class='why'>" + s[2] + "</p>" + tally + "<ul>" + items + "</ul></section>";
    }).join("");
    document.getElementById("path").innerHTML = html;
    try { history.replaceState(null, "", "#" + code); } catch (e) {}
  }
  fetch("data/pathway.json").then(function (r) { return r.json(); }).then(function (d) {
    D = d;
    var codes = Object.keys(d.pcns).sort(function (a, b) { return (d.pcns[a].icb + d.pcns[a].name).localeCompare(d.pcns[b].icb + d.pcns[b].name); });
    list.innerHTML = codes.map(function (c) { var label = d.pcns[c].name + " (" + d.pcns[c].icb + ")"; byName[label] = c; return "<option value='" + esc(label) + "'>"; }).join("");
    pick.addEventListener("change", function () { if (byName[pick.value]) show(byName[pick.value]); });
    var h = location.hash.slice(1); if (h && d.pcns[h]) { pick.value = d.pcns[h].name + " (" + d.pcns[h].icb + ")"; show(h); }
  });
})();
