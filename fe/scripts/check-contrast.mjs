/**
 * Đo bảng đối chiếu tương phản của bảng màu hiện tại.
 *
 *   node fe/scripts/check-contrast.mjs          # in bảng, thoát 1 nếu có mục chưa đạt
 *   node fe/scripts/check-contrast.mjs --css    # in thêm giá trị kênh màu để dán vào index.css
 *
 * Chạy sau MỖI lần đổi màu — docs/color-rules.md R7 yêu cầu đo bằng công cụ chứ không
 * nhìn bằng mắt, và bảng ở cuối tài liệu đó phải khớp với kết quả script này.
 *
 * Giá trị dưới đây phải luôn khớp với fe/src/index.css. Đây là bản chép tay chứ không
 * đọc trực tiếp từ CSS: đổi màu thì sửa cả hai chỗ, rồi chạy lại script.
 */

const rgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const cr = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05); };
const ch = (h) => rgb(h).join(' ');
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Màu thật của một lớp trong mờ `fg` (độ đục `alpha`) đặt trên nền `bg`. */
const blend = (fg, bg, alpha) => hex(rgb(fg).map((v, i) => v * alpha + rgb(bg)[i] * (1 - alpha)));
/** Trong các điểm màu của nền chuyển sắc, lấy điểm khó đọc nhất cho chữ tối/sáng. */
const darkest = (...cs) => cs.reduce((a, b) => (lum(a) <= lum(b) ? a : b));
const lightest = (...cs) => cs.reduce((a, b) => (lum(a) >= lum(b) ? a : b));

// ---------------------------------------------------------------------------
// Bảng màu đề xuất — xanh dương pastel
// ---------------------------------------------------------------------------

const SANG = {
  page: '#E7EFFA',          // pastel blue, nền hệ thống — giờ SÁNG
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  sunken: '#F1F5FC',
  hover: '#D6E4F7',         // hover trên nền hệ thống: đậm hơn nền vì nền đã sáng
  line: '#DEE7F3',
  lineStrong: '#B2C4DB',
  lineControl: '#6E8199',
  lineOnPage: '#BBCFE8',

  text: '#18212E',
  textSoft: '#44536A',
  textMuted: '#5E6D83',

  onPage: '#18212E',        // nền hệ thống sáng nên bộ này TỐI, ngược hẳn bản cũ
  onPageSoft: '#3D4B5F',
  onPageMuted: '#55647A',
  onPageLink: '#1D57A8',

  brand: '#6090CF',         // xanh dương dịu; đây là bậc SÁNG NHẤT còn đạt 3:1 trên thẻ trắng (R6)
  brandStrong: '#1E4E8C',
  brandSoft: '#E8F1FC',
  brandVivid: '#A8C9EC',
  onBrand: '#0F1B2E',       // chữ trên nền thương hiệu — tối ở cả hai chế độ

  accent: '#EAB22D',
  accentInk: '#7D5900',
  accentSoft: '#FAF5E2',

  success: '#2F7A4D',
  successSoft: '#E8F4EC',
  danger: '#B03A2E',
  dangerSoft: '#FAEEEC',
  onFill: '#FFFFFF',

  // Huy chương bạc/đồng cho hạng 2/3 ở bảng xếp hạng. Đồng cố định ở cả hai chế độ,
  // bạc thì đổi bậc (R17) — bạc trung tính nên chỉ có độ sáng để tách nền, còn đồng
  // bão hoà thì tách bằng sắc độ. Xem giải thích đầy đủ trong fe/src/index.css.
  rankSilver: '#A5AFBB',
  rankSilverSoft: '#EEF1F4',
  rankBronze: '#B87333',
  rankBronzeSoft: '#F7EDE3',

  cal: ['#E5EBF4', '#C2D8F2', '#93B7E4', '#5A8FD0', '#2C5F9B'],

  brandHover: '#74A0D8',
  blushSoft: '#FCECF4',
  skySoft: '#E6F1FC',
};

