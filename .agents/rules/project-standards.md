---
trigger: always_on
description: Quy tắc chuẩn mã nguồn, giao diện Washi và kiểm thử cho dự án JPD Nihongo
---

# Quy tắc dự án JPD Nihongo

1. **Giao diện đồng nhất (Japanese Washi Design System):**
   - Sử dụng biến CSS toàn cục trong `src/index.css` (`--kb-bg`, `--kb-surface`, `--kb-green`, `--kb-coral`, `--kb-text`, `--kb-muted`, `--kb-border`) và các lớp dùng chung (`jpd-card`, `jpd-btn-primary`, `jpd-btn-outline`, `jpd-serif`, `jpd-kanji`).
   - Hỗ trợ đầy đủ cả chế độ Sáng (Giấy Washi `#faf9f5`) và Tối (Rừng tối `#0f1714`).
2. **Hiệu năng & tải động:**
   - Không import tĩnh các file JSON từ vựng/Kanji lớn vào bundle chính; luôn dùng bộ tải động có cache trong `src/data/levelRegistry.js`.
   - Không lưu state phản ứng thừa ở component gốc `App.jsx`.
3. **Chất lượng mã nguồn & Bảo mật:**
   - Trước khi commit phải chạy `npm run lint`, `npm test` và `npm run build` đạt 0 lỗi.
   - Tuyệt đối không commit API Key hoặc bí mật vào mã nguồn (kiểm tra bằng `gitleaks`).
4. **Tương thích GitHub Pages (`/JPD/`):**
   - Mọi điều hướng URL phải dùng Hash Routing (`#/vocab/...`, `#/kanji/...`, `#/ai-lookup`).
