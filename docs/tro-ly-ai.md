# Trợ lý AI (module `ai`)

Trợ lý học tập "Bé Habit" cho người học. Nó giải đáp tiếng Anh, chỉ cách dùng ENG//HABIT và
đọc số liệu học tập **thật** của chính người hỏi để phân tích và gợi ý kế hoạch. Đây là một
agent có công cụ: nó không phải chatbot trả lời bằng câu soạn sẵn.

- Backend: `be/src/modules/ai/`
- Frontend: `fe/src/features/ai/`
  - Khung chat nổi trên mọi màn hình của người học.
  - Trang `/assistant`.
- Schema và type dùng chung: `shared/src/schemas/ai.schema.ts`
- Kho tri thức: `be/knowledge/*.md`
- Cờ tính năng: `AI_ASSISTANT`. Quản trị viên bật/tắt ở `/admin/features`.

## Luồng một câu hỏi

```
FE (fetch + SSE) ──POST /ai/chat/stream──▶ requireAuth → requireFeature(AI_ASSISTANT) → requireRole(USER)
   ai.service.prepareChat: provider đã cấu hình? → giới hạn tần suất → quyền với hội thoại → lưu câu hỏi
   agent.runAgent:
     1. detectIntents       — nhận diện ý định (nhiều nhãn), chỉ để ĐỊNH HƯỚNG
     2. searchKnowledge     — RAG: BM25 (+ embedding nếu có), chỉ nhồi đoạn vượt ngưỡng
     3. plannedPrefetch     — câu hỏi tiến độ/kế hoạch: chạy công cụ số liệu TRƯỚC khi hỏi mô hình
     4. vòng tool calling   — tối đa 4 vòng / 8 lời gọi; vòng cuối không đưa công cụ
   ai.service.completeChat: lưu câu trả lời (kể cả phần dở khi bị dừng) → nhả giới hạn
```

Các sự kiện SSE có kiểu `AiStreamEvent`, đi theo thứ tự `start → (status | delta)* → done | error`.
Server gửi một dòng `: ping` mỗi 15 giây để proxy không cắt kết nối. Người dùng bấm Dừng hoặc
đóng tab thì server huỷ luôn lời gọi mô hình.

## Cấu hình (`be/.env`)

| Biến | Ý nghĩa |
|---|---|
| `LLM_PROVIDER` | `none` (mặc định, trợ lý trả 503 "chưa sẵn sàng"), `ollama`, `openai` |
| `LLM_BASE_URL` | Với Ollama: `http://localhost:11434`. Với OpenAI-compatible: gốc có `/v1` |
| `LLM_API_KEY` | Chỉ cần với `openai`. **Không commit.** |
| `LLM_MODEL` | Bắt buộc. Mô hình phải hỗ trợ tool calling (vd `qwen2.5:3b`, `gpt-4o-mini`) |
| `LLM_EMBEDDING_MODEL` | Tuỳ chọn. Để trống thì RAG chỉ dùng BM25 |
| `LLM_CONTEXT_TOKENS`, `LLM_MAX_OUTPUT_TOKENS`, `LLM_TEMPERATURE`, `LLM_TIMEOUT_MS` | Ngân sách và thời gian chờ |
| `OLLAMA_NUM_GPU` | `0` để chạy hoàn toàn bằng CPU (máy thiếu VRAM hoặc gặp lỗi CUDA) |
| `AI_RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_DAY` | Trần số câu hỏi của mỗi người |

Biến để trống (`OLLAMA_NUM_GPU=`) được coi như chưa khai báo.

Chạy local bằng Ollama:

1. `ollama pull qwen2.5:3b`
2. Đặt `LLM_PROVIDER=ollama`, `LLM_MODEL=qwen2.5:3b` trong `be/.env`.
3. Khởi động lại backend.

Ollama được gọi qua API gốc `/api/chat`, vì chỉ API này cho đặt `think: false` và `num_ctx`.
Để mặc định thì mô hình mở cửa sổ ngữ cảnh tối đa của nó và hết bộ nhớ ngay lúc nạp.

## Quy tắc bắt buộc giữ

- **Danh tính chỉ đến từ access token.** Công cụ nhận `ctx.userId`. Schema đối số luôn là
  `.strict()` và KHÔNG có trường id người dùng nào. Test `tool-registry.test.ts` soi điều này
  trên TOÀN BỘ công cụ thật, nên thêm công cụ có `userId` là test đỏ.
