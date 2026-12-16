import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClientInviteLink,
  maskMobileNumber,
  normalizeClientId,
  normalizeIndianPhone,
} from './authLogic.ts';

test('normalizeIndianPhone handles +91, 0091, +91 0, leading 0, spaces, and rejects invalid numbers', () => {
  assert.equal(normalizeIndianPhone('9876543210'), '9876543210');
  assert.equal(normalizeIndianPhone('+91 98765-43210'), '9876543210');
  assert.equal(normalizeIndianPhone('+91 09876543210'), '9876543210');
  assert.equal(normalizeIndianPhone('00919876543210'), '9876543210');
  assert.equal(normalizeIndianPhone('09876543210'), '9876543210');
  assert.equal(normalizeIndianPhone('1234567890'), null);
  assert.equal(normalizeIndianPhone('98765'), null);
});

test('normalizeClientId cleans and uppercases client IDs safely', () => {
  assert.equal(normalizeClientId(' brh-1001 '), 'BRH-1001');
  assert.equal(normalizeClientId('brh$1002!'), 'BRH1002');
});

test('maskMobileNumber hides middle digits of valid Indian numbers', () => {
  assert.equal(maskMobileNumber('9876543210'), '98XXXXXX10');
});

test('buildClientInviteLink attaches clientId and block query parameters safely', () => {
  const url = buildClientInviteLink('https://brahmastra.app', {
    clientId: 'brh-1001',
    blockId: 'nifty-fno',
  });
  assert.equal(
    url,
    'https://brahmastra.app/?tab=calls&install=1&block=nifty-fno&clientId=BRH-1001',
  );
});
