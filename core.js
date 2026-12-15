const STATUSES = ["Not Started", "In Progress", "Completed", "On Hold"];
const BLANK_ROWS = 3;
let origBuf = null; // original uploaded workbook bytes (used to build the downloaded file)
const idb = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open("pdw", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("f");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
async function idbSet(k, v) {
  try {
    const d = await idb();
    await new Promise((res, rej) => {
      const t = d.transaction("f", "readwrite");
      t.objectStore("f").put(v, k);
      t.oncomplete = res;
      t.onerror = rej;
    });
  } catch (e) {}
}
async function idbGet(k) {
  try {
    const d = await idb();
    return await new Promise((res, rej) => {
      const q = d.transaction("f").objectStore("f").get(k);
      q.onsuccess = () => res(q.result);
      q.onerror = rej;
    });
  } catch (e) {
    return undefined;
  }
}
const tabDefs = [
  ["results", "Results"],
  ["windchill", "Windchill Where Used"],
  ["sap", "SAP Where Used"],
  ["prodref", "Product Reference Related Styles"],
];
const HEADERS = {
  results: ["Related Style", "Options"],
  windchill: [
    "Service Part",
    "Service Part Component",
    "Styles",
    "Description",
  ],
  sap: ["Material", "Component", "Style", "Description"],
};
const blankRows = (w) =>
  Array.from({ length: BLANK_ROWS }, () => Array(w).fill(""));
function defaultData() {
  const d = { prodref: [] };
  for (const k in HEADERS)
    d[k] = [[...HEADERS[k]], ...blankRows(HEADERS[k].length)];
  return d;
}

/* ---------- pure helpers (parsing) ---------- */
const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const isProdRefName = (n) =>
  ["prodrefrelatedstyles", "productreferencerelatedstyles"].includes(norm(n));
const isServicePartsName = (n) => norm(n) === "serviceparts";
const isTemplateName = (n) => /^\s*\{.*\}\s*$/.test(n);

// "5" | "3,4,5" | "1, 6, 7" | "1-3" -> [numbers]
function parsePages(v) {
  const out = [];
  String(v ?? "")
    .split(/[,;\/&\s]+/)
    .filter(Boolean)
    .forEach((t) => {
      const m = t.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (m) {
        for (let i = +m[1]; i <= +m[2] && i - +m[1] < 200; i++) out.push(i);
      } else if (/^\d+$/.test(t)) out.push(+t);
    });
  return [...new Set(out)];
}
// grid = 2D array of strings from the "Prod Ref Related Styles" sheet.
// Looks for cells like "Page : 5 - Title", then reads the block under it.
function parseProdRef(grid) {
  const re = /^page\s*:?\s*(\d+)\s*(?:[-–—:]\s*(.*))?$/i;
  const pages = {};
  let cur = null;
  grid.forEach((row) => {
    const ci = row.findIndex((c) => re.test(String(c ?? "").trim()));
    if (ci >= 0) {
      const m = String(row[ci]).trim().match(re);
      cur = {
        page: +m[1],
        title: (m[2] || "").trim(),
        col: ci,
        header: null,
        rows: [],
      };
      pages[cur.page] = cur;
      return;
    }
    if (!cur) return;
    const cells = row.slice(cur.col).map((c) => String(c ?? "").trim());
    const filled = cells.filter(Boolean);
    if (!filled.length) return;
    if (filled.length === 1 && /^none$/i.test(filled[0])) return;
    if (!cur.header && /^style number$/i.test(cells[0])) {
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      cur.header = cells;
      return;
    }
    cur.rows.push(cells);
  });
  const out = {};
  Object.values(pages).forEach((p) => {
    const used = p.rows.map((r) => {
      let n = r.length;
      while (n && !r[n - 1]) n--;
      return n;
    });
    const w = Math.max(p.header ? p.header.length : 3, ...used);
    const header = Array.from(
      { length: w },
      (_, i) =>
        (p.header && p.header[i]) ||
        ["Style Number", "LOE", "LMAD"][i] ||
        "Column " + (i + 1),
    );
    out[p.page] = {
      page: p.page,
      title: p.title,
      rows: [
        header,
        ...p.rows.map((r) => Array.from({ length: w }, (_, i) => r[i] || "")),
      ],
    };
  });
  return out;
}
function fmtDuration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "< 1 min";
  const d = Math.floor(m / 1440),
    h = Math.floor((m % 1440) / 60),
    mm = m % 60;
  return [d && d + "d", h && h + "h", mm && mm + "m"].filter(Boolean).join(" ");
}
/* ---------- end pure helpers ---------- */

