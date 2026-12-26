import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { dasarStPengajuan } from '../src/lib/dasar-st';
import { ADMIN_PASSWORD, startApp, type Client, type TestApp } from './helpers';

let app: TestApp;
let admin: Client;
let sekretaris: Client;
let ppk: Client;
let bendahara: Client;
let pegawai: Client;
let pegawaiLain: Client;

const PDF = Buffer.from('%PDF-1.4 tes').toString('base64');

async function data() {
  return (await admin('/api/app-data')).body.data;
}

/** Admin mereset sandi pegawai, lalu pegawai masuk dengan sandi sementara. */
async function loginAs(namaBelakang: string): Promise<Client> {
  const user = await app.db.user.findFirstOrThrow({ where: { namaBelakang } });
  const reset = await admin('/api/pegawai', { action: 'resetPassword', id: user.id });
  const client = app.client();
  const login = await client('/api/auth', { username: namaBelakang, password: reset.body.temporaryPassword });
  assert.equal(login.status, 200, login.text);
  return client;
}

async function buatPengajuan(client: Client, judul: string, tanggal: string, peserta = 'SUSANTI') {
  const res = await client('/api/pengajuan', {
    judul, tujuan: 'Bandung', kategori: 'Sekretariat', tglBerangkat: tanggal, tglKembali: tanggal, peserta: [peserta],
  });
  assert.equal(res.status, 200, res.text);
  return app.db.pengajuan.findUniqueOrThrow({ where: { kodePengajuan: res.body.kodePengajuan } });
}

const putuskan = (client: Client, id: number, status = 'Disetujui') =>
  client('/api/pengajuan', { action: 'updateStatus', id, status, catatanPenolakan: 'tes' });

const unggah = (client: Client, base64Data = PDF) =>
  client('/api/documents', { fileName: 'scan.pdf', mimeType: 'application/pdf', base64Data, category: 'SCAN_TTD' });

async function selesaikanLaporan(client: Client, kodePengajuan: string) {
  const foto = await unggah(client);
  const buat = await client('/api/laporan', { pengajuanIds: [kodePengajuan], deskripsi: 'Hasil kegiatan', fotoDocId: foto.body.data.id });
  assert.equal(buat.status, 200, buat.text);
  const laporan = await app.db.laporan.findUniqueOrThrow({ where: { kodeLaporan: buat.body.kodeLaporan } });
  const doc = await unggah(client);
  const res = await client('/api/laporan', { action: 'uploadTtd', id: laporan.id, finalTtdDocId: doc.body.data.id });
  assert.equal(res.status, 200, res.text);
}

async function ajukanBayar(client: Client, kodePengajuan: string) {
  const res = await client('/api/pembayaran', {
    kodePengajuan, namaPpk: 'SUSANTI', nipPpk: '199205262025062003', detailBiaya: [{ nama: 'SUSANTI', harian: 500000 }],
  });
  return { res, bayar: await app.db.pembayaran.findFirst({ where: { kodePengajuan } }) };
}

const putuskanBayar = (client: Client, id: number) =>
  client('/api/pembayaran', { action: 'updateStatus', id, status: 'Disetujui' });

before(async () => {
  app = await startApp();
  admin = app.client();
  // Sandi awal dari environment wajib diganti pada login pertama.
  const first = await admin('/api/auth', { username: 'Admin', password: ADMIN_PASSWORD });
  assert.equal(first.body.needsNewPassword, true, first.text);
  assert.equal((await admin('/api/app-data')).status, 401);
  const changed = await admin('/api/auth', {
    action: 'replaceDefaultPassword', username: 'Admin', password: ADMIN_PASSWORD, newPassword: 'SandiAdminBaru1',
  });
  assert.equal(changed.status, 200, changed.text);
  sekretaris = await loginAs('Aris');
  ppk = await loginAs('Nanang');
  bendahara = await loginAs('Eri');
  pegawai = await loginAs('Susanti');
  pegawaiLain = await loginAs('Kelvin');
});
after(() => app?.stop());

