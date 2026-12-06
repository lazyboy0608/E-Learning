---
description: Quy tắc đồng bộ các script khởi động và dừng hệ thống E-Learning
---

# Workspace Rules — E-Learning

- **Đồng bộ script khởi động/dừng (`.ps1` ↔ `.bat`)**: Bất cứ khi nào chỉnh sửa `start-all.ps1` hoặc `stop-all.ps1` (ví dụ thêm/bớt service, đổi cổng, đổi mô tả dịch vụ), **luôn luôn kiểm tra và cập nhật đồng bộ** các file `start-all.bat` và `stop-all.bat` tương ứng trong cùng một lượt thay đổi.
