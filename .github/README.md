# Khiên Số – phát hiện tin nhắn, đường link và cuộc gọi lừa đảo

Ứng dụng giáo dục giúp học sinh và người dân nhận biết dấu hiệu lừa đảo trực tuyến bằng tiếng Việt.
Dán tin nhắn, đường link, chụp màn hình hoặc cho app nghe lời thoại cuộc gọi; app chấm điểm rủi ro
(An toàn / Đáng ngờ / Nguy cơ cao), tô sáng các cụm từ đáng ngờ, giải thích lý do và gợi ý cách xử lý.

- **Dùng ngay trên trình duyệt:** https://tikyisme.github.io/khien-so/
- **Cài trên Android:** tải [KhienSo.apk](https://github.com/TiKyisme/khien-so/releases/download/apk-moi-nhat/KhienSo.apk)
  rồi mở file để cài (máy có thể hỏi cho phép “Cài ứng dụng không rõ nguồn gốc”).

## Cách hoạt động (tóm tắt)

Toàn bộ phân tích chạy **ngay trên điện thoại**, không gửi nội dung tin nhắn lên máy chủ:

1. Chuẩn hoá tiếng Việt (bỏ dấu, chữ thường, giữ vị trí để tô sáng).
2. Đối chiếu 41 luật dấu hiệu thuộc 12 kịch bản lừa đảo phổ biến (có xử lý câu phủ định như “KHÔNG cung cấp OTP”)
   và 5 tín hiệu an toàn; gộp điểm theo công thức Noisy-OR.
3. Phân tích đường link: giả mạo thương hiệu, tên miền lạ, link rút gọn, địa chỉ IP…
4. Mô hình Naive Bayes (học máy) chấm thêm xác suất lừa đảo; điểm cuối = 0,7 × luật + 0,3 × học máy.
5. Ảnh chụp màn hình được đọc chữ bằng Tesseract (OCR); lời thoại được chuyển thành chữ bằng nhận dạng giọng nói.

## Mã nguồn trong kho này

| Thư mục | Nội dung |
|---|---|
| `web/` | Ứng dụng web (PWA): giao diện, bộ máy phân tích `js/engine.js`, bộ luật `data/rules.json`, mô hình `data/model.json` |
| `android/` | Project Android (Capacitor) bọc bản web thành APK, thêm nhận “Chia sẻ” từ app khác |
| `.github/workflows/` | Tự động đăng bản web và đóng gói APK mỗi khi cập nhật |

Sản phẩm phục vụ mục đích học tập, nghiên cứu. Kết quả của app chỉ mang tính tham khảo – khi nghi ngờ, hãy gọi
**156** (Cục An toàn thông tin) hoặc **113**, hoặc báo cáo tại canhbao.khonggianmang.gov.vn.