const TOI = {
  page: '#141B26',          // navy sẫm, không dùng đen thuần (R14)
  surface: '#1E2733',
  surfaceRaised: '#26313F',
  sunken: '#1A222D',
  hover: '#2A3543',
  line: '#2E3947',
  lineStrong: '#465464',
  lineControl: '#77879B',
  lineOnPage: '#2E3947',

  text: '#E6EAF0',
  textSoft: '#B3BECD',
  textMuted: '#8B99AB',

  onPage: '#E6EAF0',        // hai nền đều tối nên dùng chung bậc với chữ trong thẻ
  onPageSoft: '#B3BECD',
  onPageMuted: '#8B99AB',
  onPageLink: '#8FB8EC',

  brand: '#8FB8EC',         // R17: nền tối phải dùng bậc SÁNG của cùng sắc độ
  brandStrong: '#B0CFF5',
  brandSoft: '#1C2A3D',
  brandVivid: '#A8C9EC',
  onBrand: '#0F1B2E',

  accent: '#EAB22D',
  accentInk: '#E8C16A',
  accentSoft: '#2B2410',

  success: '#7AB374',
  successSoft: '#1A2819',
  danger: '#E67A6E',
  dangerSoft: '#301A17',
  onFill: '#141B26',

  // Bạc lên bậc sáng trên nền tối (R17); đồng giữ nguyên vì bão hoà.
  rankSilver: '#C4CCD5',
  rankSilverSoft: '#28313D',
  rankBronze: '#B87333',
  rankBronzeSoft: '#332821',

  cal: ['#1A222D', '#20344B', '#2B4E75', '#3D72AB', '#6FA3E0'],

  brandHover: '#A6C7F0',
  blushSoft: '#341E2C',
  skySoft: '#1C2A3D',
};

// ---------------------------------------------------------------------------
// Bảng màu Chibi — theme Chibi Pastel / Bento / Glass (sáng) và Chibi Dark (tối).
// Khớp khối [data-palette='chibi'][data-theme=…] trong fe/src/index.css.
// ---------------------------------------------------------------------------

const CHIBI_SANG = {
  page: '#F5F3FF',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  sunken: '#F6F4FE',
  hover: '#E9E4FB',
  line: '#E9E4F7',
  lineStrong: '#CFC6EC',
  lineControl: '#7C74A0',
  lineOnPage: '#DDD6F5',

  text: '#263253',          // Deep Navy của bản thiết kế
  textSoft: '#4A5274',
  textMuted: '#5F6485',

  onPage: '#263253',
  onPageSoft: '#46506F',
  onPageMuted: '#5F6585',
  onPageLink: '#5B3FC4',

  brand: '#9677F5',         // #A78BFA của bản thiết kế chỉ 2.72:1 trên thẻ — xuống một bậc
  brandStrong: '#5B3FC4',
  brandSoft: '#EFEAFE',
  brandVivid: '#C9B8FD',
  brandHover: '#A78BFA',
  onBrand: '#1E1B3A',

  accent: '#F5B83D',
  accentInk: '#8A5A00',
  accentSoft: '#FFF6DB',

  success: '#1F7A52',
  successSoft: '#E3F7EE',
  danger: '#C2414B',
  dangerSoft: '#FDECEE',
  onFill: '#FFFFFF',

  rankSilver: '#A5AFBB',
  rankSilverSoft: '#F1F0F7',
  rankBronze: '#BF7A3A',   // sáng hơn bản Cổ điển: on-brand của Chibi tím hơn
  rankBronzeSoft: '#F8EDE4',

  blushSoft: '#FDE7F3',
  skySoft: '#E3F0FF',

  cal: ['#EEEAF9', '#D9CFFB', '#B9A5F7', '#8F72EE', '#5B3FC4'],
};

