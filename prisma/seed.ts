import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DAFTAR_PEGAWAI_RESMI } from '../src/lib/seed-data';
import { DEFAULT_ROLE_MAP } from '../src/lib/perdana';

const prisma = new PrismaClient();

export async function runSeed(client: PrismaClient = prisma) {
  // 1. Seed Role Access Matrix
  for (const [role, menus] of Object.entries(DEFAULT_ROLE_MAP)) {
    await client.roleAccess.upsert({
      where: { role },
      update: {},
      create: {
        role,
        menus: menus.join(', '),
      },
    });
  }

  // 2. Seed Default Admin & 37 Official KPU Kab. Sukabumi Employees
  const userCount = await client.user.count();
  if (userCount === 0) {
    const adminPass = process.env.DEFAULT_ADMIN_PASSWORD;
    if (!adminPass) {
      throw new Error('DEFAULT_ADMIN_PASSWORD wajib disetel sebelum mengisi database kosong.');
    }
    // Akun pegawai dikunci dengan sandi acak; Admin memberi sandi lewat tombol Reset.
    const [adminHash, staffHash] = await Promise.all([
      bcrypt.hash(adminPass, 10),
      bcrypt.hash(randomBytes(24).toString('base64url'), 10),
    ]);
    await client.user.create({
      data: {
        kodeUser: 'USR-0001',
        namaBelakang: 'Admin',
        namaLengkap: 'Administrator Sistem PERDANA',
        passwordHash: adminHash,
        gigit: '198501012010011001',
        jabatan: 'Administrator',
        tingkatJabatan: 'Pengelola Sistem',
        golongan: 'III/a - Penata Muda',
        statusKepegawaian: 'PNS',
        subbagian: 'Keuangan, Umum dan Logistik',
        email: 'admin@kpu.sukabumi.go.id',
        telepon: '081234567890',
        peranSistem: 'Admin',
        isKomisaris: false,
        statusData: 'ACTIVE',
      },
    });

    for (let i = 0; i < DAFTAR_PEGAWAI_RESMI.length; i++) {
      const emp = DAFTAR_PEGAWAI_RESMI[i];
      const kodeUser = `USR-${String(i + 2).padStart(4, '0')}`;
      const emailSlug = emp.namaBelakang.toLowerCase().replace(/[^a-z0-9]/g, '') || `pegawai${i + 1}`;
      await client.user.create({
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
    }
  }
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      console.log('✅ Seed database PERDANA selesai.');
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('❌ Seed gagal:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
