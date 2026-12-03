/* Danh sách công cụ: menu, trang chủ và trang từng công cụ đều đọc từ đây.
   Thêm/sửa một công cụ chỉ cần sửa ở file này.
   - id:      đường dẫn sau dấu # (ví dụ #/gop-pdf)
   - phase:   giai đoạn sẽ làm công cụ này
   - plan:    các việc công cụ sẽ làm (hiện trên trang "Đang xây dựng") */
(function () {
  'use strict';

  window.TOOL_GROUPS = [
    {
      title: 'Một PDF, nhiều công cụ',
      tools: [
        {
          id: 'xu-ly-pdf', icon: 'workspace', name: 'Xử lý PDF tổng hợp', phase: 7,
          desc: 'Một màn hình: xem, xoay, xóa, đổi thứ tự trang rồi tải về.',
          plan: ['Thả 1 file PDF, xem tất cả các trang dạng ảnh nhỏ',
                 'Kéo thả để đổi thứ tự, xoay trang, chèn trang từ file khác',
                 'Nút 🗑 trên từng trang để xóa, có nút "Khôi phục"',
                 'Tải về file PDF đã chỉnh']
        }
      ]
    },
    {
      title: 'Trang',
      tools: [
        {
          id: 'gop-pdf', icon: 'merge', name: 'Gộp PDF', phase: 2,
          desc: 'Ghép nhiều file PDF thành một file.',
          plan: ['Kéo thả nhiều file PDF, sắp xếp thứ tự file',
                 'Xem các trang của từng file, xóa lẻ trang bằng nút thùng rác',
                 'Bấm "Gộp" và tải về 1 file PDF']
        },
        {
          id: 'tach-pdf', icon: 'split', name: 'Tách PDF', phase: 2,
          desc: 'Tách một PDF thành nhiều file nhỏ.',
          plan: ['Xem ảnh nhỏ từng trang, xóa lẻ trang bằng nút thùng rác',
                 'Tách theo khoảng trang (ví dụ 1-3, 5, 8-10)',
                 'Hoặc mỗi trang thành 1 file, tải về dạng .zip']
        }
      ]
    },
    {
      title: 'Chuyển đổi',
      tools: [
        {
          id: 'anh-pdf', icon: 'convert', name: 'Ảnh ↔ PDF', phase: 3,
          desc: 'Ghép ảnh thành PDF, hoặc xuất các trang PDF ra ảnh.',
          plan: ['Ảnh → PDF: chọn khổ giấy A4/A5/Letter, lề, hướng giấy; xóa từng ảnh',
                 'PDF → Ảnh: xuất PNG hoặc JPG từng trang; xóa lẻ trang bằng nút thùng rác',
                 'Nhiều ảnh thì tải về dạng .zip']
        },
        {
          id: 'ghep-anh', icon: 'collage', name: 'Ghép ảnh', phase: 3,
          desc: 'Ghép nhiều ảnh vào một khung lưới.',
          plan: ['Chọn 2–9 ảnh và bố cục lưới',
                 'Chỉnh khoảng cách, màu nền',
                 'Xuất ra JPG hoặc PDF']
        }
      ]
    },
    {
      title: 'Dung lượng',
      tools: [
        {
          id: 'doi-kich-thuoc-anh', icon: 'resize', name: 'Đổi kích thước ảnh', phase: 3,
          desc: 'Thu nhỏ ảnh theo kích thước hoặc dung lượng.',
          plan: ['Chọn nhiều ảnh cùng lúc',
                 'Đặt kích thước (px), theo % hoặc dung lượng tối đa (KB)',
                 'Tải về từng ảnh hoặc dạng .zip']
        }
      ]
    },
    {
      title: 'Scan & OCR',
      tools: [
        {
          id: 'anh-chup-pdf', icon: 'scan', name: 'Ảnh chụp → PDF', phase: 5,
          desc: 'Biến ảnh chụp giấy tờ bằng điện thoại thành PDF rõ nét.',
          plan: ['Xoay, cắt, làm rõ chữ (đen trắng); xóa từng ảnh',
                 'Nhận dạng chữ tiếng Việt và tiếng Anh (OCR) để tìm kiếm được trong PDF',
                 'Tải về 1 file PDF']
        }
      ]
    },
    {
      title: 'Đọc & kiểm tra',
      tools: [
        {
          id: 'doc-pdf', icon: 'read', name: 'Đọc PDF', phase: 6,
          desc: 'Mở PDF để đọc, tìm chữ, chép văn bản.',
          plan: ['Xem từng trang, phóng to/thu nhỏ',
                 'Tìm chữ trong toàn bộ file',
                 'Chép văn bản ra']
        },
        {
          id: 'so-sanh-pdf', icon: 'comparePdf', name: 'So sánh 2 PDF', phase: 6,
          desc: 'Tìm chỗ khác nhau giữa hai bản PDF.',
          plan: ['Thả 2 file PDF (bản cũ và bản mới)',
                 'Chữ thêm vào / bị xóa được tô màu',
                 'Chế độ so hình từng trang để thấy thay đổi bố cục']
        },
        {
          id: 'so-sanh-van-ban', icon: 'compareText', name: 'So sánh 2 văn bản', phase: 6,
          desc: 'Dán hai đoạn văn bản và xem khác biệt.',
          plan: ['Dán 2 đoạn văn bản cạnh nhau',
                 'Xem khác biệt theo từ hoặc theo dòng',
                 'Tô màu phần thêm và phần xóa']
        }
      ]
    }
  ];
})();
