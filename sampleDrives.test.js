import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleDrives } from './sampleDrives.js';

test('sample employer showcase uses clearly marked, non-expired fictional listings', () => {
  assert.equal(sampleDrives.length, 8);
  const ids = new Set();

  for (const drive of sampleDrives) {
    assert.equal(drive.isSample, true);
    assert.ok(drive.logoMonogram.length > 0);
    assert.ok(new Date(drive.deadline).getTime() > Date.now());
    assert.ok(!ids.has(drive._id));
    ids.add(drive._id);
  }
});
