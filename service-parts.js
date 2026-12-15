function renderSummary() {
  const wb = state.wb;
  const styleSheets = wb.sheets.filter(
    (n) => !isProdRefName(n) && !isServicePartsName(n) && !isTemplateName(n),
  );
  const nPages = Object.keys(wb.prodRefPages || {}).length;
  app().innerHTML = `
          <section class="panel">
            <div class="toolbar"><div class="eyebrow">Workbook summary</div>
              <div class="head-actions"><span class="hint" id="savedHint">${state.savedAt ? "Last saved " + esc(fmtDate(state.savedAt)) : ""}</span>
                <button class="btn secondary" id="saveBtn">Save Workbook</button>
                <button class="btn primary" id="dlBtn">Download Excel</button>
                <button class="btn secondary" id="viewXlBtn">View Excel</button>
                <button class="btn ghost" id="changeBtn">Home Page</button></div></div>
            <div class="info-grid">
              <div class="info-card"><div class="k">Workbook</div><div class="v">${esc(wb.name)}</div></div>
              <div class="info-card"><div class="k">Main sheets</div><ul>
                <li class="${wb.hasProdRef ? "ok" : "no"}">${wb.hasProdRef ? "✓" : "✗"} Product Reference Related Styles${wb.hasProdRef ? ` (${nPages} pages)` : ""}</li>
                <li class="ok">✓ Service Parts</li>
                <li class="${wb.hasTemplate ? "ok" : "no"}">${wb.hasTemplate ? "✓" : "✗"} Template sheet</li></ul></div>
              <div class="info-card"><div class="k">Style sheets</div><div class="v">${styleSheets.length}</div></div>
              <div class="info-card"><div class="k">Total service parts</div><div class="v">${wb.parts.length}</div></div>
            </div>
          </section>
          <section class="panel">
            <div class="toolbar"><div><b>Service Parts</b> <span class="count" id="rowCount"></span></div></div>
            <div class="row-actions">
              <input id="q" placeholder="Search part number or description…" value="${esc(state.q)}" />
              <select id="sf"><option value="">All statuses</option>${STATUSES.map((s) => `<option ${state.sf === s ? "selected" : ""}>${s}</option>`).join("")}</select>
              <select id="af"></select>
              <span class="grow"></span>
              <span class="hint" id="selHint"></span>
              <button class="btn primary" id="startBtn">Start Analysis</button>
            </div>
            <div class="table-wrap" style="max-height:58vh"><table>
              <thead><tr><th></th><th>Part Number</th><th>Description</th><th>Plant</th><th>Prod Ref Page</th><th>Assignee</th><th>Status</th><th>Analysis Sheet</th><th>Last Updated / Duration</th></tr></thead>
              <tbody id="partsBody"></tbody></table></div>
            <div class="hint" style="margin-top:8px">✅ worksheet already exists · ❌ will be created from the template on Start Analysis · Completed rows show the time taken from In Progress to Completed.</div>
          </section>`;
  $("saveBtn").onclick = () => {
    state.savedAt = new Date().toISOString();
    persist();
    $("savedHint").textContent = "Last saved " + fmtDate(state.savedAt);
    flushSave();
    toast(
      "Saved in this browser (your work also auto-saves as you go). Writing back to SharePoint needs Microsoft 365 sign-in, so use <b>Download Excel</b> for now.",
    );
  };
  $("dlBtn").onclick = downloadExcel;
  $("viewXlBtn").onclick = openExcelView;
  $("changeBtn").onclick = async () => {
    await flushSave();
    origBuf = null;
    state.view = "landing";
    state.wb = null;
    state.libId = null;
    state.active = null;
    persist();
    render();
  };
  $("q").oninput = (e) => {
    state.q = e.target.value;
    renderRows();
  };
  $("sf").onchange = (e) => {
    state.sf = e.target.value;
    renderRows();
  };
  $("af").onchange = (e) => {
    state.af = e.target.value;
    renderRows();
  };
  $("startBtn").onclick = startAnalysis;
  renderRows();
}
function refreshAssigneeFilter() {
  const names = [
    ...new Set(
      state.wb.parts
        .map((p) => String(p.assignee || "").trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const hasBlank = state.wb.parts.some((p) => !String(p.assignee || "").trim());
  if (state.af && state.af !== "__none__" && !names.includes(state.af))
    state.af = "";
  if (state.af === "__none__" && !hasBlank) state.af = "";
  $("af").innerHTML =
    `<option value="">All assignees</option>` +
    names
      .map(
        (n) =>
          `<option value="${esc(n)}" ${state.af === n ? "selected" : ""}>${esc(n)}</option>`,
      )
      .join("") +
    (hasBlank
      ? `<option value="__none__" ${state.af === "__none__" ? "selected" : ""}>Unassigned</option>`
      : "");
}
function renderRows() {
  refreshAssigneeFilter();
  const q = state.q.toLowerCase();
  const asgOf = (p) => String(p.assignee || "").trim();
  const list = state.wb.parts.filter(
    (p) =>
      (!q || (p.id + " " + p.description).toLowerCase().includes(q)) &&
      (!state.sf || p.status === state.sf) &&
      (!state.af ||
        (state.af === "__none__" ? !asgOf(p) : asgOf(p) === state.af)),
  );
  $("rowCount").textContent = `${list.length} of ${state.wb.parts.length}`;
  $("partsBody").innerHTML = list.length
    ? list
        .map(
          (p) => `
          <tr data-id="${esc(p.id)}">
            <td><input type="radio" name="sel" style="width:auto;min-width:0"></td>
            <td><b>${esc(p.id)}</b></td><td>${esc(p.description)}</td><td>${esc(p.plant)}</td><td>${esc(p.prodRefPage) || "—"}</td>
            <td><input class="asg" value="${esc(p.assignee)}" placeholder="Assignee"></td>
            <td><select class="stat stsel" data-status="${esc(p.status)}">${STATUSES.map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td>
            <td>${hasSheet(p) ? '<span class="sheet-yes">✅</span>' : '<span class="sheet-no">❌</span>'}</td>
            <td>${timeCell(p)}</td></tr>`,
        )
        .join("")
    : '<tr><td colspan="9" class="empty">No matching service parts.</td></tr>';
  $("partsBody")
    .querySelectorAll("tr[data-id]")
    .forEach((tr) => {
      const p = part(tr.dataset.id);
      tr.onclick = (e) => {
        state.selected = p.id;
        updateSel();
      };
      tr.querySelector(".asg").oninput = (e) => {
        p.assignee = e.target.value;
        persist();
      };
      tr.querySelector(".asg").onchange = () => {
        touch(p);
        persist();
        renderRows();
      };
      tr.querySelector(".stat").onchange = (e) => {
        setPartStatus(p, e.target.value);
        persist();
        renderRows();
      };
    });
  updateSel();
}
function updateSel() {
  const p = state.selected && part(state.selected);
  $("startBtn").disabled = !p;
  $("selHint").textContent = p
    ? `Selected: ${p.id}`
    : "Select a row, fill in Assignee, then start.";
  document.querySelectorAll("#partsBody tr[data-id]").forEach((tr) => {
    tr.classList.toggle("sel", tr.dataset.id === state.selected);
    const r = tr.querySelector('input[type="radio"]');
    if (r) r.checked = tr.dataset.id === state.selected;
  });
}

/* ---------- Step 3: Start Analysis ---------- */
function pullProdRef(p) {
  const pages = parsePages(p.prodRefPage),
    src = state.wb.prodRefPages || {};
  p.data.prodref = [];
  p.prodrefMissing = [];
  pages.forEach((n) => {
    const pg = src[n];
    if (pg)
      p.data.prodref.push({
        page: n,
        title: pg.title,
        rows: JSON.parse(JSON.stringify(pg.rows)),
      });
    else p.prodrefMissing.push(n);
  });
  p.prodrefPulled = true;
}
function startAnalysis() {
  const p = state.selected && part(state.selected);
  if (!p) return;
  if (!p.assignee.trim()) {
    toast("Please fill in the <b>Assignee</b> for " + esc(p.id) + " first.");
    return;
  }
  if (!hasSheet(p)) {
    p.created = true;
    state.wb.sheets.push(p.id);
    toast(
      `Worksheet <code>${esc(p.id)}</code> created from template. Tabs: ${state.wb.sheets.map(esc).join(" · ")}`,
    );
  }
  if (!p.data) p.data = defaultData();
  if (!p.prodrefPulled) pullProdRef(p);
  if (p.status === "Not Started") setPartStatus(p, "In Progress");
  else touch(p);
  state.active = p.id;
  state.tab = "results";
  state.view = "analysis";
  persist();
  render();
}