const CHIBI_TOI = {
  page: '#16142B',
  surface: '#211E3B',
  surfaceRaised: '#2A2648',
  sunken: '#1B1933',
  hover: '#2E2A4E',
  line: '#34305A',
  lineStrong: '#4A4577',
  lineControl: '#8C86B8',
  lineOnPage: '#2C2850',

  text: '#ECEAFB',
  textSoft: '#BEB9DE',
  textMuted: '#9A95C0',

  onPage: '#ECEAFB',
  onPageSoft: '#BEB9DE',
  onPageMuted: '#9A95C0',
  onPageLink: '#C4B5FD',

  brand: '#B9A5FB',
  brandStrong: '#D6CBFE',
  brandSoft: '#2D2752',
  brandVivid: '#C9B8FD',
  brandHover: '#CBBCFC',
  onBrand: '#1E1B3A',

  accent: '#F5B83D',
  accentInk: '#F7CF7A',
  accentSoft: '#362C14',

  success: '#7FD8AE',
  successSoft: '#173326',
  danger: '#F28B95',
  dangerSoft: '#3A1D24',
  onFill: '#16142B',

  rankSilver: '#C4CCD5',
  rankSilverSoft: '#2B2A44',
  rankBronze: '#BF7A3A',
  rankBronzeSoft: '#352A2A',

  blushSoft: '#3A2238',
  skySoft: '#1B2C45',

  cal: ['#1E1B36', '#2F2A5A', '#463C86', '#6A55BF', '#A68CF5'],
};

/*
 * Chibi Glass: thẻ (`bg-surface`) đục 70% / 62% và nền là chuyển sắc. Tương phản phải
 * đo trên màu THẬT sau khi trộn, ở điểm nền khó đọc nhất — điểm TỐI nhất cho chữ tối
 * (chế độ sáng), điểm SÁNG nhất cho chữ sáng (chế độ tối). Chữ ngoài thẻ (thanh bên,
 * tiêu đề trang) đo thẳng trên điểm nền đó, coi như thanh bên trong suốt hoàn toàn.
 */
const GLASS_STOPS_SANG = ['#E2D4FF', '#D0E4FF', '#FADAED', '#EFE8FF', '#E6F0FF', '#FAEAF5'];
const GLASS_STOPS_TOI = ['#3A2878', '#123452', '#461A42', '#18152F', '#141A30', '#1D1430'];
const glassPageSang = darkest(...GLASS_STOPS_SANG);
const glassPageToi = lightest(...GLASS_STOPS_TOI);

const GLASS_SANG = {
  ...CHIBI_SANG,
  page: glassPageSang,
  hover: glassPageSang,
  onPageMuted: '#555B7B',
  surface: blend('#FFFFFF', glassPageSang, 0.7),
};

const GLASS_TOI = {
  ...CHIBI_TOI,
  page: glassPageToi,
  hover: glassPageToi,
  onPageMuted: '#A9A4CE',
  surface: blend('#211E3B', glassPageToi, 0.62),
};

const PALETTES = [
  ['Sáng', SANG],
  ['Tối', TOI],
  ['Chibi S', CHIBI_SANG],
  ['Chibi T', CHIBI_TOI],
  ['Glass S', GLASS_SANG],
  ['Glass T', GLASS_TOI],
];

// ---------------------------------------------------------------------------

