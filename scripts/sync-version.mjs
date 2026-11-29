import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const release = JSON.parse(fs.readFileSync(path.join(root, 'release.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(release.version) || !/^\d+\.\d+\.\d+$/.test(release.minHostVersion) || !Number.isInteger(release.hostProtocol) || !/^[a-p]{32}$/.test(release.extensionId)) throw new Error('Invalid release configuration');
for (const name of ['chrome-extension/manifest.json', 'package.json', 'package-lock.json']) {
  const file = path.join(root, name);
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  value.version = release.version;
  if (value.packages?.['']) value.packages[''].version = release.version;
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}
const { version, minHostVersion, hostProtocol, extensionId, repository } = release;
fs.writeFileSync(path.join(root, 'chrome-extension/release-config.js'), `// Generated from release.json by scripts/sync-version.mjs.\nglobalThis.CrowRelease = Object.freeze(${JSON.stringify({ version, minHostVersion, hostProtocol, extensionId, downloadUrl: `https://github.com/${repository}/releases/download/v${version}/Chat2HwpPdf-Setup.exe` }, null, 2)});\n`);
fs.writeFileSync(path.join(root, 'windows-helper/src/ReleaseInfo.cs'), `// Generated from release.json.\nusing System.Reflection;\n[assembly: AssemblyVersion("${version}.0")]\n[assembly: AssemblyFileVersion("${version}.0")]\n[assembly: AssemblyCompany("Crow Science Lab.")]\n[assembly: AssemblyCopyright("Copyright © 2026 Crow Science Lab. · 이제물리 (Now That Physics)")]\ninternal static class ReleaseInfo { public const string Version = "${version}"; public const int HostProtocol = ${hostProtocol}; }\n`);
console.log(`Extension and Windows helper: ${release.version}`);
