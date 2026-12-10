# 19. Trợ lý AI

> **Màn hình:** `/assistant`; khung chat nổi `AssistantWidget` · **Module BE:** `ai` ·
> **Cờ tính năng:** `AI_ASSISTANT` · **Ai dùng:** người học · **Đặc tả sâu:** `docs/tro-ly-ai.md`
>
> **Đang tạm ẩn trên giao diện:** mục "Trợ lý AI" trong sidebar và khung chat nổi trong `AppLayout`
> được comment `TẠM ẨN`. Route `/assistant` và toàn bộ API vẫn chạy — gõ thẳng URL vẫn vào được.

## 1. Mục đích

Trợ lý "Bé Habit" trả lời ba loại câu hỏi bằng tiếng Việt: kiến thức tiếng Anh (từ vựng, ngữ pháp,
kỹ năng), cách dùng ứng dụng, và **phân tích tiến độ thật của chính người hỏi** (đã học bao nhiêu,
mục tiêu tới đâu, thẻ nào hay sai). Đây là agent có công cụ, không phải chatbot trả lời soạn sẵn.

## 2. Nghiệp vụ và logic

### 2.1. Năm quy tắc an toàn

1. **Danh tính chỉ đến từ access token.** Công cụ nhận `ctx.userId`; schema đối số luôn `.strict()`
   và không có trường id người dùng nào — mô hình không thể hỏi dữ liệu của người khác.
   `tool-registry.test.ts` kiểm điều này trên toàn bộ công cụ thật.
2. **Công cụ gọi service có sẵn** của module tương ứng, nên đi qua đúng lớp kiểm quyền (vd
   `readableSetWhere` của Thư viện). Mỗi công cụ khai `requires` theo cờ tính năng; tính năng tắt thì
   công cụ không được đưa cho mô hình. Không công cụ nào nhận SQL hay mã.
3. **Số liệu do backend lấy sẵn.** Khi câu hỏi cần tiến độ, agent gọi trước các công cụ cần thiết
   (`plannedPrefetch`) rồi mới hỏi mô hình. Kết quả công cụ có trường `tomTat` (câu tóm tắt tính sẵn) —
   mô hình nhỏ hay tự đặt ra con số.
4. **Kho tri thức là các tệp `be/knowledge/*.md`** đã duyệt, đi theo git. Bảng `ai_knowledge_chunks`
   chỉ là chỉ mục, đồng bộ lúc server khởi động. Không nạp nội dung người dùng soạn vào đó.
5. **Không ghi `activity_logs`** (hỏi trợ lý không phải học). Ghi nhớ dài hạn chỉ khi người học **nói
   rõ** muốn ghi, và xoá được ở `/assistant`. Câu trả lời vẽ bằng `MarkdownMessage` — không dùng
   `dangerouslySetInnerHTML`.

### 2.2. Cấu hình và giới hạn

- `LLM_PROVIDER` = `none` (mặc định) / `ollama` / `openai` (mọi máy chủ tương thích OpenAI). Kèm
  `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_EMBEDDING_MODEL` (tuỳ chọn), `LLM_TIMEOUT_MS`,
  `LLM_MAX_OUTPUT_TOKENS`, `LLM_CONTEXT_TOKENS`, `LLM_TEMPERATURE`.
- `none` thì mọi lượt hỏi trả **503** `AI_NOT_CONFIGURED` ("chưa được cấu hình"), server không sập.
- Giới hạn tần suất theo người (`AiRateLimiter`): `AI_RATE_LIMIT_PER_MINUTE` (mặc định 6) và
  `AI_RATE_LIMIT_PER_DAY` (mặc định 150); vượt thì 429. Mỗi người chỉ có **một câu đang trả lời** tại một thời điểm — hỏi tiếp khi câu trước chưa xong cũng nhận 429.

### 2.3. Một lượt hỏi đi qua những bước nào

1. **Chuẩn bị** (`prepareChat`): kiểm có nhà cung cấp, lấy suất giới hạn tần suất, tạo hoặc mở hội
   thoại (hội thoại của người khác là 404), ghi câu hỏi vào `ai_messages`, nạp tối đa 20 tin gần nhất
   làm lịch sử. Hỗ trợ "tạo lại" câu trả lời cho câu hỏi cuối.
