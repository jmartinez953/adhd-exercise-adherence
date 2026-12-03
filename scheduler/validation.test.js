import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateFirstName,
  validateLength,
  validateName,
  validateTime,
} from './validation.js';

// Check valid times, blank optional times, and every invalid time boundary.
test('validates HH:MM times and maps blank input to null', () => {
  assert.equal(validateTime('09:05'), '09:05');
  assert.equal(validateTime('00:00'), '00:00');
  assert.equal(validateTime('23:59'), '23:59');
  assert.throws(() => validateTime('abc'), Error);
  assert.equal(validateTime('  '), null);
  assert.throws(() => validateTime('9:05'), Error);
  assert.throws(() => validateTime('24:00'), Error);
  assert.throws(() => validateTime('12:60'), Error);
});

// Check valid lengths, blank optional lengths, and the inclusive range.
test('validates whole-minute lengths from 1 through 1440', () => {
  assert.equal(validateLength(''), null);
  assert.equal(validateLength('  '), null);
  assert.equal(validateLength('1'), 1);
  assert.equal(validateLength('1440'), 1440);
  assert.throws(() => validateLength('0'), Error);
  assert.throws(() => validateLength('1441'), Error);
  assert.throws(() => validateLength('1.5'), Error);
  assert.throws(() => validateLength('abc'), Error);
});

// Check trimming, required names, and the 50-character maximum.
test('validates names and first names', () => {
  assert.equal(validateName('  Walk  '), 'Walk');
  assert.equal(validateFirstName('  Ada  '), 'Ada');
  assert.equal(validateName('c'.repeat(50)), 'c'.repeat(50));
  assert.throws(() => validateName('   '), Error);
  assert.throws(() => validateFirstName(''), Error);
  assert.throws(() => validateName('a'.repeat(51)), Error);
  assert.throws(() => validateFirstName('b'.repeat(51)), Error);
});
