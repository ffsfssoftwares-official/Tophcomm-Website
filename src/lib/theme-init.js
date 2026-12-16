/* Sets the Facet theme before first paint (no flash). Loaded as an external script so the strict CSP stays free of inline scripts. */
(function () {
  var t = "dark";
  try {
    var s = localStorage.getItem("tophcomm-theme");
    if (s === "light" || s === "dark") t = s;
  } catch (e) {}
  var d = document.documentElement;
  d.setAttribute("data-theme", t);
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", t === "light" ? "#e6e7ed" : "#050507");
})();