const PAIRS = [
  ['text / surface', 'Chữ chính trong thẻ', (p) => [p.text, p.surface], 4.5],
  ['text-soft / surface', 'Chữ phụ trong thẻ', (p) => [p.textSoft, p.surface], 4.5],
  ['text-muted / surface', 'Chữ mờ trong thẻ', (p) => [p.textMuted, p.surface], 4.5],
  ['text-muted / sunken', 'Chữ mờ trên vùng chìm', (p) => [p.textMuted, p.sunken], 4.5],
  ['on-page / page', 'Chữ chính trên nền hệ thống', (p) => [p.onPage, p.page], 4.5],
  ['on-page-soft / page', 'Mục điều hướng', (p) => [p.onPageSoft, p.page], 4.5],
  ['on-page-muted / page', 'Nhãn nhóm, chữ mờ ngoài thẻ', (p) => [p.onPageMuted, p.page], 4.5],
  ['on-page-link / page', 'Liên kết trên nền hệ thống', (p) => [p.onPageLink, p.page], 4.5],
  ['on-page / hover', 'Mục điều hướng khi di chuột', (p) => [p.onPage, p.hover], 4.5],
  ['brand-strong / surface', 'Liên kết trong thẻ', (p) => [p.brandStrong, p.surface], 4.5],
  ['brand-strong / brand-soft', 'Chữ trên nền thương hiệu nhạt', (p) => [p.brandStrong, p.brandSoft], 4.5],
  ['on-brand / brand', 'Chữ trên nút chính', (p) => [p.onBrand, p.brand], 4.5],
  ['on-brand / brand-vivid', 'Chữ trên panel đăng nhập', (p) => [p.onBrand, p.brandVivid], 4.5],
  ['success / surface', 'Chữ trạng thái thành công', (p) => [p.success, p.surface], 4.5],
  ['danger / surface', 'Chữ trạng thái lỗi', (p) => [p.danger, p.surface], 4.5],
  ['accent-ink / surface', 'Chữ màu nhấn', (p) => [p.accentInk, p.surface], 4.5],
  ['accent-ink / accent-soft', 'Chữ nhấn trên nền nhấn nhạt', (p) => [p.accentInk, p.accentSoft], 4.5],
  ['on-fill / success', 'Chữ trên nền thành công', (p) => [p.onFill, p.success], 4.5],
  ['on-fill / danger', 'Chữ trên nền lỗi', (p) => [p.onFill, p.danger], 4.5],
  ['line-control / surface', 'Viền ô nhập', (p) => [p.lineControl, p.surface], 3],
  ['on-brand / brand-hover', 'Chữ nút chính khi rê chuột', (p) => [p.onBrand, p.brandHover], 4.5],
  ['on-fill / brand-strong', 'Chữ nút "Nhớ được"', (p) => [p.onFill, p.brandStrong], 4.5],
  ['on-fill / accent-ink', 'Chữ nút "Khó nhớ"', (p) => [p.onFill, p.accentInk], 4.5],
  ['text-muted / brand-soft', 'Băng chào (điểm đầu)', (p) => [p.textMuted, p.brandSoft], 4.5],
  ['text-muted / sky-soft', 'Băng chào (điểm giữa)', (p) => [p.textMuted, p.skySoft], 4.5],
  ['text-muted / blush-soft', 'Băng chào (điểm cuối)', (p) => [p.textMuted, p.blushSoft], 4.5],
  ['brand / surface', 'Nút chính nổi trên thẻ', (p) => [p.brand, p.surface], 3],
  ['line-on-page / page', 'Viền khung app (trang trí)', (p) => [p.lineOnPage, p.page], 0],
  ['surface / page', 'Thẻ nổi trên nền hệ thống', (p) => [p.surface, p.page], 0],

  // Huy hiệu hạng 1/2/3 ở bảng xếp hạng. `on-brand` dùng lại — cùng vai trò "chữ tối
  // cố định trên nền màu sáng vừa" mà token này đã được định nghĩa cho, không phải
  // token mới. Trước khi có hàng này, cặp on-brand/accent CHƯA từng được đo — hoá ra
  // chỉ đạt 1.59:1 ở chế độ tối vì badge cũ dùng `--ink` (đổi theo chế độ) thay vì
  // `--on-brand` (cố định); đây là lỗi thật được phát hiện và sửa nhờ thêm hàng này.
  ['on-brand / accent', 'Chữ trên huy hiệu hạng nhất', (p) => [p.onBrand, p.accent], 4.5],
  ['on-brand / rank-silver', 'Chữ trên huy hiệu hạng nhì', (p) => [p.onBrand, p.rankSilver], 4.5],
  ['on-brand / rank-bronze', 'Chữ trên huy hiệu hạng ba', (p) => [p.onBrand, p.rankBronze], 4.5],
  ['text-muted / rank-silver-soft', 'Chữ mờ trên thẻ hạng nhì', (p) => [p.textMuted, p.rankSilverSoft], 4.5],
  ['text-muted / rank-bronze-soft', 'Chữ mờ trên thẻ hạng ba', (p) => [p.textMuted, p.rankBronzeSoft], 4.5],

  // Viền thẻ bục, đo trên nền KHUNG bục (`surface`) chứ không phải nền trang: từ khi
  // ba ô có khung riêng bao ngoài, thứ nằm sau viền là surface.
  //
  // Ngưỡng 0 (chỉ theo dõi, không chặn) là CÓ CHỦ Ý. Đây là viền trang trí báo thứ
  // hạng, không phải viền ô nhập liệu, nên WCAG 1.4.11 không áp; và đặt ngưỡng 3
  // sẽ đánh trượt ngay chính viền vàng hạng nhất đang chạy tốt ở 1.93:1 — nó đọc
  // được nhờ SẮC ĐỘ vàng chứ không nhờ chênh lệch độ sáng.
  //
  // Bảng vẫn phải in ba hàng này để thấy khi một giá trị tụt quá xa. Riêng bạc là
  // màu trung tính, không có sắc độ cứu, nên giữ nó KHÔNG THẤP HƠN mốc 1.93 của vàng.
  ['accent / surface', 'Viền thẻ hạng nhất (mốc đối chiếu)', (p) => [p.accent, p.surface], 0],
  ['rank-silver / surface', 'Viền thẻ hạng nhì', (p) => [p.rankSilver, p.surface], 0],
  ['rank-bronze / surface', 'Viền thẻ hạng ba', (p) => [p.rankBronze, p.surface], 0],
];

