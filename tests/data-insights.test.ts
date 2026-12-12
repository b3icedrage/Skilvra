import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDatasetProfile, profileDataset } from '../src/lib/data-insights';

test('profiles CSV values including quoted commas and escaped quotes', () => {
  const profile = profileDataset('sales.csv', 'company,amount\n"Acme, Inc.",10\n"Beta ""Labs""",20');
  assert.deepEqual(profile.columns, ['company', 'amount']);
  assert.equal(profile.rows, 2);
  assert.equal(profile.preview[1][0], 'Acme, Inc.');
  assert.equal(profile.numeric[0]?.average, 15);
});

test('profiles JSON arrays of records and numeric columns', () => {
  const profile = profileDataset('metrics.json', JSON.stringify([{ day: 'Mon', visits: 10 }, { day: 'Tue', visits: 30 }]));
  assert.deepEqual(profile.columns, ['day', 'visits']);
  assert.equal(profile.rows, 2);
  assert.equal(profile.numeric[0]?.min, 10);
  assert.equal(profile.numeric[0]?.max, 30);
});

test('labels plain text as approximate rows and produces a readable summary', () => {
  const profile = profileDataset('notes.txt', 'first line\nsecond line');
  assert.equal(profile.rows, 1);
  assert.ok(profile.notes.some(note => note.includes('not a structured table')));
  assert.match(formatDatasetProfile(profile), /notes\.txt/);
});

test('keeps malformed JSON visible and reports the parsing issue', () => {
  const profile = profileDataset('broken.json', '{not valid json');
  assert.ok(profile.notes.some(note => note.includes('JSON parsing failed')));
});
