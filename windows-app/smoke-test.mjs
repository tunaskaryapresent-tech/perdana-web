// Memasang PERDANA-Setup.exe di Windows lalu mencoba aplikasinya. Dijalankan oleh workflow Build PERDANA Windows.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';

assert.ok(process.env.CI, 'Uji ini mengubah pengaturan Windows, jadi hanya untuk GitHub Actions.');

const HOME = 'https://perdana-web.vercel.app/';
const setup = path.resolve('bin/PERDANA-Setup.exe');
const installDir = path.join(process.env.LOCALAPPDATA, 'Programs', 'PERDANA');
const exe = path.join(installDir, 'PERDANA.exe');
mkdirSync('screenshots', { recursive: true });

function powershell(script) {
  return execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
}

function captureDesktop(name) {
  const file = path.resolve('screenshots', name);
  powershell(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $i.Save('${file}')`);
}

let lastError;
async function waitFor(check, what) {
  for (let i = 0; i < 60; i += 1) {
    const result = await check();
    if (result) return result;
    await sleep(500);
  }
  captureDesktop('gagal.png');
  console.log(await fetch('http://127.0.0.1:9222/json').then((r) => r.text(), (e) => `Port 9222: ${e.cause ?? e}`));
  console.log(powershell(`Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Select-Object -First 1 -ExpandProperty CommandLine
    Get-Process | Where-Object ProcessName -match 'PERDANA|msedgewebview2' | Format-Table Id, ProcessName, MainWindowTitle | Out-String
    Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-3) } -ErrorAction SilentlyContinue | Format-List Message | Out-String
    exit 0`));
  throw new Error(`Tidak tercapai dalam 30 detik: ${what}`, { cause: lastError });
}

// WebView2 mengabaikan variabel lingkungan saat aplikasi berjalan sebagai administrator, seperti di GitHub Actions.
const ARGS_POLICY = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';

function start(browserArgs) {
  execFileSync('reg', ['add', ARGS_POLICY, '/v', 'PERDANA.exe', '/t', 'REG_SZ', '/d', browserArgs, '/f']);
  return spawn(exe);
}

// Playwright tidak melihat jendela yang dibuat aplikasi, jadi daftar jendela dibaca langsung dari WebView2.
async function openUrls() {
  const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
  return targets.filter((t) => t.type === 'page').map((t) => t.url);
}

async function close(app) {
  powershell(`(Get-Process -Id ${app.pid}).CloseMainWindow() | Out-Null`);
  await waitFor(() => app.exitCode !== null, 'aplikasi tertutup');
}

assert.equal(spawnSync(setup, ['/S']).status, 0, 'pemasangan gagal');
assert.ok(existsSync(exe));
for (const arch of ['x86', 'x64', 'arm64']) {
  assert.ok(existsSync(path.join(installDir, 'runtimes', `win-${arch}`, 'native', 'WebView2Loader.dll')), `WebView2Loader.dll ${arch} tidak ikut terpasang`);
}

let app = start('--remote-debugging-port=9222');
const browser = await waitFor(() => chromium.connectOverCDP('http://127.0.0.1:9222').catch((e) => { lastError = e; }), 'WebView2 aktif');
const context = browser.contexts()[0];
const page = await waitFor(() => context.pages().find((p) => p.url().startsWith(HOME)), 'halaman PERDANA terbuka');
await page.locator('input[type="password"]').first().waitFor({ timeout: 30_000 });
// Runner bisa punya WebView2Loader.dll sendiri di PATH, padahal komputer pengguna tidak.
const loader = powershell(`(Get-Process -Id ${app.pid}).Modules | Where-Object ModuleName -eq 'WebView2Loader.dll' | ForEach-Object FileName`);
console.log(`WebView2Loader.dll: ${loader}`);
assert.ok(loader.toLowerCase().startsWith(installDir.toLowerCase()), 'WebView2Loader.dll harus berasal dari folder PERDANA');
assert.match(await page.evaluate(() => navigator.userAgent), /PERDANA-Windows\/\d/);
await sleep(3000);
captureDesktop('1-masuk.png');
console.log('OK halaman masuk tampil');

assert.equal(await page.evaluate(() => Notification.permission), 'granted');
console.log('OK notifikasi diizinkan');

assert.equal(spawnSync(exe, [], { timeout: 15_000 }).status, 0, 'aplikasi kedua harus langsung selesai');
assert.equal(app.exitCode, null);
console.log('OK hanya satu aplikasi yang berjalan');

assert.equal(spawnSync(setup, ['/S']).status, 2, 'pemasang harus menolak saat aplikasi terbuka');
console.log('OK pemasang menunggu aplikasi ditutup');

const download = path.join(homedir(), 'Downloads', 'UJI_PERDANA.txt');
rmSync(download, { force: true });
// Playwright mengalihkan unduhan ke folder sementara. Kembalikan ke perilaku asli aplikasi.
await (await browser.newBrowserCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'default' });
await page.evaluate(() => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['isi rekap']));
  a.download = 'UJI_PERDANA.txt';
  a.click();
});
await waitFor(() => existsSync(download), 'berkas tersimpan di Downloads');
assert.equal(readFileSync(download, 'utf8'), 'isi rekap');
console.log('OK unduhan tersimpan');

await page.evaluate(() => {
  const a = document.createElement('a');
  a.href = '/icon-192.png';
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
});
await waitFor(async () => (await openUrls()).includes(`${HOME}icon-192.png`), 'dokumen terbuka di jendela baru');
await sleep(1500);
captureDesktop('2-dokumen.png');
console.log('OK dokumen terbuka di jendela PERDANA');

const urlsBefore = (await openUrls()).sort();
await page.evaluate(() => { location.href = 'https://example.com/'; });
await sleep(3000);
assert.deepEqual((await openUrls()).sort(), urlsBefore, 'situs lain tidak boleh terbuka di jendela PERDANA');
console.log('OK situs lain tidak dibuka di dalam aplikasi');

await browser.close();
if (app.exitCode === null) powershell(`Stop-Process -Id ${app.pid} -Force`);
await waitFor(() => app.exitCode !== null || app.signalCode !== null, 'aplikasi berhenti');
await sleep(3000);

app = start('--host-resolver-rules="MAP perdana-web.vercel.app 127.0.0.1:9"');
await sleep(12_000);
captureDesktop('3-tanpa-internet.png');
await close(app);
console.log('OK tampilan tanpa internet difoto');

await sleep(3000);
execFileSync(path.join(installDir, 'Uninstall.exe'), ['/S']);
await waitFor(() => !existsSync(exe), 'aplikasi terhapus');
console.log('OK aplikasi bisa dihapus');
