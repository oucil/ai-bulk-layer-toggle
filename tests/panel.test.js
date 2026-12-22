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

async function openPanel(t, app, globals = {}) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 260, height: 300}});
  page.setDefaultTimeout(3000);
  await page.exposeFunction('evaluateHost', code => vm.runInNewContext(host + '\n' + code, {app, ...globals}));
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
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'false');
  await page.fill('#name', 'Map*');
  assert.ok(await page.isDisabled('#save'));
  await page.selectOption('#mode', 'wildcard');
  await page.click('#save');
  await page.selectOption('#mode', 'regex');
  await page.fill('#name', '[');
  for (const button of ['#save', '#show', '#hide', '#lock', '#unlock']) assert.ok(await page.isDisabled(button));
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

test('compact panel gives extra height to the list and keeps controls accessible', async t => {
  const page = await openPanel(t, {documents: []});
  await page.evaluate(() => {
    const picks = Array.from({length: 80}, (_, i) => ({
      name: 'A very long wildcard pattern for a layer ' + i + '*', mode: 'wildcard', visible: true
    }));
    localStorage.setItem('io.ecms.ai-bulk-layer-toggle.picks.v1', JSON.stringify(picks));
  });
  await page.reload();
  for (const [width, height, minimum] of [[220, 160, 2], [300, 360, 12], [300, 540, 20], [480, 900, 37]]) {
    await page.setViewportSize({width, height});
    const layout = await page.evaluate(() => {
      const list = document.querySelector('#picks');
      return {
        rows: Math.floor(list.clientHeight / list.firstElementChild.offsetHeight),
        fits: list.scrollWidth === list.clientWidth && document.body.scrollWidth <= innerWidth &&
          document.body.scrollHeight <= innerHeight
      };
    });
    assert.ok(layout.fits);
    assert.ok(layout.rows >= minimum);
  }
  await page.locator('.toggle').last().click();
  await page.getByRole('status').filter({hasText: 'Open an Illustrator document'}).waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

test('locking applies a single saved state independently of visibility', async t => {
  const a = {...layer('Map 1', false), locked: true};
  const b = {...layer('Map 2', true), locked: false};
  const parent = {...layer('Other', true, [b]), locked: false};
  const app = {documents: [{}], activeDocument: {layers: [a, parent]}};
  const page = await openPanel(t, app);
  await page.selectOption('#mode', 'wildcard');
  await page.fill('#name', 'Map *');
  async function apply(selector, message) {
    await page.click(selector);
    await page.getByRole('status').filter({hasText: message}).waitFor();
  }
  await apply('#lock', '2 of 2 set to locked');
  assert.deepEqual([a.locked, b.locked, parent.locked], [true, true, false]);
  assert.deepEqual([a.visible, b.visible], [false, true]);
  await apply('#hide', '2 of 2 set to hidden');
  await page.click('#save');
  await page.reload();
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('.eye', 'aria-pressed'), 'false');
  a.locked = false;
  await apply('.padlock', '2 of 2 set to unlocked');
  assert.deepEqual([a.locked, b.locked, a.visible, b.visible], [false, false, false, false]);
  await apply('.eye', '2 of 2 set to visible');
  assert.deepEqual([a.locked, b.locked, a.visible, b.visible], [false, false, true, true]);
  await apply('.padlock', '2 of 2 set to locked');
  await page.selectOption('#mode', 'wildcard');
  await page.fill('#name', 'Map *');
  parent.locked = true;
  await apply('#unlock', '1 inside locked parents');
  assert.deepEqual([a.locked, b.locked, parent.locked], [false, false, true]);
  await page.reload();
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('.eye', 'aria-pressed'), 'true');
  app.documents = [];
  await apply('.padlock', 'Open an Illustrator document');
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'false');
});

test('project picks follow documents, guard stale actions and stay separate from user picks', async t => {
  class XMPMeta {
    static registerNamespace() {}
    constructor(raw) { this.data = JSON.parse(raw); }
    getProperty(ns, key) { return this.data[key]; }
    setProperty(ns, key, value) { this.data[key] = value; }
    deleteProperty(ns, key) { delete this.data[key]; }
    serialize() { return JSON.stringify(this.data); }
  }
  const makeDoc = path => ({
    name: 'Design.ai', fullName: {fsName: path}, saved: true,
    layers: [layer('Map 1', true)], XMPString: '{"creator":"existing"}'
  });
  const a = makeDoc('/A/Design.ai');
  const b = makeDoc('/B/Design.ai');
  const app = {documents: [a, b], activeDocument: a};
  const page = await openPanel(t, app, {ExternalObject: {AdobeXMPScript: {}}, XMPMeta});
  const status = message => page.getByRole('status').filter({hasText: message}).waitFor();
  await page.selectOption('#mode', 'wildcard');
  await page.fill('#name', 'Map *');
  await page.click('#save');
  assert.equal(a.saved, true);
  await page.click('#project');
  await status('travel');
  assert.equal(await page.locator('.toggle').count(), 0);
  await page.click('#save');
  await status('Save the document');
  assert.equal(a.saved, false);
  await page.click('.padlock');
  await status('set to locked');
  await page.click('.eye');
  await status('set to hidden');
  assert.equal(JSON.parse(a.XMPString).creator, 'existing');
  await page.reload();
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('.eye', 'aria-pressed'), 'true');
  await page.click('#project');
  await status('travel');
  assert.equal(await page.getAttribute('.padlock', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('.eye', 'aria-pressed'), 'false');
  assert.equal(await page.textContent('.toggle small'), 'Wildcard');

  const stale = vm.runInNewContext(host + '\nbulkLayerProject()', {app, XMPMeta, ExternalObject: {AdobeXMPScript: {}}});
  app.activeDocument = b;
  const toggle = vm.runInNewContext(host + '\nbulkLayerToggle', {app, XMPMeta, ExternalObject: {AdobeXMPScript: {}}});
  assert.equal(toggle('Map%20*', false, 'wildcard', 'visible', stale), 'project-changed');
  assert.equal(b.layers[0].visible, true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.locator('.toggle').waitFor({state: 'detached'});
  assert.equal(b.saved, true);
  app.activeDocument = a;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.click('.remove');
  await status('removed');
  assert.deepEqual(JSON.parse(a.XMPString), {creator: 'existing'});
  app.documents = [];
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await status('Open a document');
  await page.fill('#name', 'New');
  assert.ok(await page.isDisabled('#save'));
  await page.click('#user');
  assert.ok(await page.isEnabled('#save'));
  assert.equal(await page.textContent('.toggle span'), 'Map *');
});
