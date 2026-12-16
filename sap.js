/* ---------- SAP Where Used: HTML report matcher ---------- */
const sNorm = (v) =>
  String(v || "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
const sKey = (v) => sNorm(v).toLocaleUpperCase();
function parseSapReport(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // SAP "list" exports: every report line is one <tr>/<pre> line with | separators
  const trLines = Array.from(doc.querySelectorAll("tr")).map(
    (tr) => tr.textContent,
  );
  if (trLines.some(isSapHeaderLine)) return parseSapLines(trLines);
  const bodyLines = (doc.body ? doc.body.textContent : "").split(/\r?\n/);
  if (bodyLines.some(isSapHeaderLine)) return parseSapLines(bodyLines);
  // text version with a line break after each block/cell, so "Material: xxxx" entries never run into each other
  const textDoc = new DOMParser().parseFromString(
    html.replace(/<\/(p|div|td|th|tr|li|h[1-6])>|<br\s*\/?>/gi, "$&\n"),
    "text/html",
  );
  const bodyText = sNorm(
    textDoc.body
      ? textDoc.body.innerText || textDoc.body.textContent
      : textDoc.documentElement.textContent,
  );
  const req = [],
    seenReq = new Set(),
    re = /Material\s*:\s*([^\s\r\n]+)/gi;
  let m;
  while ((m = re.exec(bodyText)) !== null) {
    const v = sNorm(m[1]).replace(/[;|,]+$/, "");
    if (v && !seenReq.has(sKey(v))) {
      seenReq.add(sKey(v));
      req.push(v);
    }
  }
  if (!req.length)
    throw new Error(
      "Could not find any “Material: xxxx” entries. Make sure this is the SAP report that shows the Search Parameters.",
    );
  let dataTable = null,
    headerRow = null,
    matIdx = -1,
    compIdx = -1,
    descIdx = -1;
  outer: for (const table of doc.querySelectorAll("table")) {
    for (const tr of table.querySelectorAll("tr")) {
      const cells = Array.from(
        tr.querySelectorAll(":scope > th, :scope > td"),
      ).map((c) => sNorm(c.innerText || c.textContent));
      const mi = cells.findIndex((x) => sKey(x) === "MATERIAL"),
        ci = cells.findIndex((x) => sKey(x) === "COMPONENT");
      if (mi >= 0 && ci >= 0) {
        dataTable = table;
        headerRow = tr;
        matIdx = mi;
        compIdx = ci;
        descIdx = cells.findIndex((x) => sKey(x) === "MATERIAL DESCRIPTION");
        break outer;
      }
    }
  }
  if (!dataTable)
    throw new Error(
      "Could not find a table with both “Material” and “Component” columns.",
    );
  const recs = [];
  let passed = false;
  for (const tr of dataTable.querySelectorAll("tr")) {
    if (tr === headerRow) {
      passed = true;
      continue;
    }
    if (!passed) continue;
    const cells = Array.from(
      tr.querySelectorAll(":scope > th, :scope > td"),
    ).map((c) => sNorm(c.innerText || c.textContent));
    if (cells.length <= Math.max(matIdx, compIdx)) continue;
    const material = sNorm(cells[matIdx]),
      component = sNorm(cells[compIdx]);
    if (!material || !component) continue;
    recs.push({
      material,
      component,
      description: descIdx >= 0 ? sNorm(cells[descIdx] || "") : "",
    });
  }
  return sapBuild(req, recs);
}
// groups report rows by style (material) and checks which styles contain every required component
function sapBuild(req, recs) {
  const map = new Map();

  recs.forEach((r) => {
    const base = sNorm(r.material).replace(/^SN-/i, "");
    // Merge components for SN- and base styles before matching.
    if (!base || sKey(base).endsWith("X")) return;
    const mk = sKey(base);

    if (!map.has(mk))
      map.set(mk, {
        material: base,
        description: r.description || "",
        components: new Set(),
      });

    const item = map.get(mk);
    if (!item.description && r.description) item.description = r.description;
    item.components.add(sKey(r.component));
  });

  const full = [],
    partial = [];
  for (const item of map.values()) {
    const matched = req.filter((c) => item.components.has(sKey(c))),
      missing = req.filter((c) => !item.components.has(sKey(c)));
    if (!missing.length)
      full.push({ material: item.material, description: item.description });
    else if (matched.length)
      partial.push({
        material: item.material,
        description: item.description,
        matched: matched.length,
        missing,
      });
  }
  return { req, rowCount: recs.length, full, partial };
}
// SAP list output copied as text (or saved as HTML, one <tr> per line): "|Level|Material|...|" rows
function parseSapLines(lines) {
  const req = [],
    seen = new Set(),
    recs = [];
  let hdr = null;
  for (const raw of lines) {
    const line = String(raw).replace(/\u00a0/g, " ");
    if (!hdr) {
      const m = line.match(/Material\s*:\s*([^\s|]+)/i);
      if (m) {
        const v = sNorm(m[1]).replace(/[;,]+$/, "");
        if (v && !seen.has(sKey(v))) {
          seen.add(sKey(v));
          req.push(v);
        }
        continue;
      }
    }
    if (line.indexOf("|") < 0) continue;
    const cells = line.split("|").map(sNorm);
    if (!hdr) {
      const mi = cells.findIndex((x) => sKey(x) === "MATERIAL"),
        ci = cells.findIndex((x) => sKey(x) === "COMPONENT");
      if (mi >= 0 && ci >= 0)
        hdr = {
          mi,
          ci,
          di: cells.findIndex((x) => sKey(x) === "MATERIAL DESCRIPTION"),
        };
      continue;
    }
    if (cells.length <= Math.max(hdr.mi, hdr.ci)) continue;
    const material = cells[hdr.mi],
      component = cells[hdr.ci];
    if (!material || !component || sKey(material) === "MATERIAL") continue;
    recs.push({
      material,
      component,
      description: hdr.di >= 0 ? cells[hdr.di] || "" : "",
    });
  }
  if (!req.length)
    throw new Error(
      "Could not find any “Material: xxxx” lines. Make sure the copied report includes the Search Parameters at the top.",
    );
  if (!hdr)
    throw new Error(
      "Could not find the table header with “Material” and “Component”. Make sure the copied report includes the column headings.",
    );
  return sapBuild(req, recs);
}
const isSapHeaderLine = (l) =>
  /\|/.test(l) && /Material/i.test(l) && /Component/i.test(l);
function parseSapAuto(text) {
  return String(text).trimStart().startsWith("<")
    ? parseSapReport(text)
    : parseSapLines(String(text).split(/\r?\n/));
}
