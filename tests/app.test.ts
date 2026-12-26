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

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

async function unggahFoto(client: Client, jumlah: number, base64Data = PNG): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 0; i < jumlah; i++) {
    const res = await client('/api/documents', { fileName: `foto${i + 1}.png`, base64Data, category: 'DOKUMENTASI' });
    assert.equal(res.status, 200, res.text);
    ids.push(res.body.data.id);
  }
  return ids;
}

async function selesaikanLaporan(client: Client, kodePengajuan: string) {
  const buat = await client('/api/laporan', { pengajuanIds: [kodePengajuan], deskripsi: 'Hasil kegiatan', fotoDocIds: await unggahFoto(client, 2) });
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

describe('pembatalan ST', () => {
  const batalkan = (client: Client, id: number, alasan = 'Kegiatan ditunda') =>
    client('/api/pengajuan', { action: 'batalkanSt', id, alasan });

  test('nomor dan riwayat tetap ada, jadwal peserta kosong lagi, dan peserta diberi tahu', async () => {
    // Alamat bawaan @kpu.go.id tidak pernah dikirimi email.
    await app.db.user.updateMany({ where: { namaBelakang: 'Susanti' }, data: { email: 'susanti@example.com' } });
    const trip = await buatPengajuan(pegawai, 'Batal', '2027-06-03');
    assert.equal((await batalkan(admin, trip.id)).status, 409, 'belum disetujui');
    const { nomorSt } = (await putuskan(sekretaris, trip.id)).body;

    assert.equal((await batalkan(pegawai, trip.id)).status, 403);
    assert.equal((await batalkan(sekretaris, trip.id, '  ')).status, 400);
    const res = await batalkan(sekretaris, trip.id);
    assert.equal(res.status, 200, res.text);
    // Email pengajuan baru dikirim setelah respons, jadi urutannya tidak pasti.
    const mail = app.mails.find((m) => m.subject.includes('Surat Tugas Dibatalkan'));
    assert.deepEqual(mail?.to, ['susanti@example.com']);

    const batal = await app.db.pengajuan.findUniqueOrThrow({ where: { id: trip.id } });
    assert.deepEqual([batal.status, batal.nomorSt, batal.alasanPembatalan], ['Dibatalkan', nomorSt, 'Kegiatan ditunda']);
    assert.ok(batal.approvedBy && batal.dibatalkanOleh && batal.dibatalkanAt);
    assert.equal((await batalkan(admin, trip.id)).status, 409, 'sudah dibatalkan');
    assert.equal((await putuskan(admin, trip.id)).status, 409, 'tidak bisa diaktifkan lagi');
    const notif = (await pegawai('/api/notifications')).body.items;
    assert.ok(notif.some((n: { title: string }) => n.title === `Surat Tugas Dibatalkan (${trip.kodePengajuan})`));

    const publik = (await app.client()(`/verifikasi/${trip.kodePengajuan}`)).text;
    assert.match(publik, /SURAT TUGAS DIBATALKAN/);
    assert.doesNotMatch(publik, /TERVERIFIKASI|Kegiatan ditunda/);

    const ganti = await buatPengajuan(pegawai, 'Pengganti batal', '2027-06-03');
    assert.notEqual((await putuskan(sekretaris, ganti.id)).body.nomorSt, nomorSt);
  });

  test('Ketua membatalkan ST Komisioner, Sekretaris tidak', async () => {
    const trip = await buatPengajuan(pegawai, 'Komisioner', '2027-06-04');
    await putuskan(admin, trip.id);
    await app.db.pengajuan.update({ where: { id: trip.id }, data: { kategori: 'Komisioner' } });
    assert.equal((await batalkan(sekretaris, trip.id)).status, 403);
    await app.db.user.updateMany({ where: { namaBelakang: 'Kelvin' }, data: { peranSistem: 'Ketua' } });
    const res = await batalkan(pegawaiLain, trip.id);
    await app.db.user.updateMany({ where: { namaBelakang: 'Kelvin' }, data: { peranSistem: 'Pegawai' } });
    assert.equal(res.status, 200, res.text);
  });

  test('pembayaran berjalan menahan pembatalan, dan ST batal tidak bisa dibayar', async () => {
    const trip = await buatPengajuan(pegawai, 'Batal bayar', '2027-06-05');
    await putuskan(sekretaris, trip.id);
    await selesaikanLaporan(pegawai, trip.kodePengajuan);
    const { bayar } = await ajukanBayar(bendahara, trip.kodePengajuan);
    assert.match((await batalkan(admin, trip.id)).body.message, /masih menunggu PPK/);

    const tolak = await ppk('/api/pembayaran', { action: 'updateStatus', id: bayar!.id, status: 'Ditolak', catatanPenolakan: 'batal' });
    assert.equal(tolak.status, 200, tolak.text);
    assert.equal((await batalkan(admin, trip.id)).status, 200);
    const ulang = await bendahara('/api/pembayaran', {
      action: 'resubmit', id: bayar!.id, detailBiaya: [{ nama: 'SUSANTI', harian: 500000 }],
    });
    assert.equal(ulang.status, 409, ulang.text);

    const lain = await buatPengajuan(pegawai, 'Batal sebelum bayar', '2027-06-06');
    await putuskan(sekretaris, lain.id);
    await selesaikanLaporan(pegawai, lain.kodePengajuan);
    assert.equal((await batalkan(admin, lain.id)).status, 200);
    assert.equal((await ajukanBayar(bendahara, lain.kodePengajuan)).res.status, 400);
  });

  test('ST yang sudah dibayar tidak bisa dibatalkan', async () => {
    const trip = await buatPengajuan(pegawai, 'Sudah dibayar', '2027-06-07');
    await putuskan(sekretaris, trip.id);
    await selesaikanLaporan(pegawai, trip.kodePengajuan);
    const { bayar } = await ajukanBayar(bendahara, trip.kodePengajuan);
    assert.equal((await putuskanBayar(ppk, bayar!.id)).status, 200);
    assert.match((await batalkan(admin, trip.id)).body.message, /sudah dibayar/);
  });
});

describe('email pengajuan', () => {
  const setel = (namaBelakang: string, email: string, peranSistem?: string) =>
    app.db.user.updateMany({ where: { namaBelakang }, data: { email, ...(peranSistem ? { peranSistem } : {}) } });
  /** Email dikirim setelah respons, jadi ditunggu sampai muncul di server email tiruan. */
  const emailUntuk = async (kode: string, jumlah = 1) => {
    const cari = () => app.mails.filter((m) => m.subject.includes(kode));
    for (let i = 0; i < 50 && cari().length < jumlah; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(cari().length, jumlah, `email untuk ${kode}`);
    return cari().at(-1)!;
  };
  let semula: { id: number; email: string; peranSistem: string }[];

  before(async () => {
    semula = await app.db.user.findMany({ select: { id: true, email: true, peranSistem: true } });
    await setel('Admin', 'admin@example.com');
    await setel('Kelvin', 'ketua@example.com', 'Ketua');
  });
  after(async () => {
    for (const { id, ...data } of semula) await app.db.user.update({ where: { id }, data });
  });

  test('Sekretariat ke Sekretaris, atau ke Admin bila Sekretaris belum punya email asli', async () => {
    const tanpa = await buatPengajuan(pegawai, 'Email 1', '2027-05-01');
    assert.deepEqual((await emailUntuk(tanpa.kodePengajuan)).to, ['admin@example.com']);

    await setel('Aris', 'sekretaris@example.com');
    const dengan = await buatPengajuan(pegawai, 'Email <b>2</b>', '2027-05-02');
    const mail = await emailUntuk(dengan.kodePengajuan);
    assert.deepEqual(mail.to, ['sekretaris@example.com']);
    assert.doesNotMatch(mail.html, /<b>2/, 'judul tidak boleh menyisipkan HTML');
  });

  test('diajukan ulang dan pindah kategori mengirim lagi, edit biasa tidak', async () => {
    const komisioner = (await app.db.user.findFirstOrThrow({ where: { isKomisaris: true } })).namaLengkap;
    const trip = await buatPengajuan(pegawai, 'Email 3', '2027-05-03');
    await emailUntuk(trip.kodePengajuan);
    const ubah = async (kategori: string, peserta: string) => {
      const res = await pegawai('/api/pengajuan', {
        action: 'update', id: trip.id, judul: 'Email 3', tujuan: 'Bogor', kategori,
        tglBerangkat: '2027-05-03', tglKembali: '2027-05-03', peserta: [peserta],
      });
      assert.equal(res.status, 200, res.text);
    };
    await ubah('Sekretariat', 'SUSANTI');
    assert.equal((await putuskan(sekretaris, trip.id, 'Ditolak')).status, 200);
    await ubah('Sekretariat', 'SUSANTI');
    assert.match((await emailUntuk(trip.kodePengajuan, 2)).subject, /Pengajuan Ulang/);
    await ubah('Komisioner', komisioner);
    assert.deepEqual((await emailUntuk(trip.kodePengajuan, 3)).to.sort(), ['admin@example.com', 'ketua@example.com']);
  });

  test('pengajuan tetap tersimpan saat email gagal', async () => {
    app.mail.working = false;
    const trip = await buatPengajuan(pegawai, 'Email 4', '2027-05-04');
    await emailUntuk(trip.kodePengajuan);
    app.mail.working = true;
    assert.equal(trip.status, 'Menunggu Sekretaris');
  });
});

test('laporan hanya selesai oleh pihak terkait dengan scan yang benar', async () => {
  const trip = await buatPengajuan(pegawai, 'Laporan', '2027-03-06');
  await putuskan(sekretaris, trip.id);
  const buat = await pegawai('/api/laporan', { pengajuanIds: [trip.kodePengajuan], deskripsi: 'x', fotoDocIds: await unggahFoto(pegawai, 2) });
  const { id } = await app.db.laporan.findUniqueOrThrow({ where: { kodeLaporan: buat.body.kodeLaporan } });
  const kirim = (c: Client, finalTtdDocId: number) => c('/api/laporan', { action: 'uploadTtd', id, finalTtdDocId });

  assert.equal((await kirim(pegawai, 999999)).status, 400);
  assert.equal((await kirim(pegawaiLain, (await unggah(pegawaiLain)).body.data.id)).status, 403);
  const html = Buffer.from('<html><script>1</script></html>').toString('base64');
  assert.equal((await unggah(pegawai, html)).status, 400, 'HTML menyamar sebagai PDF');
});

test('laporan: 2 foto wajib, foto ke-3 opsional', async () => {
  const trip = await buatPengajuan(pegawai, 'Foto', '2027-05-20');
  await putuskan(sekretaris, trip.id);
  const buat = (fotoDocIds: number[]) =>
    pegawai('/api/laporan', { pengajuanIds: [trip.kodePengajuan], deskripsi: 'x', fotoDocIds });
  const foto = await unggahFoto(pegawai, 4);

  assert.equal((await buat([])).status, 400);
  assert.equal((await buat([foto[0]])).status, 400);
  assert.equal((await buat([foto[0], foto[0]])).status, 400, 'foto yang sama dihitung satu');
  assert.equal((await buat(foto)).status, 400, 'lebih dari 3');
  assert.equal((await buat([foto[0], ...(await unggahFoto(pegawai, 1, PDF))])).status, 400, 'PDF bukan foto');
  assert.equal((await buat([foto[0], ...(await unggahFoto(pegawaiLain, 1))])).status, 400, 'foto milik orang lain');

  const res = await buat([foto[2], foto[0], foto[1]]);
  assert.equal(res.status, 200, res.text);
  const laporan = (await data()).laporan.find((l: { kodeLaporan: string }) => l.kodeLaporan === res.body.kodeLaporan);
  assert.deepEqual([laporan.fotoDocId, laporan.foto2DocId, laporan.foto3DocId], [foto[2], foto[0], foto[1]]);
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

describe('chat', () => {
  const sync = async (client: Client, body: Record<string, unknown> = {}) => {
    const res = await client('/api/chat', { action: 'sync', ...body });
    assert.equal(res.status, 200, res.text);
    return res.body;
  };
  const kirim = async (client: Client, roomId: number, content: string, extra: Record<string, unknown> = {}) => {
    const res = await client('/api/chat', { action: 'sendMessage', roomId, content, ...extra });
    assert.equal(res.status, 200, res.text);
    return res.body.message;
  };
  const idUser = async (namaBelakang: string) => (await app.db.user.findFirstOrThrow({ where: { namaBelakang } })).id;
  const buatGrup = async (client: Client, ...nama: string[]) => {
    const memberIds = await Promise.all(nama.map(idUser));
    return (await client('/api/chat', { action: 'createGroup', name: 'Tim Tes', memberIds })).body.roomId as number;
  };
  const ruang = (data: { rooms: { id: number; unread: number }[] }, id: number) => data.rooms.find((r) => r.id === id);

  test('belum dibaca, tanda dibaca, dan ringkasan notifikasi', async () => {
    await Promise.all([sync(pegawai), sync(pegawaiLain)]);
    const roomId = await buatGrup(pegawai, 'Kelvin');
    const satu = await kirim(pegawai, roomId, 'Pesan satu');
    const dua = await kirim(pegawai, roomId, 'Pesan dua');

    assert.equal(ruang(await sync(pegawaiLain), roomId)?.unread, 2);
    assert.equal(ruang(await sync(pegawai), roomId)?.unread, 0);
    const notif = (await pegawaiLain('/api/notifications')).body.chat;
    assert.equal(notif.latest.messageId, dua.id);

    assert.equal(ruang(await sync(pegawaiLain, { roomId, readId: satu.id }), roomId)?.unread, 1);
    assert.equal(ruang(await sync(pegawaiLain, { roomId, readId: 2147483647 }), roomId)?.unread, 0);
    await sync(pegawaiLain, { roomId, readId: satu.id });
    const reads = (await sync(pegawai, { roomId })).reads;
    assert.deepEqual(reads, [{ userId: await idUser('Kelvin'), lastReadId: dua.id }]);
  });

  test('riwayat sebelum fitur ini tidak tampil sebagai belum dibaca', async () => {
    const forum = await app.db.chatRoom.findUniqueOrThrow({ where: { kodeRoom: 'GRP-FORUM' } });
    await kirim(pegawai, forum.id, 'Pesan lama');
    await app.db.chatRead.deleteMany({ where: { userId: await idUser('Eri') } });
    assert.equal(ruang(await sync(bendahara), forum.id)?.unread, 0);
    await kirim(pegawai, forum.id, 'Pesan baru');
    assert.equal(ruang(await sync(bendahara), forum.id)?.unread, 1);
  });

  test('orang luar tidak bisa membaca, mengirim, mencari, atau membuka lampiran', async () => {
    const roomId = await buatGrup(pegawai, 'Kelvin');
    const doc = await pegawai('/api/documents', {
      fileName: 'rahasia.pdf', base64Data: PDF, category: 'CHAT', refCode: `CHAT-${roomId}`,
    });
    const docId = doc.body.data.id;
    await kirim(pegawai, roomId, 'Rahasia', { docId });

    const luar = await sync(bendahara, { roomId });
    assert.equal(luar.roomId, null);
    assert.deepEqual([luar.messages, luar.reads, ruang(luar, roomId)], [[], [], undefined]);
    assert.equal((await bendahara(`/api/chat?roomId=${roomId}&q=Rahasia`)).status, 404);
    assert.equal((await bendahara('/api/chat', { action: 'sendMessage', roomId, content: 'x' })).status, 403);
    assert.equal((await bendahara('/api/chat', { action: 'addMembers', roomId, memberIds: [await idUser('Eri')] })).status, 403);
    assert.equal((await bendahara(`/api/documents/${docId}`)).status, 404);
    assert.equal((await admin(`/api/documents/${docId}`)).status, 404);
    assert.equal((await pegawaiLain(`/api/documents/${docId}`)).status, 200);
    const titip = await bendahara('/api/documents', {
      fileName: 'x.pdf', base64Data: PDF, category: 'CHAT', refCode: `CHAT-${roomId}`,
    });
    assert.equal(titip.status, 403);
    assert.equal(await app.db.auditLog.count({ where: { keterangan: { contains: 'rahasia.pdf' } } }), 0);
  });

  test('balas, kirim ulang tanpa ganda, dan hapus pesan sendiri', async () => {
    const roomId = await buatGrup(pegawai, 'Kelvin');
    const doc = await pegawai('/api/documents', {
      fileName: 'foto.pdf', base64Data: PDF, category: 'CHAT', refCode: `CHAT-${roomId}`,
    });
    const asli = await kirim(pegawai, roomId, 'Berangkat jam 7', { docId: doc.body.data.id, clientId: 'a1' });
    const ulang = await kirim(pegawai, roomId, 'Berangkat jam 7', { docId: doc.body.data.id, clientId: 'a1', retry: true });
    assert.equal(ulang.id, asli.id);
    const balasan = await kirim(pegawaiLain, roomId, 'Siap', { replyToId: asli.id });
    assert.equal(balasan.replyTo.content, 'Berangkat jam 7');

    assert.equal((await pegawaiLain('/api/chat', { action: 'deleteMessage', messageId: asli.id })).status, 403);
    assert.equal((await pegawai('/api/chat', { action: 'deleteMessage', messageId: asli.id })).status, 200);
    const data = await sync(pegawaiLain, { roomId, afterId: balasan.id, oldestId: asli.id });
    assert.deepEqual(data.deletedIds, [asli.id]);
    const isi = (await sync(pegawaiLain, { roomId })).messages;
    assert.deepEqual([isi[0].content, isi[0].attachment, isi[0].deleted], ['', null, true]);
    assert.equal(isi[1].replyTo.content, 'Pesan ini telah dihapus');
    assert.equal(await app.db.document.count({ where: { id: doc.body.data.id } }), 0);
  });

  test('pesan lama bisa dimuat bertahap dan dicari', async () => {
    const roomId = await buatGrup(pegawai, 'Kelvin');
    const senderId = await idUser('Susanti');
    await app.db.chatMessage.createMany({
      data: Array.from({ length: 95 }, (_, i) => ({ roomId, senderId, senderName: 'SUSANTI', content: `Isi nomor ${i + 1}.` })),
    });
    const awal = await sync(pegawaiLain, { roomId });
    assert.deepEqual([awal.messages.length, awal.hasOlder], [40, true]);
    const kedua = (await pegawaiLain(`/api/chat?roomId=${roomId}&beforeId=${awal.messages[0].id}`)).body;
    const ketiga = (await pegawaiLain(`/api/chat?roomId=${roomId}&beforeId=${kedua.messages[0].id}`)).body;
    assert.deepEqual([ketiga.messages.length, ketiga.hasOlder, ketiga.messages[0].content], [15, false, 'Isi nomor 1.']);
    const cari = (await pegawaiLain(`/api/chat?roomId=${roomId}&q=${encodeURIComponent('NOMOR 7.')}`)).body.messages;
    assert.deepEqual(cari.map((m: { content: string }) => m.content), ['Isi nomor 7.']);
  });

  test('hanya pembuat grup yang menambah anggota, tanpa menandai riwayat belum dibaca', async () => {
    const roomId = await buatGrup(pegawai, 'Kelvin');
    await kirim(pegawai, roomId, 'Riwayat');
    const memberIds = [await idUser('Eri')];
    assert.equal((await pegawaiLain('/api/chat', { action: 'addMembers', roomId, memberIds })).status, 403);
    assert.equal((await pegawai('/api/chat', { action: 'addMembers', roomId, memberIds })).status, 200);
    assert.equal(ruang(await sync(bendahara), roomId)?.unread, 0);
  });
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
