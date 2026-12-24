// Run every design in a candidates file through the shop rules and print a report.
// Usage: node tools/check-designs.js designs/batch-001/candidates.json [minWidth] [maxPiece]
const path = require('path');
const { compose, readDesigns } = require('./load.js');
const file = process.argv[2] || path.join(__dirname, '../designs/batch-001/candidates.json');
const minW = +(process.argv[3] || .25), maxP = +(process.argv[4] || 12);
for (const d of readDesigns(file)) {
  const t = Date.now();
  try {
    const r = compose(d, minW, maxP), f = r.fixes;
    console.log(d.id.padEnd(20), String(r.pieces.length).padStart(4), 'pieces', String(Date.now() - t).padStart(5) + 'ms',
      '| tips rounded', f.tips, '| slivers absorbed', f.merged, '| seams', f.seams, '| still too thin', r.pieces.filter(p => p.fragile).length);
  } catch (e) { console.log(d.id, 'ERROR', e.message) }
}
