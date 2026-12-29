// For release builds: `node scripts/version.mjs 0.5.0` writes the version of the tag to all files that have it, dates
// the changelog, and names the Elementum it needs, as scripts/release-min-version.sh wrote it before.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version like 0.5.0: ${version}`);
const min = /'(\d+\.\d+\.\d+)'/.exec(readFileSync('src/api/min-version.ts', 'utf8'))[1];

execFileSync('npm', ['version', version, '--no-git-tag-version', '--allow-same-version'], { stdio: 'inherit' });
for (const [file, re, to] of [
  ['public/config.xml', /(<widget [^>]* version=")[^"]*/, `$1${version}`],
  ['public/appinfo.json', /("version": ")[^"]*/, `$1${version}`],
  ['README.md', /(\*\*Elementum )[\d.]+( or newer)/, `$1${min}$2`],
  ['INSTALL.md', /(- Elementum )[\d.]+( or newer)/, `$1${min}$2`],
  // fails when nothing is listed under Unreleased
  ['CHANGELOG.md', /^## Unreleased\n\n(- [\s\S]*?)\n\n(?=## )/m, `## ${version} - ${new Date().toISOString().slice(0, 10)}\n\n$1\n- Needs Elementum ${min} or newer.\n\n`],
]) {
  const text = readFileSync(file, 'utf8');
  if (!re.test(text)) throw new Error(`${file}: nothing matches ${re}`);
  writeFileSync(file, text.replace(re, to));
}