test('alur lengkap: pengajuan, ST, laporan, pembayaran, persetujuan PPK', async () => {
  const trip = await buatPengajuan(pegawai, 'Alur lengkap', '2027-03-01');
  assert.equal(trip.status, 'Menunggu Sekretaris');
  assert.equal((await putuskan(sekretaris, trip.id)).status, 200);

  assert.equal((await ajukanBayar(bendahara, trip.kodePengajuan)).res.status, 400, 'laporan belum selesai');
  await selesaikanLaporan(pegawai, trip.kodePengajuan);
  const { res, bayar } = await ajukanBayar(bendahara, trip.kodePengajuan);
  assert.equal(res.status, 200, res.text);
  assert.equal((await putuskanBayar(ppk, bayar!.id)).status, 200);

  const akhir = await data();
  const p = akhir.pembayaran.find((x: { id: number }) => x.id === bayar!.id);
  assert.equal(p.status, 'Disetujui');
  assert.equal(p.totalKeseluruhan, 500000);
  assert.match(p.nomorSt, /^\d+\/RT\.02\.1-ST\/3202\/\d{4}$/);
});

describe('pengajuan', () => {
  test('hanya pejabat berwenang yang bisa menyetujui, dan hanya sekali', async () => {
    const trip = await buatPengajuan(pegawai, 'Wewenang', '2027-03-02');
    await app.db.user.updateMany({ where: { namaBelakang: 'Kelvin' }, data: { jabatan: 'Sekretaris' } });
    assert.equal((await putuskan(pegawai, trip.id)).status, 403);
    assert.equal((await putuskan(pegawaiLain, trip.id)).status, 403, 'teks jabatan tidak memberi wewenang');
    assert.equal((await putuskan(sekretaris, trip.id)).status, 200);
    assert.equal((await putuskan(sekretaris, trip.id, 'Ditolak')).status, 409);
  });

  test('jadwal bentrok ditolak', async () => {
    await buatPengajuan(pegawai, 'Jadwal 1', '2027-03-03');
    const res = await pegawai('/api/pengajuan', {
      judul: 'Jadwal 2', tujuan: 'Bogor', kategori: 'Sekretariat', tglBerangkat: '2027-03-03', tglKembali: '2027-03-04', peserta: ['SUSANTI'],
    });
    assert.equal(res.status, 409);
  });

  test('nomor ST tidak dipakai ulang setelah pengajuan dihapus', async () => {
    const a = await buatPengajuan(pegawai, 'Hapus', '2027-03-05');
    const nomorA = (await putuskan(sekretaris, a.id)).body.nomorSt;
    assert.equal((await admin('/api/pengajuan', { action: 'delete', id: a.id })).status, 200);
    const b = await buatPengajuan(pegawai, 'Pengganti', '2027-03-05');
    assert.notEqual((await putuskan(sekretaris, b.id)).body.nomorSt, nomorA);
  });
});

test('laporan hanya selesai oleh pihak terkait dengan scan yang benar', async () => {
  const trip = await buatPengajuan(pegawai, 'Laporan', '2027-03-06');
  await putuskan(sekretaris, trip.id);
  const foto = await unggah(pegawai);
  const buat = await pegawai('/api/laporan', { pengajuanIds: [trip.kodePengajuan], deskripsi: 'x', fotoDocId: foto.body.data.id });
  const { id } = await app.db.laporan.findUniqueOrThrow({ where: { kodeLaporan: buat.body.kodeLaporan } });
  const kirim = (c: Client, finalTtdDocId: number) => c('/api/laporan', { action: 'uploadTtd', id, finalTtdDocId });

  assert.equal((await kirim(pegawai, 999999)).status, 400);
  assert.equal((await kirim(pegawaiLain, (await unggah(pegawaiLain)).body.data.id)).status, 403);
  const html = Buffer.from('<html><script>1</script></html>').toString('base64');
  assert.equal((await unggah(pegawai, html)).status, 400, 'HTML menyamar sebagai PDF');
});

