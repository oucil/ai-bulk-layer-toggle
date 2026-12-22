const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const host = fs.readFileSync('host/host.jsx', 'utf8');
function layer(name, visible, layers = []) {
  return {name, visible, layers};
}

test('host reports failures and hidden ancestors independently', () => {
  const child = layer('Art', false);
  const parent = layer('Other', false, [child]);
  const locked = Object.freeze(layer('Art', false));
  const app = {documents: [{}], activeDocument: {layers: [parent, locked]}};
  const result = vm.runInNewContext(host + '\nbulkLayerToggle("Art",true)', {app});
  assert.equal(result, '2,1,1');
  assert.equal(child.visible, true);
  assert.equal(parent.visible, false);
});

async function openPanel(t, app) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 260, height: 300}});
  page.setDefaultTimeout(3000);
  await page.exposeFunction('evaluateHost', code => vm.runInNewContext(host + '\n' + code, {app}));
  await page.addInitScript(() => {
    window.__adobe_cep__ = {evalScript: (code, done) => window.evaluateHost(code).then(done)};
  });
  await page.goto(pathToFileURL('client/index.html').href);
  return page;
}

test('panel drives the host and remembers its own state across reloads', async t => {
  const name = 'A "quoted" % \\ <b> 🐈';
  const a = layer(name, false);
  const b = layer(name, true);
  const other = layer(name.toLowerCase(), true);
  const app = {documents: [{}], activeDocument: {layers: [a, layer('Parent', true, [b]), other]}};
  const page = await openPanel(t, app);
  const toggle = page.locator('.toggle');
  async function apply(selector, message) {
    await page.click(selector);
    await page.locator('#status').filter({hasText: message}).waitFor();
  }

  await page.fill('#name', name);
  await page.click('#save');
  assert.ok(await page.isDisabled('#save'));
  assert.equal(await toggle.textContent(), name);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual([a.visible, b.visible], [false, true]);
  await apply('.toggle', '2 of 2 set to hidden');
  assert.deepEqual([a.visible, b.visible, other.visible], [false, false, true]);
  await page.reload();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  a.visible = true;
  await apply('.toggle', '2 of 2 set to visible');
  assert.deepEqual([a.visible, b.visible], [true, true]);

  await page.fill('#name', 'Missing');
  await apply('#hide', 'No exact matches');
  assert.equal(await toggle.count(), 1);
  await page.fill('#name', name);
  await apply('#hide', '2 of 2 set to hidden');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  await apply('#show', '2 of 2 set to visible');
  app.documents = [];
  await apply('.toggle', 'Open an Illustrator document');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  await page.click('.remove');
  await page.reload();
  assert.equal(await toggle.count(), 0);
  assert.deepEqual([a.visible, b.visible], [true, true]);
});

test('wildcards match whole names and treat regex punctuation literally', () => {
  const layers = ['A.[1]', 'Ab.[1]', 'Abc.[1]', 'Abx1', 'XAb.[1]', 'Ab.[1]X'].map(n => layer(n, true));
  const app = {documents: [{}], activeDocument: {layers}};
  const toggle = vm.runInNewContext(host + '\nbulkLayerToggle', {app});
  assert.equal(toggle('A?**.[1]', false, 'wildcard'), '2,0,0');
  assert.deepEqual(layers.map(l => l.visible), [true, false, false, true, true, true]);
  assert.equal(toggle('[', true, 'regex'), 'invalid-regex');
  assert.equal(toggle('.*', true, 'unknown'), 'invalid');
  assert.equal(layers[1].visible, false);
});

test('legacy literal and pattern picks retain separate modes and visibility', async t => {
  const literal = layer('Map*', false);
  const numbered = layer('Map12', true);
  const nested = layer('Old Map1', true);
  const app = {documents: [{}], activeDocument: {layers: [literal, numbered, layer('Other', true, [nested])]}};
  const page = await openPanel(t, app);
  await page.evaluate(() => {
    localStorage.setItem('io.ecms.ai-bulk-layer-toggle.picks.v1', JSON.stringify([{name: 'Map*', visible: false}]));
  });
  await page.reload();
  await page.fill('#name', 'Map*');
  assert.ok(await page.isDisabled('#save'));
  await page.selectOption('#mode', 'wildcard');
  await page.click('#save');
  await page.selectOption('#mode', 'regex');
  await page.fill('#name', '[');
  for (const button of ['#save', '#show', '#hide']) assert.ok(await page.isDisabled(button));
  await page.fill('#name', 'Map\\d+$');
  await page.click('#save');
  await page.reload();
  const picks = page.locator('.toggle');
  async function click(index, visible) {
    await picks.nth(index).click();
    await page.waitForSelector('.row:nth-child(' + (index + 1) + ') .toggle[aria-pressed="' + visible + '"]');
  }
  await click(1, false);
  assert.deepEqual([literal.visible, numbered.visible, nested.visible], [false, false, true]);
  await click(0, true);
  assert.deepEqual([literal.visible, numbered.visible, nested.visible], [true, false, true]);
  await click(2, false);
  assert.deepEqual([literal.visible, numbered.visible, nested.visible], [true, false, false]);
  await page.reload();
  assert.deepEqual(await picks.evaluateAll(rows => rows.map(r => r.getAttribute('aria-pressed'))),
    ['true', 'false', 'false']);
});
