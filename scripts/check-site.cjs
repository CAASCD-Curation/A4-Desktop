// Offline integrity and local HTTP checks; no third-party test packages needed.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const pages = ['index.html', 'about/index.html', 'desktop.html', 'coordinates/index.html', 'book-wall/index.html', 'retro-desktop/index.html', 'scatter.html', 'stage.html', 'card-index.html', 'exhibit-scene/index.html'];
let references = 0;
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.name === '.git') return [];
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const exactFiles = new Set(walk(root).map(file => path.relative(root, file).split(path.sep).join('/')));
function checkReference(value, from) {
  value = value.replace(/&amp;/g, '&').trim();
  if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) return;
  const url = new URL(value, 'https://example.test/A4-Desktop/' + from);
  assert(url.pathname.startsWith('/A4-Desktop/'), `Reference escapes the GitHub Pages project path: ${from} -> ${value}`);
  const relative = decodeURIComponent(url.pathname.slice('/A4-Desktop/'.length));
  let file = path.join(root, relative);
  assert(fs.existsSync(file), `Missing resource: ${from} -> ${value}`);
  if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  assert(fs.existsSync(file), `Missing directory index: ${from} -> ${value}`);
  assert(exactFiles.has(path.relative(root, file).split(path.sep).join('/')), `Filename case mismatch: ${from} -> ${value}`);
  references++;
}
async function main() {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    for (const match of html.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/g)) checkReference(match[1], page);
  }
  for (const file of walk(path.join(root, 'src'))) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    const source = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.css')) {
      for (const match of source.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g)) {
        const value = match[1] ?? match[2] ?? match[3];
        if (!value.startsWith('var(')) checkReference(value, relative);
      }
    } else if (file.endsWith('.js')) {
      for (const match of source.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)) checkReference(match[1], relative);
    }
  }
  const context = vm.createContext({ window: {} });
  for (const file of ['data/library/list-data.js', 'data/coordinates/images.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  const records = context.window.LIST_DATA.flatMap(group => group.items);
  assert.equal(records.length, 200, 'The current alphabetical archive should contain 200 records');
  assert.equal(new Set(records.map(record => record.id)).size, records.length, 'Archive IDs must be unique');
  for (const record of records) if (record.img) checkReference(record.img, 'desktop.html');
  assert.deepEqual(Object.keys(context.window.UNIT_IMAGES).sort(), ['altar', 'computer', 'dining', 'drafting', 'school']);
  let coordinateImages = 0;
  for (const images of Object.values(context.window.UNIT_IMAGES)) for (const image of images) {
    checkReference(image, 'coordinates/index.html'); coordinateImages++;
  }
  for (const model of ['altar.glb', 'desktop.glb', 'dining-table.glb', 'drafting-desk.glb', 'school-desk.glb']) {
    const buffer = fs.readFileSync(path.join(root, 'assets', model));
    assert.equal(buffer.subarray(0, 4).toString(), 'glTF', `Invalid GLB: ${model}`);
    assert.equal(buffer.readUInt32LE(8), buffer.length, `Truncated GLB: ${model}`);
  }
  for (const feature of ['about', 'exhibit-scene']) {
    const layout = JSON.parse(fs.readFileSync(path.join(root, 'data', feature, 'scene-layout.json'), 'utf8'));
    assert.equal(layout.units.length, 6, 'Scene contains five desk units and one scale reference');
    for (const unit of layout.units) {
      checkReference(unit.model, 'index.html');
      const buffer = fs.readFileSync(path.join(root, unit.model));
      assert.equal(buffer.subarray(0, 4).toString(), 'glTF', `Invalid exhibit GLB: ${unit.model}`);
      assert.equal(buffer.readUInt32LE(8), buffer.length, `Truncated exhibit GLB: ${unit.model}`);
    }
  }
  assert(fs.existsSync(path.join(root, '.nojekyll')), 'GitHub Pages static marker is required');
  const child = spawn(process.execPath, [path.join(root, 'server.js'), '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  try {
    const base = await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error('Preview server did not start')), 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error(`Preview server exited early: ${code}`)); });
      child.stdout.on('data', chunk => {
        output += chunk;
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
        if (match) { clearTimeout(timer); resolve(match[0]); }
      });
    });
    for (const page of pages) {
      const response = await fetch(new URL(page, base));
      assert.equal(response.status, 200, `HTTP failure: ${page}`);
      assert.match(response.headers.get('content-type'), /^text\/html/);
      await response.arrayBuffer();
    }
    for (const directory of ['about/', 'coordinates/']) {
      const response = await fetch(new URL(directory, base));
      assert.equal(response.status, 200, `Directory route failed: ${directory}`);
      await response.arrayBuffer();
    }
  } finally { child.kill(); }
  console.log(`PASS: ${pages.length} pages, ${references} local references, ${records.length} archive records, ${coordinateImages} coordinate images and 5 valid GLB models.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
