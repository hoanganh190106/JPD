---
name: planning-with-files
description: Lưu và duy trì kế hoạch, phát hiện kỹ thuật và tiến độ qua nhiều phiên làm việc bằng 3 file chuẩn (task_plan.md, findings.md, progress.md).
---

# Planning With Files (Persistent Multi-Session Workflow)

Khi thực hiện tác vụ phức tạp kéo dài nhiều bước hoặc nhiều phiên chat, quản lý ngữ cảnh bằng 3 file Markdown trong thư mục làm việc hoặc scratch:

1. **`task_plan.md`**: Mục tiêu tổng thể, danh sách pha (phases), tiêu chí hoàn thành (definition of done) và các quyết định kiến trúc đã chốt.
2. **`findings.md`**: Ghi lại mọi phát hiện khi đọc code, nguyên nhân gốc của lỗi, hạn chế API và ghi chú tương thích để không phải điều tra lại.
3. **`progress.md`**: Nhật ký từng bước đã hoàn thành, lệnh kiểm thử đã chạy, kết quả pass/fail và việc tiếp theo cần làm khi nối lại phiên mới.

**Quy tắc vàng:** Đọc lại `task_plan.md` trước khi đưa ra quyết định lớn và cập nhật `progress.md` ngay sau khi hoàn tất mỗi mốc.
