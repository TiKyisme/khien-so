/* Dữ liệu dùng cho demo: tin nhắn thử nhanh, link thử, kịch bản cuộc gọi mô phỏng, câu đố */
window.DEMO = {
  textSamples: [
    { label: 'Trúng thưởng', text: 'Chuc mung ban da trung thuong phan qua tri gia 5.000.000d. Truy cap http://nhanqua-sukien24h.xyz de nhap ma OTP nhan thuong ngay hom nay!' },
    { label: 'Xin mã OTP', text: 'Em ơi anh lỡ gửi mã OTP về số em, em đọc giúp anh cái mã vừa nhận nhé, anh đang cần gấp lắm' },
    { label: 'Việc nhẹ lương cao', text: 'Tuyển CTV làm việc tại nhà cho học sinh, chỉ cần like video nhận 300k–500k/ngày. Kết bạn Telegram để nhận nhiệm vụ, nạp 200k để kích hoạt tài khoản.' },
    { label: 'Quà game', text: 'Nhận 9999 kim cương Free Fire miễn phí, chỉ cần đăng nhập tài khoản Facebook tại ff-kimcuong-free.xyz trước 0h hôm nay!' },
    { label: 'Nick bạn bè mượn tiền', text: 'Đây là nick mới của tớ, nick cũ bị hack rồi. Cậu chuyển khoản giúp tớ 500k vào stk này được không, mai tớ trả lại liền.' },
    { label: 'Tin OTP thật', text: 'Ma OTP cua quy khach la 482913. Tuyet doi KHONG cung cap ma OTP cho bat ky ai, ke ca nhan vien ngan hang.' },
    { label: 'Thông báo trường', text: 'Thông báo: Thứ 2 tuần sau toàn trường chào cờ lúc 7h00, học sinh mặc đồng phục, đeo bảng tên đầy đủ.' }
  ],
  linkSamples: [
    'vietcombank-sinhtrachoc.com/cap-nhat',
    'bit.ly/quatang-tri-an',
    'http://192.168.10.5/giahan',
    'https://shopee.vn/user/purchase',
    'dichvucong.gov.vn'
  ],
  callScripts: [
    {
      name: 'Giả danh công an',
      text: 'Alo, có phải chị Hương không ạ? Tôi là trung úy Nam, cán bộ điều tra công an quận. Chúng tôi đang thụ lý một vụ án rửa tiền, số căn cước của chị đã bị dùng để mở tài khoản liên quan đến đường dây này. Bây giờ chị phải phối hợp điều tra. Đây là bí mật điều tra, chị không được nói chuyện này với ai, kể cả người thân. Chị hãy ra nơi kín đáo, chuyển toàn bộ số tiền trong tài khoản vào tài khoản an toàn để chúng tôi xác minh, nếu không chị sẽ bị khởi tố.'
    },
    {
      name: 'Báo người thân gặp nạn',
      text: 'Alo chị ơi, em là giáo viên ở trường của con chị. Bạn ấy vừa bị ngã cầu thang, hiện đang cấp cứu ở bệnh viện, bác sĩ nói cần mổ gấp. Chị chuyển ngay hai mươi triệu tiền viện phí vào số tài khoản của bác sĩ em gửi qua tin nhắn để kịp mổ nhé, gấp lắm chị ơi.'
    },
    {
      name: 'Giả shop hoàn tiền',
      text: 'Chào anh, anh có đặt hàng trên Shopee đúng không ạ? Đơn của anh bị lỗi hệ thống nên bên em sẽ hoàn tiền gấp đôi. Anh kết bạn zalo của em, rồi đọc giúp em mã OTP vừa gửi về máy để em xác nhận hoàn tiền cho anh nhé.'
    },
    {
      name: 'Cuộc gọi bình thường',
      text: 'Alo con hả, mẹ đây. Chiều nay mẹ bận họp nên con tự đi xe buýt về nhé. Tối nay nhà mình ăn cơm lúc bảy giờ, con nhớ mang áo mưa vì trời sắp mưa đấy.'
    }
  ],
  quiz: [
    { text: 'Bạn là khách hàng may mắn nhận phần quà tri ân 2.000.000đ. Nhận quà ngay tại: bit.ly/quatang-tri-an', scam: true, why: 'Trúng thưởng bất ngờ + link rút gọn che giấu địa chỉ thật.' },
    { text: 'Mã xác thực đăng ký tài khoản của bạn là 5521. Không chia sẻ mã này với người khác.', scam: false, why: 'Tin OTP thật luôn nhắc bạn KHÔNG chia sẻ mã, và không xin bạn gửi lại.' },
    { text: 'Thầy là thầy chủ nhiệm, thầy dùng zalo mới. Em báo phụ huynh chuyển 200k tiền quỹ lớp vào tài khoản này cho thầy trong hôm nay nhé.', scam: true, why: 'Dùng nick mới + yêu cầu chuyển tiền vào tài khoản lạ. Hãy gọi trực tiếp cho thầy để xác minh.' },
    { text: 'Shopee: Đơn hàng 2611ABC đã giao thành công. Vui lòng kiểm tra và xác nhận đã nhận hàng trên ứng dụng Shopee.', scam: false, why: 'Thông báo trong ứng dụng chính thức, không có link lạ, không đòi tiền.' },
    { text: 'Tuyển gấp CTV online, chỉ cần điện thoại, thu nhập 500k-1tr/ngày. Inbox Telegram để nhận việc.', scam: true, why: 'Việc nhẹ lương cao + kéo sang Telegram – kịch bản lừa nạp tiền làm nhiệm vụ.' },
    { text: 'Phụ huynh lưu ý: Nhà trường thu học phí qua cổng thanh toán điện tử của Sở, không thu qua tài khoản cá nhân giáo viên.', scam: false, why: 'Đây là thông báo cảnh báo từ nhà trường, không yêu cầu chuyển tiền cho cá nhân.' },
    { text: 'Meta Support: Trang của bạn vi phạm tiêu chuẩn cộng đồng và sẽ bị vô hiệu hóa trong 24 giờ. Kháng nghị tại meta-support-appeal.com', scam: true, why: 'Facebook không nhắn tin đòi kháng nghị qua link; tên miền giả mạo.' },
    { text: 'Garena: Nạp thẻ trong game cuối tuần này được tặng thêm 20% quân huy, áp dụng khi nạp trong ứng dụng chính thức.', scam: false, why: 'Khuyến mãi trong ứng dụng chính thức, không có link lạ, không xin tài khoản.' },
    { text: 'Hồ sơ vay của bạn đã được duyệt 20 triệu. Do bạn ghi sai số tài khoản, vui lòng đóng phí 2 triệu để mở khóa khoản vay.', scam: true, why: 'Đòi phí trước khi giải ngân là lừa đảo.' },
    { text: 'Em chào cô ạ, em xin phép nghỉ học hôm nay vì bị sốt, em sẽ chép bài đầy đủ ạ.', scam: false, why: 'Tin nhắn bình thường, không có yêu cầu gì bất thường.' }
  ]
};