2. **Nhận diện ý định** (`detectIntents`): so khớp từ khoá trên văn bản đã bỏ dấu, ra một hay nhiều
   `AiIntent` (hỏi từ vựng, ngữ pháp, phân tích tiến độ, hướng dẫn dùng app, ngoài phạm vi…). Câu xã
   giao hoặc ngoài phạm vi (thời tiết, bóng đá, viết code…) thì không tìm tài liệu, không đưa công cụ,
   chỉ trả lời ngắn.
3. **Tìm tri thức (RAG)** (`searchKnowledge`): BM25 trên các đoạn của kho tri thức, cộng tìm theo vector
   nếu có mô hình embedding, gộp bằng RRF. Các ngưỡng lọc (điểm BM25 tối thiểu, điểm tương đối so với đoạn tốt nhất, độ phủ từ khoá, cosine) để
   không nhét tài liệu lạc đề. Kho tri thức lỗi thì vẫn trả lời, chỉ thiếu nguồn.
4. **Lấy số liệu trước** (`plannedPrefetch`) nếu ý định cần dữ liệu học: tóm tắt học tập (hoặc báo cáo
   "tuần trước/tháng trước/hôm qua"), tiến độ mục tiêu, tình trạng ôn tập.
5. **Vòng công cụ** (`runAgent`): mô hình được gọi thêm công cụ, tối đa **4 vòng / 8 lượt gọi**, mỗi
   lượt 15 giây, kết quả cắt ở 6.000 ký tự.
6. **Lưu** (`completeChat`): ghi câu trả lời vào `ai_messages` kèm nguồn trích dẫn và công cụ đã dùng,
   cập nhật mốc của hội thoại, gợi ý câu hỏi tiếp theo (`suggestFollowUps`).

Lối chính là **SSE** `POST /ai/chat/stream`. Các sự kiện: `start` → `status` (đang nghĩ / đang dùng
công cụ / đang trả lời) và `delta` (từng mẩu chữ) → `done` hoặc `error`. Cứ 15 giây gửi một dòng
`: ping` để kết nối không bị cắt. Người dùng đóng tab thì yêu cầu tới mô hình bị huỷ.

### 2.4. Công cụ

| Nhóm | Công cụ | Cờ cần bật | Đọc gì |
| --- | --- | --- | --- |
| Nội dung | `search_study_sets`, `get_study_set`, `lookup_word_in_my_sets` | `VOCABULARY` | Bộ thẻ và thẻ người học được đọc |
| Học tập | `get_learning_summary` | — | Tổng hợp hoạt động, chuỗi, cấp độ |
| Học tập | `get_learning_report` | `REPORT` | Báo cáo theo khoảng ngày |
| Học tập | `get_goals_progress` | `GOALS` | Tiến độ mục tiêu đang theo dõi |
| Học tập | `get_habits_status` | `HABITS` | Thói quen và trạng thái hôm nay |
| Học tập | `get_review_status`, `get_recent_mistakes` | `VOCABULARY` | Thẻ tới hạn, thẻ hay sai |
| Hệ thống | `get_app_features` | — | Tính năng nào đang bật |
| Hệ thống | `search_knowledge` | — | Kho tri thức |
| Hệ thống | `save_learner_memory` | — | Ghi một ghi nhớ (LEVEL/GOAL/INTEREST/PREFERENCE), tối đa 20 mỗi người |

## 3. Dữ liệu

| Bảng | Vai trò |
| --- | --- |
| `ai_conversations` | Hội thoại của người học: tiêu đề, mốc cập nhật |
| `ai_messages` | Từng tin: vai trò `USER`/`ASSISTANT`, nội dung, nguồn, công cụ đã dùng, ý định |
| `ai_learner_memories` | Ghi nhớ dài hạn (loại + một câu), tối đa 20 |
| `ai_knowledge_chunks` | Chỉ mục kho tri thức: đoạn văn, tiêu đề, đường dẫn màn hình, vector (nếu có) |
| Đọc qua công cụ | `activity_logs`, `user_streaks`, `goals`, `habits`, `topics`, `vocabularies`, `user_vocab_progress`, `card_reviews`, `feature_flags` |

