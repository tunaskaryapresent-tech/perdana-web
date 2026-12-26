import { execSync } from 'node:child_process';

function run(cmd, extraEnv = {}) {
  execSync(cmd, {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

run('npx prisma generate');

const dbUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DIRECT_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL;

if (process.env.VERCEL_ENV === 'preview') {
  // Preview dapat memakai database yang sama dengan production, jadi skema tidak boleh diubah dari sini.
  console.log('Build preview — melewati prisma db push.');
} else if (dbUrl) {
  console.log('DATABASE_URL terdeteksi — menyinkronkan skema Prisma ke PostgreSQL...');
  run('npx prisma db push --skip-generate', { DATABASE_URL: dbUrl });
} else {
  console.log('DATABASE_URL belum disetel — melewati prisma db push saat build.');
}

run('npx next build');
