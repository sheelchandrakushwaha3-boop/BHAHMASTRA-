import assert from 'node:assert/strict';
import test from 'node:test';
import { issueClientOtp, verifyClientOtp, type StoredClientAccount } from './serverAuth.ts';

test('mobile-only OTP login on empty store issues OTP and auto-creates BRH-1001', async () => {
  const clients: StoredClientAccount[] = [];
  const issued = await issueClientOtp({
    mode: 'login',
    phone: '+91 98765 00001',
    clients,
  });

  assert.equal(issued.ok, true);
  assert.equal(issued.deliveryMode, 'preview');
  assert.ok(issued.previewOtp && issued.previewOtp.length === 6);

  const verified = verifyClientOtp({
    mode: 'login',
    phone: '9876500001',
    otp: issued.previewOtp,
    clients,
  });

  assert.equal(verified.ok, true);
  assert.equal(verified.isNewClient, true);
  assert.equal(verified.client?.clientId, 'BRH-1001');
  assert.equal(verified.client?.phone, '9876500001');
});

test('explicit wrong Client ID still rejects clearly', async () => {
  const clients: StoredClientAccount[] = [];
  const issued = await issueClientOtp({
    mode: 'login',
    clientId: 'BRH-9999',
    phone: '9876500002',
    clients,
  });

  assert.equal(issued.ok, false);
  assert.match(issued.error ?? '', /Client ID not found/i);
});

test('matching Client ID and mobile logs in existing active client', async () => {
  const clients: StoredClientAccount[] = [
    {
      id: 'id-1',
      clientId: 'BRH-1005',
      name: 'Amit Patel',
      phone: '9876500003',
      active: true,
      allowedBlockIds: ['all'],
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const issued = await issueClientOtp({
    mode: 'login',
    clientId: 'brh-1005',
    phone: '9876500003',
    clients,
  });

  assert.equal(issued.ok, true);
  assert.equal(issued.clientIdHint, 'BRH-1005');
  assert.ok(issued.previewOtp);

  const verified = verifyClientOtp({
    mode: 'login',
    clientId: 'BRH-1005',
    phone: '9876500003',
    otp: issued.previewOtp,
    clients,
  });

  assert.equal(verified.ok, true);
  assert.equal(verified.isNewClient, false);
  assert.equal(verified.client?.clientId, 'BRH-1005');
});

test('inactive or blocked client is denied OTP', async () => {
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

  const issued = await issueClientOtp({
    mode: 'login',
    phone: '9876500004',
    clients,
  });

  assert.equal(issued.ok, false);
  assert.match(issued.error ?? '', /inactive/i);
});
