## CẤU TRÚC THƯ MỤC:
packages/
  shared-core/
    src/
      format.js          # Làm tròn số, định dạng số lượng/tiền, chuẩn hóa chuỗi tiếng Việt
      units.js           # Quy đổi đơn vị, tính số lượng quy đổi và thành tiền
      drafts.js          # Khóa nháp, kiểm tra số lượng/đơn giá hợp lệ, gom dòng gửi phiếu
      viewport.js        # Tính offset bàn phím ảo/footer, cuộn thẻ vào tầm nhìn
  ui-kit/
    src/
      pickerSheet.js     # Popup lọc/chọn có tìm kiếm + điều hướng ↑ ↓ Enter Esc
      modalDialog.js     # Hộp thoại thông báo/xác nhận + đóng bằng Esc

apps/
  order-receive/         # Hoặc thư mục dự án hiện tại
    index.html
    src/
      main.js            # Điểm khởi tạo, nối store + view + sự kiện toàn cục
      state.js           # Store trạng thái ứng dụng + bộ lọc/sắp xếp dữ liệu
      gasService.js      # Bọc gọi getDailyOrderReceiveData & submitOrderReceiveBatch
      renderHeader.js    # Đồng bộ ngày, tab chế độ, tên nhân viên, pill trạng thái
      renderEntries.js   # Dựng danh sách thẻ Báo Hàng / Nhận Hàng & cập nhật live
      renderSummary.js   # Dựng thống kê và bảng đối chiếu Tổng Hợp Ngày
      events.js          # Gắn listener, phím tắt (/, Enter, Ctrl+Enter, Esc), nháp
