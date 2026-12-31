---
name: anthropic-docs
description: Bộ kỹ năng xử lý tài liệu văn phòng và học liệu (PDF, DOCX, XLSX, PPTX) chuẩn hóa cho agent khi trích xuất, chuyển đổi hoặc tạo tài liệu.
---

# Document Processing Skills (PDF / DOCX / XLSX / PPTX)

Sử dụng kỹ năng này khi cần đọc, trích xuất bảng, tạo hoặc chuyển đổi tài liệu học tập:

1. **PDF (Giáo trình, đề thi JLPT):**
   - Ưu tiên đọc bằng `read_file` (DocumentOptions) hoặc dùng Python (`pypdf` / `pdfplumber` / `pymupdf`) để trích xuất văn bản chính xác giữ nguyên chữ Nhật UTF-8.
   - Khi trích xuất bảng từ vựng, luôn chuẩn hóa Unicode NFC, loại bỏ ký tự thừa và kiểm tra trùng lặp bằng script Python trước khi ghi JSON.
2. **DOCX / PPTX:**
   - Giữ cấu trúc phân cấp heading rõ ràng, font hỗ trợ tiếng Việt + tiếng Nhật (`Noto Sans JP` / `Noto Serif JP`).
3. **XLSX / CSV:**
   - Xuất UTF-8 with BOM khi mở bằng Excel trên Windows để không lỗi font tiếng Việt và tiếng Nhật.
   - Luôn kiểm tra công thức không lỗi `#REF!`, `#NAME?`, `#VALUE!`.
