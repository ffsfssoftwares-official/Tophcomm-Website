// Packs release/<edition>/win-unpacked into a Windows setup .exe with NSIS (works on Linux, macOS and Windows).
//   node scripts/make-installer.mjs web|standalone
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const edition = process.argv[2];
const EDITIONS = {
  web: { product: "Tophcomm Systems", appId: "systems.tophcomm.app", file: "Tophcomm-Systems-Web-Setup" },
  standalone: { product: "Tophcomm Systems Standalone", appId: "systems.tophcomm.app.standalone", file: "Tophcomm-Systems-Standalone-Setup" },
};
const e = EDITIONS[edition];
if (!e) throw new Error("usage: node scripts/make-installer.mjs web|standalone");

const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const src = path.join(root, "release", edition, "win-unpacked");
const exe = `${e.product}.exe`;
if (!fs.existsSync(path.join(src, exe))) throw new Error(`missing ${path.join(src, exe)}; run electron-builder first`);
const out = path.join(root, "release", `${e.file}-${version}.exe`);
const fwd = (p) => p.split(path.sep).join("/");

execFileSync(
  process.platform === "win32" ? "makensis.exe" : "makensis",
  ["-V2", `-DPRODUCT_NAME=${e.product}`, `-DAPP_ID=${e.appId}`, `-DAPP_EXE=${exe}`, `-DVERSION=${version}`, `-DSRC_DIR=${fwd(src)}`, `-DOUT_FILE=${fwd(out)}`, `-DICON=${fwd(path.join(root, "build", "icon.ico"))}`, path.join(root, "installer.nsi")],
  { stdio: "inherit" },
);
console.log(`built ${path.relative(root, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
