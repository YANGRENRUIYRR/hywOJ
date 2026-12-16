import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeQuoteCategory, normalizeQuoteFilter, pickRandomQuote, QUOTE_CATEGORIES, QUOTE_FILTERS,
} from '../src/core/quotes.js';

test('category normalization defaults unknown values to none', () => {
  assert.equal(normalizeQuoteCategory('meme'), 'meme');
  assert.equal(normalizeQuoteCategory('golden'), 'golden');
  assert.equal(normalizeQuoteCategory('none'), 'none');
  assert.equal(normalizeQuoteCategory('bogus'), 'none');
  assert.equal(normalizeQuoteCategory(undefined), 'none');
  assert.equal(normalizeQuoteCategory('toString'), 'none');
  assert.deepEqual(Object.keys(QUOTE_CATEGORIES), ['none', 'meme', 'golden']);
  assert.equal(QUOTE_CATEGORIES.none, '暂无分类');
});

test('filter normalization accepts only all / meme / golden', () => {
  for (const f of QUOTE_FILTERS) assert.equal(normalizeQuoteFilter(f), f);
  assert.equal(normalizeQuoteFilter('none'), 'all');
  assert.equal(normalizeQuoteFilter(''), 'all');
  assert.equal(normalizeQuoteFilter(null), 'all');
});

const rows = [
  { id: 1, text: '金句一', category: 'golden' },
  { id: 2, text: '梗一', category: 'meme' },
  { id: 3, text: '未分类', category: 'none' },
  { id: 4, text: '金句二', category: 'golden' },
  { id: 5, text: 'legacy', category: 'weird' },
];

test('random quote filter keeps only the requested category', () => {
  assert.equal(pickRandomQuote(rows, 'golden', () => 0).id, 1);
  assert.equal(pickRandomQuote(rows, 'golden', () => 0.99).id, 4);
  assert.equal(pickRandomQuote(rows, 'meme', () => 0.5).id, 2);
  // Visitors cannot filter by 'none' (only all/meme/golden), so an unknown
  // filter falls back to 'all' and keeps every row, including uncategorized.
  assert.equal(pickRandomQuote(rows, 'none', () => 0).id, 1);
  assert.equal(pickRandomQuote(rows, 'none', () => 0.99).id, 5);
});

test('all filter includes every quote; empty pool returns null', () => {
  assert.equal(pickRandomQuote(rows, 'all', () => 0).id, 1);
  assert.equal(pickRandomQuote(rows, 'all', () => 0.99).id, 5);
  assert.equal(pickRandomQuote(rows, 'all', () => 0.5).id, 3);
  assert.equal(pickRandomQuote([], 'all', () => 0), null);
  assert.equal(pickRandomQuote([{ category: 'meme' }], 'golden', () => 0), null);
});
