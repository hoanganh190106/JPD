---
name: ui-ux-pro-max
description: Hướng dẫn thiết kế UI/UX chuyên sâu về hệ thống màu sắc, typography, khoảng cách, tương phản, responsive mobile và micro-interactions.
---

# UI/UX Pro Max Design Guidelines

Áp dụng các nguyên tắc sau khi thiết kế hoặc nâng cấp bất kỳ màn hình nào:

1. **Thứ bậc thị giác rõ ràng (Visual Hierarchy):**
   - Mỗi màn hình chỉ có 1 hành động chính (Primary CTA) nổi bật nhất; gom các thao tác phụ/ít dùng vào menu `⋯` để tránh rối mắt (button overload).
   - Giới hạn bảng màu trong 1 màu chủ đạo + 1 màu nhấn + trung tính; duy trì tỷ lệ tương phản chữ ≥ 4.5:1 trên cả Light và Dark Mode.
2. **Typography & Nhịp điệu:**
   - Kết hợp font Serif cho tiêu đề/chữ Hán trọng tâm và Sans-serif cho giao diện điều khiển; dùng `tabular-nums` cho bộ đếm và tiến độ.
3. **Ưu tiên trải nghiệm Mobile (Mobile-First Touch UX):**
   - Vùng chạm tối thiểu `40×40px`; thanh lọc nhiều mục dùng cuộn ngang mượt hoặc dropdown gọn thay vì dàn kín màn hình.
   - Bổ sung thao tác vuốt tự nhiên (swipe) cho thẻ học mà không cản trở cuộn dọc trang.
4. **Phản hồi tức thì (Micro-interactions):**
   - Mọi trạng thái loading, empty, error và lưu dữ liệu phải có phản hồi trực quan mượt mà (`150–250ms` cubic-bezier).