test('pembayaran: pengaju, nama di formulir, dan Admin tidak bisa menyetujui', async () => {
  const trip = await buatPengajuan(pegawai, 'Bayar', '2027-03-07');
  await putuskan(sekretaris, trip.id);
  await selesaikanLaporan(pegawai, trip.kodePengajuan);
  assert.equal((await ajukanBayar(pegawai, trip.kodePengajuan)).res.status, 403);

  // PPK satu-satunya tidak bisa mengajukan, karena tidak ada PPK lain yang dapat menyetujuinya.
  assert.equal((await ajukanBayar(ppk, trip.kodePengajuan)).res.status, 400);
  await app.db.user.updateMany({ where: { namaBelakang: 'Kelvin' }, data: { peranSistem: 'PPK' } });

  const { bayar } = await ajukanBayar(ppk, trip.kodePengajuan);
  assert.equal((await putuskanBayar(pegawai, bayar!.id)).status, 403, 'nama ditulis sebagai PPK');
  assert.equal((await putuskanBayar(admin, bayar!.id)).status, 403);
  assert.equal((await putuskanBayar(ppk, bayar!.id)).status, 403, 'PPK atas pengajuannya sendiri');
});

test('Dasar ST: hanya Admin yang mengubah, dan ST yang sudah terbit tidak ikut berubah', async () => {
  const simpan = (c: Client, dasarSt: string[]) => c('/api/dasar-st', { dasarSt });
  const dasar = async (id: number) => (await app.db.pengajuan.findUniqueOrThrow({ where: { id } })).dasarSt;
  const semula = (await data()).dasarSt;

  const lama = await buatPengajuan(pegawai, 'Dasar lama', '2027-04-01');
  assert.equal((await putuskan(sekretaris, lama.id)).status, 200);
  const baru = await buatPengajuan(pegawai, 'Dasar baru', '2027-04-02');

  assert.equal((await simpan(sekretaris, ['x'])).status, 403);
  assert.equal((await simpan(admin, [' ', ''])).status, 400);
  assert.equal((await simpan(admin, ['1. Peraturan\n A;', '', 'Peraturan B;'])).status, 200);
  assert.deepEqual((await data()).dasarSt, ['Peraturan A;', 'Peraturan B;']);

  assert.equal((await putuskan(sekretaris, baru.id)).status, 200);
  assert.equal(await dasar(baru.id), 'Peraturan A;\nPeraturan B;');
  assert.equal(await dasar(lama.id), semula.join('\n'));
  assert.match(dasarStPengajuan({ dasarSt: '' })[1], /Nomor 1 Tahun 2022/, 'ST sebelum fitur ini tetap memakai teks lama');
});

test('halaman verifikasi publik tidak menampilkan nama dan tujuan', async () => {
  const trip = await buatPengajuan(pegawai, 'Verifikasi', '2027-03-08');
  const publik = await app.client()(`/verifikasi/${trip.kodePengajuan}`);
  assert.match(publik.text, /Sistem Verifikasi Dokumen Resmi/);
  assert.doesNotMatch(publik.text, /SUSANTI|Bandung/);
  assert.match((await pegawai(`/verifikasi/${trip.kodePengajuan}`)).text, /SUSANTI/);
});

