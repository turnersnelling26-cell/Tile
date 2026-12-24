// The command-line tools must work from any folder and need nothing but Node.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { execFileSync, spawnSync } = require('child_process');
const { at, readDesigns } = require('../tools/load.js');
const file = at('designs/batch-006/candidates.json'), id = 'b6-five-sage-corner';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'inlay-'));
test.after(() => fs.rmSync(temp, { recursive: true }));
const run = (tool, ...args) => execFileSync(process.execPath, [at('tools/' + tool), ...args], { cwd: temp, encoding: 'utf8' });

test('render.js draws a design as a PNG with its stones and grout', () => {
  run('render.js', file, '--out', 'pictures', id);
  assert.deepEqual(fs.readdirSync(path.join(temp, 'pictures')).sort(), [id + '.png', id + '.svg']);
  const png = fs.readFileSync(path.join(temp, 'pictures', id + '.png'));
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)], [W, H] = readDesigns(file).find(d => d.id === id).canvas.rect;
  assert.equal(w, 900);
  assert.ok(Math.abs(h / w - (H + 1) / (W + 1)) < .002);
  const size = png.readUInt32BE(33), rows = zlib.inflateSync(png.subarray(41, 41 + size));
  assert.equal(rows.length, h * (w * 3 + 1));
  // The margin is grout, and the middle of the picture is mostly stone.
  assert.deepEqual([...rows.subarray(1, 4)], [0x33, 0x33, 0x33]);
  let stone = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y * (w * 3 + 1) + 1 + x * 3] !== 0x33) stone++;
  assert.ok(stone / (w * h) > .8, `stone covers ${stone / (w * h)}`);
});

test('stats.js counts the pieces of a batch', () => {
  const one = path.join(temp, 'one.json');
  fs.writeFileSync(one, JSON.stringify(readDesigns(file).filter(d => d.id === id)));
  assert.match(run('stats.js', one), /designs 1 pieces [1-9]\d* under 0\.5 sq in \d+ [\d.]+% fragile \d+ [\d.]+% with a spur \d+ [\d.]+%/);
});

test('a wrong design name or no file is an error', () => {
  assert.equal(spawnSync(process.execPath, [at('tools/render.js'), file, 'nope'], { cwd: temp }).status, 2);
  assert.equal(spawnSync(process.execPath, [at('tools/stats.js')], { cwd: temp }).status, 2);
});
