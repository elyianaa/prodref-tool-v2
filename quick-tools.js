/* V2 quick matchers: deliberately ephemeral.
   Never call persist(), saveEntry(), rememberComponent(),
   or modify state.wb from this module.
*/

const quickClean = (v) => String(v ?? "").replace(/[\t\r\n]+/g, " ");

function quickResultGrid(result) {
  return [
    ...result.req.map((c) => [quickClean(c), "", ""]),
    ...result.full.map((x) => ["", quickClean(x.style), quickClean(x.desc)]),
  ];
}

// Style + Description only, one row per full match
function quickStylesGrid(result) {
  return result.full.map((x) => [quickClean(x.style), quickClean(x.desc)]);
}

/* ---------- Initialise Quick Tools ---------- */

function initQuickTools() {
  for (const kind of ["wc", "sap"]) {
    initQuickTool(kind);
  }

  const modal = $("quickModal");
  const closeButton = $("quickModalClose");

  let opener = null;
  let previousOverflow = "";

  function closeQuickModal() {
    if (modal.hidden) return;

    modal.hidden = true;
    document.body.style.overflow = previousOverflow;

    // Recreate both forms to discard temporary data.
    for (const kind of ["wc", "sap"]) {
      initQuickTool(kind);
    }

    if (opener && opener.isConnected) {
      opener.focus();
    }
  }

  closeButton.addEventListener("click", closeQuickModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeQuickModal();
    }
  });

  document.querySelectorAll("[data-quick-open]").forEach((button) => {
    button.addEventListener("click", () => {
      opener = button;

      const kind = button.dataset.quickOpen;

      $("quickWc").hidden = kind !== "wc";
      $("quickSap").hidden = kind !== "sap";

      $("quickModalTitle").textContent =
        (kind === "wc" ? "Windchill" : "SAP") + " Where Used Analysis";

      previousOverflow = document.body.style.overflow;

      modal.hidden = false;
      document.body.style.overflow = "hidden";

      closeButton.focus();
    });
  });

  // Remove old keyboard listener when landing is re-rendered.
  if (initQuickTools.keyHandler) {
    document.removeEventListener("keydown", initQuickTools.keyHandler);
  }

  initQuickTools.keyHandler = (e) => {
    if (modal.hidden) return;

    if (e.key === "Escape") {
      e.preventDefault();
      closeQuickModal();
      return;
    }

    if (e.key !== "Tab") return;

    const focusable = Array.from(
      modal.querySelectorAll(
        "button:not(:disabled), textarea:not(:disabled), input:not(:disabled), label.btn",
      ),
    ).filter((el) => el.getClientRects().length > 0);

    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  document.addEventListener("keydown", initQuickTools.keyHandler);
}

/* ---------- Individual Quick Tool ---------- */

