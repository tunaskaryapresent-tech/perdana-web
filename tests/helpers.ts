import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrismaClient } from '@prisma/client';

export const ADMIN_PASSWORD = 'AwalAdmin123';

export interface Reply {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  text: string;
  headers: Headers;
}
export type Client = (path: string, body?: Record<string, unknown>) => Promise<Reply>;

/** Membuat database sekali pakai di server PostgreSQL lokal; tidak pernah menyentuh data yang ada. */
export async function createTestDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error('Setel TEST_DATABASE_URL ke PostgreSQL lokal.');
  const url = new URL(base);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Tes hanya boleh dijalankan pada PostgreSQL lokal.');
  }
  const name = `perdana_test_${process.pid}_${Date.now()}`;
  const root = new PrismaClient({ datasourceUrl: base });
  await root.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  url.pathname = `/${name}`;
  execFileSync('npx', ['prisma', 'db', 'push', '--skip-generate'], {
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
  return {
    url: url.href,
    drop: async () => {
      await root.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
      await root.$disconnect();
    },
  };
}

export interface TestApp {
  client: () => Client;
  db: PrismaClient;
  mails: { to: string[]; subject: string; html: string }[];
  mail: { working: boolean };
  lastOtp: () => string;
  stop: () => Promise<void>;
}

/** Menjalankan hasil `next build` dengan database sekali pakai dan server email tiruan. */
export async function startApp(): Promise<TestApp> {
  const database = await createTestDatabase();
  const mails: TestApp['mails'] = [];
  const mail = { working: true };

  const relay: Server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      mails.push(JSON.parse(raw));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ sent: mail.working, configured: mail.working }));
    });
  });
  await new Promise<void>((resolve) => relay.listen(0, '127.0.0.1', resolve));

  const port = 3900 + (process.pid % 90);
  const base = `http://127.0.0.1:${port}`;
  const server: ChildProcess = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], {
    env: {
      ...process.env,
      DATABASE_URL: database.url,
      JWT_SECRET: 'rahasia-khusus-tes-000000000000000000',
      DEFAULT_ADMIN_PASSWORD: ADMIN_PASSWORD,
      SIMKAS_API_URL: `http://127.0.0.1:${(relay.address() as AddressInfo).port}`,
      SIMKAS_INTEGRATION_KEY: 'tes',
      SMTP_USER: '',
      RESEND_API_KEY: '',
    },
    stdio: 'ignore',
  });
  const deadline = Date.now() + 30_000;
  while (!(await fetch(`${base}/icon.svg`).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline || server.exitCode !== null) throw new Error('Aplikasi gagal dijalankan. Sudah `next build`?');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  const db = new PrismaClient({ datasourceUrl: database.url });
  let lastIp = 0;
  return {
    db,
    mails,
    mail,
    lastOtp: () => mails.at(-1)?.subject.match(/\d{6}/)?.[0] ?? '',
    client: () => {
      let cookie = '';
      const ip = `10.0.0.${++lastIp}`;
      return async (path, body) => {
        const res = await fetch(base + path, {
          method: body ? 'POST' : 'GET',
          headers: { 'content-type': 'application/json', cookie, 'x-real-ip': ip },
          body: body && JSON.stringify(body),
        });
        const setCookie = res.headers.get('set-cookie');
        if (setCookie) cookie = setCookie.split(';')[0];
        const text = await res.text();
        const isJson = res.headers.get('content-type')?.includes('json');
        return { status: res.status, body: isJson ? JSON.parse(text) : null, text, headers: res.headers };
      };
    },
    stop: async () => {
      await db.$disconnect();
      if (server.exitCode === null) {
        server.kill();
        await new Promise((resolve) => server.once('exit', resolve));
      }
      relay.close();
      await database.drop();
    },
  };
}
