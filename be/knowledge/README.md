# Kho tri thức của Trợ lý AI

Mỗi tệp `.md` trong thư mục này (trừ README) là một tài liệu trợ lý được phép tin và trích
dẫn. Tệp được tách theo tiêu đề `##`/`###` thành đoạn, đánh chỉ mục vào bảng
`ai_knowledge_chunks` mỗi lần backend khởi động, hoặc ngay bằng:

```powershell
pnpm --filter @enghabit/be db:ai-index
```

## Phần đầu bắt buộc

```markdown
---
title: Tên tài liệu
category: SYSTEM_GUIDE        # SYSTEM_GUIDE | FAQ | GRAMMAR | VOCABULARY | LEARNING_METHOD
route: /review                # tuỳ chọn — màn hình liên quan
---
```

## Quy tắc

- **Chỉ viết điều đúng với ứng dụng đang chạy.** Trợ lý coi mọi thứ ở đây là sự thật và
  hướng dẫn người dùng theo đúng câu chữ. Đổi giao diện/luật nghiệp vụ thì sửa tệp ở đây
  trong cùng commit.
- Nhãn nút, tên màn hình viết **giống hệt** giao diện tiếng Việt.
- Không đưa nội dung do người dùng soạn vào đây — kho này là nguồn trợ lý TIN.
- Mỗi mục `##` nên tự đứng được một mình: trợ lý có thể chỉ nhận đúng một mục.
