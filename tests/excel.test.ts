import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';

test('pustaka Excel menulis berkas .xlsx yang bisa dibaca kembali', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Nama', 'Total'], ['SUSANTI', 500000]]), 'REKAP');
  const isi = XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  assert.deepEqual(XLSX.utils.sheet_to_json(isi.Sheets.REKAP), [{ Nama: 'SUSANTI', Total: 500000 }]);
});
