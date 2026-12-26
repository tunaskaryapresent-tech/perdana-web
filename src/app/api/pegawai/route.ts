import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { appendAuditLog, generateNextCode } from '@/lib/app-data';
import { generateTemporaryPassword, validateNewPassword } from '@/lib/password';
import { DAFTAR_PEGAWAI_RESMI } from '@/lib/seed-data';

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'Admin') {
      return NextResponse.json({ ok: false, message: 'Hanya Admin yang dapat mengelola data pegawai.' }, { status: 403 });
    }

    const body = await req.json();
    const action = String(body.action || 'create');

    if (action === 'syncOfficial') {
      const existing = await prisma.user.findMany({
        where: { statusData: { notIn: ['PENDING_OTP', 'PENDING_ADMIN'] } },
      });
      // Akun baru dikunci dengan sandi acak; Admin memberi sandi lewat tombol Reset.
      const staffHash = await hashPassword(generateTemporaryPassword(32));
      let inserted = 0;
      let updated = 0;

      for (const emp of DAFTAR_PEGAWAI_RESMI) {
        const cleanNip = emp.gigit.replace(/\s+/g, '');
        const cleanName = emp.namaLengkap.trim().toLowerCase();

        const match =
          existing.find((u) => {
            const uNip = String(u.gigit || '').replace(/\s+/g, '');
            return Boolean(cleanNip && cleanNip !== '-' && uNip && uNip !== '-' && uNip === cleanNip);
          }) ||
          existing.find((u) => String(u.namaLengkap || '').trim().toLowerCase() === cleanName);

        const emailSlug = emp.namaBelakang.toLowerCase().replace(/[^a-z0-9]/g, '') || 'pegawai';

        if (match) {
          await prisma.user.update({
            where: { id: match.id },
            data: {
              namaBelakang: emp.namaBelakang,
              namaLengkap: emp.namaLengkap,
              gigit: emp.gigit,
              jabatan: emp.jabatan,
              tingkatJabatan: emp.tingkatJabatan,
              golongan: emp.golongan,
              statusKepegawaian: emp.statusKepegawaian,
              subbagian: emp.subbagian,
              peranSistem: emp.role,
              isKomisaris: emp.isKomisaris,
              statusData: 'ACTIVE',
            },
          });
          updated++;
        } else {
          const kodeUser = await generateNextCode('user', 'USR');
          await prisma.user.create({
            data: {
              kodeUser,
              namaBelakang: emp.namaBelakang,
              namaLengkap: emp.namaLengkap,
              passwordHash: staffHash,
              gigit: emp.gigit,
              jabatan: emp.jabatan,
              tingkatJabatan: emp.tingkatJabatan,
              golongan: emp.golongan,
              statusKepegawaian: emp.statusKepegawaian,
              subbagian: emp.subbagian,
              email: `${emailSlug}@kpu.go.id`,
              telepon: '-',
              peranSistem: emp.role,
              isKomisaris: emp.isKomisaris,
              statusData: 'ACTIVE',
            },
          });
          inserted++;
        }
      }

      await appendAuditLog(
        session.kodeUser,
        session.nama,
        'Sinkronisasi Pegawai Resmi',
        'USERS',
        `${inserted} pegawai ditambahkan, ${updated} diperbarui.`
      );
      return NextResponse.json({
        ok: true,
        message: `Sinkronisasi selesai: ${inserted} pegawai baru ditambahkan, ${updated} data diperbarui.`,
      });
    }

    if (action === 'delete') {
      const id = Number(body.id);
      if (!id) return NextResponse.json({ ok: false, message: 'ID pegawai tidak valid.' }, { status: 400 });
      const target = await prisma.user.findUnique({ where: { id } });
      if (!target) return NextResponse.json({ ok: false, message: 'Pegawai tidak ditemukan.' }, { status: 404 });
      if (target.id === session.id) {
        return NextResponse.json({ ok: false, message: 'Tidak dapat menonaktifkan akun yang sedang dipakai login.' }, { status: 400 });
      }
      await prisma.user.update({ where: { id }, data: { statusData: 'DELETED' } });
      await appendAuditLog(session.kodeUser, session.nama, 'Hapus Pegawai', target.kodeUser, `Menonaktifkan ${target.namaLengkap}`);
      return NextResponse.json({ ok: true, message: `Pegawai ${target.namaLengkap} berhasil dinonaktifkan.` });
    }

    if (action === 'approveRegistration') {
      const id = Number(body.id);
      const { count } = await prisma.user.updateMany({
        where: { id, statusData: 'PENDING_ADMIN' },
        data: { statusData: 'ACTIVE', peranSistem: 'Pegawai' },
      });
      if (count === 0) {
        return NextResponse.json({ ok: false, message: 'Pendaftar tidak ditemukan atau sudah diproses.' }, { status: 404 });
      }
      const approved = await prisma.user.findUniqueOrThrow({ where: { id } });
      await appendAuditLog(session.kodeUser, session.nama, 'Setujui Pendaftaran', approved.kodeUser, `Mengaktifkan akun ${approved.namaLengkap}`);
      return NextResponse.json({ ok: true, message: `Akun ${approved.namaLengkap} aktif dengan peran Pegawai.` });
    }

    if (action === 'resetPassword') {
      const id = Number(body.id);
      const newPassword = generateTemporaryPassword();
      const target = await prisma.user.findUnique({ where: { id } });
      if (!target) return NextResponse.json({ ok: false, message: 'Pegawai tidak ditemukan.' }, { status: 404 });
      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({ where: { id }, data: { passwordHash } });
      await appendAuditLog(session.kodeUser, session.nama, 'Reset Kata Sandi', target.kodeUser, `Kata sandi ${target.namaLengkap} direset`);
      return NextResponse.json({
        ok: true,
        temporaryPassword: newPassword,
        message: `Kata sandi ${target.namaLengkap} berhasil direset.`,
      });
    }

    const namaBelakang = String(body.namaBelakang || '').trim();
    const namaLengkap = String(body.namaLengkap || '').trim();
    const jabatan = String(body.jabatan || '').trim();
    const statusKepegawaian = String(body.statusKepegawaian || 'PNS').trim();
    const peranSistem = String(body.peranSistem || 'Pegawai').trim();
    const isKomisaris =
      Boolean(body.isKomisaris) ||
      jabatan === 'Ketua KPU' ||
      jabatan === 'Anggota KPU' ||
      jabatan === 'Ketua' ||
      jabatan === 'Anggota';

    if (!namaBelakang || !namaLengkap || !jabatan) {
      return NextResponse.json({ ok: false, message: 'Nama panggilan, nama lengkap, dan jabatan wajib diisi.' }, { status: 400 });
    }

    if (action === 'update') {
      const id = Number(body.id);
      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) return NextResponse.json({ ok: false, message: 'Pegawai tidak ditemukan.' }, { status: 404 });

      const updateData: Record<string, unknown> = {
        namaBelakang,
        namaLengkap,
        gigit: String(body.gigit || '-').trim() || '-',
        jabatan,
        tingkatJabatan: String(body.tingkatJabatan || '-').trim() || '-',
        golongan: String(body.golongan || '-').trim() || '-',
        statusKepegawaian,
        subbagian: String(body.subbagian || '-').trim() || '-',
        email: String(body.email || '-').trim() || '-',
        telepon: String(body.telepon || '-').trim() || '-',
        peranSistem,
        isKomisaris,
      };

      const pwd = String(body.password || '').trim();
      if (pwd) {
        const passwordError = validateNewPassword(pwd);
        if (passwordError) return NextResponse.json({ ok: false, message: passwordError }, { status: 400 });
        updateData.passwordHash = await hashPassword(pwd);
      }

      await prisma.user.update({ where: { id }, data: updateData });
      await appendAuditLog(session.kodeUser, session.nama, 'Update Pegawai', existing.kodeUser, `Memperbarui data ${namaLengkap}`);
      return NextResponse.json({ ok: true, message: 'Data pegawai berhasil diperbarui.' });
    }

    // Create new employee
    const password = String(body.password || '').trim();
    const passwordError = validateNewPassword(password);
    if (passwordError) return NextResponse.json({ ok: false, message: passwordError }, { status: 400 });
    const passwordHash = await hashPassword(password);
    const kodeUser = await generateNextCode('user', 'USR');

    await prisma.user.create({
      data: {
        kodeUser,
        namaBelakang,
        namaLengkap,
        passwordHash,
        gigit: String(body.gigit || '-').trim() || '-',
        jabatan,
        tingkatJabatan: String(body.tingkatJabatan || '-').trim() || '-',
        golongan: String(body.golongan || '-').trim() || '-',
        statusKepegawaian,
        subbagian: String(body.subbagian || '-').trim() || '-',
        email: String(body.email || '-').trim() || '-',
        telepon: String(body.telepon || '-').trim() || '-',
        peranSistem,
        isKomisaris,
        statusData: 'ACTIVE',
      },
    });

    await appendAuditLog(session.kodeUser, session.nama, 'Tambah Pegawai', kodeUser, `Menambahkan pegawai baru: ${namaLengkap}`);
    return NextResponse.json({ ok: true, message: `Pegawai ${namaLengkap} berhasil ditambahkan.` });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memproses data pegawai: ' + (error instanceof Error ? error.message : String(error)) },
      { status: 500 }
    );
  }
}
