package vn.khienso.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * Màn hình chính của Khiên Số.
 * Ngoài phần mặc định của Capacitor, lớp này nhận nội dung người dùng bấm "Chia sẻ" từ app khác
 * (tin nhắn SMS, Zalo, Messenger, trình duyệt...) rồi mở app với ?text=... để phân tích ngay.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleShare(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShare(intent);
    }

    private void handleShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (subject != null && !subject.trim().isEmpty() && !text.contains(subject)) {
            text = subject.trim() + "\n" + text;
        }
        if (text.length() > 5000) text = text.substring(0, 5000);
        final String url = "https://localhost/?text=" + Uri.encode(text);
        if (getBridge() == null) return;
        final WebView web = getBridge().getWebView();
        if (web != null) web.post(() -> web.loadUrl(url));
    }
}
