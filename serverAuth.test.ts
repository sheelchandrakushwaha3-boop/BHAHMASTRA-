import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authenticateClientDirect,
  buildSessionSetCookie,
  createSessionToken,
  extractCookieToken,
  verifySessionToken,
  type StoredClientAccount,
} from './serverAuth.ts';

test('new client logs in directly with Mobile Number and Email ID and receives BRH-1001', () => {
  const clients: StoredClientAccount[] = [];
  const res = authenticateClientDirect({
    phone: '+91 98765 00001',
    email: 'Rahul.Sharma@Gmail.com',
    clients,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isNewClient, true);
  assert.equal(res.client?.clientId, 'BRH-1001');
  assert.equal(res.client?.name, 'Rahul Sharma');
  assert.equal(res.client?.phone, '9876500001');
  assert.equal(res.client?.email, 'rahul.sharma@gmail.com');
});

test('existing active client logs back in directly by Mobile Number and Email ID without duplicating', () => {
  const clients: StoredClientAccount[] = [
    {
      id: 'id-1',
      clientId: 'BRH-1005',
      name: 'Amit Patel',
      phone: '9876500003',
      email: 'old@gmail.com',
      active: true,
      allowedBlockIds: ['all'],
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const res = authenticateClientDirect({
    phone: '9876500003',
    email: 'amit.patel@gmail.com',
    clients,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isNewClient, false);
  assert.equal(res.client?.clientId, 'BRH-1005');
  assert.equal(res.client?.email, 'amit.patel@gmail.com');
  assert.equal(res.updatedClients?.length, 1);
});

test('blocked client is rejected cleanly', () => {
  const clients: StoredClientAccount[] = [
    {
      id: 'id-2',
      clientId: 'BRH-1006',
      name: 'Blocked User',
      phone: '9876500004',
      email: 'blocked@gmail.com',
      active: false,
      allowedBlockIds: ['all'],
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const res = authenticateClientDirect({
    phone: '9876500004',
    email: 'blocked@gmail.com',
    clients,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
  assert.match(res.error ?? '', /blocked/i);
});

test('invalid mobile number or invalid email ID is rejected clearly', () => {
  const badPhone = authenticateClientDirect({
    phone: '12345',
    email: 'rahul@gmail.com',
    clients: [],
  });
  assert.equal(badPhone.ok, false);

  const badEmail = authenticateClientDirect({
    phone: '9876500009',
    email: 'not-an-email',
    clients: [],
  });
  assert.equal(badEmail.ok, false);
});

test('persistent session cookie round-trips cleanly and emits secure iframe attributes on HTTPS', () => {
  const client: StoredClientAccount = {
    id: 'id-cookie',
    clientId: 'BRH-1010',
    name: 'Cookie Client',
    phone: '9876543210',
    email: 'cookie@gmail.com',
    active: true,
    allowedBlockIds: ['all'],
    createdAt: '2026-12-01T00:00:00.000Z',
  };
  const token = createSessionToken({
    role: 'client',
    clientId: client.clientId,
    name: client.name,
    phone: client.phone,
    email: client.email,
    allowedBlockIds: ['all'],
  });

  const setCookie = buildSessionSetCookie(token, { isSecure: true });
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=None/);
  assert.match(setCookie, /Partitioned/);

  const cookiePair = setCookie.split(';')[0] ?? '';
  const extracted = extractCookieToken(`foo=bar; ${cookiePair}`);
  const verified = verifySessionToken(extracted, [client]);
  assert.equal(verified?.clientId, 'BRH-1010');

  const cleared = buildSessionSetCookie('', { isSecure: true, clear: true });
  assert.match(cleared, /Max-Age=0/);
});
