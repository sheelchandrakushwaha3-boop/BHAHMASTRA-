import assert from 'node:assert/strict';
import test from 'node:test';
import { authenticateClientDirect, type StoredClientAccount } from './serverAuth.ts';

test('new client logs in directly with Name and Mobile Number and receives BRH-1001', () => {
  const clients: StoredClientAccount[] = [];
  const res = authenticateClientDirect({
    name: 'Rahul Sharma',
    phone: '+91 98765 00001',
    clients,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isNewClient, true);
  assert.equal(res.client?.clientId, 'BRH-1001');
  assert.equal(res.client?.name, 'Rahul Sharma');
  assert.equal(res.client?.phone, '9876500001');
});

test('existing active client logs back in directly by Mobile Number without duplicating', () => {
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

  const res = authenticateClientDirect({
    name: 'Amit Patel',
    phone: '9876500003',
    clients,
  });

  assert.equal(res.ok, true);
  assert.equal(res.isNewClient, false);
  assert.equal(res.client?.clientId, 'BRH-1005');
  assert.equal(res.updatedClients?.length, 1);
});

test('blocked client is rejected cleanly', () => {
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

  const res = authenticateClientDirect({
    name: 'Blocked User',
    phone: '9876500004',
    clients,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
  assert.match(res.error ?? '', /blocked/i);
});

test('invalid mobile number or short name is rejected clearly', () => {
  const badPhone = authenticateClientDirect({
    name: 'Rahul',
    phone: '12345',
    clients: [],
  });
  assert.equal(badPhone.ok, false);

  const badName = authenticateClientDirect({
    name: 'A',
    phone: '9876500009',
    clients: [],
  });
  assert.equal(badName.ok, false);
});
