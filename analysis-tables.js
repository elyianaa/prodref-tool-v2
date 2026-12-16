/* ---------- Sources (one per batch of components) for the Windchill and SAP matchers ---------- */
const srcUi = {}; // active tab and unticked styles per service part (kept in memory only)
const srcKey = (kind) => (kind === "wc" ? "wcSources" : "sapSources");
const srcKind = () => (state.tab === "windchill" ? "wc" : "sap");
const srcState = (kind, s) =>
  srcUi[kind + ":" + s.id] ||
  (srcUi[kind + ":" + s.id] = { tab: "full", off: new Set() });
// ticked sources -> styles that are a full match in EVERY ticked source, and the combined list of their components
function srcCombine(list) {
  const on = list.filter((x) => x.on),
    comps = [],
    seen = new Set();
  on.forEach((x) =>
    x.comps.forEach((c) => {
      const k = c.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        comps.push(c);
      }
    }),
  );
  let styles = [];
  if (on.length) {
    const sets = on.map(
      (x) => new Set(x.full.map((f) => f.style.toUpperCase())),
    );
    styles = on[0].full
      .filter((f) => sets.every((st) => st.has(f.style.toUpperCase())))
      .map((f) => {
        let desc = f.desc;
        if (!desc)
          for (const x of on) {
            const m = x.full.find(
              (g) => g.style.toUpperCase() === f.style.toUpperCase(),
            );
            if (m && m.desc) {
              desc = m.desc;
              break;
            }
          }
        return { style: f.style, desc };
      });
  }
  return { on, comps, styles };
}
function srcHTML(kind, s) {
  const list = s[srcKey(kind)] || [],
    ui = srcState(kind, s),
    LIMIT = 300;
  if (!list.length)
    return `<div class="hint" style="margin-top:12px">No source yet. ${kind === "wc" ? "Enter the components of your first batch, then paste or drop the Windchill data." : "Paste or drop your first SAP report."} Add one source per batch, then tick the sources you want to combine.</div>`;
  let h = `<div class="srclist">${list
    .map(
      (x) => `<div class="srcrow ${x.on ? "on" : ""}">
            <label class="srcpick"><input type="checkbox" data-srcon="${esc(x.id)}" ${x.on ? "checked" : ""}> <b>${esc(x.label)}</b></label>
            <span class="saptags srctags" title="${esc(x.comps.join(", "))}">${x.comps
              .slice(0, 6)
              .map((c) => `<span class="saptag">${esc(c)}</span>`)
              .join(
                "",
              )}${x.comps.length > 6 ? `<span class="hint">+${x.comps.length - 6} more</span>` : ""}</span>
            <span class="hint">${esc(x.file)} · ${x.full.length} full · ${x.partialAll != null ? x.partialAll : x.partial.length} partial</span>
            <button class="btn ghost sm" data-act="srcDel" data-id="${esc(x.id)}" title="Remove this source">✕</button></div>`,
    )
    .join("")}</div>`;
  if (kind === "sap") {
    const latest = list[list.length - 1];
    const cmp = latest && latest.comparison;
    if (cmp) {
      let message = "";
      if (cmp.status === "match") message = "Manual components match SAP Search Parameters. Analysis used your entered components.";
      else if (cmp.status === "different") {
        message = "Component lists do not match. Analysis used your entered components.";
        if (cmp.missingFromSource.length) message += " Missing from SAP Search Parameters: " + cmp.missingFromSource.join(", ") + ".";
        if (cmp.missingFromManual.length) message += " Missing from manual input: " + cmp.missingFromManual.join(", ") + ".";
      } else if (cmp.status === "automatic") message = "Components automatically read from SAP Search Parameters.";
      else message = "No readable components in SAP Search Parameters. Analysis used your entered components; comparison unavailable.";
      h += `<div class="${cmp.status === "different" ? "warn" : "hint"}" role="status" style="margin:10px 0;padding:10px;border-radius:8px;background:${cmp.status === "match" ? "#eaf8ef" : cmp.status === "different" ? "#fff6e9" : "#f4f8fd"};overflow-wrap:anywhere">${esc(message)}</div>`;
    }
  }
  const c = srcCombine(list);
  if (!c.on.length)
    return (
      h +
      '<div class="warn" style="margin-top:10px">Tick at least one source to see its styles.</div>'
    );
  const picked = c.styles.filter((f) => !ui.off.has(f.style.toUpperCase()));
  const partials = [];
  c.on.forEach((x) =>
    x.partial.forEach((m) =>
      partials.push({ ...m, src: x.label, total: x.comps.length }),
    ),
  );
  h += `<div class="sapstats src-match-stats" aria-label="Match summary">
          <div class="sapstat"><b>${c.comps.length}</b>Eligible components</div>
          <button type="button" class="sapstat src-match-card ${ui.tab === "full" ? "active" : ""}" data-act="srcTab" data-tab="full" aria-pressed="${ui.tab === "full"}"><b>${c.styles.length}</b>Full matches</button>
          <button type="button" class="sapstat src-match-card ${ui.tab === "partial" ? "active" : ""}" data-act="srcTab" data-tab="partial" aria-pressed="${ui.tab === "partial"}"><b>${partials.length}</b>Partial matches</button>
        </div>`;
  if (ui.tab === "full") {
    h += c.styles.length
      ? `<div class="hint">Styles that are a full match in every ticked source (${c.on.length === 1 ? "1 source" : c.on.length + " sources"}).</div>
            <div class="sapbar"><button class="btn primary sm" id="srcInsBtn" data-act="srcInsert">Insert ${picked.length} selected into table</button>
              <button class="btn ghost sm" data-act="srcCopy">Copy selected</button>
              <label><input type="checkbox" data-srcall ${picked.length === c.styles.length ? "checked" : ""}> Select all</label></div>
            <div class="table-wrap" style="max-height:300px"><table><thead><tr><th class="rn"></th><th>Style</th><th>Description</th></tr></thead><tbody>${c.styles
              .slice(0, LIMIT)
              .map(
                (f) =>
                  `<tr style="cursor:auto"><td class="rn sapchk"><input type="checkbox" data-srci="${esc(f.style.toUpperCase())}" ${ui.off.has(f.style.toUpperCase()) ? "" : "checked"}></td><td>${esc(f.style)}</td><td>${esc(f.desc)}</td></tr>`,
              )
              .join("")}</tbody></table></div>
            ${c.styles.length > LIMIT ? `<div class="hint">Showing the first ${LIMIT} of ${c.styles.length}. All ticked styles are still inserted.</div>` : ""}`
      : '<div class="warn">No style is a full match in all the ticked sources. Untick a source to widen the result.</div>';
  } else {
    h += partials.length
      ? `<div class="table-wrap" style="max-height:300px"><table><thead><tr><th>Style</th><th>Description</th><th>Found</th><th>Missing components</th><th>Source</th></tr></thead><tbody>${partials
          .slice(0, LIMIT)
          .map(
            (m) =>
              `<tr style="cursor:auto"><td>${esc(m.style)}</td><td>${esc(m.desc)}</td><td>${m.found} / ${m.total}</td><td>${esc((m.missing || []).join(", "))}</td><td>${esc(m.src)}</td></tr>`,
          )
          .join("")}</tbody></table></div>
            ${partials.length > LIMIT ? `<div class="hint">Showing the first ${LIMIT} of ${partials.length}.</div>` : ""}`
      : '<div class="hint">No partial matches found.</div>';
  }
  return h;
}
function sapBlock(s) {
  const a = s.sapAz;
  return `<div class="azwrap">
          <div class="toolbar"><div><b>SAP Report Matcher</b></div></div>
          <div class="wchead"><span><b>Components of this batch</b> <span class="hint">optional; separate with commas, semicolons, spaces or new lines</span></span></div>
          <textarea id="sapComps" class="wctext" rows="2" placeholder="Example: 895046204; 895046252; 900748200">${esc(s.sapComps || "")}</textarea>
          <div class="hint" style="margin-bottom:8px">If left blank, components are read from SAP Search Parameters. If entered, your list is used and compared with the report.</div>
          <div class="pastebox dropzone" contenteditable="true" data-placeholder="Click here and press Ctrl+V to paste a SAP report (one report = one source), or drag and drop the saved .html file here."></div>
          <div class="sapbar" style="margin:6px 0 0"><button class="btn ghost sm" data-act="sapPick">Choose file…</button><span class="hint">.html, .htm or .txt</span></div>
          <input type="file" id="sapFile" accept=".html,.htm,.txt,text/html,text/plain" hidden>
          ${a ? `<div class="azsum"><span>Last insert ${esc(fmtDate(a.at))} from ${esc(a.file)}: added <b>${a.added}</b> styles${a.comps ? ` and <b>${a.comps}</b> components` : ""} (<b>${a.total}</b> styles now in the table).</span></div>` : ""}
          <div id="srcBox">${srcHTML("sap", s)}</div></div>`;
}
function wcBlock(s) {
  const a = s.wcAz,
    data = wcData[s.id];
  return `<div class="azwrap">
          <div class="toolbar"><div><b>Windchill Style Matcher</b></div></div>
          <div class="wchead"><span><b>Components of this batch</b> <span class="hint">separate with commas, spaces or new lines</span></span><button class="btn primary sm" data-act="wcAdd" ${data ? "" : "disabled"}>Add as new source</button></div>
          <textarea id="wcComps" class="wctext" rows="2" placeholder="Example: 895046204, 895046252; 900748200">${esc(s.wcComps || "")}</textarea>
          <div class="pastebox dropzone wcdrop" contenteditable="true" data-placeholder="Click here and press Ctrl+V to paste the Windchill export (copy the whole table from Excel), or drag and drop the Excel file here."></div>
          <div class="sapbar" style="margin:6px 0 0"><button class="btn ghost sm" data-act="wcPick">Choose file…</button><span class="hint">.xlsx, .xls, .xlsm or .csv</span>
            <span class="hint">${data ? `· Data loaded: ${data.recs.length} eligible rows from ${esc(data.file)}. For the next batch, change the components and press Add as new source.` : "· No data loaded yet."}</span></div>
          <input type="file" id="wcFile" accept=".xlsx,.xls,.xlsm,.csv" hidden>
          ${a ? `<div class="azsum"><span>Last insert ${esc(fmtDate(a.at))} from ${esc(a.file)}: added <b>${a.added}</b> styles${a.comps ? ` and <b>${a.comps}</b> components` : ""} (<b>${a.total}</b> styles now in the table).</span></div>` : ""}
          <div id="srcBox">${srcHTML("wc", s)}</div></div>`;
}
function tableBlock(key, title, rows) {
  const w = rect(rows);
  const n = rows.slice(1).filter((r) => r.some((c) => String(c).trim())).length;
  let h = `<div class="tblock" data-key="${key}">
          <div class="toolbar"><div>${title ? `<b>${esc(title)}</b> ` : ""}<span class="count">${n} rows with data</span></div>
            <div class="btns"><button class="btn ghost sm" data-act="addRow">+ Row</button><button class="btn ghost sm" data-act="addCol">+ Column</button><button class="btn ghost sm" data-act="clear">Clear table</button></div></div>
          ${
            key === "windchill" || key === "sap"
              ? `<div class="btns" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 12px">
            <button class="btn primary sm" data-act="srcCopyFormatted">Copy Formatted Results</button>
            <button class="btn ghost sm" data-act="srcCopyStyles">Copy Styles</button>
            <button class="btn ghost sm" data-act="srcCopyComponents">Copy Components</button>
            <button class="btn ghost sm" data-act="srcCopy">Copy Style + Description</button>
          </div>`
              : ""
          }
          <div class="table-wrap"><table><thead><tr><th class="rn"></th>`;
  for (let c = 0; c < w; c++)
    h += `<th><div class="hcell"><span class="hdr" contenteditable="${CE}" data-r="0" data-c="${c}">${esc(rows[0][c])}</span><button class="x" data-act="delCol" data-c="${c}" title="Delete column">×</button></div></th>`;
  h += "</tr></thead><tbody>";
  for (let r = 1; r < rows.length; r++) {
    h += `<tr style="cursor:auto"><td class="rn"><button class="x" data-act="delRow" data-r="${r}" title="Delete row">×</button></td>`;
    for (let c = 0; c < w; c++)
      h += `<td contenteditable="${CE}" data-r="${r}" data-c="${c}">${esc(rows[r][c])}</td>`;
    h += "</tr>";
  }
  return h + "</tbody></table></div></div>";
}
function renderPane() {
  xr = null;
  const s = part(state.active),
    pane = $("pane");
  if (state.tab !== "prodref") {
    const label = tabDefs.find((x) => x[0] === state.tab)[1];
    const safe = (fn) => {
      try {
        return fn();
      } catch (err) {
        console.error(err);
        return "";
      }
    }; // a problem in the helper box must never hide the table
    pane.innerHTML =
      (state.tab === "windchill"
        ? safe(() => wcBlock(s))
        : state.tab === "sap"
          ? safe(() => sapBlock(s))
          : "") + tableBlock(state.tab, label, s.data[state.tab]);
    return;
  }
  pane.innerHTML = renderProdRef(s);
}
["dragover", "drop"].forEach((t) =>
  window.addEventListener(t, (e) => {
    if (
      e.dataTransfer &&
      Array.prototype.includes.call(e.dataTransfer.types || [], "Files") &&
      !e.target.closest(".dropzone")
    )
      e.preventDefault();
  }),
);
let sel = null; // currently selected cell {key,r,c}
let xr = null; // click-and-drag range selection {key, ar, ac (anchor cell), er, ec (end cell)}
const cellEl = (key, r, c) =>
  $("pane").querySelector(
    `.tblock[data-key="${key}"] [data-r="${r}"][data-c="${c}"]`,
  );
