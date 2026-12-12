// Keep the demo build separate from the production Hosting directory.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const config = JSON.parse(readFileSync('firebase.json', 'utf8'));
config.hosting.public = '.firebase/test-dist';
const path = '.firebase-test-' + process.pid + '.json';
writeFileSync(path, JSON.stringify(config), { flag: 'wx' });
try {
  const run = spawnSync(
    'firebase',
    [
      'emulators:exec',
      '--project',
      'demo-tienda',
      '--config',
      path,
      '--only',
      'auth,functions,hosting,database,storage',
      'node tests/emulator.js && node tests/ui.js',
    ],
    { stdio: 'inherit' },
  );
  process.exitCode = run.status ?? 1;
} finally {
  unlinkSync(path);
}
