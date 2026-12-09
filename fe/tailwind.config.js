/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Font, bo góc và bóng thẻ đọc từ token của theme (index.css) — theme Chibi đổi
      // sang font tròn nét và góc bo lớn hơn mà không component nào phải sửa class.
      // Giá trị của theme Cổ điển bằng đúng mặc định của Tailwind.
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      borderRadius: {
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-2xl)',
      },
      colors: {
        // Màu ngữ nghĩa theo VAI TRÒ. Component dùng các tên này thay vì slate-*,
        // nhờ vậy đổi sáng/tối chỉ cần đổi token trong index.css.
        // <alpha-value> cho phép dùng biến thể độ mờ như bg-brand/20, text-soft/70.
        page: 'rgb(var(--page) / <alpha-value>)',
        surface: {
          DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
          raised: 'rgb(var(--surface-raised) / <alpha-value>)',
        },
        sunken: 'rgb(var(--sunken) / <alpha-value>)',
        hover: 'rgb(var(--hover) / <alpha-value>)',
        line: {
          DEFAULT: 'rgb(var(--line) / <alpha-value>)',
          strong: 'rgb(var(--line-strong) / <alpha-value>)',
          control: 'rgb(var(--line-control) / <alpha-value>)',
          // Viền của khung app, nằm trên nền hệ thống chứ không trên thẻ
          page: 'rgb(var(--line-on-page) / <alpha-value>)',
        },
        // Chữ TRONG THẺ (nền sáng ở chế độ sáng)
        content: {
          DEFAULT: 'rgb(var(--text) / <alpha-value>)',
          soft: 'rgb(var(--text-soft) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)',
        },
        // Chữ TRÊN NỀN HỆ THỐNG — nền mận tối nên bộ này sáng, ngược với content
        'on-page': {
          DEFAULT: 'rgb(var(--on-page) / <alpha-value>)',
          soft: 'rgb(var(--on-page-soft) / <alpha-value>)',
          muted: 'rgb(var(--on-page-muted) / <alpha-value>)',
          link: 'rgb(var(--on-page-link) / <alpha-value>)',
        },
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          strong: 'rgb(var(--brand-strong) / <alpha-value>)',
          soft: 'rgb(var(--brand-soft) / <alpha-value>)',
          vivid: 'rgb(var(--brand-vivid) / <alpha-value>)',
          // Nền nút chính khi rê chuột — sáng hơn brand một bậc, chữ on-brand vẫn đọc được
          hover: 'rgb(var(--brand-hover) / <alpha-value>)',
        },
        // Màu TRANG TRÍ của theme (hoa giấy, đốm nền, nền băng chào). Không dùng làm chữ.
        blush: {
          DEFAULT: 'rgb(var(--blush) / <alpha-value>)',
          soft: 'rgb(var(--blush-soft) / <alpha-value>)',
        },
        sky: {
          DEFAULT: 'rgb(var(--sky) / <alpha-value>)',
          soft: 'rgb(var(--sky-soft) / <alpha-value>)',
        },
        mint: 'rgb(var(--mint) / <alpha-value>)',
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          ink: 'rgb(var(--accent-ink) / <alpha-value>)',
          soft: 'rgb(var(--accent-soft) / <alpha-value>)',
        },
        ink: 'rgb(var(--ink) / <alpha-value>)',
        'on-fill': 'rgb(var(--on-fill) / <alpha-value>)',
        'on-brand': 'rgb(var(--on-brand) / <alpha-value>)',
        // Chữ trên nền vàng nhấn, huy hiệu hạng, panel đăng nhập — tách khỏi on-brand (xem index.css)
        'on-accent': 'rgb(var(--on-accent) / <alpha-value>)',
        success: {
          DEFAULT: 'rgb(var(--success) / <alpha-value>)',
          soft: 'rgb(var(--success-soft) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--danger) / <alpha-value>)',
          soft: 'rgb(var(--danger-soft) / <alpha-value>)',
        },
        // Huy chương bạc/đồng cho hạng nhì/ba ở bảng xếp hạng — xem index.css.
        rank: {
          silver: {
            DEFAULT: 'rgb(var(--rank-silver) / <alpha-value>)',
            soft: 'rgb(var(--rank-silver-soft) / <alpha-value>)',
          },
          bronze: {
            DEFAULT: 'rgb(var(--rank-bronze) / <alpha-value>)',
            soft: 'rgb(var(--rank-bronze-soft) / <alpha-value>)',
          },
        },
        series: {
          vocab: 'var(--series-vocab)',
          flashcard: 'var(--series-flashcard)',
          quiz: 'var(--series-quiz)',
          habit: 'var(--series-habit)',
        },
      },
      boxShadow: {
        // Bóng nhẹ, nhiều lớp — tránh cảm giác "hộp nổi" thô của shadow mặc định.
        // Nền tối gần như không thấy bóng nên chế độ đó dựa vào viền để tách lớp.
        // Giá trị nằm ở token --shadow-card* vì mỗi theme một kiểu bóng (xem index.css).
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
      },
      keyframes: {
        'slide-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        // Vào màn hình: dịch lên kèm mờ dần, dùng cho từng phần tử của form
        'enter-up': { from: { opacity: '0', transform: 'translateY(14px)' }, to: { opacity: '1', transform: 'none' } },
        // Khối màu trôi chậm ở nền panel thương hiệu.
        // Chỉ animate transform để trình duyệt chạy trên GPU, không gây giật.
        'drift-a': {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(40px, -30px) scale(1.1)' },
          '66%': { transform: 'translate(-25px, 25px) scale(0.95)' },
        },
        'drift-b': {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(-35px, 30px) scale(1.08)' },
          '66%': { transform: 'translate(30px, -20px) scale(0.94)' },
        },
        // Chuyển trang: mờ dần lên kèm nhích nhẹ. KHÔNG giữ trạng thái cuối (không `both`):
        // transform còn sót lại trên khung trang sẽ nhốt mọi hộp thoại `fixed` bên trong.
        'page-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        // Hộp thoại mở ra: phóng nhẹ từ 96% kèm mờ dần
        'scale-in': { from: { opacity: '0', transform: 'scale(0.96)' }, to: { opacity: '1', transform: 'none' } },
        // Đáp án đúng: nảy lên một nhịp
        pop: {
          '0%': { transform: 'scale(1)' },
          '45%': { transform: 'scale(1.04)' },
          '100%': { transform: 'scale(1)' },
        },
        // Đáp án sai: lắc ngang ngắn — đủ để thấy, không đủ để chóng mặt
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-5px)' },
          '40%, 80%': { transform: 'translateX(5px)' },
        },
        // Thông báo nổi trượt vào từ mép phải, rời đi bằng mờ dần kèm trượt ngược ra
        'toast-in': { from: { opacity: '0', transform: 'translateX(24px)' }, to: { opacity: '1', transform: 'none' } },
        'toast-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateX(24px)' } },
        // Thanh tiến độ chạy từ 0 tới giá trị lúc vừa hiện
        'bar-grow': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        // Nhịp đập nhẹ cho biểu tượng ngọn lửa streak
        'pulse-soft': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.06)' },
        },
      },
      animation: {
        'slide-up': 'slide-up 200ms ease-out',
        'fade-in': 'fade-in 150ms ease-out',
        'enter-up': 'enter-up 500ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'drift-a': 'drift-a 18s ease-in-out infinite',
        'drift-b': 'drift-b 22s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
        'page-in': 'page-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'scale-in': 'scale-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'toast-in': 'toast-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'toast-out': 'toast-out 200ms ease-in forwards',
        pop: 'pop 320ms cubic-bezier(0.3, 0, 0.3, 1)',
        shake: 'shake 360ms ease-in-out',
        'bar-grow': 'bar-grow 700ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
    },
  },
  plugins: [],
};
