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
  textSoft: '#384457',
  textMuted: '#4A5566',

  onPage: '#18212E',        // nền hệ thống sáng nên bộ này TỐI, ngược hẳn bản cũ
  onPageSoft: '#374456',
  onPageMuted: '#485568',
  onPageLink: '#1A4E97',

  brand: '#6090CF',         // xanh dương dịu; đây là bậc SÁNG NHẤT còn đạt 3:1 trên thẻ trắng (R6)
  brandStrong: '#1E4E8C',
  brandSoft: '#E8F1FC',
  brandVivid: '#A8C9EC',
  onBrand: '#0F1B2E',
  onAccent: '#0F1B2E',       // chữ trên nền thương hiệu — tối ở cả hai chế độ

  accent: '#EAB22D',
  accentInk: '#755300',
  accentSoft: '#FAF5E2',

  success: '#276540',
  successSoft: '#E8F4EC',
  danger: '#9E3429',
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
  onAccent: '#0F1B2E',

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

  text: '#1A233A',          // Deep Navy của bản thiết kế
  textSoft: '#3B415C',
  textMuted: '#4D516C',

  onPage: '#1A233A',
  onPageSoft: '#3B415C',
  onPageMuted: '#515671',
  onPageLink: '#462F9A',

  brand: '#9677F5',         // #A78BFA của bản thiết kế chỉ 2.72:1 trên thẻ — xuống một bậc
  brandStrong: '#5137B3',
  brandSoft: '#EFEAFE',
  brandVivid: '#C9B8FD',
  brandHover: '#A78BFA',
  onBrand: '#1E1B3A',
  onAccent: '#1E1B3A',

  accent: '#F5B83D',
  accentInk: '#7A4F00',
  accentSoft: '#FFF6DB',

  success: '#196343',
  successSoft: '#E3F7EE',
  danger: '#9D333B',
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
  onAccent: '#1E1B3A',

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
  onPageMuted: '#474C66',
  surface: blend('#FFFFFF', glassPageSang, 0.7),
};

const GLASS_TOI = {
  ...CHIBI_TOI,
  page: glassPageToi,
  hover: glassPageToi,
  onPageMuted: '#A9A4CE',
  surface: blend('#211E3B', glassPageToi, 0.62),
};

// ---------------------------------------------------------------------------
// Bảng màu Quán cà phê — khớp khối [data-palette='cafe'][data-theme=…] và
// [data-skin='cafe'] .app-sidebar trong fe/src/index.css.
//
// Nền hệ thống chuyển sắc (quầng đèn + dải dọc): đo ở điểm khó đọc nhất — điểm TỐI nhất
// của bản sáng (cuối dải dọc), điểm SÁNG nhất của bản tối (dưới quầng đèn).
// ---------------------------------------------------------------------------

const CAFE_SANG = {
  page: '#E2D0B8',          // điểm tối nhất của nền latte (thân là #E8D9C4)
  surface: '#FFFBF5',       // bọt sữa
  surfaceRaised: '#FFFBF5',
  sunken: '#F5ECDF',
  hover: '#DCC8AE',
  line: '#ECDFCD',
  lineStrong: '#D4BEA3',
  lineControl: '#917461',
  lineOnPage: '#D6C1A6',

  text: '#2B1A12',          // espresso
  textSoft: '#51392D',
  textMuted: '#614A3D',

  onPage: '#2B1A12',
  onPageSoft: '#412D21',
  onPageMuted: '#553E30',
  onPageLink: '#64300D',

  brand: '#B9824C',         // caramel
  brandStrong: '#69411F',   // quế
  brandSoft: '#F3E6D6',
  brandVivid: '#E2C29A',
  brandHover: '#C99560',
  onBrand: '#241309',
  onAccent: '#241309',

  accent: '#C9973A',        // đồng thau
  accentInk: '#6F4D0F',
  accentSoft: '#F7ECD6',

  success: '#365D33',
  successSoft: '#E9F1E4',
  danger: '#943426',
  dangerSoft: '#FAEAE5',
  onFill: '#FFFFFF',

  rankSilver: '#A5AFBB',
  rankSilverSoft: '#EFE5D8',
  rankBronze: '#BF7A3A',
  rankBronzeSoft: '#F6E4DA',

  blushSoft: '#F6E4DA',
  skySoft: '#EFE5D8',

  cal: ['#EFE4D6', '#E2C9A6', '#C99B68', '#A0693A', '#6B3F1E'],
};

