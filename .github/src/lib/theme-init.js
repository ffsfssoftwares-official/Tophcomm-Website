/* Sets the design and theme before first paint (no flash). Inlined into index.html and allowed in the CSP by hash. */
(function () {
  var IDS = __DESIGN_IDS__;
  var COLORS = __DESIGN_COLORS__;
  var d = document.documentElement;
  var des = d.getAttribute("data-design-default");
  if (IDS.indexOf(des) < 0) des = IDS[0];
  d.setAttribute("data-design-build", des);
  var cfg = {};
  try {
    cfg = (JSON.parse(localStorage.getItem("tophcomm-config-v1")) || {}).design || {};
  } catch (e) {}
  if (IDS.indexOf(cfg.concept) > -1) des = cfg.concept;
  d.setAttribute("data-design-default", des);
  var t = cfg.defaultTheme === "light" ? "light" : "dark";
  if (cfg.defaultTheme === "system") t = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  try {
    var s = localStorage.getItem("tophcomm-theme");
    if (s === "light" || s === "dark") t = s;
  } catch (e) {}
  if (d.getAttribute("data-design-lab") === "1") {
    try {
      var q = new URLSearchParams(location.search).get("design");
      var st = localStorage.getItem("tophcomm-design");
      if (IDS.indexOf(q) > -1) {
        des = q;
        localStorage.setItem("tophcomm-design", q);
      } else if (IDS.indexOf(st) > -1) {
        des = st;
      }
    } catch (e) {}
  }
  d.setAttribute("data-theme", t);
  d.setAttribute("data-design", des);
  d.setAttribute("data-radius", ["sharp", "soft"].indexOf(cfg.radius) > -1 ? cfg.radius : "concept");
  d.setAttribute("data-glow", cfg.glow === false ? "off" : "on");
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", COLORS[des][t]);
})();
