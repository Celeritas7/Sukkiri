const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');

// GitHub Pages drops folders starting with "_" unless .nojekyll exists, which left the live app unstyled.
test('GitHub Pages will serve every local file the app loads', () => {
  const html = fs.readFileSync(path.join(root, 'Sukkiri.dc.html'), 'utf8');
  const local = [...html.matchAll(/(?:href|src)="(?!https?:|data:|#|\{)([^"?]+\.(?:css|js))/g)].map(m => m[1]);
  assert.ok(local.some(f => f.startsWith('_ds/')), 'expected the design token stylesheets');
  for (const f of local) assert.ok(fs.existsSync(path.join(root, f)), `missing ${f}`);
  assert.ok(fs.existsSync(path.join(root, '.nojekyll')), '.nojekyll is required to publish _ds/');
});