function selectAll(el) {
  const rg = document.createRange();
  rg.selectNodeContents(el);
  const g = getSelection();
  g.removeAllRanges();
  g.addRange(rg);
}
function focusCell(key, r, c) {
  const el = cellEl(key, r, c);
  if (!el) return false;
  el.focus();
  selectAll(el);
  return true;
}
function caretInfo(el) {
  const g = getSelection();
  if (!g.rangeCount || !el.contains(g.anchorNode)) return null;
  const rg = g.getRangeAt(0);
  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(rg.startContainer, rg.startOffset);
  const post = document.createRange();
  post.selectNodeContents(el);
  post.setStart(rg.endContainer, rg.endOffset);
  return {
    collapsed: rg.collapsed,
    before: pre.toString(),
    after: post.toString(),
  };
}
function saveCell(el, live) {
  if (!el || !el.dataset || el.dataset.r === undefined || !el.isConnected)
    return;
  const blk = el.closest(".tblock");
  if (!blk) return;
  const s = part(state.active),
    rows = getRows(s, blk.dataset.key),
    r = +el.dataset.r,
    c = +el.dataset.c;
  if (!rows[r]) return;
  const raw = el.innerText || "",
    v = raw.replace(/\s*\n\s*/g, " ").trim();
  if (!live && v !== raw.replace(/\n+$/, "")) el.textContent = v; // one cell = one value, no line breaks
  if (rows[r][c] !== v) {
    rows[r][c] = v;
    if (
      (blk.dataset.key === "windchill" || blk.dataset.key === "sap") &&
      r > 0 &&
      (c === 1 || c === 3)
    ) {
      const row = rows[r],
        comp = String(row[1] ?? "").trim(),
        style = String(row[2] ?? "").trim();
      if (comp && !style) {
        if (
          c === 1 &&
          !String(row[3] ?? "").trim() &&
          componentDescription(blk.dataset.key, comp)
        ) {
          row[3] = componentDescription(blk.dataset.key, comp);
          const cell = blk.querySelector(`[data-r="${r}"][data-c="3"]`);
          if (cell) cell.textContent = row[3];
        }
        rememberComponent(blk.dataset.key, comp, row[3]);
      }
    }
    markData(s);
    persist();
  }
}
function bindPane() {
  const pane = $("pane");
  const isCell = (el) =>
    el && el.dataset && el.dataset.r !== undefined && el.isContentEditable;
  const snapshot = () => {
    const s = part(state.active),
      before = JSON.stringify({
        d: s.data,
        m: s.prodrefMissing,
        a: s.az || null,
        sa: s.sapAz || null,
        wa: s.wcAz || null,
      });
    return () => {
      const o = JSON.parse(before);
      s.data = o.d;
      s.prodrefMissing = o.m;
      s.az = o.a || undefined;
      s.sapAz = o.sa || undefined;
      s.wcAz = o.wa || undefined;
      sel = null;
      persist();
      renderPane();
    };
  };
  const srcRefresh = (s) => {
    const el = $("srcBox");
    if (el) el.innerHTML = srcHTML(srcKind(), s);
  };
  function addSource(kind, s, d) {
    const list = s[srcKey(kind)] || (s[srcKey(kind)] = []);
    const n = 1 + list.reduce((m, x) => Math.max(m, x.n || 0), 0);
    list.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      n,
      label: "Batch " + n,
      file: d.file,
      comps: d.comps,
      eligible: d.eligible,
      full: d.full,
      partial: d.partial.slice(0, 500),
      partialAll: d.partial.length,
      comparison: d.comparison || null,
      on: true,
    });
    srcState(kind, s).off.clear();
    markData(s);
    persist();
    renderPane();
    toast(
      `Batch ${n} added: ${d.full.length} full match${d.full.length === 1 ? "" : "es"} and ${d.partial.length} partial.`,
    );
  }
  function addWcSource(s) {
    const data = wcData[s.id],
      req = parseComponents(s.wcComps || "");
    if (!data) {
      toast("Paste or drop the Windchill data first.");
      return;
    }
    if (!req.length) {
      toast("Enter the components of this batch first.");
      return;
    }
    const res = wcMatch(data.recs, req);
    addSource("wc", s, {
      file: data.file,
      comps: req,
      eligible: res.eligible,
      full: res.full,
      partial: res.partial,
    });
  }
  function applyWcRecs(recs, label) {
    const s = part(state.active);
    wcData[s.id] = { file: label, recs };
    if (parseComponents(s.wcComps || "").length) addWcSource(s);
    else {
      renderPane();
      toast(
        `${recs.length} eligible rows read. Enter the components of this batch, then press Add as new source.`,
      );
    }
  }
  function runWcText(text, label) {
    if (!text || !text.trim()) {
      toast("Nothing to read: the pasted data is empty.");
      return;
    }
    try {
      applyWcRecs(parseWcPaste(text), label);
    } catch (err) {
      toast(esc(err.message || "Couldn't read that data."));
    }
  }
  async function analyzeWcFile(file) {
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) {
      toast("Please choose an Excel file (.xlsx, .xls, .xlsm) or a .csv file.");
      return;
    }
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      let recs = null;
      for (const sn of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], {
          header: 1,
          raw: false,
          defval: "",
        });
        recs = wcExtract(rows);
        if (recs) break;
      }
      if (!recs) {
        toast(
          "Could not find a sheet with the columns Used In, Used In Desc, Input Part and Level Indicator.",
        );
        return;
      }
      applyWcRecs(recs, file.name);
    } catch (err) {
      toast(
        "Couldn't read that file. Try saving it as .xlsx and choose it again.",
      );
    }
  }
  const srcPicks = (kind, s) => {
    const ui = srcState(kind, s),
      c = srcCombine(s[srcKey(kind)] || []);
    return {
      c,
      picks: c.styles.filter((f) => !ui.off.has(f.style.toUpperCase())),
    };
  };
  // ticked sources -> table: components first (one per row), the styles + descriptions start right under the last component
  function insertSources(kind, s) {
    const { c, picks } = srcPicks(kind, s);
    if (!c.on.length) {
      toast("Tick at least one source first.");
      return;
    }
    if (!picks.length) {
      toast("Tick at least one style first.");
      return;
    }
    const rows = s.data[kind === "wc" ? "windchill" : "sap"],
      append = true; // Always preserve existing styles for both SAP and Windchill.
    while (rows[0].length < 4) {
      rows[0].push("Column " + (rows[0].length + 1));
      for (let r = 1; r < rows.length; r++) rows[r].push("");
    }
    const w = rows[0].length;
    const existing = append
      ? rows
          .slice(1)
          .filter((r) => String(r[2] || "").trim())
          .map((r) => [String(r[2]).trim(), String(r[3] || "").trim()])
      : [];
    const seen = new Set(existing.map((q) => q[0].toUpperCase())),
      add = [];
    picks.forEach((x) => {
      const k = x.style.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        add.push([x.style, x.desc]);
      }
    });
    const oldComponentDescriptions = new Map();
    rows.slice(1).forEach((r) => {
      const comp = String(r[1] || "").trim(),
        desc = String(r[3] || "").trim();
      if (comp && !String(r[2] || "").trim() && desc) {
        oldComponentDescriptions.set(componentKey(comp), desc);
        rememberComponent(kind, comp, desc);
      }
    });
    const existingC = append
      ? rows
          .slice(1)
          .map((r) => String(r[1] || "").trim())
          .filter(Boolean)
      : [];
    const seenC = new Set(existingC.map((x) => x.toUpperCase())),
      addC = [];
    c.comps.forEach((x) => {
      const k = x.toUpperCase();
      if (!seenC.has(k)) {
        seenC.add(k);
        addC.push(x);
      }
    });
    if (!add.length && !addC.length) {
      toast(
        "Nothing new: those styles and components are already in the table.",
      );
      return;
    }
    const undo = snapshot(),
      all = [...existing, ...add],
      allC = [...existingC, ...addC];
    for (let r = 1; r < rows.length; r++) {
      rows[r][1] = "";
      rows[r][2] = "";
      rows[r][3] = "";
    }
    const ensure = (i) => {
      while (rows.length <= i + 1) rows.push(Array(w).fill(""));
    };
    allC.forEach((x, i) => {
      ensure(i);
      rows[i + 1][1] = x;
      rows[i + 1][3] =
        oldComponentDescriptions.get(componentKey(x)) ||
        componentDescription(kind, x);
    });
    const off = allC.length;
    all.forEach((q, i) => {
      ensure(off + i);
      rows[off + 1 + i][2] = q[0];
      rows[off + 1 + i][3] = q[1];
    });
    const info = {
      file: c.on.map((x) => x.label).join(" + "),
      added: add.length,
      comps: addC.length,
      total: all.length,
      at: new Date().toISOString(),
    };
    if (kind === "wc") s.wcAz = info;
    else s.sapAz = info;
    markData(s);
    persist();
    renderPane();
    toast(
      append
        ? `Added ${add.length} styles and ${addC.length} components (${all.length} styles, ${allC.length} components in total).`
        : `Table now has ${all.length} styles and ${allC.length} components (old ones replaced).`,
      undo,
    );
  }
  function copySources(kind, s) {
    const { picks } = srcPicks(kind, s);
    if (!picks.length) {
      toast("Tick at least one style first.");
      return;
    }
    const text = picks
      .map((x) => `${x.style}\t${x.desc}`.replace(/[\r\n]+/g, " "))
      .join("\r\n");
    (navigator.clipboard
      ? navigator.clipboard.writeText(text)
      : Promise.reject()
    ).then(
      () =>
        toast(
          `${picks.length} styles copied (Style and Description, no header).`,
        ),
      () => toast("Couldn't copy automatically."),
    );
  }
  async function copyMatcherText(text, message) {
    if (!text) {
      toast("Nothing to copy.");
      return;
    }
    try {
      if (navigator.clipboard && window.isSecureContext)
        await navigator.clipboard.writeText(text);
      else {
        const el = document.createElement("textarea");
        el.value = text;
        el.style.cssText = "position:fixed;left:-9999px";
        document.body.append(el);
        el.select();
        const ok = document.execCommand("copy");
        el.remove();
        if (!ok) throw Error("Clipboard failed");
      }
      toast(message);
    } catch (e) {
      toast("Unable to copy. Please allow clipboard access.");
    }
  }
  function copyMatcherResult(kind, s, mode) {
    // Use the actual saved Where Used rows so component descriptions are not lost.
    const key = kind === "wc" ? "windchill" : "sap";
    const grid = s.data[key] || [];
    const headers = grid[0] || HEADERS[key];
    const normHeader = v => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const col = (names, fallback) => {
      const i = headers.findIndex(h => names.includes(normHeader(h)));
      return i < 0 ? fallback : i;
    };
    const cc = col(["servicepartcomponent", "component", "components", "inputpart"], 1);
    const sc = col(["styles", "style", "stylenumber", "usedin"], 2);
    const dc = col(["description", "descriptions", "desc", "componentdescription"], 3);
    const clean = v => String(v ?? "").replace(/[\t\r\n]+/g, " ");
    const data = grid.slice(1).map(r => [clean(r[cc]), clean(r[sc]), clean(r[dc])])
      .filter(r => r.some(v => v.trim()));
    const text = mode === "components"
      ? [...new Set(data.map(r => r[0]).filter(Boolean))].join("\r\n")
      : mode === "styles"
        ? [...new Set(data.map(r => r[1]).filter(Boolean))].join("\r\n")
        : data.map(r => r.join("\t")).join("\r\n");
    copyMatcherText(text, "Table results copied.");
  }
  const hasFiles = (e) =>
    e.dataTransfer &&
    Array.prototype.includes.call(e.dataTransfer.types || [], "Files");
  const azTarget = (e) => e.target.closest && e.target.closest(".dropzone");
  pane.ondragover = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    const t = azTarget(e);
    pane
      .querySelectorAll(".dropzone")
      .forEach((x) => x.classList.toggle("drag", x === t));
  };
  pane.ondragleave = (e) => {
    if (!pane.contains(e.relatedTarget))
      pane
        .querySelectorAll(".dropzone")
        .forEach((x) => x.classList.remove("drag"));
  };
  pane.ondrop = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    pane
      .querySelectorAll(".dropzone")
      .forEach((x) => x.classList.remove("drag"));
    const tg = azTarget(e);
    if (!tg) {
      toast("Drop the file onto the box at the top of this tab.");
      return;
    }
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (tg.classList.contains("wcdrop")) analyzeWcFile(f);
    else analyzeSapFile(f);
  };
  function applySapData(data, label, comparison) {
    addSource("sap", part(state.active), {
      comparison,
      file: label,
      comps: data.req,
      eligible: data.rowCount,
      full: data.full.map((x) => ({ style: x.material, desc: x.description })),
      partial: data.partial.map((x) => ({
        style: x.material,
        desc: x.description,
        found: x.matched,
        missing: x.missing,
      })),
    });
  }
  function runSapText(text, label) {
    if (!text || !text.trim()) {
      toast("Nothing to read: the pasted text or file is empty.");
      return;
    }
    try {
      const entered = parseComponents(part(state.active).sapComps || "");
      const fromReport = quickSapSearchMaterials(text);
      const required = entered.length ? entered : fromReport;
      if (!required.length) throw Error("No components found. Enter components above or provide SAP Search Parameters with Material entries.");
      // Same matcher and manual-versus-report comparison as Quick SAP.
      const matched = quickSapMatch(text, required);
      const comparison = quickSapCompare(entered, fromReport);
      applySapData({ req: required, rowCount: matched.rowCount, full: matched.full.map(x => ({ material: x.material, description: x.description })), partial: matched.partial.map(x => ({ material: x.material, description: x.description, matched: x.matched, missing: x.missing })) }, label, comparison);
    } catch (err) {
      toast(esc(err.message || "Couldn't read that report."));
    }
  }
  async function analyzeSapFile(file) {
    if (!/\.(html?|txt)$/i.test(file.name)) {
      toast("Please choose the SAP report saved as .html, .htm or .txt.");
      return;
    }
    try {
      runSapText(await file.text(), file.name);
    } catch (err) {
      toast("Couldn't read that file.");
    }
  }
  pane.onmousedown = (e) => {
    if (e.target.closest("[data-act]")) e.preventDefault();
  }; // keep the selected cell while clicking + Row / + Column
  pane.onclick = (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const s = part(state.active),
      act = b.dataset.act;
    if (act === "copyProdRefFormatted" || act === "repull") {
      handleProdRefAction(act, s);
      return;
    }
    if (act === "sapPick") {
      const f = $("sapFile");
      if (f) f.click();
      return;
    }
    if (act === "wcPick") {
      const f = $("wcFile");
      if (f) f.click();
      return;
    }
    if (act === "wcAdd") {
      addWcSource(s);
      return;
    }
    if (act === "srcDel") {
      const k = srcKey(srcKind());
      s[k] = (s[k] || []).filter((x) => x.id !== b.dataset.id);
      persist();
      srcRefresh(s);
      return;
    }
    if (act === "srcTab") {
      srcState(srcKind(), s).tab = b.dataset.tab;
      srcRefresh(s);
      return;
    }
    if (act === "srcInsert") {
      insertSources(srcKind(), s);
      return;
    }
    if (act === "srcCopy") {
      copySources(srcKind(), s);
      return;
    }
    if (act === "srcCopyFormatted") {
      copyMatcherResult(srcKind(), s, "formatted");
      return;
    }
    if (act === "srcCopyStyles") {
      copyMatcherResult(srcKind(), s, "styles");
      return;
    }
    if (act === "srcCopyComponents") {
      copyMatcherResult(srcKind(), s, "components");
      return;
    }
    if (isCell(document.activeElement)) saveCell(document.activeElement); // keep what was just typed before the table changes
    const key = b.closest(".tblock").dataset.key,
      rows = getRows(s, key),
      w = rect(rows);
    const ae = document.activeElement,
      aeBlk = isCell(ae) && ae.closest(".tblock");
    const cur =
      aeBlk && aeBlk.dataset.key === key
        ? { r: +ae.dataset.r, c: +ae.dataset.c }
        : sel && sel.key === key
          ? sel
          : null;
    const here = cur && cur.r < rows.length && cur.c < w ? cur : null;
    let focus = null;
    if (act === "addRow") {
      const at = here ? here.r + 1 : rows.length; // directly below the selected cell
      rows.splice(at, 0, Array(w).fill(""));
      focus = [at, here ? here.c : 0];
    } else if (act === "addCol") {
      const at = here ? here.c + 1 : w; // directly right of the selected cell
      rows.forEach((r, i) =>
        r.splice(at, 0, i === 0 ? "Column " + (w + 1) : ""),
      );
      focus = [here ? here.r : 1, at];
    } else {
      const undo = snapshot();
      if (act === "delRow") rows.splice(+b.dataset.r, 1);
      else if (act === "delCol") {
        if (w <= 1) {
          toast("A table needs at least one column.");
          return;
        }
        rows.forEach((r) => r.splice(+b.dataset.c, 1));
      } else if (act === "clear") {
        setRows(s, key, [rows[0], ...blankRows(w)]);
        if (key === "windchill") s.wcAz = undefined;
        if (key === "sap") s.sapAz = undefined;
      }
      sel = null;
      toast("Done.", undo);
    }
    markData(s);
    persist();
    renderPane();
    if (focus) focusCell(key, focus[0], focus[1]);
  };
  pane.onchange = (e) => {
    const t = e.target;
    if (t.id === "sapFile") {
      const f = t.files && t.files[0];
      if (f) analyzeSapFile(f);
      t.value = "";
      return;
    }
    if (t.id === "wcFile") {
      const f = t.files && t.files[0];
      if (f) analyzeWcFile(f);
      t.value = "";
      return;
    }
    if (
      t.dataset &&
      (t.dataset.srcon !== undefined ||
        t.dataset.srci !== undefined ||
        t.dataset.srcall !== undefined)
    ) {
      const kind = srcKind(),
        ps = part(state.active),
        list = ps[srcKey(kind)] || [],
        ui = srcState(kind, ps);
      if (t.dataset.srcon !== undefined) {
        const x = list.find((y) => y.id === t.dataset.srcon);
        if (x) x.on = t.checked;
        persist();
        srcRefresh(ps);
        return;
      }
      const all = srcCombine(list).styles;
      if (t.dataset.srcall !== undefined) {
        ui.off = t.checked
          ? new Set()
          : new Set(all.map((f) => f.style.toUpperCase()));
        srcRefresh(ps);
        return;
      }
      if (t.checked) ui.off.delete(t.dataset.srci);
      else ui.off.add(t.dataset.srci);
      const n = all.filter((f) => !ui.off.has(f.style.toUpperCase())).length;
      const btn = $("srcInsBtn");
      if (btn) btn.textContent = `Insert ${n} selected into table`;
      const sa = pane.querySelector("[data-srcall]");
      if (sa) sa.checked = n === all.length;
      return;
    }
  };
  pane.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!isCell(el)) return;
    const blk = el.closest(".tblock");
    sel = { key: blk.dataset.key, r: +el.dataset.r, c: +el.dataset.c };
    setTimeout(() => {
      if (document.activeElement === el && getSelection().isCollapsed)
        selectAll(el);
    }, 0); // Excel-like: typing replaces
  });
  pane.addEventListener("keydown", (e) => {
    // the SAP box only receives pasted/dropped reports, not typing
    const t = e.target;
    if (
      t.classList &&
      t.classList.contains("dropzone") &&
      !(e.ctrlKey || e.metaKey) &&
      e.key !== "Tab"
    )
      e.preventDefault();
  });
  pane.addEventListener("focusout", (e) => {
    if (isCell(e.target)) saveCell(e.target);
  });
  pane.addEventListener("input", (e) => {
    if (isCell(e.target)) {
      saveCell(e.target, true);
      return;
    }
    if (e.target.id === "wcComps" || e.target.id === "sapComps") {
      const s = part(state.active);
      s[e.target.id === "wcComps" ? "wcComps" : "sapComps"] = e.target.value;
      persist();
    }
  }); // keep typed text saved as you type
  /* ----- click-and-drag range selection, like Excel ----- */
  if (window.__xrOff) window.__xrOff();
  const offs = [],
    on = (t, ev, fn) => {
      t.addEventListener(ev, fn);
      offs.push(() => t.removeEventListener(ev, fn));
    };
  window.__xrOff = () => offs.forEach((f) => f());
  let drag = null,
    dragTimer = null;
  const cellOf = (el) => {
    const c = el && el.closest ? el.closest("[data-r][data-c]") : null;
    return c && c.closest(".tblock") && c.isContentEditable ? c : null;
  };
  const xrRect = () =>
    xr && {
      r1: Math.min(xr.ar, xr.er),
      r2: Math.max(xr.ar, xr.er),
      c1: Math.min(xr.ac, xr.ec),
      c2: Math.max(xr.ac, xr.ec),
    };
  const xrMulti = () => {
    const rc = xrRect();
    return !!rc && (rc.r1 !== rc.r2 || rc.c1 !== rc.c2);
  };
  function xrPaint() {
    pane
      .querySelectorAll(".rsel")
      .forEach((x) => x.classList.remove("rsel", "rt", "rb", "rl", "rr"));
    if (!xrMulti()) return;
    const rc = xrRect(),
      blk = pane.querySelector(`.tblock[data-key="${xr.key}"]`);
    if (!blk) return;
    blk.querySelectorAll("[data-r][data-c]").forEach((el) => {
      const r = +el.dataset.r,
        c = +el.dataset.c;
      if (r < rc.r1 || r > rc.r2 || c < rc.c1 || c > rc.c2) return;
      el.classList.add("rsel");
      if (r === rc.r1) el.classList.add("rt");
      if (r === rc.r2) el.classList.add("rb");
      if (c === rc.c1) el.classList.add("rl");
      if (c === rc.c2) el.classList.add("rr");
    });
  }
  function extendTo(x, y) {
    const c = cellOf(document.elementFromPoint(x, y));
    if (!c || c.closest(".tblock").dataset.key !== drag.key) return;
    const r = +c.dataset.r,
      cc = +c.dataset.c;
    if (!drag.moved) {
      if (r === drag.ar && cc === drag.ac) return;
      drag.moved = true;
      pane.classList.add("xr-drag");
    }
    getSelection().removeAllRanges();
    if (!xr || xr.er !== r || xr.ec !== cc) {
      xr = { key: drag.key, ar: drag.ar, ac: drag.ac, er: r, ec: cc };
      xrPaint();
    }
  }
  const endDrag = () => {
    clearInterval(dragTimer);
    pane.classList.remove("xr-drag");
    drag = null;
  };
  on(pane, "mousedown", (e) => {
    if (e.button !== 0) return;
    const c = cellOf(e.target);
    if (!c) {
      if (!e.target.closest("[data-act]") && xr) {
        xr = null;
        xrPaint();
      }
      return;
    }
    const key = c.closest(".tblock").dataset.key,
      r = +c.dataset.r,
      cc = +c.dataset.c;
    if (e.shiftKey && sel && sel.key === key) {
      // shift + click: extend from the selected cell
      e.preventDefault();
      xr = { key, ar: sel.r, ac: sel.c, er: r, ec: cc };
      xrPaint();
      return;
    }
    if (xr) {
      xr = null;
      xrPaint();
    }
    const sg = getSelection();
    if (sg && !sg.isCollapsed) sg.removeAllRanges(); // nothing selected under the pointer, so the browser cannot start dragging text
    drag = { key, ar: r, ac: cc, moved: false, x: e.clientX, y: e.clientY };
    clearInterval(dragTimer);
    dragTimer = setInterval(() => {
      // keep scrolling while the pointer rests near the edge of the table
      if (!drag || !drag.moved) return;
      const wrap = pane.querySelector(
        `.tblock[data-key="${drag.key}"] .table-wrap`,
      );
      if (!wrap) return;
      const b = wrap.getBoundingClientRect();
      let dx = 0,
        dy = 0;
      if (drag.y > b.bottom - 22) dy = 22;
      else if (drag.y < b.top + 44) dy = -22;
      if (drag.x > b.right - 22) dx = 22;
      else if (drag.x < b.left + 70) dx = -22;
      if (!dx && !dy) return;
      wrap.scrollTop += dy;
      wrap.scrollLeft += dx;
      extendTo(
        Math.min(Math.max(drag.x, b.left + 72), b.right - 4),
        Math.min(Math.max(drag.y, b.top + 46), b.bottom - 4),
      );
    }, 40);
  });
  on(document, "mousemove", (e) => {
    if (!drag) return;
    if (!(e.buttons & 1)) {
      endDrag();
      return;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    extendTo(e.clientX, e.clientY);
  });
  on(document, "mouseup", () => {
    if (drag) endDrag();
  });
  on(pane, "selectstart", (e) => {
    if (drag && drag.moved) e.preventDefault();
  });
  on(pane, "dragstart", (e) => {
    const n = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (n && n.closest(".tblock")) e.preventDefault();
  }); // never drag cell text to another cell
  on(document, "mousedown", (e) => {
    if (xr && !pane.contains(e.target)) {
      xr = null;
      xrPaint();
    }
  });
  function xrText() {
    const rc = xrRect(),
      rows = getRows(part(state.active), xr.key),
      out = [];
    for (let r = rc.r1; r <= rc.r2; r++) {
      const line = [];
      for (let c = rc.c1; c <= rc.c2; c++)
        line.push(
          String((rows[r] || [])[c] == null ? "" : rows[r][c]).replace(
            /[\t\r\n]+/g,
            " ",
          ),
        );
      out.push(line.join("\t"));
    }
    return out.join("\r\n");
  }
  function xrClear() {
    const rc = xrRect(),
      s = part(state.active),
      rows = getRows(s, xr.key);
    const undo = snapshot();
    let n = 0;
    for (let r = Math.max(rc.r1, 1); r <= rc.r2; r++)
      for (let c = rc.c1; c <= rc.c2; c++)
        if (rows[r] && rows[r][c] !== "") {
          rows[r][c] = "";
          n++;
        }
    if (!n) {
      toast("Nothing to clear (header cells are kept).");
      return;
    }
    markData(s);
    persist();
    renderPane();
    toast(`Cleared ${n} cell${n === 1 ? "" : "s"}.`, undo);
  }
  on(document, "copy", (e) => {
    if (!xrMulti() || !pane.isConnected) return;
    e.clipboardData.setData("text/plain", xrText());
    e.preventDefault();
    const rc = xrRect();
    toast(`Copied ${(rc.r2 - rc.r1 + 1) * (rc.c2 - rc.c1 + 1)} cells.`);
  });
  on(document, "cut", (e) => {
    if (!xrMulti() || !pane.isConnected) return;
    e.clipboardData.setData("text/plain", xrText());
    e.preventDefault();
    xrClear();
  });
  pane.ondblclick = (e) => {
    const el = e.target;
    if (!isCell(el)) return;
    const rg = document.createRange();
    rg.selectNodeContents(el);
    rg.collapse(false);
    const g = getSelection();
    g.removeAllRanges();
    g.addRange(rg);
  };
  pane.onkeydown = (e) => {
    const el = e.target;
    if (!isCell(el)) return;
    const blk = el.closest(".tblock"),
      key = blk.dataset.key,
      r = +el.dataset.r,
      c = +el.dataset.c;
    const rows = getRows(part(state.active), key);
    const go = (nr, nc) => {
      e.preventDefault();
      saveCell(el);
      if (nr >= 0 && nr < rows.length && nc >= 0 && nc < rows[0].length)
        focusCell(key, nr, nc);
    };
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.shiftKey &&
      !e.altKey &&
      e.key.toLowerCase() === "a"
    ) {
      // select the whole table
      e.preventDefault();
      xr = { key, ar: 0, ac: 0, er: rows.length - 1, ec: rows[0].length - 1 };
      xrPaint();
      return;
    }
    if (xrMulti() && xr.key === key) {
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        xrClear();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        xr = null;
        xrPaint();
        return;
      }
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      if (
        plain &&
        (e.key.startsWith("Arrow") ||
          e.key === "Enter" ||
          e.key === "Tab" ||
          e.key.length === 1)
      ) {
        xr = null;
        xrPaint();
      } // back to the active cell
    }
    if (
      e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key.startsWith("Arrow")
    ) {
      // shift + arrows: grow the selection
      e.preventDefault();
      const same = xr && xr.key === key,
        base = same ? { r: xr.er, c: xr.ec } : { r, c },
        anc = same ? { r: xr.ar, c: xr.ac } : { r, c };
      const nr = Math.max(
        0,
        Math.min(
          rows.length - 1,
          base.r + (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0),
        ),
      );
      const nc = Math.max(
        0,
        Math.min(
          rows[0].length - 1,
          base.c +
            (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0),
        ),
      );
      xr = { key, ar: anc.r, ac: anc.c, er: nr, ec: nc };
      xrPaint();
      const tgt = pane.querySelector(
        `.tblock[data-key="${key}"] [data-r="${nr}"][data-c="${nc}"]`,
      );
      if (tgt) tgt.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    if (e.key === "Enter") {
      if (e.shiftKey) return go(r - 1, c);
      return go(r + 1, c);
    }
    if (e.key === "Tab") {
      let nr = r,
        nc = c + (e.shiftKey ? -1 : 1);
      if (nc >= rows[0].length) {
        nc = 0;
        nr++;
      } else if (nc < 0) {
        nc = rows[0].length - 1;
        nr--;
      }
      return go(nr, nc);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      el.textContent = rows[r][c] || "";
      selectAll(el);
      return;
    }
    if (e.key === "F2") {
      e.preventDefault();
      const rg = document.createRange();
      rg.selectNodeContents(el);
      rg.collapse(false);
      const g = getSelection();
      g.removeAllRanges();
      g.addRange(rg);
      return;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const ci = caretInfo(el),
      free = !ci || !ci.collapsed;
    if (e.key === "ArrowLeft" && (free || ci.before === "")) go(r, c - 1);
    else if (e.key === "ArrowRight" && (free || ci.after === "")) go(r, c + 1);
    else if (e.key === "ArrowUp" && (free || !ci.before.includes("\n")))
      go(r - 1, c);
    else if (e.key === "ArrowDown" && (free || !ci.after.includes("\n")))
      go(r + 1, c);
  };
  pane.onpaste = (e) => {
    const el = e.target,
      txt = (e.clipboardData || window.clipboardData).getData("text");
    const gridPaste = (key, incoming, here) => {
      const s = part(state.active),
        rows = getRows(s, key);
      const trial = JSON.parse(JSON.stringify(rows)),
        res = applyPaste(
          trial,
          incoming,
          here && here.r < rows.length ? here : null,
        );
      if (res.error) {
        toast(res.error);
        return;
      }
      const undo = snapshot();
      setRows(s, key, trial);
      markData(s);
      persist();
      renderPane();
      toast(res.msg, undo);
    };
    if (el.classList && el.classList.contains("wcdrop")) {
      e.preventDefault();
      toast("Reading the Windchill data…");
      setTimeout(() => runWcText(txt, "Pasted data"), 30);
      return;
    }
    if (el.classList && el.classList.contains("dropzone")) {
      e.preventDefault();
      toast("Reading the SAP report…");
      setTimeout(() => runSapText(txt, "Pasted report"), 30);
      return;
    }
    if (el.classList && el.classList.contains("pastebox")) {
      e.preventDefault();
      const incoming = parseTSV(txt);
      if (!incoming.length) return;
      const key = el.closest(".tblock").dataset.key;
      gridPaste(key, incoming, sel && sel.key === key ? sel : null);
    } else if (isCell(el)) {
      e.preventDefault();
      const grid = parseTSV(txt);
      const single = grid.length <= 1 && (grid[0] || []).length <= 1;
      const tkey = el.closest(".tblock").dataset.key,
        rcv = xrMulti() && xr.key === tkey ? xrRect() : null;
      if (rcv && single && grid.length) {
        // one value pasted onto a selected range: fill every cell of it
        const s = part(state.active),
          rows = getRows(s, tkey),
          undo = snapshot();
        let n = 0;
        for (let r = Math.max(rcv.r1, 1); r <= rcv.r2; r++)
          for (let c = rcv.c1; c <= rcv.c2; c++)
            if (rows[r]) {
              rows[r][c] = grid[0][0];
              n++;
            }
        markData(s);
        persist();
        renderPane();
        toast(`Filled ${n} cells.`, undo);
      } else if (rcv && !single) {
        // several cells pasted onto a range: start at its top-left corner
        gridPaste(tkey, grid, { r: rcv.r1, c: rcv.c1 });
      } else if (single || el.classList.contains("hdr")) {
        // one value (or a header cell): stays in this cell, never a block of text
        document.execCommand(
          "insertText",
          false,
          grid.map((r) => r.join(" ")).join(" "),
        );
      } else {
        // several rows/columns: spread into separate cells from this cell
        gridPaste(el.closest(".tblock").dataset.key, grid, {
          r: +el.dataset.r,
          c: +el.dataset.c,
        });
      }
    }
  };
}