function initQuickTool(kind) {
  const root = $(kind === "wc" ? "quickWc" : "quickSap");

  const title = kind === "wc" ? "Windchill" : "SAP";

  const accept =
    kind === "wc" ? ".xlsx,.xls,.xlsm,.csv,.txt" : ".html,.htm,.txt";

  let source = null;
  let result = null;

  root.innerHTML = `
    <label
      class="v2-label"
      for="quick-${kind}-components"
    >
      Components (separate by commas, semicolons, spaces or lines)
    </label>

    <textarea
      class="wctext"
      id="quick-${kind}-components"
      rows="2"
      placeholder="895046204;895046252;900748200"
    ></textarea>

    <div style="
      display:flex;
      justify-content:space-between;
      align-items:center;
      gap:12px;
      flex-wrap:wrap;
      margin-top:10px;
    ">
      <label
        class="v2-label"
        for="quick-${kind}-paste"
        style="margin:0"
      >
        Source data
      </label>

      <label class="btn ghost sm">
        Upload source

        <input
          id="quick-${kind}-file"
          type="file"
          accept="${accept}"
          hidden
        >
      </label>
    </div>

    <textarea
      class="wctext v2-source"
      id="quick-${kind}-paste"
      rows="4"
      placeholder="Paste the full ${title} export here, including column headers"
    ></textarea>

    <div
      class="hint"
      id="quick-${kind}-source"
    >
      No source loaded
    </div>

    <div class="v2-actions">
      <button
        class="btn primary"
        id="quick-${kind}-run"
        type="button"
      >
        Run analysis
      </button>

      <button
        class="btn ghost"
        id="quick-${kind}-copy"
        type="button"
        disabled
      >
        Copy Formatted Results
      </button>

      <button
        class="btn ghost"
        id="quick-${kind}-copy-styles"
        type="button"
        disabled
      >
        Copy Related Styles
      </button>

      <button
        class="btn ghost"
        id="quick-${kind}-download"
        type="button"
        disabled
      >
        Download Excel
      </button>

      <button
        class="btn ghost sm"
        id="quick-${kind}-clear"
        type="button"
      >
        Clear
      </button>
    </div>

    <div
      id="quick-${kind}-result"
      class="v2-output"
      aria-live="polite"
    >
      <div class="hint">
        Results will appear here after analysis.
      </div>
    </div>
  `;

  const el = (id) => $(`quick-${kind}-${id}`);

  /* ---------- Reset Results ---------- */

  const resetResult = () => {
    result = null;

    el("copy").disabled = true;
    el("copy-styles").disabled = true;
    el("download").disabled = true;

    el("result").innerHTML =
      '<div class="hint">Run analysis to see results.</div>';
  };

  /* ---------- Paste Source ---------- */

  el("paste").addEventListener("input", () => {
    source = null;

    el("source").textContent = el("paste").value.trim()
      ? "Pasted source"
      : "No source loaded";

    el("source").classList.remove("quick-uploaded");

    resetResult();
  });

  el("components").addEventListener("input", resetResult);

  /* ---------- Upload Source ---------- */

  el("file").addEventListener("change", async (e) => {
    const file = e.target.files[0];

    if (!file) return;

    try {
      if (kind === "wc" && /\.(xlsx|xls|xlsm|csv)$/i.test(file.name)) {
        const book = XLSX.read(await file.arrayBuffer(), { type: "array" });

        let records = null;

        for (const name of book.SheetNames) {
          const grid = XLSX.utils.sheet_to_json(book.Sheets[name], {
            header: 1,
            raw: false,
            defval: "",
          });

          records = wcExtract(grid);

          if (records) break;
        }

        if (!records) {
          throw Error("Required Windchill columns were not found.");
        }

        source = {
          records,
          label: file.name,
        };
      } else {
        const text = await file.text();

        source = {
          text,
          label: file.name,
        };
      }

      el("paste").value = "";

      el("source").textContent = `✓ Uploaded file: ${file.name}`;

      el("source").classList.add("quick-uploaded");

      resetResult();
    } catch (err) {
      source = null;

      el("source").textContent = err.message;

      el("source").classList.remove("quick-uploaded");

      resetResult();
    }

    e.target.value = "";
  });

  /* ---------- Run Analysis ---------- */

  el("run").onclick = async () => {
    await withAnalysisLoading(`Analyzing ${title} rows...`, async () => {
    try {
      const entered = parseComponents(el("components").value);

      const sapText = kind === "sap" ? source?.text || el("paste").value : "";

      // Manual components override SAP Search Parameters.
      const req =
        kind === "sap" && !entered.length
          ? quickSapSearchMaterials(sapText)
          : entered;

      if (!req.length) {
        throw Error(
          kind === "sap"
            ? "Enter components or paste/upload a SAP report with Search Parameters Material entries."
            : "Enter at least one component.",
        );
      }

      let matched;

      if (kind === "wc") {
        const records =
          source?.records || parseWcPaste(source?.text || el("paste").value);

        matched = wcMatch(records, req);
      } else {
        const text = sapText;

        if (!text.trim()) {
          throw Error("Paste or upload an SAP report first.");
        }

        matched = quickSapMatch(text, req);
      }

      // Rows read before the SN / X exclusions.
      // Windchill: STYLE-level rows. SAP: all Material + Component rows.
      const rowsAnalyzed =
        kind === "wc"
          ? (matched.rowsRead ?? matched.eligible)
          : matched.rowCount;

      const full = matched.full.map((x) => ({
        style: x.style || x.material,
        desc: x.desc || x.description || "",
      }));

      const partial = matched.partial.map((x) => ({
        style: x.style || x.material,
        desc: x.desc || x.description || "",
        found: x.found ?? x.matched,
        missing: x.missing,
      }));

      result = {
        req,
        full,
        partial,
      };

      /* ---------- SAP Component Comparison ---------- */

      const comparison =
        kind === "sap"
          ? quickSapCompare(entered, quickSapSearchMaterials(sapText))
          : null;

      let comparisonHtml = "";

      if (comparison) {
        const list = (items) => items.map(esc).join(", ");

        if (comparison.status === "match") {
          comparisonHtml = `
            <div
              role="status"
              class="hint"
              style="
                padding:10px;
                border:1px solid #b7dfca;
                border-radius:8px;
                background:#eefaf2;
                color:#165c3a;
              "
            >
              All required components are taken to find related styles.
              Manual input matches SAP Search Parameters.
            </div>
          `;
        } else if (comparison.status === "different") {
          comparisonHtml = `
            <div
              role="status"
              class="hint"
              style="
                padding:10px;
                border:1px solid #edc79d;
                border-radius:8px;
                background:#fff6e9;
                color:#74430b;
              "
            >
              <b>Component lists do not match.</b>

              ${
                comparison.missingFromSource.length
                  ? `<br>Missing from SAP Search Parameters:
                     ${list(comparison.missingFromSource)}`
                  : ""
              }

              ${
                comparison.missingFromManual.length
                  ? `<br>Missing from manual Components field:
                     ${list(comparison.missingFromManual)}`
                  : ""
              }

              <br>
              Analysis uses manually entered components.
            </div>
          `;
        } else if (comparison.status === "automatic") {
          comparisonHtml = `
            <div role="status" class="hint">
              Components automatically taken from SAP Search Parameters.
            </div>
          `;
        } else {
          comparisonHtml = `
            <div role="status" class="hint">
              SAP Search Parameters contain no readable Material list.
              Analysis uses manually entered components;
              comparison unavailable.
            </div>
          `;
        }
      }

      /* ---------- Result Tables ---------- */

      const rows = (list, partialMode) =>
        list
          .map(
            (x) => `
          <tr>
            <td>${esc(x.style)}</td>
            <td>${esc(x.desc)}</td>

            ${
              partialMode
                ? `
                  <td>${x.found} / ${req.length}</td>
                  <td>${esc(x.missing.join(", "))}</td>
                `
                : ""
            }
          </tr>
        `,
          )
          .join("");

      const table = (list, partialMode) =>
        list.length
          ? `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Style</th>
                    <th>Description</th>

                    ${
                      partialMode
                        ? `
                          <th>Found</th>
                          <th>Missing components</th>
                        `
                        : ""
                    }
                  </tr>
                </thead>

                <tbody>
                  ${rows(list, partialMode)}
                </tbody>
              </table>
            </div>
          `
          : '<p class="hint">None</p>';

      el("result").innerHTML = `
        ${comparisonHtml}

        <div class="sapstats">
          <div class="sapstat">
            <b>${req.length}</b>
            Eligible components
          </div>

          <div class="sapstat">
            <b>${(rowsAnalyzed ?? 0).toLocaleString()}</b>
            Rows analyzed
          </div>

          <button
            type="button"
            class="sapstat"
            data-quick-view="full"
            aria-pressed="true"
            style="
              cursor:pointer;
              border:2px solid #1687d9;
              background:#eaf5ff;
              border-radius:10px;
              text-align:left;
            "
          >
            <b>${full.length}</b>
            Full matches
          </button>

          <button
            type="button"
            class="sapstat"
            data-quick-view="partial"
            aria-pressed="false"
            style="
              cursor:pointer;
              border:2px solid transparent;
              border-radius:10px;
              text-align:left;
            "
          >
            <b>${partial.length}</b>
            Partial matches
          </button>
        </div>

        <div data-quick-table></div>
      `;

      /* ---------- Full / Partial Match Toggle ---------- */

      const display = (mode) => {
        const fullMode = mode === "full";

        el("result").querySelector("[data-quick-table]").innerHTML = `
            <h3>
              ${fullMode ? "Full matches (all components)" : "Partial matches"}
            </h3>

            ${table(fullMode ? full : partial, !fullMode)}
          `;

        el("result")
          .querySelectorAll("[data-quick-view]")
          .forEach((button) => {
            const active = button.dataset.quickView === mode;

            button.setAttribute("aria-pressed", String(active));

            button.style.borderColor = active ? "#1687d9" : "transparent";

            button.style.background = active ? "#eaf5ff" : "";
          });
      };

      el("result")
        .querySelectorAll("[data-quick-view]")
        .forEach((button) => {
          button.onclick = () => display(button.dataset.quickView);
        });

      display("full");

      el("copy").disabled = false;
      el("copy-styles").disabled = !full.length;
      el("download").disabled = false;
    } catch (err) {
      resetResult();

      el("result").textContent =
        err.message || "Unable to analyse this source.";
    }
    });
  };

  /* ---------- Clipboard Helper ---------- */

  const copyToClipboard = async (text, successMessage) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const t = document.createElement("textarea");

        t.value = text;

        document.body.append(t);
        t.select();

        if (!document.execCommand("copy")) {
          throw Error("Copy failed");
        }

        t.remove();
      }

      toast(successMessage);
    } catch {
      toast("Clipboard access failed. Try using HTTPS or localhost.");
    }
  };

  /* ---------- Copy Formatted Results ---------- */

  el("copy").onclick = () => {
    if (!result) return;

    const text = quickResultGrid(result)
      .map((row) => row.join("\t"))
      .join("\r\n");

    copyToClipboard(text, `${title} formatted results copied.`);
  };

  /* ---------- Copy Related Styles ---------- */

  el("copy-styles").onclick = () => {
    if (!result || !result.full.length) return;

    const text = quickStylesGrid(result)
      .map((row) => row.join("\t"))
      .join("\r\n");

    copyToClipboard(text, `${title} related styles copied.`);
  };

  /* ---------- Download Excel ---------- */

  el("download").onclick = () => {
    if (!result) return;

    try {
      if (typeof XLSX === "undefined") {
        throw Error("Excel library is not loaded.");
      }

      const sheet = XLSX.utils.aoa_to_sheet(quickResultGrid(result));

      sheet["!cols"] = [{ wch: 20 }, { wch: 24 }, { wch: 58 }];

      const book = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(book, sheet, "Full Matches");

      XLSX.writeFile(book, `${title}_Where_Used_Results.xlsx`);
    } catch (err) {
      toast(err.message || "Excel download failed.");
    }
  };

  /* ---------- Clear ---------- */

  el("clear").onclick = () => {
    source = null;

    el("components").value = "";
    el("paste").value = "";
    el("file").value = "";

    el("source").textContent = "No source loaded";

    el("source").classList.remove("quick-uploaded");

    resetResult();
  };
}

