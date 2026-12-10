#!/usr/bin/env node
/**
 * Chạy trước `pnpm dev:be` / `pnpm dev:fe`: đưa máy về đúng trạng thái của mã nguồn đang có.
 *
 *   node scripts/dev-preflight.mjs be   # thư viện, shared, Prisma Client, migration
 *   node scripts/dev-preflight.mjs fe   # thư viện, shared
 *
 * Vì sao cần, khi đã có hook `.githooks/post-merge`:
 *   - Hook chỉ chạy nếu máy đó đã `pnpm hooks:install` (giờ `pnpm install` tự bật, nhưng
 *     máy clone từ trước vẫn có thể chưa bật).
 *   - Hook không chạy khi kéo code bằng cách khác: GitHub Desktop, VS Code "Sync", tải zip,
 *     `git reset`, `git checkout` sang commit khác...
 *   - Hook chạy lúc MySQL đang tắt thì migration không áp được, và lần sau không ai nhắc.
 * Thiếu một trong các bước này thì app vẫn chạy, chỉ là chạy bản cũ: `shared/dist` cũ làm
 * frontend báo "does not provide an export named …" hoặc giữ giao diện cũ, DB thiếu bảng
 * làm API trả 500. Nhìn từ ngoài giống hệt "pull về mà không thấy thay đổi".
 *
 * Mọi bước đều tự phát hiện có cần làm không, nên chạy lại khi đã đồng bộ chỉ tốn vài giây.
 * Bước nào lỗi thì in cảnh báo rồi đi tiếp — dev server tự báo lỗi rõ hơn nếu thật sự hỏng.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];

if (target !== 'be' && target !== 'fe') {
  console.error('Cách dùng: node scripts/dev-preflight.mjs <be|fe>');
  process.exit(1);
}

let warnings = 0;

function log(message) {
  console.log(`[preflight] ${message}`);
}

function run(label, command) {
  log(label);
  try {
    execSync(command, { cwd: ROOT, stdio: 'inherit' });
    return true;
  } catch {
    warnings += 1;
    log(`CẢNH BÁO: "${command}" thất bại — xem lỗi phía trên.`);
    return false;
  }
}

/** mtime mới nhất trong một thư mục (đệ quy), bỏ qua thư mục build/cache. */
function newestMtime(dir) {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const path = join(dir, entry.name);
    const time = entry.isDirectory() ? newestMtime(path) : statSync(path).mtimeMs;
    if (time > newest) newest = time;
  }
  return newest;
}

function mtime(path) {
  return existsSync(path) ? statSync(path).mtimeMs : 0;
}

/**
 * PID đang LẮNG NGHE trên cổng, hoặc null. Chỉ soát trên Windows (netstat -ano) — đó là nơi
 * hay gặp: đóng cửa sổ terminal của VS Code không phải lúc nào cũng tắt tiến trình con, và
 * `tsx watch` mồ côi vẫn giữ cổng lẫn file engine của Prisma.
 */
function listeningPid(port) {
  if (process.platform !== 'win32') return null;
  try {
    const output = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
    for (const line of output.split(/\r?\n/)) {
      const cols = line.trim().split(/\s+/);
      if (cols[3] === 'LISTENING' && cols[1]?.endsWith(`:${port}`)) return cols[4];
    }
    const output6 = execSync('netstat -ano -p tcpv6', { encoding: 'utf8' });
    for (const line of output6.split(/\r?\n/)) {
      const cols = line.trim().split(/\s+/);
      if (cols[3] === 'LISTENING' && cols[1]?.endsWith(`:${port}`)) return cols[4];
    }
  } catch {
    // Không đọc được netstat thì bỏ qua bước này, dev server tự báo nếu cổng bận.
  }
  return null;
}

function commandLineOf(pid) {
  try {
    return execSync(
      `powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine"`,
      { encoding: 'utf8' },
    ).trim();
  } catch {
    return '(không đọc được)';
  }
}

