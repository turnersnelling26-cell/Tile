// Counts pieces, small pieces, fragile pieces (too thin all over) and pieces with a thin spur in whole batches.
// Usage: node tools/stats.js designs/batch-005/candidates.json designs/batch-006/candidates.json
const { compose, area, hasSpur, readDesigns } = require('./load.js');
const files = process.argv.slice(2);
if (!files.length) { console.error('Usage: node tools/stats.js candidates.json [more.json...]'); process.exit(2); }
for (const file of files) {
  const designs = readDesigns(file), pieces = designs.flatMap(d => compose(d, .25, 12).pieces);
  const small = pieces.filter(p => area(p) < .5).length, fragile = pieces.filter(p => p.fragile).length, spurs = pieces.filter(p => hasSpur(p, .25)).length;
  const share = n => pieces.length ? (100 * n / pieces.length).toFixed(1) + '%' : '-';
  console.log(file, 'designs', designs.length, 'pieces', pieces.length, 'under 0.5 sq in', small, share(small), 'fragile', fragile, share(fragile), 'with a spur', spurs, share(spurs));
}