let fail = 0;
const WIDTH = 62 + PALETTES.length * 9 + 9;
console.log('\n' + '═'.repeat(WIDTH));
console.log('BẢNG ĐỐI CHIẾU TƯƠNG PHẢN — Cổ điển (Sáng/Tối), Chibi (S/T), Chibi Glass (S/T)');
console.log('═'.repeat(WIDTH));
console.log('Cặp màu'.padEnd(30) + 'Dùng ở đâu'.padEnd(32) + PALETTES.map(([n]) => n.padStart(9)).join('') + '  Ngưỡng');
console.log('─'.repeat(WIDTH));

for (const [name, use, pick, min] of PAIRS) {
  const values = PALETTES.map(([, p]) => cr(...pick(p)));
  const mark = (v) => (min === 0 ? ' ' : v >= min ? '✓' : '✗');
  if (min > 0 && values.some((v) => v < min)) fail += 1;
  console.log(
    name.padEnd(30) + use.padEnd(32) +
    values.map((v) => (v.toFixed(2) + mark(v)).padStart(9)).join('') +
    '  ' + (min || '—'),
  );
}

// R24 — thang lịch hoạt động phải có độ sáng biến thiên đơn điệu
console.log('\n' + '─'.repeat(WIDTH));
for (const [che, p] of PALETTES.filter(([n]) => !n.startsWith('Glass'))) {
  const l = p.cal.map(lum);
  const tang = l.every((v, i) => i === 0 || v > l[i - 1]);
  const giam = l.every((v, i) => i === 0 || v < l[i - 1]);
  const ok = tang || giam;
  if (!ok) fail += 1;
  console.log(`Thang lịch ${che.padEnd(8)} đơn điệu: ${ok ? '✓ ĐẠT' : '✗ HỎNG'}  [${l.map((v) => v.toFixed(3)).join(' → ')}]`);
}

console.log(`\nGlass — thẻ thật: sáng ${GLASS_SANG.surface} trên ${glassPageSang}, tối ${GLASS_TOI.surface} trên ${glassPageToi}`);

console.log('\n' + '═'.repeat(WIDTH));
console.log(fail === 0 ? '✓ TẤT CẢ ĐẠT NGƯỠNG' : `✗ CÒN ${fail} MỤC CHƯA ĐẠT`);
console.log('═'.repeat(WIDTH));

process.exitCode = fail === 0 ? 0 : 1;

// In sẵn dạng kênh màu để dán vào index.css (R5)
if (process.argv.includes('--css')) {
  for (const [che, p] of PALETTES.filter(([n]) => !n.startsWith('Glass'))) {
    console.log(`\n/* ---- ${che} ---- */`);
    for (const [k, v] of Object.entries(p)) {
      if (k === 'cal') { p.cal.forEach((c, i) => console.log(`--cal-${i}: ${c};`)); continue; }
      const name = k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      console.log(`--${name}: ${ch(v)}; /* ${v} */`);
    }
  }
}