/* ---------- View Excel: read-only copy of the original workbook, tab to tab, with search ---------- */
const XL_ROW = 24;
const xlv = {
  wb: null,
  buf: null,
  sheet: null,
  grids: {},
  q: "",
  only: false,
  matches: {},
  cur: 0,
  names: [],
  xs: null,
};
function xlvGrid(name) {
  if (xlv.grids[name]) return xlv.grids[name];
  const ws = xlv.wb.Sheets[name];
  let rows = [],
    c0 = 0,
    r0 = 0;
  if (ws && ws["!ref"]) {
    const rg = XLSX.utils.decode_range(ws["!ref"]);
    c0 = rg.s.c;
    r0 = rg.s.r;
    rows = XLSX.utils.sheet_to_json(ws, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: true,
    });
  }
  const ncols = Math.min(
    200,
    rows.reduce((m, r) => Math.max(m, r.length), 0),
  );
  const widths = [];
  for (let c = 0; c < ncols; c++) {
    let mx = 3;
    for (let r = 0; r < Math.min(rows.length, 300); r++)
      mx = Math.max(mx, String(rows[r][c] == null ? "" : rows[r][c]).length);
    widths.push(Math.min(320, Math.max(56, mx * 7 + 18)));
  }
  return (xlv.grids[name] = { rows, c0, r0, ncols, widths });
}
function xlvSearch() {
  const q = xlv.q.trim().toLowerCase();
  xlv.matches = {};
  if (!q) return;
  xlv.names.forEach((n) => {
    const g = xlvGrid(n),
      m = [];
    g.rows.forEach((row, i) => {
      for (let c = 0; c < row.length; c++)
        if (String(row[c]).toLowerCase().includes(q)) {
          m.push(i);
          break;
        }
    });
    xlv.matches[n] = m;
  });
}
function xlvTabs() {
  const q = xlv.q.trim();
  $("xlvTabs").innerHTML = xlv.names
    .map((n) => {
      const c = (xlv.matches[n] || []).length;
      return `<button class="xlv-tab ${n === xlv.sheet ? "on" : ""}" data-sheet="${esc(n)}">${esc(n)}${q ? `<span class="bd ${c ? "" : "zero"}">${c}</span>` : ""}</button>`;
    })
    .join("");
}
function xlvList() {
  const g = xlvGrid(xlv.sheet),
    q = xlv.q.trim();
  return xlv.only && q ? xlv.matches[xlv.sheet] || [] : null; // null = every row
}
function xlvDraw() {
  const g = xlvGrid(xlv.sheet),
    body = $("xlvBody"),
    q = xlv.q.trim().toLowerCase();
  const list = xlvList(),
    total = list ? list.length : g.rows.length;
  const H = body.clientHeight || 600,
    st = body.scrollTop;
  const first = Math.max(0, Math.floor(st / XL_ROW) - 12),
    last = Math.min(total, Math.ceil((st + H) / XL_ROW) + 12);
  const curRow = (xlv.matches[xlv.sheet] || [])[xlv.cur];
  const colsHead = Array.from(
    { length: g.ncols },
    (_, c) => `<th data-col="${c}">${XLSX.utils.encode_col(g.c0 + c)}</th>`,
  ).join("");
  let h = `<table style="width:${56 + g.widths.reduce((a, b) => a + b, 0)}px"><colgroup><col style="width:56px">${g.widths.map((w) => `<col style="width:${w}px">`).join("")}</colgroup>
          <thead><tr><th class="rn"></th>${colsHead}</tr></thead><tbody>`;
  if (first > 0)
    h += `<tr style="height:${first * XL_ROW}px"><td colspan="${g.ncols + 1}" style="border:0"></td></tr>`;
  for (let k = first; k < last; k++) {
    const ri = list ? list[k] : k,
      row = g.rows[ri] || [];
    let tds = "";
    for (let c = 0; c < g.ncols; c++) {
      const v = row[c] == null ? "" : String(row[c]);
      tds += `<td data-k="${k}" data-c="${c}" class="${q && v && v.toLowerCase().includes(q) ? "hit" : ""}">${esc(v)}</td>`;
    }
    h += `<tr class="${ri === curRow ? "cur" : ""}"><td class="rn" data-k="${k}" data-rn="1">${g.r0 + ri + 1}</td>${tds}</tr>`;
  }
  if (last < total)
    h += `<tr style="height:${(total - last) * XL_ROW}px"><td colspan="${g.ncols + 1}" style="border:0"></td></tr>`;
  body.innerHTML = h + "</tbody></table>";
  xlvPaintSel();
  const n = (xlv.matches[xlv.sheet] || []).length;
  $("xlvCount").textContent = q
    ? n
      ? `${xlv.cur + 1} / ${n} in this tab`
      : "No match in this tab"
    : `${g.rows.length} rows`;
}
/* ----- click-and-drag selection in the viewer (cells, whole rows via the row number, whole columns via the letter) ----- */
const xlvRect = () =>
  xlv.xs && {
    k1: Math.min(xlv.xs.ak, xlv.xs.ek),
    k2: Math.max(xlv.xs.ak, xlv.xs.ek),
    c1: Math.min(xlv.xs.ac, xlv.xs.ec),
    c2: Math.max(xlv.xs.ac, xlv.xs.ec),
  };