describe('akun', () => {
  const email = 'pendaftar@example.com';
  const daftar = (client: Client, extra = {}) =>
    client('/api/auth', {
      action: 'register', namaLengkap: 'Pendaftar Baru', namaBelakang: 'Pendaftar', email, jabatan: 'Ketua', password: 'rahasia123', ...extra,
    });

  test('pendaftar perlu OTP email dan persetujuan Admin', async () => {
    const baru = app.client();
    app.mail.working = false;
    const gagal = await daftar(baru);
    app.mail.working = true;
    assert.equal(gagal.status, 503);
    assert.ok(!gagal.text.includes(app.lastOtp()), 'OTP tidak boleh ada di respons');

    assert.ok(!(await daftar(baru)).text.includes(app.lastOtp()));
    assert.equal((await baru('/api/auth', { action: 'verifyRegisterOtp', email, otp: app.lastOtp() })).status, 200);
    assert.equal((await baru('/api/auth', { username: email, password: 'rahasia123' })).status, 403);

    const [calon] = (await data()).pendaftar;
    assert.equal((await pegawai('/api/app-data')).body.data.pendaftar.length, 0);
    assert.equal((await pegawai('/api/pegawai', { action: 'approveRegistration', id: calon.id })).status, 403);
    assert.equal((await admin('/api/pegawai', { action: 'approveRegistration', id: calon.id })).status, 200);
    assert.equal((await baru('/api/auth', { username: email, password: 'rahasia123' })).body.user.role, 'Pegawai');
  });

  test('nama pegawai yang sudah ada tidak bisa dipakai mendaftar', async () => {
    const res = await daftar(app.client(), { namaLengkap: 'NANANG SETIADI, S.Sos.', email: 'lain@example.com' });
    assert.equal(res.status, 400);
  });

  test('lupa sandi tidak membocorkan akun, dan OTP terkunci setelah 5 kali salah', async () => {
    const tamu = app.client();
    const ada = await tamu('/api/auth', { action: 'requestOtp', email });
    const otp = app.lastOtp();
    const tidakAda = await tamu('/api/auth', { action: 'requestOtp', email: 'tidak-ada@example.com' });
    assert.deepEqual(ada.body, tidakAda.body);
    const reset = (kode: string) =>
      tamu('/api/auth', { action: 'resetPassword', email, otp: kode, newPassword: 'rahasia456' });
    // Satu percobaan sudah terpakai saat verifikasi pendaftaran.
    for (let i = 0; i < 5; i++) await reset('000000');
    assert.equal((await reset(otp)).status, 429);
  });

  test('OTP reset hanya dikirim setelah pegawai menyimpan email asli', async () => {
    const siti = await loginAs('Siti');
    const { email: bawaan } = await app.db.user.findFirstOrThrow({ where: { namaBelakang: 'Siti' } });
    assert.match(bawaan, /@kpu\.go\.id$/);
    const tamu = app.client();
    const sebelum = app.mails.length;
    const ditolak = await tamu('/api/auth', { action: 'requestOtp', email: bawaan });
    assert.equal(app.mails.length, sebelum);

    const asli = 'siti@example.com';
    assert.equal((await siti('/api/profile', { action: 'updateKontak', email: asli, telepon: '0800' })).status, 200);
    const terkirim = await tamu('/api/auth', { action: 'requestOtp', email: asli });
    assert.deepEqual(terkirim.body, ditolak.body);
    assert.equal(app.mails.length, sebelum + 1);
    assert.deepEqual(app.mails.at(-1)?.to, [asli]);
  });

  test('sesi gugur saat sandi direset atau akun dinonaktifkan', async () => {
    const lama = await loginAs('Siti');
    const baru = await loginAs('Siti');
    assert.equal((await lama('/api/app-data')).status, 401);
    const siti = await app.db.user.findFirstOrThrow({ where: { namaBelakang: 'Siti' } });
    await admin('/api/pegawai', { action: 'delete', id: siti.id });
    assert.equal((await baru('/api/app-data')).status, 401);
  });

  test('login dibatasi setelah 10 kali salah', async () => {
    const penebak = app.client();
    for (let i = 0; i < 10; i++) await penebak('/api/auth', { username: 'Aris', password: 'salah' });
    assert.equal((await penebak('/api/auth', { username: 'Aris', password: 'salah' })).status, 429);
  });
});
