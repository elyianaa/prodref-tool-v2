function render() {
  if (!state.wb) state.view = "landing";
  if (state.view === "landing") renderLanding();
  else if (state.view === "summary") renderSummary();
  else renderAnalysis();
}
async function removeOldSample() {
  // the built-in sample workbook no longer exists; drop any copy saved earlier
  try {
    for (const m of await idbMetas()) {
      if (m.name !== "482 Amia.xlsx") continue;
      const rec = await idbGet("wb:" + m.id);
      if (!rec || !rec.buf) {
        await idbDel("wb:" + m.id);
        await idbDel("meta:" + m.id);
      }
    }
  } catch (e) {}
}
async function init() {
  await removeOldSample();
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("pdw-state-v4") || "null");
  } catch (e) {}
  try {
    // one-time move of the old single-workbook save into the library, so earlier work isn't lost
    const old = JSON.parse(localStorage.getItem("pdw-state-v3") || "null");
    if (old && old.wb) {
      const id = newId(),
        { wb, ...ui } = old,
        buf = await idbGet("orig");
      await saveEntry(id, wb, buf, null);
      saved = { ...ui, libId: id, libAddedAt: new Date().toISOString() };
    }
    localStorage.removeItem("pdw-state-v3");
  } catch (e) {}
  if (saved) state = { ...state, ...saved, wb: null };
  if (state.libId) {
    const rec = await idbGet("wb:" + state.libId);
    if (rec && rec.wb) {
      state.wb = rec.wb;
      origBuf = rec.buf || null;
      await backfillServiceStatus();
    } else state.libId = null;
  }
  state.view = !state.wb
    ? "landing"
    : state.view === "analysis"
      ? "analysis"
      : "summary";
  persist();
  render();
}
init();
