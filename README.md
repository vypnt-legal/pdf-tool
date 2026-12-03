# PDF Tool - TLG Legal Team

Bộ công cụ PDF chạy ngay trên trình duyệt: gộp, tách, chuyển đổi ảnh, scan và so sánh tài liệu.

**File không rời khỏi máy:** mọi xử lý diễn ra trong trình duyệt, không tải lên máy chủ nào.

Web: https://vypnt-legal.github.io/pdf-tool/

## Công cụ

| Nhóm | Công cụ | Trạng thái |
|---|---|---|
| Một PDF, nhiều công cụ | Xử lý PDF tổng hợp | Giai đoạn 7 |
| Trang | Gộp PDF · Tách PDF | Đã xong (Giai đoạn 2) |
| Chuyển đổi | Ảnh ↔ PDF · Ghép ảnh | Đã xong (Giai đoạn 3) |
| Dung lượng | Đổi kích thước ảnh | Đã xong (Giai đoạn 3) |
| Scan & OCR | Ảnh chụp → PDF | Giai đoạn 5 |
| Đọc & kiểm tra | Đọc PDF · So sánh 2 PDF · So sánh 2 văn bản | Giai đoạn 6 |

## Cấu trúc

```
index.html        trang duy nhất
css/style.css     giao diện
css/fonts.css     khai báo font
js/tools.js       danh sách công cụ (menu và trang chủ đọc từ đây)
js/app.js         menu, chuyển trang (#/gop-pdf, #/tach-pdf…)
js/icons.js       biểu tượng
js/lib/           phần dùng chung: vùng thả file, lưới trang có nút thùng rác, tiện ích
js/tools/         mỗi công cụ một file (gop-pdf.js, tach-pdf.js…)
vendor/           thư viện pdf-lib, PDF.js, JSZip lưu sẵn (xem vendor/README.md)
fonts/            font Be Vietnam Pro (chữ thường) và Lora (tiêu đề), cùng giấy phép SIL Open Font License 1.1
```

Màu sắc (bản I): nền trắng ấm `#FBF9F6`, hồng đất `#8E4A5C`, vàng đồng `#A07A45`. Đổi màu ở đầu file `css/style.css`.

Web tĩnh, không cần build: GitHub Pages phát thẳng từ nhánh `main`.
