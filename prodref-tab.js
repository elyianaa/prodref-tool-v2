/* Product Reference Related Styles: rendering and actions only. */
function renderProdRef(s) {
  const pages = parsePages(s.prodRefPage);
  let h = `<div class="toolbar"><div><b>Product Reference Related Styles</b> <span class="count">${pages.length ? "Prod Ref Page: " + pages.join(", ") : ""}</span></div>
          <div style="display:flex;gap:6px;align-items:center"><button class="btn primary sm" data-act="copyProdRefFormatted">Copy Formatted Results</button><button class="btn ghost sm" data-act="repull">↻ Re-pull from workbook</button></div></div>`;
  if (!state.wb.hasProdRef)
    h +=
      '<div class="warn">The "Prod Ref Related Styles" tab was not found in the workbook.</div>';
  else if (!pages.length)
    h +=
      '<div class="warn">This part has no Prod Ref Page in Service Parts, so nothing was pulled.</div>';
  if (s.prodrefMissing && s.prodrefMissing.length)
    h += `<div class="warn">Page ${s.prodrefMissing.join(", ")} not found in the Prod Ref Related Styles tab.</div>`;
  s.data.prodref.forEach((sec, i) => {
    h += tableBlock(
      "prodref:" + i,
      `Page ${sec.page}${sec.title ? " - " + sec.title : ""}`,
      sec.rows,
    );
  });
  return h;
}
function handleProdRefAction(act, s) {
  if (act === "copyProdRefFormatted") {
    const sections = s.data.prodref || [];
    const clean = (v) => String(v ?? "").replace(/[\t\r\n]+/g, " ");
    const blocks = sections.map((sec) => {
      const grid = sec.rows || [];
      const header = grid[0] || ["Style Number", "LOE", "LMAD"];
      const body = grid
        .slice(1)
        .filter((row) => row.some((v) => String(v ?? "").trim()));
      const title = `Page ${sec.page}${sec.title ? " - " + sec.title : ""}`;
      return [
        title,
        ...(body.length
          ? [
              header.map(clean).join("\t"),
              ...body.map((row) => row.map(clean).join("\t")),
            ]
          : ["None"]),
      ].join("\r\n");
    });
    const text = blocks.join("\r\n\r\n");
    if (!text) {
      toast("No Product Reference pages to copy.");
      return;
    }
    const fallback = () => {
      const el = document.createElement("textarea");
      el.value = text;
      el.style.cssText = "position:fixed;left:-9999px";
      document.body.append(el);
      el.select();
      const ok = document.execCommand("copy");
      el.remove();
      if (!ok) throw Error("Clipboard failed");
    };
    Promise.resolve()
      .then(async () => {
        if (navigator.clipboard && window.isSecureContext)
          await navigator.clipboard.writeText(text);
        else fallback();
        toast("Product Reference formatted results copied.");
      })
      .catch(() => toast("Unable to copy. Please allow clipboard access."));
    return;
  }
  if (act === "repull") {
    const undo = snapshot();
    pullProdRef(s);
    markData(s);
    sel = null;
    persist();
    renderPane();
    toast("Prod Ref pages re-pulled from the workbook.", undo);
    return;
  }
}
