"use strict";
/**
 * Tophcomm Systems desktop app (Windows). Two editions from one codebase:
 *   web         loads https://tophcomm.systems (always current)
 *   standalone  serves the bundled website from app://tophcomm/ (fully offline)
 *
 * Security model
 *  - The page gets no Node, no preload and no IPC: contextIsolation, sandbox, no nodeIntegration, devtools off.
 *  - Navigation is allow-listed (src/nav.js). Other links are blocked in the window; https, mailto and tel open in the
 *    user's default apps. New windows are always denied.
 *  - Every device permission request (camera, microphone, location, notifications...) is denied.
 *  - The bundled-site protocol cannot read outside the site folder.
 *  - Single instance: launching again focuses the open window.
 */
const { app, BrowserWindow, Menu, net, protocol, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const nav = require("./nav");
const pkg = require("../package.json");

const argEdition = process.argv.find((a) => a.startsWith("--edition="));
const EDITION = !app.isPackaged && argEdition ? argEdition.split("=")[1] : pkg.edition;
const STANDALONE = EDITION === "standalone";
const APP_URL = `app://${nav.APP_HOST}/`;

const SITE_ROOT = app.isPackaged ? path.join(process.resourcesPath, "site") : path.join(__dirname, "..", "site");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function openExternal(url) {
  if (nav.isSafeExternal(url)) shell.openExternal(url).catch(() => {});
}

function registerAppProtocol() {
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    if (url.hostname !== nav.APP_HOST) return new Response("Not found", { status: 404 });
    let file = nav.resolveAppPath(SITE_ROOT, url.pathname, path);
    if (!file) return new Response("Forbidden", { status: 403 });
    try {
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      if (!fs.existsSync(file)) {
        // Real files (scripts, images) that are missing are 404s; page routes fall back to the single-page app.
        if (path.extname(url.pathname)) return new Response("Not found", { status: 404 });
        file = path.join(SITE_ROOT, "index.html");
      }
    } catch {
      return new Response("Not found", { status: 404 });
    }
    return net.fetch(pathToFileURL(file).toString());
  });
}

function buildMenu(win) {
  const wc = win.webContents;
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "File", submenu: [{ role: "quit", label: "Exit" }] },
      {
        label: "View",
        submenu: [
          { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => (wc.getURL().startsWith("file:") && !STANDALONE ? win.loadURL(nav.SITE_URL).catch(() => {}) : wc.reload()) },
          { label: "Zoom in", accelerator: "CmdOrCtrl+=", click: () => wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 3)) },
          { label: "Zoom out", accelerator: "CmdOrCtrl+-", click: () => wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -3)) },
          { label: "Actual size", accelerator: "CmdOrCtrl+0", click: () => wc.setZoomLevel(0) },
          { role: "togglefullscreen", label: "Full screen" },
        ],
      },
      { label: "Help", submenu: [{ label: "Open tophcomm.systems in your browser", click: () => openExternal(nav.SITE_URL) }] },
    ]),
  );
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: "#050507",
    title: STANDALONE ? "Tophcomm Systems | FS Softwares (Standalone)" : "Tophcomm Systems | FS Softwares",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: false,
      spellcheck: false,
    },
  });
  win.once("ready-to-show", () => win.show());

  const wc = win.webContents;
  const guard = (event, url) => {
    if (nav.isInternal(url, EDITION)) return;
    event.preventDefault();
    openExternal(url);
  };
  wc.on("will-navigate", guard);
  wc.on("will-redirect", guard);
  wc.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-attach-webview", (event) => event.preventDefault());

  // Web edition: show a friendly offline page and keep retrying.
  let retry = null;
  if (!STANDALONE) {
    wc.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
      if (!isMainFrame || code === -3 || url.startsWith("file:")) return;
      win.loadFile(path.join(__dirname, "offline.html"));
      clearTimeout(retry);
      retry = setTimeout(() => win.loadURL(nav.SITE_URL).catch(() => {}), 8000);
    });
    wc.on("did-finish-load", () => {
      if (wc.getURL().startsWith(nav.SITE_URL)) clearTimeout(retry);
    });
  }

  buildMenu(win);
  win.loadURL(STANDALONE ? APP_URL : nav.SITE_URL).catch(() => {});
  return win;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    if (STANDALONE) registerAppProtocol();
    createWindow();
    app.on("activate", () => BrowserWindow.getAllWindows().length === 0 && createWindow());
  });

  app.on("window-all-closed", () => app.quit());
}
