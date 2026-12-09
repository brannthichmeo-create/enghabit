/**
 * Soát cặp NỀN ĐẶC / MÀU CHỮ trong className của toàn bộ fe/src.
 *
 *   node fe/scripts/check-fill-text.mjs      # in danh sách vi phạm, thoát 1 nếu có
 *
 * Vì sao cần: mỗi theme đổi giá trị token, nên chữ đặt lên nền đặc (nút, huy hiệu, băng
 * nổi bật) phải dùng ĐÚNG token chữ đi cặp với nền đó — token đó đổi cùng nhịp với nền ở
 * mọi theme và đã được đo trong check-contrast.mjs. Ghép lệch (vd `bg-brand text-content`)
 * vẫn đọc được ở theme đang mở lúc viết code, rồi thành chữ sáng trên nền sáng ở theme
 * khác. Lỗi này không vỡ build và không ai thấy cho tới khi đổi theme — nên phải soát
 * bằng máy. Quy tắc đầy đủ: docs/color-rules.md, mục "Cặp nền đặc / chữ".
 *
 * Cách soát: mỗi chuỗi class (chuỗi thường hoặc một đoạn của template literal) được tách
 * theo trạng thái (`hover:`, `aria-selected:`…; tiền tố màn hình `sm:`/`lg:` bỏ qua). Ở
 * mỗi trạng thái có nền đặc, chữ của trạng thái đó (hoặc chữ gốc nếu trạng thái không đổi
 * chữ) phải nằm trong danh sách cho phép của nền. Chuỗi không có class chữ nào thì bỏ qua:
 * chữ kế thừa từ cha, script không đoán được.
 *
 * Soát thêm: nút tự viết bằng tay (`ui-press` + nền đặc) phải có móc `ui-button`, để theme
 * vẽ nó cùng dáng với `<Button>`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../src', import.meta.url));

/** Chữ trên nút chính — mỗi theme tự chọn sáng hay tối (Neo Brutal sáng: chữ trắng). */
const ON_BRAND = ['on-brand'];
/** Chữ trên nền sáng màu cố định (vàng nhấn, huy hiệu hạng, panel đăng nhập): luôn tối. */
const ON_ACCENT = ['on-accent'];
/** Chữ trên nền trạng thái đậm: trắng ở chế độ sáng, tối ở chế độ tối. */
const ON_FILL = ['on-fill'];

/**
 * Nền đặc → token chữ được phép. Mọi cặp ở đây đều có hàng trong check-contrast.mjs.
 * Nền nhạt (`*-soft`, `surface`, `sunken`) không nằm ở đây: chữ thường trên đó đã được
 * kiểm bằng bảng tương phản và không có quy tắc đổi chữ riêng.
 */
const FILLS = {
  brand: ON_BRAND,
  'brand-hover': ON_BRAND,
  'brand-vivid': ON_ACCENT,
  accent: ON_ACCENT,
  'rank-silver': ON_ACCENT,
  'rank-bronze': ON_ACCENT,
  'brand-strong': ON_FILL,
  'accent-ink': ON_FILL,
  success: ON_FILL,
  danger: ON_FILL,
  // Nền đảo màu (chữ chính làm nền): chữ phải là màu thẻ — hai token đổi chiều cùng nhau.
  content: ['surface'],
  ink: ['surface'],
};

/** Token chữ có nghĩa "chữ thường" — đặt lên nền đặc nào ở FILLS cũng là ghép lệch. */
const TEXT_TOKENS = new Set([
  'content', 'content-soft', 'content-muted', 'on-page', 'on-page-soft', 'on-page-muted', 'on-page-link',
  'brand', 'brand-strong', 'accent', 'accent-ink', 'success', 'danger', 'ink', 'on-brand', 'on-accent', 'on-fill', 'surface',
  'white', 'black',
]);

/** Biến thể chỉ đổi theo bề ngang màn hình — cùng một trạng thái với class gốc. */
const RESPONSIVE = new Set(['sm', 'md', 'lg', 'xl', '2xl', 'max-sm', 'max-md', 'max-lg']);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(tsx|ts)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Mọi chuỗi trong mã có vẻ là danh sách class: chuỗi trong nháy và đoạn của template literal. */
function classStrings(source) {
  const out = [];
  const re = /'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g;
  let m;
  while ((m = re.exec(source))) {
    const raw = m[1] ?? m[2] ?? m[3] ?? '';
    const line = source.slice(0, m.index).split('\n').length;
    // Template literal: tách bỏ phần `${...}` (thường là nhánh điều kiện, đã được quét
    // như chuỗi riêng), giữ phần tĩnh.
    for (const part of raw.split(/\$\{[^}]*\}/)) {
      if (/\b(bg|text)-/.test(part)) out.push({ text: part, line });
    }
  }
  return out;
}

/** `hover:bg-brand/90` → { state: 'hover', kind: 'bg', token: 'brand', alpha: 90 } */
function parseClass(cls) {
  const parts = cls.split(':');
  const base = parts.pop();
  const state = parts.filter((p) => !RESPONSIVE.has(p)).sort().join(':');
  const m = /^!?(bg|text)-([a-z-]+?)(?:\/(\d+))?$/.exec(base);
  if (!m) return null;
  return { state, kind: m[1], token: m[2], alpha: m[3] ? Number(m[3]) : 100 };
}

const violations = [];

for (const file of walk(ROOT)) {
  const source = readFileSync(file, 'utf8');
  for (const { text, line } of classStrings(source)) {
    const classes = text.split(/\s+/).map(parseClass).filter(Boolean);
    const fills = classes.filter((c) => c.kind === 'bg' && FILLS[c.token] && c.alpha >= 60);
    if (!fills.length) continue;

    // Nút tự viết (có `ui-press`, nền đặc) phải mang móc `ui-button` — thiếu móc thì theme
    // đổi dáng nút (viền, bóng khối của Neo Brutal) bỏ sót đúng nút này.
    const words = text.split(/\s+/);
    if (words.includes('ui-press') && !words.includes('ui-button') && fills.some((f) => f.state === '')) {
      violations.push(`${relative(ROOT, file)}:${line}  nút nền đặc thiếu móc ui-button  → thêm class ui-button (hoặc dùng <Button>)`);
    }

    const texts = new Map();
    for (const c of classes) {
      if (c.kind === 'text' && TEXT_TOKENS.has(c.token)) texts.set(c.state, c.token);
    }
    if (!texts.size) continue;

    for (const fill of fills) {
      const textToken = texts.get(fill.state) ?? texts.get('');
      if (!textToken) continue;
      if (!FILLS[fill.token].includes(textToken)) {
        violations.push(
          `${relative(ROOT, file)}:${line}  ${fill.state ? fill.state + ':' : ''}bg-${fill.token} + text-${textToken}` +
            `  → dùng text-${FILLS[fill.token].join(' hoặc text-')}`,
        );
      }
    }
  }
}

if (violations.length) {
  console.log(`✗ ${violations.length} cặp nền đặc / chữ ghép lệch:\n`);
  for (const v of violations) console.log('  ' + v);
  process.exitCode = 1;
} else {
  console.log('✓ Mọi chữ trên nền đặc dùng đúng token đi cặp');
}