/* ---------- SAP Quick Matcher ---------- */

function quickSapMatch(text, req) {
  // Accept SAP pipe-delimited list exports or HTML table exports.
  // Component input comes from the quick-tool field,
  // not the SAP Search Parameters section.

  const records = [];

  const doc = new DOMParser().parseFromString(text, "text/html");

  for (const table of doc.querySelectorAll("table")) {
    let idx = null;

    for (const tr of table.querySelectorAll("tr")) {
      const cells = [...tr.querySelectorAll("th,td")].map((x) =>
        sNorm(x.textContent),
      );

      const upper = cells.map(sKey);

      if (upper.includes("MATERIAL") && upper.includes("COMPONENT")) {
        idx = {
          m: upper.indexOf("MATERIAL"),
          c: upper.indexOf("COMPONENT"),
          d: upper.indexOf("MATERIAL DESCRIPTION"),
        };

        continue;
      }

      if (idx && cells[idx.m] && cells[idx.c]) {
        records.push({
          material: cells[idx.m],
          component: cells[idx.c],
          description: idx.d >= 0 ? cells[idx.d] || "" : "",
        });
      }
    }
  }

  if (!records.length) {
    let idx = null;

    const lines = [...doc.querySelectorAll("tr")]
      .map((tr) => tr.textContent)
      .concat((doc.body?.textContent || text).split(/\r?\n/));

    for (const line of lines) {
      if (!line.includes("|")) continue;

      const cells = line.split("|").map(sNorm);
      const upper = cells.map(sKey);

      if (upper.includes("MATERIAL") && upper.includes("COMPONENT")) {
        idx = {
          m: upper.indexOf("MATERIAL"),
          c: upper.indexOf("COMPONENT"),
          d: upper.indexOf("MATERIAL DESCRIPTION"),
        };

        continue;
      }

      if (idx && cells[idx.m] && cells[idx.c]) {
        records.push({
          material: cells[idx.m],
          component: cells[idx.c],
          description: idx.d >= 0 ? cells[idx.d] || "" : "",
        });
      }
    }
  }

  if (!records.length) {
    throw Error(
      "SAP Material and Component columns were not found. Paste the complete report.",
    );
  }

  return sapBuild(req, records);
}

