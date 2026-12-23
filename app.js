/* AP + IB Credit Lookup — data-driven, no build step.
   Data: data/colleges/index.json lists college ids; each data/colleges/<id>.json holds
   ap: { "Exam": [[scoreRange, credits, award], ...] }
   ib: { "Subject": { "HL": [...], "SL": [...] } }
   An empty list [] means "no credit"; a missing key means "not listed". */
(() => {
  const AP_EXAMS = [
    "African American Studies","Art History","Biology","Business Principles & Personal Finance","Calculus AB","Calculus BC","Chemistry",
    "Chinese Language & Culture","Comparative Government & Politics","Computer Science A",
    "Computer Science Principles","Cybersecurity","English Language & Composition","English Literature & Composition",
    "Environmental Science","European History","French Language & Culture","German Language & Culture",
    "Human Geography","Italian Language & Culture","Japanese Language & Culture","Latin",
    "Macroeconomics","Microeconomics","Music Theory","Networking","Physics 1","Physics 2",
    "Physics C: Electricity & Magnetism","Physics C: Mechanics","Precalculus","Psychology","Research",
    "Seminar","Spanish Language & Culture","Spanish Literature & Culture","Statistics",
    "Studio Art: 2-D Design","Studio Art: 3-D Design","Studio Art: Drawing",
    "US Government & Politics","US History","World History: Modern"
  ];
  const IB_CORE = [
    "Biology","Business Management","Chemistry","Computer Science","Dance","Design Technology",
    "Digital Society","Economics","English A: Language & Literature","English A: Literature",
    "Environmental Systems & Societies","Film","Geography","Global Politics","History",
    "Math: Analysis & Approaches","Math: Applications & Interpretation","Music","Philosophy","Physics",
    "Psychology","Social & Cultural Anthropology","Sports, Exercise & Health Science","Theatre",
    "Visual Arts","World Religions","Latin"
  ];
  const LANGS = ["Arabic","Chinese","French","German","Hebrew","Hindi","Italian","Japanese","Korean","Portuguese","Russian","Spanish"];
  const IB_LANGS = [];
  LANGS.forEach(l => { IB_LANGS.push(l + " A", l + " B", l + " ab initio"); });
  const GROUPS = [["all","All"],["md","Maryland"],["dmv","DC / VA"],["rhs","Where RHS students go"],["njny","NJ / NY"],["national","National"]];

  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  let C = []; // colleges

  /* ---------- data helpers ---------- */
  function expandIB(ib) {
    const out = {};
    for (const [k, v] of Object.entries(ib || {})) {
      const m = k.match(/^(.+) \(any\)$/);
      if (m && !["Language B", "Language ab initio", "Any subject"].includes(m[1])) {
        [" A", " B", " ab initio"].forEach(sfx => { if (!ib[m[1] + sfx]) out[m[1] + sfx] = Object.assign({ _any: true }, v); });
      } else out[k] = v;
    }
    return out;
  }
  function inRange(range, s) {
    const p = String(range).split("-").map(Number);
    return p.length === 1 ? s === p[0] : s >= p[0] && s <= p[1];
  }
  function minScore(rows) {
    let m = Infinity;
    rows.forEach(r => { const lo = Number(String(r[0]).split("-")[0]); if (r[1] !== 0 && lo < m) m = lo; });
    return m;
  }
  function ibRows(col, exam, level) {
    let ent = col.ib[exam];
    if (!ent) {
      if (/ B$/.test(exam)) ent = col.ib["Language B (any)"];
      else if (/ ab initio$/.test(exam)) ent = col.ib["Language ab initio (any)"];
    }
    if (!ent) ent = col.ib["Any subject (any)"];
    if (!ent) return undefined;
    return ent[level];
  }
  // returns {status, credits, award, rows}
  function evaluate(col, type, exam, score, level, diploma) {
    const rows = type === "ap" ? col.ap[exam] : ibRows(col, exam, level);
    if (rows === undefined) return { status: "notlisted" };
    if (rows.length === 0) return { status: "nocredit", rows };
    const hit = rows.find(r => inRange(r[0], score));
    if (!hit) {
      const m = minScore(rows);
      return { status: score < m ? "below" : "nocredit", min: m, rows };
    }
    const cr = hit[1];
    if (type === "ib" && level === "SL" && /diploma/i.test(hit[2]) && !diploma) return { status: "diploma", credits: cr, award: hit[2], rows };
    if (cr === 0) return { status: "placement", credits: 0, award: hit[2], rows };
    return { status: "credit", credits: cr, award: hit[2], rows };
  }
  const numCredits = c => (c === null || c === undefined) ? 0 : (typeof c === "number" ? c : parseFloat(c) || 0);
  const credText = (c, u) => c === null || c === undefined ? "amount not stated" : u ? `${c} ${u}` : `${c} credit${c === 1 ? "" : "s"}`;

  function resultBadge(r, col) {
    switch (r.status) {
      case "credit": return `<span class="res good">${esc(credText(r.credits, col && col.unitLabel))}</span>`;
      case "diploma": return `<span class="res warn">Only with IB Diploma</span>`;
      case "placement": return `<span class="res warn">Placement only</span>`;
      case "below": return `<span class="res bad">Needs ${r.min}+</span>`;
      case "nocredit": return `<span class="res bad">No credit</span>`;
      default: return `<span class="res none">Not listed</span>`;
    }
  }
  function rowsHTML(rows, col) {
    const u = (col && col.unitShort) || "cr";
    if (!rows || !rows.length) return `<span class="res bad">No credit</span>`;
    return rows.map(r => `<span class="tier"><span class="sc">${esc(r[0])}</span> ${r[1] === 0 ? '<span class="res warn">0 cr</span>' : `<strong>${esc(r[1] === null ? "?" : r[1])} ${esc(u)}</strong>`} · ${esc(r[2])}</span>`).join("");
  }

  /* ---------- exam lists ---------- */
  function apList() {
    const s = new Set(AP_EXAMS);
    C.forEach(c => Object.keys(c.ap).forEach(k => s.add(k)));
    return [...s].sort();
  }
  function ibList() {
    const s = new Set([...IB_CORE, ...IB_LANGS]);
    C.forEach(c => Object.keys(c.ib).forEach(k => { if (!/\(any\)$/.test(k)) s.add(k); }));
    return [...s].sort();
  }
  function fillExam(sel, type, keep) {
    const list = type === "ap" ? apList() : ibList();
    sel.innerHTML = list.map(e => `<option>${esc(e)}</option>`).join("");
    if (keep && list.includes(keep)) sel.value = keep;
  }
  function fillScore(sel, type, keep) {
    const max = type === "ap" ? 5 : 7;
    let h = "";
    for (let i = max; i >= 1; i--) h += `<option value="${i}">${i}</option>`;
    sel.innerHTML = h;
    sel.value = keep && keep <= max ? keep : (type === "ap" ? 4 : 6);
  }
  function groupButtons(el, state, cb) {
    el.innerHTML = GROUPS.filter(g => g[0] === "all" || C.some(c => c.groups.includes(g[0])))
      .map(g => `<button type="button" data-g="${g[0]}" class="${state.g === g[0] ? "on" : ""}">${g[1]}</button>`).join("");
    el.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      state.g = b.dataset.g; groupButtons(el, state, cb); cb();
    };
  }
  const inGroup = (c, g) => g === "all" || c.groups.includes(g);

  /* ---------- LOOKUP ---------- */
  function renderLookup() {
    const col = C.find(c => c.id === $("#lk-college").value) || C[0];
    const type = $("#lk-type").value;
    const f = $("#lk-filter").value.trim().toLowerCase();
    let h = `<div class="card"><h2>${esc(col.name)}</h2>
      <div class="meta"><span class="pill">${esc(col.state)}</span>${esc(col.type)} · Checked ${esc(col.checked)}${col.unitLabel ? ` · Counts in <strong>${esc(col.unitLabel)}</strong>, not semester credits` : ""}</div>
      <div class="meta">${esc(col.coverage)}</div>
      <ul class="notes">${col.policy.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
      ${type === "ib" ? `<div class="callout"><strong>IB Diploma:</strong> ${esc(col.ibDiploma)}<br>${esc(col.ibNote || "")}</div>` : ""}
      <div class="meta" style="margin-top:8px"><strong>Official sources:</strong> ${col.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(" · ")}</div>
    </div>`;
    if (type === "ap") {
      const keys = apList().filter(k => !f || k.toLowerCase().includes(f));
      h += `<div class="tablewrap"><table><thead><tr><th>AP exam</th><th>Score → credit</th></tr></thead><tbody>` +
        keys.map(k => `<tr><td class="exam">${esc(k)}</td><td>${col.ap[k] === undefined ? '<span class="res none">Not listed</span>' : rowsHTML(col.ap[k], col)}</td></tr>`).join("") +
        `</tbody></table></div>`;
    } else {
      const ib = col.ib;
      if (Object.keys(ib).length === 1 && ib["Any subject (any)"]) {
        const g = ib["Any subject (any)"];
        const cell = r => r === undefined ? '<span class="res none">Not listed</span>' : rowsHTML(r, col);
        $("#lk-out").innerHTML = h + `<div class="tablewrap"><table><thead><tr><th>IB subject</th><th>Higher Level (HL)</th><th>Standard Level (SL)</th></tr></thead><tbody><tr><td class="exam">Any IB subject</td><td>${cell(g.HL)}</td><td>${cell(g.SL)}</td></tr></tbody></table></div>`;
        return;
      }
      const shown = ibList().filter(k => !f || k.toLowerCase().includes(f)).filter(k => {
        // hide language variants nobody lists, to keep the table readable
        if (IB_LANGS.includes(k) && !ib[k]) {
          const base = k.replace(/ (A|B|ab initio)$/, "");
          const viaAny = ib["Any subject (any)"] || ib[base + " (any)"] || (/ B$/.test(k) && ib["Language B (any)"]) || (/ ab initio$/.test(k) && ib["Language ab initio (any)"]);
          return !!viaAny || !!f;
        }
        return true;
      });
      h += `<div class="tablewrap"><table><thead><tr><th>IB subject</th><th>Higher Level (HL)</th><th>Standard Level (SL)</th></tr></thead><tbody>` +
        shown.map(k => {
          const hl = ibRows(col, k, "HL"), sl = ibRows(col, k, "SL");
          const cell = r => r === undefined ? '<span class="res none">Not listed</span>' : rowsHTML(r, col);
          return `<tr><td class="exam">${esc(k)}</td><td>${cell(hl)}</td><td>${cell(sl)}</td></tr>`;
        }).join("") + `</tbody></table></div>`;
    }
    $("#lk-out").innerHTML = h;
  }

  /* ---------- COMPARE ---------- */
  const cpState = { g: "all" };
  function renderCompare() {
    const type = $("#cp-type").value, exam = $("#cp-exam").value, score = +$("#cp-score").value, level = $("#cp-level").value;
    $("#cp-level-wrap").hidden = type !== "ib";
    const cols = C.filter(c => inGroup(c, cpState.g));
    $("#cp-note").textContent = `Comparing ${cols.length} colleges with full charts. ${DIR.filter(d => !d.full).length} more are in "All colleges" with links to their official pages; more full charts are being added.`;
    const res = cols.map(c => ({ c, r: evaluate(c, type, exam, score, level) }));
    const order = { credit: 0, diploma: 1, placement: 2, below: 3, nocredit: 4, notlisted: 5 };
    res.sort((a, b) => order[a.r.status] - order[b.r.status] || numCredits(b.r.credits) - numCredits(a.r.credits) || a.c.name.localeCompare(b.c.name));
    const label = `${type.toUpperCase()} ${exam}${type === "ib" ? " " + level : ""}, score ${score}`;
    let h = `<div class="tablewrap"><table><thead><tr><th>College</th><th>${esc(label)}</th><th>What you'd get</th><th>Full rule at this college</th></tr></thead><tbody>`;
    h += res.map(({ c, r }) => `<tr><td class="exam">${esc(c.short)}<div class="meta">${esc(c.state)}</div></td>
      <td>${resultBadge(r, c)}</td>
      <td>${r.award ? esc(r.award) : (r.status === "below" ? "Score too low for credit" : r.status === "notlisted" ? "Not on this college's chart" : "—")}</td>
      <td class="meta">${r.rows ? rowsHTML(r.rows, c) : "—"}</td></tr>`).join("");
    if ($("#cp-all").checked) {
      const g = cpState.g;
      const extra = DIR.filter(d => !d.full && (d.ap_url || d.ib_url) && (g === "all" || (g === "md" && d.state === "MD") || (g === "dmv" && ["DC","VA"].includes(d.state)) || (g === "njny" && ["NJ","NY"].includes(d.state)) || g === "national"));
      h += extra.map(d => { const u = type === "ib" ? (d.ib_url || d.ap_url) : d.ap_url || d.ib_url;
        return `<tr><td class="exam">${esc(d.name)}<div class="meta">${esc(d.state)}</div></td><td><span class="res none">No full chart yet</span></td><td colspan="2"><a href="${esc(u)}" target="_blank" rel="noopener">Check the official credit page</a></td></tr>`; }).join("");
    }
    h += `</tbody></table></div>`;
    if (type === "ib") h += `<p class="meta">IB Diploma rules can change these answers (e.g. SL credit only with the Diploma). See each college in <a href="#lookup">Look up</a>.</p>`;
    $("#cp-out").innerHTML = h;
  }

  /* ---------- MY SCORES ---------- */
  const myState = { g: "all", items: [] };
  try { myState.items = JSON.parse(localStorage.getItem("apib-my") || "[]"); } catch (e) { myState.items = []; }
  const saveMine = () => { try { localStorage.setItem("apib-my", JSON.stringify(myState.items)); } catch (e) {} };
  function renderMine() {
    $("#my-level-wrap").hidden = $("#my-type").value !== "ib";
    $("#my-list").innerHTML = myState.items.length ? myState.items.map((it, i) =>
      `<li>${it.type.toUpperCase()} ${esc(it.exam)}${it.type === "ib" ? " " + it.level : ""}: <strong>${it.score}</strong><button type="button" data-i="${i}" aria-label="Remove">×</button></li>`).join("")
      : `<li class="empty" style="border:0;background:none">No exams added yet.</li>`;
    const anyIB = myState.items.some(i => i.type === "ib");
    $("#my-dip-wrap").hidden = !anyIB;
    if (!myState.items.length) { $("#my-out").innerHTML = ""; return; }
    const dip = $("#my-diploma").checked;
    const cols = C.filter(c => inGroup(c, myState.g));
    const rows = cols.map(c => {
      let total = 0, unknown = false;
      const per = myState.items.map(it => {
        const r = evaluate(c, it.type, it.exam, it.score, it.level, dip);
        if (r.status === "credit") { if (r.credits === null) unknown = true; total += numCredits(r.credits); }
        return r;
      });
      return { c, total, unknown, per };
    }).sort((a, b) => b.total - a.total);
    let h = `<div class="tablewrap"><table><thead><tr><th>College</th><th>Est. credits</th>` +
      myState.items.map(it => `<th>${esc((it.type === "ib" ? "IB " : "AP ") + it.exam + (it.type === "ib" ? " " + it.level : ""))} (${it.score})</th>`).join("") + `</tr></thead><tbody>`;
    h += rows.map(x => `<tr><td class="exam">${esc(x.c.short)}${dip && anyIB ? `<div class="diploma">${esc(x.c.ibDiploma)}</div>` : ""}</td>
      <td class="num"><strong>${Math.round(x.total * 100) / 100}${x.unknown ? "+" : ""}</strong>${x.c.unitLabel ? `<div class="meta">${esc(x.c.unitLabel)}</div>` : ""}</td>` +
      x.per.map(r => `<td>${resultBadge(r, x.c)}${r.award ? `<div class="meta">${esc(r.award)}</div>` : ""}</td>`).join("") + `</tr>`).join("");
    h += `</tbody></table></div><p class="meta">"+" means at least one award doesn't state a credit amount. Totals skip overlap rules and caps.</p>`;
    $("#my-out").innerHTML = h;
  }

  /* ---------- DIRECTORY ---------- */
  let DIR = [];
  const norm = t => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function renderDir() {
    const q = norm($("#dir-q").value || ""), st = $("#dir-state").value, show = $("#dir-show").value;
    const rows = DIR.filter(d => (!q || norm(d.name).includes(q)) && (!st || d.state === st) && (!show || d.full));
    $("#dir-count").textContent = `${rows.length} of ${DIR.length} colleges · ${DIR.filter(d => d.full).length} with full charts`;
    $("#dir-out").innerHTML = `<div class="tablewrap"><table><thead><tr><th>College</th><th>State</th><th>AP / IB credit rules</th></tr></thead><tbody>` +
      rows.map(d => `<tr><td class="exam">${esc(d.name)}</td><td>${esc(d.state)}</td><td>${
        d.full ? `<a class="res good" href="#lookup" data-open="${esc(d.full)}">Full chart</a> ` : ""}${
        d.ap_url ? `<a href="${esc(d.ap_url)}" target="_blank" rel="noopener">${d.ib_url ? "AP page" : "Official credit page"}</a>` : ""}${
        d.ib_url ? ` · <a href="${esc(d.ib_url)}" target="_blank" rel="noopener">IB page</a>` : ""}${
        !d.full && !d.ap_url ? '<span class="meta">No official page found yet — ask the registrar</span>' : ""}${
        !d.full && d.caution ? '<div class="meta">⚠ This page may be older, or cover only part of the school — confirm with the registrar.</div>' : ""}${
        !d.full && d.unchecked ? '<div class="meta">This site blocks automated checks, so we couldn\'t confirm the page\'s contents.</div>' : ""}</td></tr>`).join("") +
      `</tbody></table></div>`;
  }

  /* ---------- SOURCES ---------- */
  function renderSources() {
    $("#src-out").innerHTML = [...C].sort((a, b) => a.name.localeCompare(b.name)).map(c =>
      `<div class="card"><h2>${esc(c.name)}</h2><div class="meta">Checked ${esc(c.checked)} · ${esc(c.coverage)}</div>
       <ul class="notes">${c.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join("")}</ul></div>`).join("");
  }

  /* ---------- tabs ---------- */
  function showTab() {
    const t = (location.hash || "#lookup").slice(1);
    const name = ["lookup", "compare", "mine", "all", "learn", "sources"].includes(t) ? t : "lookup";
    document.querySelectorAll(".tab").forEach(s => s.hidden = s.id !== "tab-" + name);
    document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.tab === name));
  }

  /* ---------- boot ---------- */
  async function boot() {
    const ids = await (await fetch("data/colleges/index.json")).json();
    C = (await Promise.all(ids.map(id => fetch(`data/colleges/${id}.json`).then(r => r.json()))))
      .map(c => Object.assign(c, { ib: expandIB(c.ib), ap: c.ap || {} }))
      .sort((a, b) => a.name.localeCompare(b.name));

    $("#lk-college").innerHTML = C.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    ["#lk-college", "#lk-type"].forEach(s => $(s).onchange = renderLookup);
    $("#lk-filter").oninput = renderLookup;

    fillExam($("#cp-exam"), "ap", "Calculus AB"); fillScore($("#cp-score"), "ap");
    $("#cp-type").onchange = () => { const t = $("#cp-type").value; fillExam($("#cp-exam"), t, t === "ap" ? "Calculus AB" : "Math: Applications & Interpretation"); fillScore($("#cp-score"), t); renderCompare(); };
    ["#cp-exam", "#cp-score", "#cp-level", "#cp-all"].forEach(s => $(s).onchange = renderCompare);
    groupButtons($("#cp-groups"), cpState, renderCompare);

    fillExam($("#my-exam"), "ap"); fillScore($("#my-score"), "ap");
    $("#my-type").onchange = () => { const t = $("#my-type").value; fillExam($("#my-exam"), t); fillScore($("#my-score"), t); renderMine(); };
    $("#my-addbtn").onclick = () => {
      const t = $("#my-type").value;
      myState.items.push({ type: t, exam: $("#my-exam").value, score: +$("#my-score").value, level: t === "ib" ? $("#my-level").value : null });
      saveMine(); renderMine();
    };
    $("#my-list").onclick = e => { const b = e.target.closest("button[data-i]"); if (!b) return; myState.items.splice(+b.dataset.i, 1); saveMine(); renderMine(); };
    $("#my-diploma").onchange = renderMine;
    groupButtons($("#my-groups"), myState, renderMine);

    try {
      const raw = await (await fetch("data/directory.json")).json();
      const byName = {}; C.forEach(c => { (c.aliases || []).concat([c.name]).forEach(n => byName[norm(n)] = c.id); });
      const seen = new Set();
      DIR = raw.map(d => { const id = d.full || byName[norm(d.name)]; if (id) seen.add(id); return Object.assign({}, d, { full: id || null }); });
      C.filter(c => !seen.has(c.id)).forEach(c => DIR.push({ name: c.name, state: c.state, full: c.id, ap_url: null, ib_url: null }));
      DIR.sort((a, b) => a.name.localeCompare(b.name));
      const states = [...new Set(DIR.map(d => d.state))].sort();
      $("#dir-state").insertAdjacentHTML("beforeend", states.map(s => `<option>${s}</option>`).join(""));
    } catch (e) { DIR = C.map(c => ({ name: c.name, state: c.state, full: c.id })); }
    ["#dir-state", "#dir-show"].forEach(s => $(s).onchange = renderDir);
    $("#dir-q").oninput = renderDir;
    $("#dir-out").onclick = e => { const a = e.target.closest("[data-open]"); if (!a) return; $("#lk-college").value = a.dataset.open; renderLookup(); };

    renderLookup(); renderCompare(); renderMine(); renderSources(); renderDir();
    window.addEventListener("hashchange", showTab); showTab();
  }
  boot().catch(err => {
    document.querySelector("main").insertAdjacentHTML("afterbegin", `<div class="card"><strong>Couldn't load the data.</strong> If you opened this file directly, run it from a web server (GitHub Pages works). ${esc(err.message)}</div>`);
  });
})();
