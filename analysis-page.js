/* ---------- Step 4: Analysis page ---------- */
function renderAnalysis() {
  const p = part(state.active);
  app().innerHTML = `
          <div class="crumb"><button class="btn ghost" id="backBtn">← Back to workbook summary</button></div>
          <section class="panel">
            <div class="eyebrow">${esc(state.wb.name)}</div>
            <div class="meta-grid">
              <div class="meta"><div class="k">Material</div><div class="v">${esc(p.id)}</div></div>
              <div class="meta"><div class="k">Plant</div><div class="v">${esc(p.plant || "Not set")}</div></div>
              <div class="meta"><div class="k">Assignee</div><div class="v">${esc(p.assignee)}</div></div>
              <div class="meta stmeta" id="statBox" data-status="${esc(p.status)}"><div class="k">Status</div><select id="stat" class="stsel" data-status="${esc(p.status)}">${STATUSES.map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
            </div>
            <div class="status">${esc(p.description)}</div>
            ${isDiscontinued(p) ? `<div class="disc"><b>Discontinued</b><span>Status: ${esc(p.statusDesc)}</span><span>LOE: ${esc(p.loe || "not set")}</span></div>` : ""}
            <div id="tabs" class="tabs"></div>
            <div id="pane" class="tab-pane"></div>
          </section>`;
  $("backBtn").onclick = () => {
    state.view = "summary";
    persist();
    render();
  };
  $("stat").onchange = (e) => {
    setPartStatus(p, e.target.value);
    e.target.dataset.status = p.status;
    $("statBox").dataset.status = p.status;
    persist();
  };
  $("tabs").innerHTML = tabDefs
    .map(
      ([k, l]) =>
        `<div class="tab ${state.tab === k ? "active" : ""}" data-tab="${k}">${l}</div>`,
    )
    .join("");
  document.querySelectorAll(".tab").forEach(
    (t) =>
      (t.onclick = () => {
        state.tab = t.dataset.tab;
        persist();
        renderAnalysis();
      }),
  );
  renderPane();
  bindPane();
}

const getRows = (s, key) =>
  key.startsWith("prodref:")
    ? s.data.prodref[+key.split(":")[1]].rows
    : s.data[key];
const setRows = (s, key, rows) => {
  if (key.startsWith("prodref:"))
    s.data.prodref[+key.split(":")[1]].rows = rows;
  else s.data[key] = rows;
};
function rect(rows) {
  const w = Math.max(1, ...rows.map((r) => r.length));
  rows.forEach((r) => {
    while (r.length < w) r.push("");
  });
  if (rows.length < 2) rows.push(Array(w).fill(""));
  return w;
}
