// Results tab only. Shared table editing remains in analysis-tables.js.
function renderResultsTable(s, pane) {
  pane.innerHTML = tableBlock("results", "Results", s.data.results);
}
