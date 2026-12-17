/* Sets the design and theme before first paint (no flash). Inlined into index.html and allowed in the CSP by hash. */
(function () {
  var IDS = __DESIGN_IDS__;
  var COLORS = __DESIGN_COLORS__;
  var d = document.documentElement;
  var t = "dark";
  var des = d.getAttribute("data-design-default");
  if (IDS.indexOf(des) < 0) des = IDS[0];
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
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", COLORS[des][t]);
})();