// 0. Cổng phải trống. Cổng bận mà vẫn chạy tiếp thì `prisma generate` lỗi EPERM (backend cũ
//    giữ file engine) rồi server sập với EADDRINUSE — hai lỗi không nói gì về nguyên nhân thật.
// Cổng frontend đọc thẳng từ vite.config.ts để hai nơi không lệch nhau khi đổi cổng.
const vitePort = /\bport:\s*(\d+)/.exec(readFileSync(join(ROOT, 'fe', 'vite.config.ts'), 'utf8'))?.[1];
const port = target === 'be' ? 4000 : Number(vitePort ?? 5180);
const busyPid = listeningPid(port);
if (busyPid) {
  const command = commandLineOf(busyPid);
  log(`LỖI: cổng ${port} đang bị tiến trình PID ${busyPid} giữ:`);
  log(`  ${command}`);
  if (/enghabit/i.test(command)) {
    log('Đây là bản ENG//HABIT cũ còn chạy ngầm (cửa sổ đã đóng nhưng tiến trình chưa tắt).');
  } else {
    log('Đây là chương trình KHÁC — tắt nó, hoặc để nó dùng cổng khác.');
  }
  log(`Tắt bằng: taskkill /PID ${busyPid} /T /F   rồi chạy lại lệnh này.`);
  process.exit(1);
}

// 1. Hook đồng bộ sau `git pull` — bật cho máy clone từ trước khi `prepare` có mặt.
try {
  const hooksPath = execSync('git config core.hooksPath', { cwd: ROOT, encoding: 'utf8' }).trim();
  if (hooksPath !== '.githooks') throw new Error('khác');
} catch {
  run('Bật hook đồng bộ sau git pull', 'git config core.hooksPath .githooks');
}

// 2. Thư viện: lockfile mới hơn lần cài gần nhất nghĩa là vừa kéo về dependency mới.
const installedAt = mtime(join(ROOT, 'node_modules', '.modules.yaml'));
const lockChangedAt = Math.max(
  mtime(join(ROOT, 'pnpm-lock.yaml')),
  mtime(join(ROOT, 'package.json')),
  mtime(join(ROOT, target, 'package.json')),
  mtime(join(ROOT, 'shared', 'package.json')),
);
if (installedAt === 0 || lockChangedAt > installedAt) {
  run('Thư viện đổi — pnpm install', 'pnpm install --frozen-lockfile');
}

// 3. shared: be và fe import bản dist, không import mã nguồn.
const sharedBuiltAt = mtime(join(ROOT, 'shared', 'dist', 'index.js'));
const sharedChangedAt = Math.max(
  newestMtime(join(ROOT, 'shared', 'src')),
  mtime(join(ROOT, 'shared', 'tsup.config.ts')),
);
if (sharedBuiltAt === 0 || sharedChangedAt > sharedBuiltAt) {
  run('shared/ mới hơn bản build — build lại', 'pnpm build:shared');
}

if (target === 'be') {
  // 4. Prisma Client: thư mục sinh ra giữ một bản sao schema — khác nhau là client đã cũ.
  const schemaPath = join(ROOT, 'be', 'prisma', 'schema.prisma');
  let generatedSchema = '';
  try {
    const require = createRequire(join(ROOT, 'be', 'package.json'));
    const clientDir = dirname(require.resolve('@prisma/client/package.json'));
    generatedSchema = readFileSync(join(clientDir, '..', '..', '.prisma', 'client', 'schema.prisma'), 'utf8');
  } catch {
    // Chưa generate lần nào.
  }
  if (generatedSchema.replace(/\r\n/g, '\n') !== readFileSync(schemaPath, 'utf8').replace(/\r\n/g, '\n')) {
    if (!run('Schema đổi — prisma generate', 'pnpm --filter @enghabit/be db:generate')) {
      // Lỗi hay gặp nhất trên Windows: một backend khác đang chạy giữ file engine (EPERM).
      log('Gặp EPERM thì một tiến trình khác đang giữ file engine (Prisma Studio, script seed…) — tắt nó rồi chạy lại.');
    }
  }

  // 5. Migration: `migrate deploy` tự bỏ qua migration đã áp, nên chạy mỗi lần là an toàn.
  //    KHÔNG dùng `migrate dev` — lệnh đó được phép xoá và tạo lại database.
  if (!run('Áp migration còn thiếu', 'pnpm --filter @enghabit/be db:deploy')) {
    log('Kiểm tra MySQL của XAMPP đã bật và DATABASE_URL trong be/.env (README.md > Bước 4).');
  }
}

log(warnings === 0 ? 'Đã đồng bộ.' : `Xong, có ${warnings} cảnh báo — dev server vẫn chạy.`);