/* ---------- SAP Search Parameters ---------- */

function quickSapSearchMaterials(text) {
  const materials = [];
  let inParameters = false;

  for (const line of String(text || "").split(/\r?\n/)) {
    if (/\*\s*Search Parameters\s*\*/i.test(line)) {
      inParameters = true;
      continue;
    }

    if (!inParameters) continue;

    if (/^\s*\|?\s*Level\s*\|\s*Material\s*\|/i.test(line)) {
      break;
    }

    const match = line.match(/^\s*\|?\s*Material\s*:\s*([^|\s]+)/i);

    if (match && !materials.includes(match[1])) {
      materials.push(match[1]);
    }
  }

  return materials;
}

/* ---------- SAP Component Comparison ---------- */

function quickSapCompare(manual, fromSource) {
  if (!manual.length) {
    return {
      status: "automatic",
    };
  }

  if (!fromSource.length) {
    return {
      status: "unavailable",
    };
  }

  const m = new Set(manual.map(String));
  const s = new Set(fromSource.map(String));

  const missingFromSource = [...m].filter((x) => !s.has(x));

  const missingFromManual = [...s].filter((x) => !m.has(x));

  return {
    status:
      missingFromSource.length || missingFromManual.length
        ? "different"
        : "match",

    missingFromSource,
    missingFromManual,
  };
}