/* ---------- smart paste (pure) ---------- */
// rows: table (rows[0] = header). incoming: 2D array pasted. sel: {r,c} selected cell or null.
// Header row in the paste that matches existing headers -> fill only those columns (below their last data).
// No header -> paste from the selected cell, like Excel. Never wipes other columns.
// Excel/Windchill/SAP clipboard text -> grid. Handles quoted cells; line breaks inside a cell become spaces.
function parseTSV(t) {
  t = String(t || "").replace(/\r\n?/g, "\n");
  const out = [];
  let row = [],
    cell = "",
    q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  out.push(row);
  return out
    .map((r) => r.map((c) => c.replace(/\s*\n\s*/g, " ").trim()))
    .filter((r) => r.some((c) => c));
}
function applyPaste(rows, incoming, sel) {
  const addCol = (name) => {
    rows[0].push(name || "Column " + (rows[0].length + 1));
    for (let r = 1; r < rows.length; r++) rows[r].push("");
    return rows[0].length - 1;
  };
  const ensureRow = (r) => {
    while (rows.length <= r) rows.push(Array(rows[0].length).fill(""));
  };
  const w0 = Math.max(...rows.map((r) => r.length));
  rows.forEach((r) => {
    while (r.length < w0) r.push("");
  });
  const hdrNorm = rows[0].map(norm),
    first = incoming[0].map(norm);
  if (first.some((h) => h && hdrNorm.includes(h))) {
    const body = incoming.slice(1);
    if (!body.length)
      return {
        error: "Only a header row was pasted, so there is nothing to add.",
      };
    const added = [];
    const map = incoming[0].map((h) => {
      const k = hdrNorm.indexOf(norm(h));
      if (k >= 0) return k;
      const name = h.trim() || "Column " + (rows[0].length + 1);
      const idx = addCol(name);
      hdrNorm.push(norm(name));
      added.push(name);
      return idx;
    });
    const cols = [...new Set(map)];
    let last = 0;
    for (let r = 1; r < rows.length; r++)
      if (cols.some((c) => String(rows[r][c]).trim())) last = r;
    body.forEach((line, i) => {
      ensureRow(last + 1 + i);
      map.forEach((tc, j) => {
        rows[last + 1 + i][tc] = line[j] || "";
      });
    });
    return {
      msg:
        `Pasted ${body.length} rows into ${cols.map((c) => rows[0][c]).join(", ")}.` +
        (added.length ? ` New column added: ${added.join(", ")}.` : ""),
    };
  }
  if (!sel)
    return {
      error:
        "Click the cell where the data should start, or copy the header row too so I can match the columns.",
    };
  const r0 = Math.max(1, sel.r),
    c0 = sel.c,
    w = Math.max(...incoming.map((r) => r.length));
  while (rows[0].length < c0 + w) addCol();
  incoming.forEach((line, i) => {
    ensureRow(r0 + i);
    for (let j = 0; j < w; j++)
      if (line[j] !== undefined) rows[r0 + i][c0 + j] = line[j];
  });
  return { msg: `Pasted ${incoming.length} rows from ${rows[0][c0]}.` };
}
/* ---------- end smart paste ---------- */

/* ---------- Saved workbook library (IndexedDB) + auto-save ---------- */
// IndexedDB "meta:<id>" = small info for the list; "wb:<id>" = { wb: parsed workbook + all work progress, buf: original file bytes }.
// localStorage only keeps light UI state (which workbook / page is open).
const idbDel = async (k) => {
  try {
    const d = await idb();
    await new Promise((res, rej) => {
      const t = d.transaction("f", "readwrite");
      t.objectStore("f").delete(k);
      t.oncomplete = res;
      t.onerror = rej;
    });
  } catch (e) {}
};
async function idbMetas() {
  try {
    const d = await idb();
    return await new Promise((res, rej) => {
      const out = [],
        q = d
          .transaction("f")
          .objectStore("f")
          .openCursor(IDBKeyRange.bound("meta:", "meta:\uffff"));
      q.onsuccess = () => {
        const c = q.result;
        if (c) {
          out.push(c.value);
          c.continue();
        } else res(out);
      };
      q.onerror = () => rej(q.error);
    });
  } catch (e) {
    return [];
  }
}
const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function saveEntry(id, wb, buf, addedAt) {
  const now = new Date().toISOString();
  await idbSet("wb:" + id, { wb, buf: buf || null });
  await idbSet("meta:" + id, {
    id,
    name: wb.name,
    addedAt: addedAt || now,
    updatedAt: now,
    total: wb.parts.length,
    completed: wb.parts.filter((p) => p.status === "Completed").length,
    inProgress: wb.parts.filter((p) => p.status === "In Progress").length,
  });
}
let saveTimer = null;
function flushSave() {
  clearTimeout(saveTimer);
  if (!state.wb || !state.libId) return Promise.resolve();
  return saveEntry(state.libId, state.wb, origBuf, state.libAddedAt);
}
function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushSave();
});
window.addEventListener("pagehide", flushSave);

