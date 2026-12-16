/* ---------- Windchill Where Used: style / component matcher ---------- */
const wcData = {}; // last Windchill export loaded per service part (kept in memory only)
const wcClean = (v) =>
  String(v == null ? "" : v)
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
const wcNorm = (v) => wcClean(v).toLocaleUpperCase();
function parseComponents(text) {
  const out = [],
    seen = new Set();
  String(text || "")
    .split(/[\s,;|]+/)
    .map(wcClean)
    .filter(Boolean)
    .forEach((v) => {
      const k = wcNorm(v);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(v);
      }
    });
  return out;
}
// finds the row that holds Used In / Used In Desc / Input Part / Level Indicator (a merged title row above it is skipped)
function wcFindHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const h = (rows[i] || []).map(wcNorm);
    const idx = {
      used: h.indexOf("USED IN"),
      desc: h.indexOf("USED IN DESC"),
      input: h.indexOf("INPUT PART"),
      level: h.indexOf("LEVEL INDICATOR"),
    };
    if (Object.values(idx).every((x) => x >= 0)) return { row: i, idx };
  }
  return null;
}
// eligible rows: Level Indicator = STYLE; styles starting with SN or ending in X are left out
function wcExtract(rows) {
  const f = wcFindHeader(rows);
  if (!f) return null;
  const recs = [];
  let styleRows = 0; // STYLE rows read, counted before the SN / X exclusion
  for (let i = f.row + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (wcNorm(r[f.idx.level]) !== "STYLE") continue;
    const style = wcClean(r[f.idx.used]),
      component = wcClean(r[f.idx.input]),
      desc = wcClean(r[f.idx.desc]);
    if (!style || !component) continue;
    styleRows++;
    const sk = wcNorm(style);
    if (sk.endsWith("X")) continue;
    recs.push({ style: style.replace(/^SN-/i, ""), component, desc });
  }
  recs.rowsRead = styleRows;
  return recs;
}
// pasted data: the first row is dropped (merged title row), the header is the row after it
function parseWcPaste(text) {
  const rows = parseTSV(text);
  const recs = wcExtract(rows.slice(1)) || wcExtract(rows);
  if (!recs)
    throw new Error(
      "Could not find the columns Used In, Used In Desc, Input Part and Level Indicator. Copy the whole table from Excel, including its header row.",
    );
  return recs;
}
function wcMatch(recs, req) {
  const groups = new Map();
  recs.forEach((r) => {
    const base = wcClean(r.style).replace(/^SN-/i, "");
    if (!base || wcNorm(base).endsWith("X")) return;
    const k = wcNorm(base);
    if (!groups.has(k))
      groups.set(k, { style: base, desc: r.desc, components: new Set() });
    const g = groups.get(k);
    g.components.add(wcNorm(r.component));
    if (!g.desc && r.desc) g.desc = r.desc;
  });
  const full = [],
    partial = [],
    nat = (a, b) =>
      String(a).localeCompare(String(b), undefined, { numeric: true });
  groups.forEach((g) => {
    const found = req.filter((c) => g.components.has(wcNorm(c))),
      missing = req.filter((c) => !g.components.has(wcNorm(c)));
    if (!missing.length)
      full.push({ style: g.style, desc: g.desc, found: found.length });
    else if (found.length)
      partial.push({
        style: g.style,
        desc: g.desc,
        found: found.length,
        missing,
      });
  });
  full.sort((a, b) => nat(a.style, b.style));
  partial.sort((a, b) => b.found - a.found || nat(a.style, b.style));
  return {
    req,
    eligible: recs.length,
    rowsRead: recs.rowsRead ?? recs.length,
    full,
    partial,
  };
}
