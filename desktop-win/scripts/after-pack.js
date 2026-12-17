"use strict";
// After packaging (works on Linux, no wine):
//  1. stamps the app icon and Windows version info into the exe (what rcedit would do) with the pure-JS resedit;
//  2. flips Electron fuses: no run-as-node, no NODE_OPTIONS or inspector flags, app code only from the asar, asar integrity checked.
const fs = require("node:fs");
const path = require("node:path");
const ResEdit = require("resedit");
const { flipFuses, FuseVersion, FuseV1Options } = require("@electron/fuses");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;
  const info = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${info.productFilename}.exe`);
  const icoPath = path.join(__dirname, "..", "build", "icon.ico");

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
  const res = ResEdit.NtExecutableResource.from(exe);

  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  for (const g of groups.length ? groups : [{ id: 1, lang: 1033 }]) {
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, iconFile.icons.map((i) => i.data));
  }

  const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  const [maj, min, pat] = info.version.split(".").map((n) => parseInt(n, 10) || 0);
  vi.setFileVersion(maj, min, pat, 0, 1033);
  vi.setProductVersion(maj, min, pat, 0, 1033);
  vi.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      FileDescription: info.productName,
      ProductName: info.productName,
      CompanyName: "FS Softwares",
      LegalCopyright: info.copyright || "",
      LegalTrademarks: "Tophcomm Systems | FS Softwares",
      InternalName: info.productName,
      OriginalFilename: `${info.productFilename}.exe`,
    },
  );
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log("  • icon and version info stamped on", path.basename(exePath));

  await flipFuses(exePath, {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: false,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
  });
  console.log("  • electron fuses set on", path.basename(exePath));
};