let state = {
  view: "landing",
  wb: null,
  libId: null,
  libAddedAt: null,
  active: null,
  tab: "results",
  selected: null,
  q: "",
  sf: "",
  af: "",
};
function persist() {
  try {
    const { wb, ...ui } = state;
    localStorage.setItem("pdw-state-v4", JSON.stringify(ui));
  } catch (e) {}
  queueSave();
}
const COMPONENT_LIBRARY_KEY = "pdw-component-descriptions-by-source-v2";
let componentDescriptions = (() => {
  try {
    const d = JSON.parse(localStorage.getItem(COMPONENT_LIBRARY_KEY) || "{}");
    return { windchill: d.windchill || {}, sap: d.sap || {} };
  } catch {
    return { windchill: {}, sap: {} };
  }
})();
const componentKey = (v) =>
  String(v ?? "")
    .trim()
    .toUpperCase();
const componentSource = (v) =>
  v === "wc" || v === "windchill" ? "windchill" : v === "sap" ? "sap" : null;
function componentDescription(source, id) {
  const k = componentSource(source);
  return k ? componentDescriptions[k][componentKey(id)] || "" : "";
}
function rememberComponent(source, id, desc) {
  const k = componentSource(source),
    n = componentKey(id),
    v = String(desc ?? "").trim();
  if (!k || !n || !v || componentDescriptions[k][n] === v) return;
  componentDescriptions[k][n] = v;
  try {
    localStorage.setItem(
      COMPONENT_LIBRARY_KEY,
      JSON.stringify(componentDescriptions),
    );
  } catch (e) {
    console.warn(e);
  }
}
const $ = (id) => document.getElementById(id);
const app = () => $("app");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (m) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        m
      ],
  );
const part = (id) => state.wb.parts.find((p) => p.id === id);
const hasSheet = (p) => state.wb.sheets.includes(p.id);
const _t = document.createElement("div");
_t.contentEditable = "plaintext-only";
const CE = _t.contentEditable === "plaintext-only" ? "plaintext-only" : "true";

function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d)) return String(v);
  const mon = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ][d.getMonth()];
  let h = d.getHours();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(d.getDate()).padStart(2, "0")}-${mon}-${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${ap}`;
}
const touch = (p) => (p.updated = new Date().toISOString());
const markData = (p) => {
  touch(p);
  p.edited = true;
};
function toIso(v) {
  v = String(v ?? "").trim();
  if (!v) return "";
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(v)) v = v.replace(" ", "T");
  const d = new Date(v);
  return isNaN(d) ? "" : d.toISOString();
}
const stamp = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
};
function setPartStatus(p, s) {
  const now = new Date().toISOString(),
    prev = p.status;
  p.status = s;
  if (s === "In Progress" && !p.startedAt) p.startedAt = now;
  if (s === "Completed") p.completedAt = now;
  else if (prev === "Completed") p.completedAt = "";
  p.updated = now;
}
function timeCell(p) {
  if (p.status === "Completed") {
    if (!p.startedAt || !p.completedAt)
      return '<span class="hint" title="Never marked In Progress">—</span>';
    const ms = new Date(p.completedAt) - new Date(p.startedAt);
    return `<span class="dur" title="In Progress: ${esc(fmtDate(p.startedAt))}\nCompleted: ${esc(fmtDate(p.completedAt))}">⏱ ${fmtDuration(Math.max(0, ms))}</span>`;
  }
  return fmtDate(p.updated);
}
let toastT;
function toast(html, undo) {
  const t = $("toast");
  t.innerHTML = html;
  if (undo) {
    const b = document.createElement("button");
    b.textContent = "Undo";
    b.onclick = () => {
      undo();
      t.style.display = "none";
    };
    t.appendChild(b);
  }
  t.style.display = "block";
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.style.display = "none"), undo ? 8000 : 5000);
}

/* Shared non-blocking visual indicator for both saved and one-time matchers. */
let analysisBusyCount = 0;
async function withAnalysisLoading(label, task) {
  let overlay = document.getElementById("analysisBusyOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "analysisBusyOverlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = '<div class="analysis-busy-card"><span class="analysis-spinner" aria-hidden="true"></span><span id="analysisBusyLabel"></span></div>';
    document.body.appendChild(overlay);
  }
  document.getElementById("analysisBusyLabel").textContent = label;
  analysisBusyCount++;
  overlay.hidden = false;
  // Yield to the browser so the spinner can paint before synchronous parsing.
  await new Promise(resolve => setTimeout(resolve, 35));
  try { return await task(); }
  finally {
    analysisBusyCount--;
    if (!analysisBusyCount) overlay.hidden = true;
  }
}