Kho tri thức gốc: `be/knowledge/` gồm `faq.md` và bốn thư mục `he-thong/` (hướng dẫn dùng app),
`ngu-phap/`, `phuong-phap/`, `tu-vung/`.

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /ai/health` | Đã cấu hình nhà cung cấp chưa, gọi được không, tên mô hình |
| `POST /ai/chat/stream` | Hỏi, nhận câu trả lời dạng SSE |
| `POST /ai/chat` | Hỏi, nhận nguyên câu trả lời (không stream) |
| `GET /ai/conversations`, `GET /ai/conversations/:id` | Danh sách / chi tiết hội thoại |
| `DELETE /ai/conversations`, `DELETE /ai/conversations/:id` | Xoá tất cả / một hội thoại |
| `GET /ai/memories`, `DELETE /ai/memories`, `DELETE /ai/memories/:id` | Xem / xoá ghi nhớ |

Mount: `api.use('/ai', requireAuth, requireFeature(AI_ASSISTANT), aiRoutes)`; router gắn thêm
`requireRole(USER)`.

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/ai/ai.routes.ts` | Endpoint `/ai/*`, `requireRole(USER)`, validate Zod |
| `be/src/modules/ai/ai.controller.ts` | `chat` (JSON) và `chatStream` (mở SSE, gửi sự kiện, ping 15 giây, huỷ khi đóng kết nối); các handler hội thoại, ghi nhớ, health |
| `be/src/modules/ai/ai.service.ts` | `prepareChat`, `completeChat` (gọi `runAgent`, lưu câu trả lời), `listConversations`, `getConversation`, `deleteConversation`, `clearConversations`, `getHealth` |
| `be/src/modules/ai/ai.rate-limit.ts` | `AiRateLimiter` — một câu đang chạy mỗi người, giới hạn theo phút và theo ngày |
| `be/src/modules/ai/agent/agent.ts` | `runAgent` (RAG → prefetch → vòng công cụ), `plannedPrefetch`, `trimHistory`, các trần vòng/lượt/thời gian |
| `be/src/modules/ai/agent/intent.ts` | `detectIntents`, `needsLearningData` — nhận diện ý định bằng từ khoá |
| `be/src/modules/ai/agent/system-prompt.ts` | `buildSystemPrompt` (vai "Bé Habit", luật trả lời), `buildKnowledgeBlock` |
| `be/src/modules/ai/agent/suggestions.ts` | `suggestFollowUps` — câu hỏi gợi ý tiếp theo |
| `be/src/modules/ai/agent/text-normalize.ts` | Bỏ dấu, tách từ, từ dừng, bigram |
| `be/src/modules/ai/llm/llm.factory.ts` | `getLlmProvider` theo `LLM_PROVIDER` (`null` khi `none`) |
| `be/src/modules/ai/llm/ollama.provider.ts`, `openai.provider.ts`, `llm-http.ts`, `llm.types.ts` | Hai nhà cung cấp mô hình, lớp HTTP chung (timeout, stream), kiểu dữ liệu |
| `be/src/modules/ai/rag/knowledge.service.ts` | `syncKnowledge` (đọc `be/knowledge`, cắt đoạn, đồng bộ bảng chỉ mục, sinh vector), `searchKnowledge` |
| `be/src/modules/ai/rag/chunker.ts`, `bm25.ts` | Cắt tệp Markdown thành đoạn ≤ 1.200 ký tự; chấm điểm BM25, cosine |
| `be/src/modules/ai/memory/memory.service.ts` | `listMemories`, `addMemory` (trần 20), `deleteMemory`, `clearMemories` |
| `be/src/modules/ai/tools/tool-registry.ts`, `tool.types.ts` | `ALL_TOOLS`, `createToolRegistry` (lọc theo cờ, kiểm đối số) |
| `be/src/modules/ai/tools/content.tools.ts`, `learning.tools.ts`, `system.tools.ts` | Định nghĩa công cụ ở mục 2.4, mỗi công cụ gọi service của module tương ứng |
| `be/src/scripts/ai-index.ts` | Lệnh `db:ai-index` — đồng bộ kho tri thức bằng tay |
| `be/src/server.ts` | Gọi `syncKnowledge` lúc khởi động, không chờ |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/ai/components/AssistantPage.tsx` | Trang `/assistant` (bọc `Gated` theo `AI_ASSISTANT`): danh sách hội thoại, khung chat, quản lý ghi nhớ |
| `fe/src/features/ai/components/AssistantChat.tsx` | Khung chat dùng chung cho trang và khung nổi: tin nhắn, trạng thái "đang dùng công cụ…", nguồn, câu gợi ý, ô nhập |
| `fe/src/features/ai/components/AssistantWidget.tsx` | Khung chat nổi góc màn hình (đang tạm ẩn) |
| `fe/src/features/ai/components/MarkdownMessage.tsx` | Vẽ Markdown của câu trả lời bằng phần tử React, không chèn HTML thô |
| `fe/src/features/ai/ai.api.ts` | Hàm gọi REST; `streamChat` đọc SSE bằng `fetch` + `ReadableStream` (axios không đọc stream được), `AiRequestError` |
| `fe/src/features/ai/ai.hooks.ts` | `aiKeys`; `useAiHealth`, `useAiConversations`, `useAiMemories`, các hook xoá; `useAssistantChat` — giữ danh sách tin, ghép `delta`, theo dõi pha, huỷ giữa chừng |
| `fe/src/features/ai/ai.store.ts` | `useAssistantStore` (Zustand, chỉ trong bộ nhớ) — hội thoại đang mở dùng chung giữa khung nổi và trang, khung nổi đóng/mở |
| `fe/src/features/ai/ai.labels.ts` | `aiLabel` — dịch nhãn trạng thái/công cụ do BE gửi |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/ai.schema.ts` | `AiIntent`, `aiChatRequestSchema` (≤ 4.000 ký tự, ngữ cảnh trang đang mở), `aiConversationQuerySchema`, `AiMemoryKind`; kiểu `AiMessageDto`, `AiHealth`, `AiStreamEvent` |
| `shared/src/constants/features.ts` | `FeatureKey.AI_ASSISTANT` và các cờ mà công cụ `requires` |

