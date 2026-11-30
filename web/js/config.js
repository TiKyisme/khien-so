/* CẤU HÌNH APP – chỉnh tên, thông tin dự án ở đây */
window.APP_CONFIG = {
  appName: 'Khiên Số',
  tagline: 'Trợ lý phát hiện lừa đảo trực tuyến cho học sinh',
  projectTitle: 'Nghiên cứu và xây dựng ứng dụng di động tích hợp trí tuệ nhân tạo hỗ trợ phát hiện, cảnh báo lừa đảo trực tuyến (Scam) dành cho học sinh trung học phổ thông',
  // Báo cáo dự thi phải ẩn danh -> mặc định KHÔNG hiện tên. Khi trình bày trực tiếp có thể bật true và điền tên.
  showAuthors: false,
  authors: { student: '', teacher: '', school: '' },
  // Địa chỉ máy chủ Python (app.py) cho tính năng AI phân tích sâu & chuyển file ghi âm thành chữ.
  // Để trống = dùng chính máy chủ đang mở app. Nếu app được mở từ GitHub Pages thì điền địa chỉ máy chủ, vd: 'https://ten-app.onrender.com'
  apiBase: '',
  version: '1.1.0'
};
