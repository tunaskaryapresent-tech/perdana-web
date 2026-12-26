import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatBulanTahun, formatRentangTanggal } from '../src/lib/perdana';

test('rentang tanggal ditulis ringkas', () => {
  assert.equal(formatRentangTanggal('2026-12-29', '2026-12-29'), '29 Des 2026');
  assert.equal(formatRentangTanggal('2026-09-08', '2026-09-10'), '8–10 Sep 2026');
  assert.equal(formatRentangTanggal('2026-11-30', '2026-12-02'), '30 Nov – 2 Des 2026');
  assert.equal(formatRentangTanggal('2026-12-30', '2027-01-02'), '30 Des 2026 – 2 Jan 2027');
  assert.equal(formatRentangTanggal('2026-09-08', ''), '8 Sep 2026');
  assert.equal(formatRentangTanggal('besok', 'lusa'), 'besok s.d. lusa');
});

test('nama bulan pada filter', () => {
  assert.equal(formatBulanTahun('2026-12'), 'Desember 2026');
  assert.equal(formatBulanTahun('kosong'), 'kosong');
});
