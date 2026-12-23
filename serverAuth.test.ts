import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearOtpStoreForTests,
  listPendingOtpRequests,
  requestClientOtp,
  verifyClientOtpAndLogin,
  type StoredClientAccount,
} from './serverAuth.ts';

test('OTP request creates admin pending WhatsApp OTP and valid verification creates BRH-1001', async () => {
  clearOtpStoreForTests();
  const clients: StoredClientAccount[] = [];

  const reqRes = await requestClientOtp({
    phone: '+91 98765 00001',
    name: 'Rahul Sharma',
    clients,
    skipSmsForTest: true,
    fixedOtpForTest: '482910',
  });

  assert.equal(reqRes.ok, true);
  assert.equal(reqRes.delivery, 'whatsapp_admin');
  assert.equal(reqRes.maskedPhone, '98XXXXXX01');
  assert.equal(reqRes.adminPendingOtp?.otp, '482910');

  const pending = listPendingOtpRequests(clients);
  assert.equal(pending.length, 1);
  assert.equal(pending[0]?.otp, '482910');

  // Wrong OTP is rejected
  const wrongRes = verifyClientOtpAndLogin({
    phone: '9876500001',
    otp: '111111',
    clients,
  });
  assert.equal(wrongRes.ok, false);
  assert.equal(wrongRes.status, 401);
  assert.match(wrongRes.error ?? '', /attempt/i);

  // Correct OTP logs client in and clears pending OTP
  const verifyRes = verifyClientOtpAndLogin({
    phone: '9876500001',
    otp: '482910',
    clients,
  });
  assert.equal(verifyRes.ok, true);
  assert.equal(verifyRes.isNewClient, true);
  assert.equal(verifyRes.client?.clientId, 'BRH-1001');
  assert.equal(verifyRes.client?.name, 'Rahul Sharma');
  assert.equal(verifyRes.client?.phone, '9876500001');
  assert.equal(listPendingOtpRequests(verifyRes.updatedClients ?? []).length, 0);

  // Replaying same OTP fails
  const replayRes = verifyClientOtpAndLogin({
    phone: '9876500001',
    otp: '482910',
    clients: verifyRes.updatedClients ?? [],
  });
  assert.equal(replayRes.ok, false);
});

test('resend cooldown blocks spamming OTP within 30 seconds', async () => {
  clearOtpStoreForTests();
  const first = await requestClientOtp({
    phone: '9876500002',
    clients: [],
    skipSmsForTest: true,
  });
  assert.equal(first.ok, true);

  const second = await requestClientOtp({
    phone: '9876500002',
    clients: [],
    skipSmsForTest: true,
  });
  assert.equal(second.ok, false);
  assert.equal(second.status, 429);
});

test('blocked client is rejected on OTP request', async () => {
  clearOtpStoreForTests();
  const clients: StoredClientAccount[] = [
    {
      id: 'id-2',
      clientId: 'BRH-1006',
      name: 'Blocked User',
      phone: '9876500004',
      active: false,
      allowedBlockIds: ['all'],
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const res = await requestClientOtp({
    phone: '9876500004',
    clients,
    skipSmsForTest: true,
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
  assert.match(res.error ?? '', /blocked/i);
});

test('invalid mobile number or invalid OTP format is rejected', async () => {
  clearOtpStoreForTests();
  const badPhone = await requestClientOtp({
    phone: '12345',
    clients: [],
    skipSmsForTest: true,
  });
  assert.equal(badPhone.ok, false);

  const badOtp = verifyClientOtpAndLogin({
    phone: '9876500009',
    otp: '123',
    clients: [],
  });
  assert.equal(badOtp.ok, false);
});
