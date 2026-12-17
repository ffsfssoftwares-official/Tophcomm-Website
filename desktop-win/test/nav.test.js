"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const nav = require("../src/nav");

test("live site over https is internal in both editions", () => {
  for (const ed of ["web", "standalone"]) {
    assert.equal(nav.isInternal("https://tophcomm.systems/products", ed), true);
    assert.equal(nav.isInternal("https://www.tophcomm.systems/", ed), true);
  }
});

test("plain http to the live site is blocked", () => {
  assert.equal(nav.isInternal("http://tophcomm.systems/", "web"), false);
});

test("lookalike, userinfo and foreign hosts are blocked", () => {
  for (const u of [
    "https://tophcomm.systems.evil.example/",
    "https://evil-tophcomm.systems/",
    "https://tophcomm.systems@evil.example/",
    "https://evil.example@tophcomm.systems/",
    "https://example.com/",
  ]) {
    assert.equal(nav.isInternal(u, "web"), false, u);
  }
});

test("bundled app protocol is internal only in the standalone edition", () => {
  assert.equal(nav.isInternal("app://tophcomm/about", "standalone"), true);
  assert.equal(nav.isInternal("app://tophcomm/about", "web"), false);
  assert.equal(nav.isInternal("app://other/about", "standalone"), false);
});

test("dangerous schemes are blocked", () => {
  for (const u of ["file:///C:/Windows/System32/cmd.exe", "javascript:alert(1)", "data:text/html,<script>1</script>", "blob:https://tophcomm.systems/x", "devtools://devtools/bundled/inspector.html", "not a url", ""]) {
    assert.equal(nav.isInternal(u, "standalone"), false, u);
  }
});

test("only https, mailto and tel may leave the app", () => {
  assert.equal(nav.isSafeExternal("https://example.com/"), true);
  assert.equal(nav.isSafeExternal("mailto:hello@tophcomm.systems"), true);
  assert.equal(nav.isSafeExternal("tel:+639170000000"), true);
  for (const u of ["http://example.com/", "file:///etc/passwd", "ms-msdt:/id", "javascript:1", "https://user:pw@example.com/", "ftp://example.com"]) {
    assert.equal(nav.isSafeExternal(u), false, u);
  }
});

test("bundled-site paths cannot escape the site folder", () => {
  const root = path.resolve("/srv/site");
  assert.equal(nav.resolveAppPath(root, "/products", path), path.join(root, "products"));
  assert.equal(nav.resolveAppPath(root, "/assets/app.js", path), path.join(root, "assets", "app.js"));
  for (const p of ["/../secret", "/%2e%2e/secret", "/..%2f..%2fetc/passwd", "/a/../../b", "/x%00y", "/%E0%A4%A"]) {
    assert.equal(nav.resolveAppPath(root, p, path), null, p);
  }
});