const CAFE_TOI = {
  page: '#3F2A1B',          // điểm sáng nhất, dưới quầng đèn (thân là #1B120D)
  surface: '#2A1D16',       // mocha
  surfaceRaised: '#33241B',
  sunken: '#221711',
  hover: '#3F2A1B',
  line: '#3D2C21',
  lineStrong: '#56402F',
  lineControl: '#9C8170',
  lineOnPage: '#3A291E',

  text: '#F3E7D7',
  textSoft: '#D2BCA5',
  textMuted: '#B39A83',

  onPage: '#F3E7D7',
  onPageSoft: '#D2BCA5',
  onPageMuted: '#B39A83',
  onPageLink: '#E8B985',

  brand: '#D9A066',
  brandStrong: '#ECC594',
  brandSoft: '#3A2919',
  brandVivid: '#E2C29A',
  brandHover: '#E6B27E',
  onBrand: '#24160E',
  onAccent: '#24160E',

  accent: '#D9A84A',
  accentInk: '#E8C47A',
  accentSoft: '#3A2D14',

  success: '#8DBF85',
  successSoft: '#1F2B1C',
  danger: '#E8897A',
  dangerSoft: '#3A1E19',
  onFill: '#1B120D',

  rankSilver: '#C4CCD5',
  rankSilverSoft: '#2B2A30',
  rankBronze: '#BF7A3A',
  rankBronzeSoft: '#352A22',

  blushSoft: '#3A231F',
  skySoft: '#2E2A22',

  cal: ['#241913', '#3E2A1C', '#6A4426', '#A86B38', '#E0A262'],
};

/*
 * Quầy gỗ: thanh bên của theme Quán cà phê, tối ở cả hai chế độ. Chỉ các cặp "trên nền
 * hệ thống" có nghĩa với cột này — các cặp trong thẻ lặp lại số của Café S. Nền đo ở
 * bản SÁNG hơn của gỗ (#2A1B13, chế độ sáng) vì chữ trên đó là chữ sáng.
 */
const QUAY_GO = {
  ...CAFE_SANG,
  page: '#2A1B13',
  hover: '#3D2A1E',
  lineOnPage: '#4A3427',
  onPage: '#F3E7D7',
  onPageSoft: '#DCC6AF',
  onPageMuted: '#B89E87',
  onPageLink: '#E8C08E',
};

// ---------------------------------------------------------------------------
// Bảng màu Neo Brutal (Periwinkle #7997E6, Atlantis #206ABC, Phthalo #0E155E) — khớp
// khối [data-palette='brutal'][data-theme=…] và [data-skin='brutal'] .app-sidebar trong
// fe/src/index.css. Nền phẳng, không chuyển sắc.
// ---------------------------------------------------------------------------

