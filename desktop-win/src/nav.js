"use strict";
/**
 * Navigation policy for the desktop app. Pure functions, unit tested (test/nav.test.js).
 * Mirrors the Tauri shell's rules: the live site over https and the bundled app are internal; everything else is blocked
 * in the window, and only https, mailto and tel links are handed to the user's default apps.
 */

const SITE_URL = "https://tophcomm.systems";
const ALLOWED_HOSTS = ["tophcomm.systems", "www.tophcomm.systems"];
const APP_HOST = "tophcomm"; // app://tophcomm/ serves the bundled site (standalone edition)
const EXTERNAL_PROTOCOLS = ["https:", "mailto:", "tel:"];

function parse(raw) {
  try {
    return new URL(String(raw));
  } catch {
    return null;
  }
}

/** True when the window itself may navigate to `raw`. */
function isInternal(raw, edition) {
  const u = parse(raw);
  if (!u) return false;
  if (u.protocol === "https:") return !u.username && !u.password && ALLOWED_HOSTS.includes(u.hostname);
  if (u.protocol === "app:") return edition === "standalone" && u.hostname === APP_HOST;
  return false; // http, file, data, javascript, blob, devtools, and anything else
}

/** True when `raw` may be opened in the user's default browser or mail/phone app. */
function isSafeExternal(raw) {
  const u = parse(raw);
  return !!u && EXTERNAL_PROTOCOLS.includes(u.protocol) && !u.username && !u.password;
}

/** Resolve a bundled-site request path to a file under `root`, or null when it escapes the root. */
function resolveAppPath(root, pathname, pathLib) {
  const path = pathLib;
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (rel.includes("\0")) return null;
  const file = path.normalize(path.join(root, rel));
  const base = path.normalize(root);
  if (file !== base && !file.startsWith(base.endsWith(path.sep) ? base : base + path.sep)) return null;
  return file;
}

module.exports = { SITE_URL, ALLOWED_HOSTS, APP_HOST, EXTERNAL_PROTOCOLS, isInternal, isSafeExternal, resolveAppPath };
