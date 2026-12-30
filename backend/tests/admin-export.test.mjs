import test from 'node:test';
import assert from 'node:assert/strict';
import { adminExport } from '../admin-export.mjs';

test('exports exclude secrets recursively and respect finance permissions', async () => {
  const rows = [{ id: 'visible', name: 'Customer', phone: '+919000000000', rent: 10000,
    history: [{ note: 'Called customer', token: 'private-token', request_key: 'private-key' }],
    password_hash: 'private-password', digest: 'private-digest', amount_paise: 3000 }];
  const result = await adminExport(async () => [], 'customers', rows, ['customers', 'export']);
  assert.equal(result[0].name, 'Customer');
  assert.equal(result[0].phone, rows[0].phone);
  assert.equal(result[0].history[0].note, 'Called customer');
  assert.doesNotMatch(JSON.stringify(result), /private-|rent|amount_paise/);
  const finance = await adminExport(async () => [], 'customers', rows, ['customers', 'finance', 'export']);
  assert.equal(finance[0].rent, 10000);
  assert.equal(finance[0].amount_paise, 3000);
  assert.doesNotMatch(JSON.stringify(finance), /private-/);
});
