import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Không dùng 5173 (mặc định của Vite): mọi dự án Vite khác trên máy cũng tranh cổng đó.
    port: 5180,
    /*
      Cổng bận thì DỪNG với lỗi rõ ràng, không tự nhảy sang 5174. Tự nhảy thì người dùng vẫn
      mở `localhost:5180` theo thói quen và thấy một app khác (hoặc bản cũ còn chạy ở cửa sổ
      khác) — trông y như "kéo code về mà giao diện không đổi".
    */
    strictPort: true,
    proxy: {
      // Gọi API qua đường dẫn tương đối trong dev để không phải xử lý CORS/cookie khác origin.
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      // Socket.IO của tin nhắn. `ws: true` là bắt buộc — thiếu thì proxy chỉ chuyển HTTP và
      // socket kẹt ở long-polling, tin vẫn tới nhưng chậm hơn hẳn.
      '/socket.io': { target: 'http://localhost:4000', changeOrigin: true, ws: true },
    },
  },
});