function xlvPaintSel() {
  const body = $("xlvBody");
  if (!body) return;
  body
    .querySelectorAll(".rsel,.hl")
    .forEach((x) => x.classList.remove("rsel", "rt", "rb", "rl", "rr", "hl"));
  const rc = xlvRect(),
    info = $("xlvSel");
  if (!rc) {
    if (info && !info.dataset.msg) info.textContent = "";
    return;
  }
  body.querySelectorAll("td[data-k]").forEach((td) => {
    const k = +td.dataset.k;
    if (k < rc.k1 || k > rc.k2) return;
    if (td.dataset.rn) {
      td.classList.add("hl");
      return;
    }
    const c = +td.dataset.c;
    if (c < rc.c1 || c > rc.c2) return;
    td.classList.add("rsel");
    if (k === rc.k1) td.classList.add("rt");
    if (k === rc.k2) td.classList.add("rb");
    if (c === rc.c1) td.classList.add("rl");
    if (c === rc.c2) td.classList.add("rr");
  });
  body.querySelectorAll("th[data-col]").forEach((th) => {
    const c = +th.dataset.col;
    if (c >= rc.c1 && c <= rc.c2) th.classList.add("hl");
  });
  if (info && !info.dataset.msg) {
    const nr = rc.k2 - rc.k1 + 1,
      nc = rc.c2 - rc.c1 + 1;
    info.textContent =
      nr * nc > 1
        ? `${nr} row${nr === 1 ? "" : "s"} × ${nc} column${nc === 1 ? "" : "s"} selected`
        : "";
  }
}
function xlvSetSel(kind, a, h) {
  // a = where the drag started, h = where the pointer is now
  const g = xlvGrid(xlv.sheet),
    list = xlvList(),
    total = list ? list.length : g.rows.length,
    last = Math.max(0, g.ncols - 1);
  if (kind === "row") xlv.xs = { ak: a.k, ac: 0, ek: h.k, ec: last };
  else if (kind === "col")
    xlv.xs = { ak: 0, ac: a.c, ek: Math.max(0, total - 1), ec: h.c };
  else xlv.xs = { ak: a.k, ac: a.c, ek: h.k, ec: h.c };
  xlvPaintSel();
}
function xlvText() {
  const rc = xlvRect(),
    g = xlvGrid(xlv.sheet),
    list = xlvList(),
    out = [];
  for (let k = rc.k1; k <= rc.k2; k++) {
    const row = g.rows[list ? list[k] : k] || [],
      line = [];
    for (let c = rc.c1; c <= rc.c2; c++)
      line.push(
        String(row[c] == null ? "" : row[c]).replace(/[\t\r\n]+/g, " "),
      );
    out.push(line.join("\t"));
  }
  return out.join("\r\n");
}
function xlvMsg(text) {
  const info = $("xlvSel");
  info.textContent = text;
  info.dataset.msg = "1";
  clearTimeout(xlvMsg.t);
  xlvMsg.t = setTimeout(() => {
    delete info.dataset.msg;
    xlvPaintSel();
  }, 2200);
}
async function xlvCopy() {
  const rc = xlvRect();
  if (!rc) return;
  const text = xlvText(),
    n = (rc.k2 - rc.k1 + 1) * (rc.c2 - rc.c1 + 1);
  try {
    if (navigator.clipboard && window.isSecureContext)
      await navigator.clipboard.writeText(text);
    else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (!ok) throw new Error("copy");
    }
    xlvMsg(`Copied ${n} cell${n === 1 ? "" : "s"}`);
  } catch (e) {
    xlvMsg("Couldn't copy: allow clipboard access and try again");
  }
}
function xlvMove(dk, dc, shift) {
  const g = xlvGrid(xlv.sheet),
    list = xlvList(),
    total = list ? list.length : g.rows.length;
  const cur = xlv.xs || { ak: 0, ac: 0, ek: 0, ec: 0 };
  const nk = Math.max(0, Math.min(total - 1, cur.ek + dk)),
    nc = Math.max(0, Math.min(g.ncols - 1, cur.ec + dc));
  xlv.xs = shift
    ? { ...cur, ek: nk, ec: nc }
    : { ak: nk, ac: nc, ek: nk, ec: nc };
  const body = $("xlvBody"),
    top = nk * XL_ROW,
    H = body.clientHeight || 600;
  if (top < body.scrollTop) body.scrollTop = top;
  else if (top > body.scrollTop + H - 3 * XL_ROW)
    body.scrollTop = top - H + 3 * XL_ROW;
  xlvDraw();
  const el = body.querySelector(`td[data-k="${nk}"][data-c="${nc}"]`);
  if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function xlvBindSelect() {
  const body = $("xlvBody");
  let drag = null,
    timer = null;
  const posOf = (t) => {
    if (!t) return null;
    if (t.matches("th[data-col]")) return { c: +t.dataset.col };
    if (t.dataset.rn) return { k: +t.dataset.k };
    return { k: +t.dataset.k, c: +t.dataset.c };
  };
  const at = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return posOf(
      el && el.closest ? el.closest("td[data-k],th[data-col]") : null,
    );
  };
  const update = (x, y) => {
    const p = at(x, y);
    if (!p || !drag) return;
    const cur = xlv.xs || {};
    drag.h = {
      k: p.k != null ? p.k : drag.h && drag.h.k != null ? drag.h.k : drag.a.k,
      c: p.c != null ? p.c : drag.h && drag.h.c != null ? drag.h.c : drag.a.c,
    };
    xlvSetSel(drag.kind, drag.a, drag.h);
  };
  body.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const t = e.target.closest
      ? e.target.closest("td[data-k],th[data-col]")
      : null;
    if (!t) return;
    const p = posOf(t),
      kind = t.matches("th[data-col]") ? "col" : t.dataset.rn ? "row" : "cell";
    const a =
      kind === "col"
        ? { k: 0, c: p.c }
        : kind === "row"
          ? { k: p.k, c: 0 }
          : { k: p.k, c: p.c };
    if (e.shiftKey && xlv.xs && kind === "cell") {
      e.preventDefault();
      xlv.xs = { ...xlv.xs, ek: p.k, ec: p.c };
      xlvPaintSel();
      return;
    }
    drag = { kind, a, h: { k: a.k, c: a.c }, x: e.clientX, y: e.clientY };
    xlvSetSel(kind, a, drag.h);
    clearInterval(timer);
    timer = setInterval(() => {
      // scroll while the pointer rests near an edge
      if (!drag) return;
      const b = body.getBoundingClientRect();
      let dx = 0,
        dy = 0;
      if (drag.y > b.bottom - 26) dy = 26;
      else if (drag.y < b.top + 34) dy = -26;
      if (drag.x > b.right - 26) dx = 26;
      else if (drag.x < b.left + 70) dx = -26;
      if (!dx && !dy) return;
      body.scrollTop += dy;
      body.scrollLeft += dx;
      update(
        Math.min(Math.max(drag.x, b.left + 72), b.right - 4),
        Math.min(Math.max(drag.y, b.top + 36), b.bottom - 4),
      );
    }, 40);
  });
  document.addEventListener("mousemove", (e) => {
    if (!drag) return;
    if (!(e.buttons & 1)) {
      clearInterval(timer);
      drag = null;
      return;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    update(e.clientX, e.clientY);
  });
  document.addEventListener("mouseup", () => {
    if (drag) {
      clearInterval(timer);
      drag = null;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (
      $("xlv").classList.contains("hidden") ||
      (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))
    )
      return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === "c" || e.key === "C")) {
      if (xlv.xs) {
        e.preventDefault();
        xlvCopy();
      }
      return;
    }
    if (mod && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      const g = xlvGrid(xlv.sheet),
        list = xlvList(),
        total = list ? list.length : g.rows.length;
      xlv.xs = {
        ak: 0,
        ac: 0,
        ek: Math.max(0, total - 1),
        ec: Math.max(0, g.ncols - 1),
      };
      xlvPaintSel();
      return;
    }
    const dir = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[e.key];
    if (dir && !mod && !e.altKey) {
      e.preventDefault();
      xlvMove(dir[0], dir[1], e.shiftKey);
    }
  });
}
function xlvJump() {
  const m = xlv.matches[xlv.sheet] || [],
    body = $("xlvBody");
  if (!m.length) {
    body.scrollTop = 0;
    xlvDraw();
    return;
  }
  const list = xlvList(),
    target = m[xlv.cur],
    pos = list ? list.indexOf(target) : target;
  body.scrollTop = Math.max(0, pos * XL_ROW - (body.clientHeight || 600) / 3);
  xlvDraw();
}
function xlvStep(d) {
  const m = xlv.matches[xlv.sheet] || [];
  if (!m.length) return;
  xlv.cur = (xlv.cur + d + m.length) % m.length;
  xlvJump();
}
function xlvSwitch(name) {
  xlv.sheet = name;
  xlv.cur = 0;
  xlv.xs = null;
  xlvTabs();
  xlvJump();
}
function openExcelView() {
  try {
    // rebuilt every time, so it always reflects the latest analysis work
    xlv.wb = buildUpdatedWorkbook();
    xlv.grids = {};
    xlv.matches = {};
  } catch (e) {
    toast("Couldn't build the updated workbook: " + esc(e.message));
    return;
  }
  const hidden = new Set(
    ((xlv.wb.Workbook && xlv.wb.Workbook.Sheets) || [])
      .map((x, i) => (x.Hidden ? xlv.wb.SheetNames[i] : null))
      .filter(Boolean),
  );
  xlv.names = xlv.wb.SheetNames.filter((n) => !hidden.has(n));
  if (!xlv.names.includes(xlv.sheet)) xlv.sheet = xlv.names[0];
  let el = $("xlv");
  if (!el) {
    el = document.createElement("div");
    el.id = "xlv";
    el.className = "xlv hidden";
    el.innerHTML = `<div class="xlv-top"><div><h3 id="xlvTitle"></h3><div class="sub">Updated workbook (read-only): your original sheets plus the analysed tabs. This is what Download Excel will give you.</div></div><span class="grow"></span>
            <input type="text" id="xlvQ" placeholder="Find a service part / any text…" autocomplete="off">
            <button class="btn ghost sm" id="xlvPrev" title="Previous match">▲</button><button class="btn ghost sm" id="xlvNext" title="Next match (Enter)">▼</button>
            <span class="sub" id="xlvCount"></span><span class="sub" id="xlvSel" style="color:#1769e0;font-weight:600"></span>
            <label><input type="checkbox" id="xlvOnly"> Show matching rows only</label>
            <button class="btn secondary sm" id="xlvClose">Close ✕</button></div>
            <div class="xlv-body" id="xlvBody"></div><div class="xlv-tabs" id="xlvTabs"></div>`;
    document.body.appendChild(el);
    let t = null;
    $("xlvQ").oninput = (e) => {
      clearTimeout(t);
      t = setTimeout(() => {
        xlv.q = e.target.value;
        xlv.cur = 0;
        xlv.xs = null;
        xlvSearch();
        xlvTabs();
        xlvJump();
      }, 250);
    };
    $("xlvQ").onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        xlvStep(e.shiftKey ? -1 : 1);
      }
    };
    $("xlvNext").onclick = () => xlvStep(1);
    $("xlvPrev").onclick = () => xlvStep(-1);
    $("xlvOnly").onchange = (e) => {
      xlv.only = e.target.checked;
      xlv.cur = 0;
      xlv.xs = null;
      xlvJump();
    };
    $("xlvClose").onclick = closeExcelView;
    $("xlvTabs").onclick = (e) => {
      const b = e.target.closest("[data-sheet]");
      if (b) xlvSwitch(b.dataset.sheet);
    };
    $("xlvBody").onscroll = () => {
      cancelAnimationFrame(xlv.raf);
      xlv.raf = requestAnimationFrame(xlvDraw);
    };
    xlvBindSelect();
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || $("xlv").classList.contains("hidden")) return;
      if (xlv.xs) {
        xlv.xs = null;
        xlvPaintSel();
      } else closeExcelView();
    });
  }
  $("xlvTitle").textContent =
    state.wb.name.replace(/\.xlsx?$/i, "") + " (updated)";
  const pre = state.selected || ""; // the service part chosen in the summary table, if any
  if (pre && !xlv.q) {
    xlv.q = pre;
  }
  $("xlvQ").value = xlv.q;
  $("xlvOnly").checked = xlv.only;
  el.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  xlv.cur = 0;
  xlv.xs = null;
  xlvSearch();
  xlvTabs();
  xlvJump();
  if (xlv.q) {
    const first = xlv.names.find((n) => (xlv.matches[n] || []).length);
    if (first && !(xlv.matches[xlv.sheet] || []).length) xlvSwitch(first);
  }
}
function closeExcelView() {
  const el = $("xlv");
  if (el) el.classList.add("hidden");
  document.body.style.overflow = "";
}