const BRUTAL_SANG = {
  page: '#EEF1FC',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  sunken: '#F3F5FD',
  hover: '#DDE3F8',
  line: '#DCE2F5',
  lineStrong: '#0E155E',
  lineControl: '#5A6595',
  lineOnPage: '#C9D2F0',

  text: '#0E155E',          // Phthalo
  textSoft: '#333A74',
  textMuted: '#474E77',

  onPage: '#0E155E',
  onPageSoft: '#353D7A',
  onPageMuted: '#4A527F',
  onPageLink: '#165290',

  brand: '#206ABC',         // Atlantis — đủ đậm cho chữ TRẮNG
  brandStrong: '#154D87',
  brandSoft: '#E1E9FA',
  brandVivid: '#7997E6',    // Periwinkle — chỉ làm nền cho chữ Phthalo
  brandHover: '#1A5AA3',    // ĐẬM xuống khi rê chuột, vì chữ trên nút là chữ trắng
  onBrand: '#FFFFFF',
  onAccent: '#0E155E',

  accent: '#FFD23F',
  accentInk: '#705100',
  accentSoft: '#FFF3C4',

  success: '#186137',
  successSoft: '#E2F4E8',
  danger: '#9D2F23',
  dangerSoft: '#FDE9E6',
  onFill: '#FFFFFF',

  rankSilver: '#A5AFBB',
  rankSilverSoft: '#EEF1F6',
  rankBronze: '#BF7A3A',
  rankBronzeSoft: '#F8EBDD',

  blushSoft: '#FFE8EF',
  skySoft: '#E6EBFB',

  cal: ['#E6EBFB', '#C3D0F5', '#7997E6', '#206ABC', '#0E155E'],
};

const BRUTAL_TOI = {
  page: '#090D33',
  surface: '#121947',
  surfaceRaised: '#182052',
  sunken: '#0D1340',
  hover: '#1A2260',
  line: '#252E6B',
  lineStrong: '#8FA4EC',
  lineControl: '#8792C8',
  lineOnPage: '#252E6B',

  text: '#EDF0FC',
  textSoft: '#C2C9EE',
  textMuted: '#9AA3D6',

  onPage: '#EDF0FC',
  onPageSoft: '#C2C9EE',
  onPageMuted: '#9AA3D6',
  onPageLink: '#A9BCF3',

  brand: '#7997E6',         // R17: nền tối dùng Periwinkle, nên chữ trên nút đổi sang Phthalo
  brandStrong: '#B4C4F5',
  brandSoft: '#1E2A6E',
  brandVivid: '#A9BCF3',
  brandHover: '#93ACEE',
  onBrand: '#0E155E',
  onAccent: '#0E155E',

  accent: '#FFD23F',
  accentInk: '#FFE07A',
  accentSoft: '#3A3214',

  success: '#7FD3A0',
  successSoft: '#173022',
  danger: '#F08A7E',
  dangerSoft: '#3A1D1A',
  onFill: '#090D33',

  rankSilver: '#C4CCD5',
  rankSilverSoft: '#2A2F3A',
  rankBronze: '#BF7A3A',
  rankBronzeSoft: '#352A20',

  blushSoft: '#3A2230',
  skySoft: '#1E2463',

  cal: ['#141B4D', '#1E2A6E', '#206ABC', '#7997E6', '#C3D0F5'],
};

/* Thanh bên Phthalo — như cột Quầy gỗ, chỉ các hàng "trên nền hệ thống" có nghĩa. */
const NAVY = {
  ...BRUTAL_SANG,
  page: '#0E155E',
  hover: '#1F2A80',
  lineOnPage: '#2C3890',
  onPage: '#EEF1FC',
  onPageSoft: '#C9D0F2',
  onPageMuted: '#A3ADE0',
  onPageLink: '#A9BCF3',
};