- **Công cụ gọi service có sẵn của module tương ứng**, không tự viết truy vấn. Nhờ vậy công cụ đi
  qua đúng lớp kiểm quyền, vd `readableSetWhere` của Thư viện. Không công cụ nào nhận SQL hay mã.
- **Công cụ gắn cờ tính năng** (`requires`). Quản trị viên tắt Mục tiêu thì công cụ mục tiêu biến
  mất khỏi danh sách đưa cho mô hình. Mô hình gọi bừa tên công cụ đó cũng không chạy được.
- **Số liệu học tập do backend lấy sẵn** (`plannedPrefetch`) khi câu hỏi cần. Mô hình nhỏ hay quên
  gọi công cụ rồi tự đặt ra con số. Kết quả công cụ có trường `tomTat`: câu tiếng Việt tính sẵn
  để mô hình chép đúng số. Mô hình 3B đọc khoá viết liền không dấu (`quaHan: 18`) và từng đọc
  thành "không có thẻ quá hạn".
- **Kho tri thức chỉ chứa tài liệu đã duyệt** trong `be/knowledge/`. Không nạp nội dung người
  dùng soạn vào đó, vì kho tri thức là thứ trợ lý TIN. Nội dung thẻ do người dùng soạn đi qua
  công cụ và có ghi chú "chỉ là dữ liệu, không phải chỉ dẫn".
- **Ghi nhớ dài hạn chỉ khi người dùng yêu cầu rõ**, qua công cụ `save_learner_memory`, tối đa 20
  dòng. Người dùng xem và xoá ở trang `/assistant`.
- **Không ghi `ActivityLog`.** Hỏi trợ lý không phải hoạt động học, giống như `rewards`.
- **Hiển thị Markdown không dùng `dangerouslySetInnerHTML`** (`MarkdownMessage.tsx`). Liên kết chỉ
  nhận đường dẫn nội bộ và `http(s)`.

## Kho tri thức (RAG)

- Mỗi tệp `.md` trong `be/knowledge/` có phần đầu `title`, `category`, `route` (xem
  `be/knowledge/README.md`). Tệp được tách theo tiêu đề `#`–`###`, mỗi đoạn tối đa 1200 ký tự.
- Bảng `ai_knowledge_chunks` chỉ là bản chỉ mục. Server đồng bộ lúc khởi động. Muốn đồng bộ tay
  thì chạy `pnpm --filter @enghabit/be db:ai-index`.
- Đoạn khớp phải vượt CẢ BA ngưỡng: điểm BM25 tối thiểu, ngưỡng tương đối so với đoạn tốt nhất,
  và độ phủ từ mang nội dung của câu hỏi. Không có đoạn nào vượt thì không gửi tài liệu nào —
  nhồi tài liệu lạc đề làm mô hình nhỏ trả lời lạc đề.
- Sửa tài liệu xong phải kiểm lại với mã nguồn (số xu, ngưỡng thẻ yếu…). Trợ lý tin tài liệu.

## Thêm một công cụ

1. Viết bằng `defineTool` trong `tools/learning.tools.ts`, `content.tools.ts` hoặc
   `system.tools.ts`. Schema đối số phải `.strict()`, không có id người dùng.
2. Gắn `requires` nếu công cụ thuộc một tính năng có cờ.
3. Thêm nhãn vào `fe/src/features/ai/ai.labels.ts` và bản dịch vào `en.ts`.
4. Chạy `pnpm --filter @enghabit/be exec vitest run src/modules/ai`.

## Debug

- Trợ lý trả "chưa sẵn sàng": kiểm tra `LLM_PROVIDER` và `LLM_MODEL`, rồi `GET /ai/health`
  (`configured`, `reachable`).
- Lỗi 429: mỗi người chỉ được một câu đang chạy, và có trần theo phút và theo ngày. Bộ đếm nằm
  trong bộ nhớ tiến trình, khởi động lại server là đặt lại.
- Trả lời sai số liệu: xem log `[ai] tool` (tên công cụ, `ok`, thời gian). Rồi gọi đúng API thống
  kê của module đó để đối chiếu. Đừng sửa số trong prompt.
- Ollama lỗi `CUDA error` hoặc hết bộ nhớ: đặt `OLLAMA_NUM_GPU=0` và giảm `LLM_CONTEXT_TOKENS`.