/* ---------- Download Excel ---------- */
function putTable(ws, rows, r0, c0) {
  const t = rows.map((r) => [...r]);
  while (t.length > 1 && t[t.length - 1].every((c) => !String(c).trim()))
    t.pop();
  XLSX.utils.sheet_add_aoa(
    ws,
    t.map((r) => r.map((c) => (String(c) === "" ? null : String(c)))),
    { origin: { r: r0, c: c0 } },
  );
}
function clearRange(ws, r1, c1, r2, c2) {
  for (let r = r1; r <= r2; r++)
    for (let c = c1; c <= c2; c++) delete ws[XLSX.utils.encode_cell({ r, c })];
}
function updateServiceParts(wb, parts) {
  const ws = wb.Sheets[wb.SheetNames.find(isServicePartsName)];
  const ref = XLSX.utils.decode_range(ws["!ref"] || "A1:A1"),
    hdr = {};
  for (let c = ref.s.c; c <= ref.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: ref.s.r, c })];
    if (cell) hdr[norm(cell.v)] = c;
  }
  let next = ref.e.c + 1;
  const col = (aliases, label) => {
    for (const a of aliases) if (hdr[a] !== undefined) return hdr[a];
    const c = next++;
    ws[XLSX.utils.encode_cell({ r: ref.s.r, c })] = { t: "s", v: label };
    hdr[aliases[0]] = c;
    return c;
  };
  const cId = hdr.partnumber ?? hdr.material;
  const cAsg = col(["assignedto", "assignee"], "Assigned To"),
    cSt = col(["status"], "Status"),
    cSA = col(["startedat"], "Started At"),
    cCA = col(["completedat"], "Completed At"),
    cLU = col(["lastupdated"], "Last Updated"),
    cDu = col(["duration"], "Duration");
  const put = (r, c, v) => {
    const a = XLSX.utils.encode_cell({ r, c });
    if (v === "" || v == null) delete ws[a];
    else ws[a] = { t: "s", v: String(v) };
  };
  for (let r = ref.s.r + 1; r <= ref.e.r; r++) {
    const cell = ws[XLSX.utils.encode_cell({ r, c: cId })];
    if (!cell) continue;
    const p = parts.find((x) => x.id === String(cell.v).trim());
    if (!p) continue;
    put(r, cAsg, p.assignee);
    put(r, cSt, p.status);
    put(r, cSA, stamp(p.startedAt));
    put(r, cCA, stamp(p.completedAt));
    put(r, cLU, p.updated ? fmtDate(p.updated) : "");
    put(
      r,
      cDu,
      p.status === "Completed" && p.startedAt && p.completedAt
        ? fmtDuration(
            Math.max(0, new Date(p.completedAt) - new Date(p.startedAt)),
          )
        : "",
    );
  }
  ws["!ref"] = XLSX.utils.encode_range({
    s: ref.s,
    e: { r: ref.e.r, c: next - 1 },
  });
}
// A new tab starts from the template's layout only: keep the top block and table headers, drop every sample row
// below them (results A8+, Windchill/SAP E8:N, product reference P9+). The template tab itself is never touched.
function clearTemplateBody(ws) {
  Object.keys(ws).forEach((k) => {
    if (k[0] === "!") return;
    const a = XLSX.utils.decode_cell(k);
    if ((a.c <= 14 && a.r >= 7) || (a.c >= 15 && a.r >= 8)) delete ws[k];
  });
  if (ws["!merges"])
    ws["!merges"] = ws["!merges"].filter(
      (m) => !((m.s.c <= 14 && m.s.r >= 7) || (m.s.c >= 15 && m.s.r >= 8)),
    );
}
function writeStyleSheet(wb, p, tplName) {
  let ws = wb.Sheets[p.id.slice(0, 31)];
  if (!ws) {
    ws = tplName
      ? structuredClone(wb.Sheets[tplName])
      : XLSX.utils.aoa_to_sheet([[]]);
    XLSX.utils.book_append_sheet(wb, ws, p.id.slice(0, 31));
    if (ws.B1) ws.B1.v = p.id;
    if (ws.B2) ws.B2.v = p.plant || "Not Found";
  }
  // new tab (template sample rows) or a tab that already exists in the uploaded file (older results): start the table
  // areas empty, so only what is on the analysis page ends up in Excel and nothing old is left behind
  clearTemplateBody(ws);
  const d = p.data;
  putTable(ws, d.results, 6, 0); // A7
  clearRange(ws, 6, 4, 8, 8);
  putTable(ws, d.windchill, 6, 4); // E7
  clearRange(ws, 6, 10, 8, 13);
  putTable(ws, d.sap, 6, 10); // K7
  clearRange(ws, 8, 15, 9, 17); // P9:R10 placeholders
  let r = 8;
  d.prodref.forEach((sec) => {
    XLSX.utils.sheet_add_aoa(ws, [["Page " + sec.page, sec.title || null]], {
      origin: { r, c: 15 },
    });
    putTable(ws, sec.rows, r + 1, 15);
    const body = sec.rows.slice(1);
    while (body.length && body[body.length - 1].every((c) => !String(c).trim()))
      body.pop();
    r += 2 + body.length + 1;
  });
}
// the workbook as it would be downloaded: original file + status columns + one analysed tab per service part
function buildUpdatedWorkbook() {
  const wbs = state.wb;
  let wb,
    tpl = null;
  if (origBuf) {
    wb = XLSX.read(origBuf, { type: "array", cellNF: true, cellStyles: true });
    tpl = wb.SheetNames.find(isTemplateName) || null;
  } else {
    wb = XLSX.utils.book_new();
    const pr = [[]];
    Object.values(wbs.prodRefPages || {})
      .sort((a, b) => a.page - b.page)
      .forEach((pg) => {
        pr.push(["", `Page : ${pg.page}${pg.title ? " - " + pg.title : ""}`]);
        pg.rows.forEach((r) => pr.push(["", ...r]));
        pr.push([]);
      });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(pr),
      "Prod Ref Related Styles",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["PartNumber", "Description", "Plant", "Prod Ref Page", "Assigned To"],
        ...wbs.parts.map((p) => [
          p.id,
          p.description,
          p.plant,
          p.prodRefPage,
          p.assignee,
        ]),
      ]),
      "Service Parts",
    );
  }
  updateServiceParts(wb, wbs.parts);
  wbs.parts.forEach((p) => {
    if (p.data && (origBuf ? p.created || p.edited : true))
      writeStyleSheet(wb, p, tpl);
  });
  wb.Workbook = wb.Workbook || {};
  wb.Workbook.CalcPr = { fullCalcOnLoad: true };
  return wb;
}
function downloadExcel() {
  try {
    const wb = buildUpdatedWorkbook();
    const out = state.wb.name.replace(/\.xlsx?$/i, "") + "_updated.xlsx";
    XLSX.writeFile(wb, out);
    toast(
      origBuf
        ? `Downloaded <code>${esc(out)}</code>.`
        : `Downloaded <code>${esc(out)}</code>. The original file wasn't stored for this workbook, so this is a rebuilt workbook. Re-upload the original Excel for a closer copy.`,
    );
  } catch (err) {
    toast("Could not build the Excel file: " + esc(err.message));
  }
}