const PALETTES = [
  ['Sáng', SANG],
  ['Tối', TOI],
  ['Chibi S', CHIBI_SANG],
  ['Chibi T', CHIBI_TOI],
  ['Glass S', GLASS_SANG],
  ['Glass T', GLASS_TOI],
  ['Café S', CAFE_SANG],
  ['Café T', CAFE_TOI],
  ['Quầy gỗ', QUAY_GO],
  ['Brutal S', BRUTAL_SANG],
  ['Brutal T', BRUTAL_TOI],
  ['Navy', NAVY],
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
  ['on-accent / brand-vivid', 'Chữ trên panel đăng nhập', (p) => [p.onAccent, p.brandVivid], 4.5],
  ['success / surface', 'Chữ trạng thái thành công', (p) => [p.success, p.surface], 4.5],
  ['danger / surface', 'Chữ trạng thái lỗi', (p) => [p.danger, p.surface], 4.5],
  ['surface / ink', 'Chữ trong tooltip (nền đảo màu)', (p) => [p.surface, p.ink ?? p.text], 4.5],
  ['success / success-soft', 'Huy hiệu xanh, viên đếm Thư viện', (p) => [p.success, p.successSoft], 4.5],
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
  ['on-accent / accent', 'Chữ trên nền vàng nhấn', (p) => [p.onAccent, p.accent], 4.5],
  ['on-accent / rank-silver', 'Chữ trên huy hiệu hạng nhì', (p) => [p.onAccent, p.rankSilver], 4.5],
  ['on-accent / rank-bronze', 'Chữ trên huy hiệu hạng ba', (p) => [p.onAccent, p.rankBronze], 4.5],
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
console.log('BẢNG ĐỐI CHIẾU TƯƠNG PHẢN — Cổ điển (Sáng/Tối), Chibi (S/T), Chibi Glass (S/T), Quán cà phê (S/T, quầy gỗ), Neo Brutal (S/T, navy)');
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

// R26 — theme SÁNG: chữ trên mọi nền nhạt phải đậm hơn mức AA tối thiểu. 4.5:1 đạt chuẩn
// nhưng chữ 11–14px trên nền pastel vẫn nhạt nhoà, nên nâng ngưỡng riêng cho nhóm này.
const NEN_NHAT = ['surface', 'sunken', 'brandSoft', 'accentSoft', 'successSoft', 'dangerSoft', 'skySoft', 'blushSoft', 'rankSilverSoft', 'rankBronzeSoft'];
const CHU_NEN_NHAT = [['textSoft', 8.5], ['textMuted', 6.5], ['brandStrong', 7], ['accentInk', 6], ['success', 6], ['danger', 6]];
const SANG_PALETTES = PALETTES.filter(([n]) => ['Sáng', 'Chibi S', 'Glass S', 'Café S', 'Brutal S'].includes(n));

console.log('\n' + '─'.repeat(WIDTH));
console.log('Chữ trên nền nhạt, theme sáng — tỷ lệ THẤP NHẤT qua mọi nền nhạt');
console.log('Chữ'.padEnd(62) + SANG_PALETTES.map(([n]) => n.padStart(9)).join('') + '  Ngưỡng');
for (const [fg, min] of CHU_NEN_NHAT) {
  const values = SANG_PALETTES.map(([, p]) => Math.min(...NEN_NHAT.map((bg) => cr(p[fg], p[bg]))));
  if (values.some((v) => v < min)) fail += 1;
  console.log(fg.padEnd(62) + values.map((v) => (v.toFixed(2) + (v >= min ? '✓' : '✗')).padStart(9)).join('') + '  ' + min);
}
for (const [fg, min] of [['onPageSoft', 7], ['onPageMuted', 6]]) {
  const values = SANG_PALETTES.map(([, p]) => cr(p[fg], p.page));
  if (values.some((v) => v < min)) fail += 1;
  console.log(`${fg} / page`.padEnd(62) + values.map((v) => (v.toFixed(2) + (v >= min ? '✓' : '✗')).padStart(9)).join('') + '  ' + min);
}

// R24 — thang lịch hoạt động phải có độ sáng biến thiên đơn điệu
console.log('\n' + '─'.repeat(WIDTH));
for (const [che, p] of PALETTES.filter(([n]) => !n.startsWith('Glass') && n !== 'Quầy gỗ' && n !== 'Navy')) {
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
  for (const [che, p] of PALETTES.filter(([n]) => !n.startsWith('Glass') && n !== 'Quầy gỗ' && n !== 'Navy')) {
    console.log(`\n/* ---- ${che} ---- */`);
    for (const [k, v] of Object.entries(p)) {
      if (k === 'cal') { p.cal.forEach((c, i) => console.log(`--cal-${i}: ${c};`)); continue; }
      const name = k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      console.log(`--${name}: ${ch(v)}; /* ${v} */`);
    }
  }
}