## 8. Luồng lấy dữ liệu

### 8.1. Hỏi "Tuần này mình học thế nào?"

1. `AssistantChat` → `useAssistantChat().send()` → `streamChat` → `POST /ai/chat/stream` kèm token.
2. `prepareChat` ghi câu hỏi; controller gửi sự kiện `start`.
3. `detectIntents` ra `PROGRESS_ANALYSIS` → `plannedPrefetch` gọi `get_learning_summary`,
   `get_goals_progress`, `get_review_status` với `ctx.userId` lấy từ token. Mỗi công cụ gọi service của
   `statistics`/`goals`/`study`, các service này đọc `activity_logs` theo `local_date`.
4. Kết quả (kèm `tomTat`) đưa vào hội thoại gửi mô hình; mô hình trả chữ dần → sự kiện `delta`.
5. `completeChat` lưu câu trả lời → sự kiện `done` → FE thay tin tạm bằng tin đã lưu, làm mới
   `aiKeys.conversations`.

### 8.2. Đồng bộ kho tri thức

1. Server khởi động → `syncKnowledge()` đọc mọi `be/knowledge/**/*.md`.
2. `chunker` cắt theo tiêu đề; so với `ai_knowledge_chunks` để thêm đoạn mới, xoá đoạn cũ.
3. Có `LLM_EMBEDDING_MODEL` thì sinh vector cho đoạn mới. Sau đó `searchKnowledge` đọc bảng này.

## 9. Liên quan

Công cụ đọc dữ liệu của [03](03-thu-vien-bo-the.md), [04](04-hoc-on-tap-noi-tu.md),
[06](06-tong-quan-thong-ke-bao-cao.md), [07](07-muc-tieu.md), [08](08-thoi-quen.md). Bật/tắt bằng
[20](20-quan-ly-tinh-nang.md).
