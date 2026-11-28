const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../../frontend/src');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('interior fade uses compositor opacity, finite duration and reduced-motion bypass', async () => {
  const { startContentFade } = await import(pathToFileURL(path.join(root, 'utils/useContentFade.js')).href);
  let calls = 0;
  const handle = { cancel() {} };
  const element = { animate(frames, options) {
    calls++;
    assert.deepEqual(frames, [{ opacity: .30 }, { opacity: 1 }]);
    assert.equal(options.duration, 450);
    assert.equal(options.fill, 'none');
    return handle;
  }};
  assert.equal(startContentFade(element, 450, true), undefined);
  assert.equal(startContentFade(null, 450), undefined);
  assert.equal(startContentFade({}, 450), undefined);
  assert.equal(calls, 0);
  assert.equal(startContentFade(element, 450), handle);
  assert.equal(calls, 1);
});

test('all portal layouts animate route contents without remounting the outlet', () => {
  for (const role of ['Admin','Staff','Client']) {
    const layout = read(`components/layout/${role}Layout.jsx`);
    assert.match(layout, /useContentFade\(`\$\{location\.pathname\}/);
    assert.match(layout, /<main ref=\{pageFade\}/);
    assert.doesNotMatch(layout, /<Outlet[^>]*key=/);
  }
  const css = read('styles/studio-theme.css');
  assert.match(css, /\.pp-auth-page \.auth-form-panel > div \{ animation: pp-auth-content-fade 500ms/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.pp-auth-page button:not\(:disabled\):active/);
  assert.match(read('pages/public/Login.jsx'), /pp-auth-page/);
  assert.match(read('pages/public/Register.jsx'), /pp-auth-page/);
  assert.match(read('pages/client/Book.jsx'), /useContentFade\(`\$\{step\}/);
  assert.match(read('pages/admin/Queue.jsx'), /useContentFade\(date, 320\)/);
});
