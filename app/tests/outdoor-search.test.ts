// “Outdoor” in a search means what the maker says the tile is for, not a word in its name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalog } from '../server/catalog.ts';
import { findProducts } from '../src/core/products.ts';

test('a paver for outdoors is found by the words a contractor uses', () => {
  for (const text of ['outdoor paver', '2 cm porcelain paver 24 x 24 outdoor', 'paver outdoors']) {
    const found = findProducts(catalog(), { text }); assert.ok(found.some(f => f.product.id === 'daltile-artsy-textured'), text); assert.ok(found.every(f => f.product.exterior === 'yes'), text);
  }
  assert.ok(findProducts(catalog(), { text: '24 x 24 outdoor' }).every(f => f.product.exterior !== 'no'), 'never one that its maker keeps indoors');
});
