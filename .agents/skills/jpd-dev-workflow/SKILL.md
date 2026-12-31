---
name: jpd-dev-workflow
description: Quy trình phát triển, kiểm thử, định dạng và phát hành chuẩn cho dự án JPD Nihongo.
---

# JPD Dev & Release Workflow

Khi thêm tính năng mới hoặc sửa lỗi trong dự án JPD Nihongo:

1. **Kiểm tra cấu trúc dữ liệu:** Nếu thêm từ vựng/Kanji mới, xác minh đúng schema và cập nhật metadata trong `src/data/levelRegistry.js`.
2. **Kiểm tra chất lượng mã:**
   - Chạy `npm run lint` (`oxlint`) và `npm run lint:eslint` (`eslint`) đảm bảo 0 lỗi.
   - Chạy `npm run format:check` (`prettier`) để giữ định dạng nhất quán.
3. **Kiểm thử tự động:**
   - Chạy `npm test` (`vitest run`) để xác minh logic SRS, bộ định tuyến Hash và tiện ích.
4. **Quét bảo mật & Build:**
   - Chạy `gitleaks detect --no-git` hoặc `gitleaks git` kiểm tra rò rỉ bí mật.
   - Chạy `npm run build` xác nhận bundle khởi chạy sạch và nhẹ.
