/* GIAO DIỆN APP – xử lý nút bấm, hiển thị kết quả, chế độ ảnh (OCR) và cuộc gọi (STT) */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var DEMO = window.DEMO || {};
  var Engine = window.ScamEngine;
  var TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  // Bản cài trên Android (APK đóng gói bằng Capacitor): dùng nhận dạng giọng nói & chia sẻ gốc của máy
  var NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var CapP = NATIVE ? (window.Capacitor.Plugins || {}) : {};

  var detector = null, RULES = null, MODEL = null;
  var state = { mode: 'text', server: { ok: false, ai: false, stt: false }, last: null, installEvt: null };

  // ------------------------------------------------------------------ tiện ích
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(id, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bộ nhớ bị chặn – bỏ qua */ } }
  };
  var toastTimer;
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }
  function fetchJSON(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); });
  }
  function apiBase() { return (store.get('ks_api', '') || CFG.apiBase || '').replace(/\/+$/, ''); }
  function levelColor(level) { return level === 'safe' ? 'var(--safe)' : level === 'suspicious' ? 'var(--warn)' : 'var(--danger)'; }
  function levelIcon(level) { return level === 'safe' ? 'i-shield' : level === 'suspicious' ? 'i-alert' : 'i-shield-x'; }
  function levelPill(level) { return level === 'safe' ? 'safe' : level === 'suspicious' ? 'warn' : 'danger'; }

  // ------------------------------------------------------------------ khởi động
  function init() {
    applyConfig();
    bindNav();
    bindModes();
    bindText();
    bindLink();
    bindImage();
    bindCall();
    bindHistory();
    bindSettings();
    Promise.all([fetchJSON('data/rules.json'), fetchJSON('data/model.json').catch(function () { return null; })])
      .then(function (arr) {
        RULES = arr[0]; MODEL = arr[1];
        detector = new Engine.ScamDetector(RULES, MODEL);
        renderLearn();
        renderAboutInfo();
        handleShareTarget();
      })
      .catch(function (e) { toast('Không tải được bộ luật: ' + e.message, 5000); });
    renderHistory();
    checkServer();
    registerSW();
  }

  function applyConfig() {
    if (CFG.previewNote) {
      $$('[data-panel=image] .drop, [data-panel=call] .call-hint').forEach(function (el) {
        var n = document.createElement('p');
        n.className = 'preview-note';
        n.textContent = CFG.previewNote;
        el.parentNode.insertBefore(n, el);
      });
    }
    if (CFG.appName) { $('#appName').textContent = CFG.appName; document.title = CFG.appName + ' – Phát hiện lừa đảo'; }
    if (CFG.tagline) $('#appTag').textContent = CFG.tagline;
    $('#projectTitle').textContent = CFG.projectTitle || '';
    var a = CFG.authors || {};
    if (CFG.showAuthors && (a.student || a.teacher || a.school)) {
      var box = $('#authors');
      box.innerHTML = (a.student ? 'Học sinh thực hiện: <b>' + esc(a.student) + '</b><br>' : '') +
        (a.teacher ? 'Giáo viên hướng dẫn: <b>' + esc(a.teacher) + '</b><br>' : '') +
        (a.school ? esc(a.school) : '');
      box.classList.remove('hidden');
    }
  }

  // ------------------------------------------------------------------ điều hướng
  function showView(name) {
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.view === name); });
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
    if (name === 'history') renderHistory();
    window.scrollTo(0, 0);
  }
  function bindNav() {
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { showView(b.dataset.view); }); });
  }
  function setMode(mode) {
    state.mode = mode;
    $$('.mode').forEach(function (b) {
      var on = b.dataset.mode === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.panel').forEach(function (p) { p.classList.toggle('hidden', p.dataset.panel !== mode); });
    $('#result').classList.add('hidden');
  }
  function bindModes() {
    $$('.mode').forEach(function (b) { b.addEventListener('click', function () { setMode(b.dataset.mode); }); });
  }

  // ------------------------------------------------------------------ phân tích + hiển thị
  function analyze(text, mode, opts) {
    opts = opts || {};
    if (!detector) { toast('Bộ phân tích đang tải, thử lại sau giây lát'); return null; }
    text = String(text || '').trim();
    if (!text) { toast('Hãy nhập hoặc dán nội dung cần kiểm tra'); return null; }
    var res = detector.analyze(text);
    state.last = { res: res, text: text, mode: mode };
    renderResult(res, mode);
    if (!opts.noHistory) addHistory(text, mode, res);
    return res;
  }

  function highlightHTML(text, highlights) {
    var out = '', pos = 0;
    highlights.forEach(function (h) {
      if (h.start < pos) return;
      out += esc(text.slice(pos, h.start));
      out += '<mark' + (h.kind === 'safe' ? ' class="safe"' : '') + '>' + esc(text.slice(h.start, h.end)) + '</mark>';
      pos = h.end;
    });
    return out + esc(text.slice(pos));
  }

  function gaugeSVG(score, level) {
    var r = 36, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return '<div class="gauge"><svg viewBox="0 0 84 84" aria-hidden="true">' +
      '<circle class="track" cx="42" cy="42" r="' + r + '" stroke-width="9" fill="none"/>' +
      '<circle class="val" cx="42" cy="42" r="' + r + '" stroke-width="9" fill="none" stroke="' + levelColor(level) +
      '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + c.toFixed(2) + '" data-off="' + off.toFixed(2) + '"/>' +
      '</svg><div class="gauge-num"><div><b>' + score + '</b><small>/100</small></div></div></div>';
  }

  function reasonHTML(r, safe) {
    var matches = r.matches.slice(0, 4).map(function (m) { return '<span class="match">“' + esc(m.text) + '”</span>'; }).join('');
    return '<div class="reason' + (safe ? ' safe' : '') + '"><span class="reason-dot"></span><div style="min-width:0;flex:1">' +
      '<div class="reason-label">' + esc(r.label) + '</div>' +
      '<div class="reason-explain">' + esc(r.explain) + '</div>' +
      (matches ? '<div class="reason-matches">' + matches + '</div>' : '') +
      '</div><span class="weight" title="Trọng số">' + (safe ? '−' : '+') + Math.round(r.weight * 100) + '%</span></div>';
  }

  function renderResult(res, mode) {
    var el = $('#result');
    var h = RULES.hybrid;
    var reasons = res.reasons.length
      ? res.reasons.map(function (r) { return reasonHTML(r, false); }).join('')
      : '<p class="hint">Không khớp mẫu câu lừa đảo nào trong bộ luật.</p>';
    var safe = res.safe_reasons.map(function (r) { return reasonHTML(r, true); }).join('');
    var urls = res.urls.map(function (u) {
      var lv = u.official ? 'safe' : (u.risk >= 0.5 ? 'danger' : u.risk > 0 ? 'suspicious' : 'safe');
      var txt = u.official ? 'Chính thống' : (u.risk > 0 ? 'Rủi ro ' + Math.round(u.risk * 100) + '%' : 'Chưa thấy dấu hiệu');
      return '<div class="url-item">' + icon('i-link') + '<span class="url-host">' + esc(u.host) + '</span><span class="pill ' + levelPill(lv) + '">' + txt + '</span></div>';
    }).join('');
    var mlTxt = res.ml_score === null ? '—' : res.ml_score + '%';
    var formula = res.ml_score === null
      ? 'Tin quá ngắn (hoặc chỉ có đường link) nên chỉ dùng điểm luật: ' + res.rule_score + '/100.'
      : 'Điểm = (' + Math.round(h.rule_weight * 100) + '% × điểm dấu hiệu + ' + Math.round(h.ml_weight * 100) +
        '% × điểm học máy) × hệ số an toàn. Mỗi dấu hiệu có trọng số; nhiều dấu hiệu cộng dồn theo công thức 1 − (1−w₁)(1−w₂)…';

    el.innerHTML =
      '<div class="verdict ' + res.level + '">' + gaugeSVG(res.score, res.level) +
        '<div class="verdict-text"><div class="verdict-label">' + icon(levelIcon(res.level)) + esc(res.level_label) + '</div>' +
        '<div class="verdict-short">' + esc(res.level_short) + '</div>' +
        (res.category ? '<span class="verdict-cat">Kịch bản: ' + esc(res.category.name) + '</span>' : '') +
      '</div></div>' +
      '<div class="card"><h3 class="block-title">' + icon('i-alert') + 'Vì sao?</h3>' + reasons +
        (safe ? '<h3 class="block-title" style="margin-top:14px">' + icon('i-check') + 'Dấu hiệu an toàn</h3>' + safe : '') + '</div>' +
      (urls ? '<div class="card"><h3 class="block-title">' + icon('i-link') + 'Đường link trong tin</h3>' + urls + '</div>' : '') +
      '<div class="card"><h3 class="block-title">' + icon('i-msg') + 'Nội dung đã phân tích</h3>' +
        '<div class="analyzed">' + highlightHTML(res.text, res.highlights) + '</div>' +
        '<div class="breakdown"><div class="stat"><b>' + res.rule_score + '/100</b><span>Điểm luật mẫu câu</span></div>' +
        '<div class="stat"><b>' + mlTxt + '</b><span>Học máy (xác suất lừa đảo)</span></div></div>' +
        '<details style="margin-top:10px"><summary>Cách tính điểm</summary><p>' + esc(formula) + '</p></details></div>' +
      '<div class="card"><h3 class="block-title">' + icon('i-shield') + 'Bạn nên làm gì?</h3><ul class="advice">' +
        res.advice.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>' +
      '<div id="aiBox"></div>' +
      '<div class="actions">' +
        '<button class="btn primary" id="btnShare">' + icon('i-share') + 'Chia sẻ cảnh báo</button>' +
        '<button class="btn ghost" id="btnCopy">' + icon('i-copy') + 'Sao chép</button>' +
        (state.server.ai ? '<button class="btn ghost full" id="btnAI">' + icon('i-spark') + 'AI phân tích sâu</button>' : '') +
        '<button class="btn ghost full" id="btnAgain">' + icon('i-x') + 'Kiểm tra tin khác</button>' +
      '</div>';
    el.classList.remove('hidden');
    requestAnimationFrame(function () {
      var v = $('.gauge .val', el);
      if (v) requestAnimationFrame(function () { v.setAttribute('stroke-dashoffset', v.dataset.off); });
    });
    $('#btnShare').addEventListener('click', shareResult);
    $('#btnCopy').addEventListener('click', function () { copyText(shareText()); });
    $('#btnAgain').addEventListener('click', resetInput);
    if ($('#btnAI')) $('#btnAI').addEventListener('click', aiAnalyze);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (res.level === 'danger' && navigator.vibrate && store.get('ks_vibrate', true)) navigator.vibrate(120);
  }

  function shareText() {
    var L = state.last; if (!L) return '';
    var r = L.res;
    var lines = [
      (r.level === 'safe' ? '✅ ' : r.level === 'suspicious' ? '⚠️ ' : '🚨 ') + (CFG.appName || 'App') + ': ' + r.level_label + ' (' + r.score + '/100)'
    ];
    if (r.category) lines.push('Kịch bản: ' + r.category.name);
    if (r.reasons.length) lines.push('Dấu hiệu: ' + r.reasons.slice(0, 3).map(function (x) { return x.label; }).join('; '));
    lines.push('Nội dung: "' + Engine.maskPII(L.text).slice(0, 220) + (L.text.length > 220 ? '…' : '') + '"');
    if (r.level !== 'safe') lines.push('👉 ' + r.advice[0]);
    return lines.join('\n');
  }
  function shareResult() {
    var t = shareText();
    if (NATIVE && CapP.Share) {
      CapP.Share.share({ title: 'Cảnh báo lừa đảo', text: t, dialogTitle: 'Chia sẻ cảnh báo' }).catch(function (e) {
        if (!/cancel/i.test(String(e && e.message))) copyText(t);
      });
      return;
    }
    if (navigator.share) {
      navigator.share({ title: 'Cảnh báo lừa đảo', text: t }).catch(function (e) {
        if (!e || e.name !== 'AbortError') copyText(t); // thiết bị không cho chia sẻ -> sao chép thay thế
      });
    } else copyText(t);
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { toast('Đã sao chép – dán vào Zalo/Messenger để cảnh báo bạn bè'); },
        function () { fallbackCopy(t); });
    } else fallbackCopy(t);
  }
  function fallbackCopy(t) {
    var ta = document.createElement('textarea');
    ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Đã sao chép'); } catch (e) { toast('Không sao chép được'); }
    document.body.removeChild(ta);
  }
  function resetInput() {
    $('#result').classList.add('hidden');
    if (state.mode === 'text') { $('#txtInput').value = ''; $('#txtInput').focus(); }
    if (state.mode === 'link') { $('#linkInput').value = ''; $('#linkInput').focus(); }
    if (state.mode === 'image') resetOCR();
    if (state.mode === 'call') resetCall();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ------------------------------------------------------------------ AI phân tích sâu (cần máy chủ app.py)
  function aiAnalyze() {
    var L = state.last; if (!L) return;
    var box = $('#aiBox'), btn = $('#btnAI');
    // Hỏi đồng ý trước khi gửi nội dung ra khỏi điện thoại (chỉ hỏi lại nếu người dùng chưa đồng ý)
    if (!store.get('ks_ai_consent', false)) {
      var ok = window.confirm('AI phân tích sâu sẽ GỬI nội dung này (đã che số điện thoại, số tài khoản, email) tới máy chủ AI bên ngoài.\n' +
        'Phần phân tích chính của app vẫn chạy trên máy, không cần bước này.\n\nBạn có đồng ý gửi không?');
      if (!ok) { toast('Đã hủy – nội dung không được gửi đi'); return; }
      store.set('ks_ai_consent', true);
    }
    btn.disabled = true;
    box.innerHTML = '<div class="card ai-box"><div class="ai-head">' + icon('i-spark') + '<b>AI đang phân tích...</b></div><p class="hint">Nội dung đã được che số điện thoại, số tài khoản trước khi gửi.</p></div>';
    fetch(apiBase() + '/api/ai-analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: Engine.maskPII(L.text), consent: true, rule_result: { score: L.res.score, level: L.res.level, reasons: L.res.reasons.map(function (r) { return r.label; }) } })
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.detail || r.status); return j; }); })
      .then(function (j) {
        var lvMap = { scam: 'danger', suspicious: 'suspicious', safe: 'safe' };
        var lv = lvMap[j.verdict] || 'suspicious';
        box.innerHTML = '<div class="card ai-box"><div class="ai-head">' + icon('i-spark') + '<b>Ý kiến AI</b>' +
          '<span class="pill ' + levelPill(lv) + '">' + esc(j.verdict_label || j.verdict) + ' · ' + esc(j.risk) + '/100</span></div>' +
          (j.scenario ? '<p><b>Kịch bản:</b> ' + esc(j.scenario) + '</p>' : '') +
          (j.reasons && j.reasons.length ? '<ul class="advice">' + j.reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
          (j.advice ? '<p style="margin-top:8px"><b>Lời khuyên:</b> ' + esc(j.advice) + '</p>' : '') +
          (j.note ? '<p class="hint" style="margin-top:8px"><b>' + esc(j.note) + '</b></p>' : '') +
          '<p class="hint">Mô hình: ' + esc(j.model || '') + '. AI có thể sai – kết quả chỉ để tham khảo.</p></div>';
      })
      .catch(function (e) {
        box.innerHTML = '<div class="card ai-box"><b>Không gọi được AI</b><p class="hint">' + esc(e.message) + '</p></div>';
        btn.disabled = false;
      });
  }

  // ------------------------------------------------------------------ chế độ Tin nhắn
  function bindText() {
    var chips = $('#sampleChips');
    (DEMO.textSamples || []).forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'chip'; b.textContent = s.label;
      b.addEventListener('click', function () { $('#txtInput').value = s.text; analyze(s.text, 'text'); });
      chips.appendChild(b);
    });
    $('#btnCheckText').addEventListener('click', function () { analyze($('#txtInput').value, 'text'); });
    $('#btnClear').addEventListener('click', function () { $('#txtInput').value = ''; $('#result').classList.add('hidden'); $('#txtInput').focus(); });
    $('#btnPaste').addEventListener('click', function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Hãy nhấn giữ ô nhập và chọn "Dán"'); $('#txtInput').focus(); return; }
      navigator.clipboard.readText().then(function (t) {
        if (!t) { toast('Bộ nhớ tạm đang trống'); return; }
        $('#txtInput').value = t; analyze(t, 'text');
      }, function () { toast('Hãy nhấn giữ ô nhập và chọn "Dán"'); $('#txtInput').focus(); });
    });
    $('#txtInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) analyze($('#txtInput').value, 'text');
    });
  }

  // ------------------------------------------------------------------ chế độ Đường link
  function bindLink() {
    var chips = $('#linkChips');
    (DEMO.linkSamples || []).forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'chip'; b.textContent = s;
      b.addEventListener('click', function () { $('#linkInput').value = s; checkLink(); });
      chips.appendChild(b);
    });
    $('#btnCheckLink').addEventListener('click', checkLink);
    $('#linkInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') checkLink(); });
  }
  function checkLink() {
    var v = $('#linkInput').value.trim();
    if (!v) { toast('Hãy nhập đường link'); return; }
    if (detector && !detector.extractUrls(v, Engine.normalize(v).norm).length) {
      // người dùng nhập tên miền không có đuôi quen thuộc -> thêm http:// để app nhận ra là link
      if (!/^https?:\/\//i.test(v)) v = 'http://' + v;
    }
    analyze(v, 'link');
  }

  // ------------------------------------------------------------------ chế độ Ảnh chụp (OCR)
  var ocrBusy = false;
  function bindImage() {
    $('#imgInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) runOCR(f);
      e.target.value = '';
    });
    $('#btnOcrAgain').addEventListener('click', function () { $('#imgInput').click(); });
    $('#btnCheckOcr').addEventListener('click', function () { analyze($('#ocrText').value, 'image'); });
  }
  function resetOCR() {
    $('#ocrBox').classList.add('hidden');
    $('#dropZone').classList.remove('hidden');
    $('#ocrText').value = '';
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.Tesseract) return resolve();
      var s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error('Không tải được thư viện OCR (cần Internet lần đầu)')); };
      document.head.appendChild(s);
    });
  }
  function downscale(file, maxSide) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, maxSide / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c);
      };
      img.onerror = function () { resolve(file); };
      img.src = URL.createObjectURL(file);
    });
  }
  var OCR_STATUS = {
    'loading tesseract core': 'Đang tải bộ đọc chữ...',
    'initializing tesseract': 'Đang khởi động...',
    'loading language traineddata': 'Đang tải dữ liệu tiếng Việt (lần đầu ~ vài MB)...',
    'loaded language traineddata': 'Đã tải dữ liệu tiếng Việt',
    'initializing api': 'Đang chuẩn bị...',
    'recognizing text': 'Đang đọc chữ trong ảnh...'
  };
  function runOCR(file) {
    if (ocrBusy) return;
    ocrBusy = true;
    $('#dropZone').classList.add('hidden');
    $('#ocrBox').classList.remove('hidden');
    $('#imgPreview').src = URL.createObjectURL(file);
    $('#ocrText').value = '';
    $('#ocrBar').style.width = '0%';
    $('#ocrStatus').textContent = 'Đang tải bộ đọc chữ...';
    $('#result').classList.add('hidden');
    var worker;
    loadScript(TESSERACT_URL)
      .then(function () { return downscale(file, 1800); })
      .then(function (img) {
        return window.Tesseract.createWorker('vie', 1, {
          logger: function (m) {
            if (m.status) $('#ocrStatus').textContent = OCR_STATUS[m.status] || m.status;
            if (typeof m.progress === 'number') $('#ocrBar').style.width = Math.round(m.progress * 100) + '%';
          }
        }).then(function (w) { worker = w; return w.recognize(img); });
      })
      .then(function (out) {
        var text = (out.data.text || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        $('#ocrText').value = text;
        $('#ocrStatus').textContent = text ? 'Đọc xong – kiểm tra lại chữ rồi bấm Phân tích (đã tự phân tích)' : 'Không đọc được chữ nào – thử ảnh rõ hơn';
        $('#ocrBar').style.width = '100%';
        if (text) analyze(text, 'image');
      })
      .catch(function (e) {
        var msg = (e && e.message) || (typeof e === 'string' ? e : '');
        $('#ocrStatus').textContent = 'Không đọc được ảnh này' + (msg ? ' (' + msg + ')' : '') +
          ' – hãy chọn ảnh chụp màn hình khác (PNG/JPG), hoặc gõ/dán nội dung vào mục Tin nhắn.';
      })
      .then(function () { ocrBusy = false; if (worker) { try { worker.terminate(); } catch (e2) { /* đã dừng */ } } });
  }

  // ------------------------------------------------------------------ chế độ Cuộc gọi (STT)
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var call = { rec: null, listening: false, finalText: '', interim: '', alerted: false, simTimer: null, lastLevel: 'safe', throttle: null };

  function bindCall() {
    var sel = $('#simScript');
    (DEMO.callScripts || []).forEach(function (s, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = s.name; sel.appendChild(o);
    });
    $('#btnMic').addEventListener('click', function () { call.listening ? stopListening() : startListening(); });
    $('#btnSimulate').addEventListener('click', function () { call.simTimer ? stopSimulation() : startSimulation(); });
    $('#btnCheckCall').addEventListener('click', function () {
      var t = (call.finalText + ' ' + call.interim).trim();
      if (!t) { toast('Chưa có lời thoại nào'); return; }
      analyze(t, 'call');
    });
    $('#audioInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) transcribeFile(f);
      e.target.value = '';
    });
  }
  function resetCall() {
    stopListening(); stopSimulation();
    call.finalText = ''; call.interim = ''; call.alerted = false; call.lastLevel = 'safe';
    $('#callAlert').classList.add('hidden');
    $('#transcript').innerHTML = '<span class="placeholder">Lời thoại sẽ hiện ở đây...</span>';
    setMeter(0, 'safe');
    $('#callStatus').textContent = 'Sẵn sàng';
  }
  function setMeter(score, level) {
    var m = $('#callMeter');
    m.style.width = score + '%';
    m.style.background = levelColor(level);
    $('#callLevel').textContent = 'Điểm rủi ro: ' + score + '/100';
  }
  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      var ctx = new Ctx();
      [0, 0.22].forEach(function (t) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.type = 'square';
        g.gain.value = 0.08;
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15);
      });
      setTimeout(function () { ctx.close(); }, 800);
    } catch (e) { /* không hỗ trợ âm thanh */ }
  }
  function updateCall() {
    if (call.throttle) return;
    call.throttle = setTimeout(function () {
      call.throttle = null;
      var full = call.finalText + call.interim;
      var tr = $('#transcript');
      if (!full.trim()) return;
      var res = detector ? detector.analyze(call.finalText || ' ') : null;
      var html = res && call.finalText ? highlightHTML(res.text, res.highlights) : esc(call.finalText);
      tr.innerHTML = html + (call.interim ? '<span class="interim">' + esc(call.interim) + '</span>' : '');
      tr.scrollTop = tr.scrollHeight;
      var resAll = detector ? detector.analyze(full) : null;
      if (!resAll) return;
      setMeter(resAll.score, resAll.level);
      var status = resAll.level === 'danger' ? 'Nguy cơ lừa đảo cao!' : resAll.level === 'suspicious' ? 'Có dấu hiệu đáng ngờ' :
        (call.listening ? 'Đang nghe...' : call.simTimer ? 'Đang mô phỏng...' : 'Chưa thấy dấu hiệu');
      $('#callStatus').textContent = status;
      $('#callStatus').style.color = resAll.level === 'safe' ? '' : levelColor(resAll.level);
      if (resAll.level === 'danger' && !call.alerted) {
        call.alerted = true;
        var why = resAll.reasons.slice(0, 2).map(function (r) { return r.label.toLowerCase(); }).join(', ');
        $('#callAlertText').textContent = (resAll.category ? resAll.category.name + ' – ' : '') + why + '. Hãy cúp máy, không chuyển tiền, gọi lại người thân để xác minh.';
        $('#callAlert').classList.remove('hidden');
        if (store.get('ks_vibrate', true)) {
          if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]);
          beep();
        }
      }
      call.lastLevel = resAll.level;
    }, 150);
  }
  function setMicUI(on) {
    var b = $('#btnMic');
    b.classList.toggle('listening', on);
    b.innerHTML = icon(on ? 'i-stop' : 'i-mic');
    b.setAttribute('aria-label', on ? 'Dừng nghe' : 'Bắt đầu nghe');
  }
  // --- Bản APK: bộ nhận dạng giọng nói của Android dừng sau mỗi câu, nên tự bật lại liên tục
  var nat = { sess: '', restartT: null, watch: null };
  function natSR() { return NATIVE && CapP.SpeechRecognition ? CapP.SpeechRecognition : null; }
  function startNativeListening(SRN) {
    SRN.requestPermissions().then(function (p) {
      if (p && p.speechRecognition && p.speechRecognition !== 'granted') throw new Error('perm');
      return SRN.available();
    }).then(function (a) {
      if (a && a.available === false) throw new Error('unavailable');
      stopSimulation();
      if (!call.finalText) resetCall();
      call.listening = true; call.native = true;
      return SRN.removeAllListeners().then(function () {
        return Promise.all([
          SRN.addListener('partialResults', function (d) {
            if (!call.native) return;
            nat.sess = (d && d.matches && d.matches[0]) || nat.sess;
            call.interim = nat.sess;
            updateCall();
          }),
          SRN.addListener('listeningState', function (d) {
            if (d && d.status === 'stopped') scheduleNativeRestart(SRN, 900);
          })
        ]);
      }).then(function () {
        nativeStartOnce(SRN);
        clearInterval(nat.watch);
        nat.watch = setInterval(function () {
          if (!call.native || nat.restartT) return;
          SRN.isListening().then(function (r) { if (r && r.listening === false) scheduleNativeRestart(SRN, 300); })
            .catch(function () { /* bỏ qua */ });
        }, 2500);
        setMicUI(true);
        $('#callStatus').textContent = 'Đang nghe...';
        if ($('#transcript .placeholder')) $('#transcript').innerHTML = '';
      });
    }).catch(function (e) {
      call.listening = false; call.native = false;
      toast(e && e.message === 'perm' ? 'Cần cấp quyền micro: Cài đặt › Ứng dụng › Khiên Số › Quyền › Micro' :
        'Máy chưa có dịch vụ nhận dạng giọng nói (cần ứng dụng Google). Hãy thử "Mô phỏng cuộc gọi".', 5000);
    });
  }
  function nativeStartOnce(SRN) {
    SRN.start({ language: 'vi-VN', maxResults: 1, partialResults: true, popup: false })
      .catch(function () { /* hết phiên (im lặng) – bộ canh sẽ bật lại */ });
  }
  function commitNativeSess() {
    if (nat.sess.trim()) call.finalText += nat.sess.trim() + '. ';
    nat.sess = ''; call.interim = '';
    updateCall();
  }
  function scheduleNativeRestart(SRN, delay) {
    if (nat.restartT) return;
    nat.restartT = setTimeout(function () {
      nat.restartT = null;
      commitNativeSess();
      if (call.listening && call.native) nativeStartOnce(SRN);
    }, delay);
  }
  function stopNativeListening() {
    var SRN = natSR();
    clearInterval(nat.watch); nat.watch = null;
    clearTimeout(nat.restartT); nat.restartT = null;
    call.native = false;
    if (SRN) {
      SRN.stop().catch(function () { /* bỏ qua */ });
      SRN.removeAllListeners().catch(function () { /* bỏ qua */ });
    }
    commitNativeSess();
  }
  function startListening() {
    if (natSR()) { startNativeListening(natSR()); return; }
    if (!SR) {
      toast('Trình duyệt này chưa hỗ trợ nghe giọng nói. Hãy dùng Chrome (Android) hoặc Safari (iOS), hoặc bấm "Mô phỏng cuộc gọi".', 5000);
      return;
    }
    stopSimulation();
    if (!call.finalText) resetCall();
    var rec = new SR();
    rec.lang = 'vi-VN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = function (e) {
      call.interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var t = e.results[i][0].transcript;
        if (e.results[i].isFinal) call.finalText += t.trim() + '. ';
        else call.interim += t;
      }
      updateCall();
    };
    rec.onerror = function (e) {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        toast('Chưa được cấp quyền micro (cần mở app qua https)', 4000);
        stopListening();
        $('#callStatus').textContent = 'Chưa có quyền micro – cấp quyền rồi thử lại, hoặc dùng "Mô phỏng cuộc gọi"';
      } else if (e.error === 'network') {
        toast('Nhận dạng giọng nói cần Internet', 3000);
      }
    };
    rec.onend = function () { if (call.listening) { try { rec.start(); } catch (err) { /* đang chạy */ } } };
    try { rec.start(); } catch (err) { toast('Không bật được micro: ' + err.message); return; }
    call.rec = rec; call.listening = true;
    setMicUI(true);
    $('#callStatus').textContent = 'Đang nghe...';
    if ($('#transcript .placeholder')) $('#transcript').innerHTML = '';
  }
  function stopListening() {
    call.listening = false;
    if (call.native) stopNativeListening();
    if (call.rec) { try { call.rec.stop(); } catch (e) { /* bỏ qua */ } call.rec = null; }
    setMicUI(false);
    if (call.interim) { call.finalText += call.interim + ' '; call.interim = ''; updateCall(); }
  }
  function startSimulation() {
    stopListening();
    resetCall();
    var script = DEMO.callScripts[+$('#simScript').value || 0];
    var words = script.text.split(/\s+/), i = 0;
    $('#transcript').innerHTML = '';
    $('#btnSimulate').innerHTML = icon('i-stop') + 'Dừng mô phỏng';
    call.simTimer = setInterval(function () {
      if (i >= words.length) { stopSimulation(); $('#callStatus').textContent += ' (hết cuộc gọi)'; return; }
      call.finalText += words[i++] + ' ';
      updateCall();
    }, 230);
  }
  function stopSimulation() {
    if (call.simTimer) { clearInterval(call.simTimer); call.simTimer = null; }
    $('#btnSimulate').innerHTML = icon('i-play') + 'Mô phỏng cuộc gọi';
  }
  function transcribeFile(file) {
    resetCall();
    $('#callStatus').textContent = 'Đang chuyển giọng nói thành chữ (có thể mất 1–2 phút)...';
    var fd = new FormData(); fd.append('file', file);
    fetch(apiBase() + '/api/transcribe', { method: 'POST', body: fd })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.detail || r.status); return j; }); })
      .then(function (j) {
        call.finalText = (j.text || '').trim() + ' ';
        $('#transcript').innerHTML = '';
        updateCall();
        setTimeout(function () { analyze(call.finalText, 'call'); }, 300);
      })
      .catch(function (e) { $('#callStatus').textContent = 'Lỗi: ' + e.message; });
  }

  // ------------------------------------------------------------------ lịch sử
  function addHistory(text, mode, res) {
    if (!store.get('ks_history_on', true)) return;
    var list = store.get('ks_history', []);
    list.unshift({ ts: Date.now(), mode: mode, text: Engine.maskPII(text).slice(0, 600), score: res.score, level: res.level, cat: res.category ? res.category.name : '' });
    store.set('ks_history', list.slice(0, 50));
  }
  var MODE_NAME = { text: 'Tin nhắn', link: 'Đường link', image: 'Ảnh chụp', call: 'Cuộc gọi' };
  function renderHistory() {
    var list = store.get('ks_history', []);
    var box = $('#historyList');
    if (!list.length) { box.innerHTML = '<div class="empty">Chưa có lượt kiểm tra nào.</div>'; return; }
    box.innerHTML = '';
    list.forEach(function (h) {
      var b = document.createElement('button');
      b.className = 'h-item';
      var d = new Date(h.ts);
      b.innerHTML = '<span class="h-score ' + h.level + '">' + h.score + '</span><span class="h-body"><div class="h-text">' + esc(h.text) +
        '</div><div class="h-meta">' + MODE_NAME[h.mode] + ' · ' + d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
        (h.cat ? ' · ' + esc(h.cat) : '') + '</div></span>' + icon('i-chevron');
      b.addEventListener('click', function () {
        showView('check');
        setMode('text');
        $('#txtInput').value = h.text;
        analyze(h.text, 'text', { noHistory: true });
      });
      box.appendChild(b);
    });
  }
  function bindHistory() {
    var btn = $('#btnClearHistory'), armed = null, label = btn.innerHTML;
    btn.addEventListener('click', function () {
      if (!armed) { // bấm lần 1: hỏi xác nhận ngay trên nút
        btn.innerHTML = icon('i-trash') + 'Bấm lần nữa để xóa';
        armed = setTimeout(function () { armed = null; btn.innerHTML = label; }, 3000);
        return;
      }
      clearTimeout(armed); armed = null; btn.innerHTML = label;
      store.set('ks_history', []); renderHistory(); toast('Đã xóa lịch sử');
    });
  }

  // ------------------------------------------------------------------ học: câu đố + kiểu lừa đảo
  var quiz = { order: [], i: 0, right: 0, done: 0 };
  function renderLearn() {
    var cats = RULES.categories, keys = Object.keys(cats).filter(function (k) { return k !== 'general'; });
    $('#catList').innerHTML = keys.map(function (k, i) {
      var c = cats[k];
      return '<details class="cat"><summary><span class="cat-num">' + (i + 1) + '</span><b>' + esc(c.name) + '</b>' + icon('i-chevron') + '</summary>' +
        '<div class="cat-body"><p>' + esc(c.desc) + '</p><b>Dấu hiệu nhận biết:</b><ul>' +
        c.signs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul><b>Cách xử lý:</b><ul>' +
        c.advice.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div></details>';
    }).join('');
    quiz.order = (DEMO.quiz || []).map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
    renderQuiz();
  }
  function renderQuiz() {
    var box = $('#quiz');
    if (!quiz.order.length) { box.classList.add('hidden'); return; }
    if (quiz.i >= quiz.order.length) {
      box.innerHTML = '<h2>' + icon('i-shield') + 'Hoàn thành thử thách!</h2><p>Bạn trả lời đúng <b>' + quiz.right + '/' + quiz.done +
        '</b> câu.</p><button class="btn primary" id="qRestart">Chơi lại</button>';
      $('#qRestart').addEventListener('click', function () { quiz.i = 0; quiz.right = 0; quiz.done = 0; renderLearn(); });
      return;
    }
    var q = DEMO.quiz[quiz.order[quiz.i]];
    box.innerHTML = '<h2>' + icon('i-spark') + 'Thử tài nhận diện <span class="quiz-score">' + (quiz.i + 1) + '/' + quiz.order.length + ' · đúng ' + quiz.right + '</span></h2>' +
      '<p class="hint">Tin nhắn dưới đây là lừa đảo hay an toàn?</p><div class="quiz-msg">' + esc(q.text) + '</div>' +
      '<div class="quiz-btns"><button class="btn scam" data-a="1">' + icon('i-alert') + 'Lừa đảo</button><button class="btn safe" data-a="0">' + icon('i-check') + 'An toàn</button></div>' +
      '<div id="qFeedback"></div>';
    $$('.quiz-btns .btn', box).forEach(function (b) {
      b.addEventListener('click', function () {
        if (box.dataset.answered === '1') return;
        box.dataset.answered = '1';
        var ok = (b.dataset.a === '1') === q.scam;
        quiz.done++; if (ok) quiz.right++;
        var res = detector ? detector.analyze(q.text) : null;
        $('#qFeedback').innerHTML = '<div class="quiz-feedback ' + (ok ? 'ok' : 'no') + '"><b>' + (ok ? 'Chính xác! ' : 'Chưa đúng. ') + '</b>Đây là tin ' +
          (q.scam ? '<b>lừa đảo</b>' : '<b>an toàn</b>') + '. ' + esc(q.why) +
          (res ? '<br><span class="hint">App chấm: ' + esc(res.level_label) + ' (' + res.score + '/100)</span>' : '') +
          '</div><div class="row"><span class="spacer"></span><button class="btn primary small" id="qNext">Câu tiếp ' + icon('i-chevron') + '</button></div>';
        $('#qNext').addEventListener('click', function () { box.dataset.answered = ''; quiz.i++; renderQuiz(); });
      });
    });
  }

  // ------------------------------------------------------------------ giới thiệu / cài đặt
  function renderAboutInfo() {
    $('#ruleCount').textContent = RULES.rules.length;
    $('#modelInfo').textContent = MODEL && MODEL.meta ? MODEL.meta.n_samples : '…';
    $('#versionInfo').textContent = 'Phiên bản ' + (CFG.version || '') + (NATIVE ? ' (Android)' : '') + ' · bộ luật v' + RULES.version +
      (MODEL && MODEL.meta ? ' · mô hình huấn luyện ' + MODEL.meta.trained_at : '');
  }
  function bindSettings() {
    var h = $('#optHistory'), v = $('#optVibrate'), api = $('#optApi');
    h.checked = store.get('ks_history_on', true);
    v.checked = store.get('ks_vibrate', true);
    api.value = store.get('ks_api', '');
    h.addEventListener('change', function () { store.set('ks_history_on', h.checked); });
    v.addEventListener('change', function () { store.set('ks_vibrate', v.checked); });
    api.addEventListener('change', function () { store.set('ks_api', api.value.trim()); checkServer(); });
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); state.installEvt = e; $('#btnInstall').hidden = false;
    });
    $('#btnInstall').addEventListener('click', function () {
      if (!state.installEvt) return;
      state.installEvt.prompt();
      state.installEvt = null; $('#btnInstall').hidden = true;
    });
  }
  function checkServer() {
    var el = $('#serverStatus');
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
    fetch(apiBase() + '/api/health', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        state.server = { ok: true, ai: !!j.ai, stt: !!j.stt };
        el.textContent = 'Đã kết nối máy chủ · AI phân tích sâu: ' + (j.ai ? 'có (' + j.ai_model + ')' : 'chưa bật') +
          ' · Chuyển file ghi âm: ' + (j.stt ? 'có' : 'chưa bật');
        $('#btnAudioWrap').classList.toggle('hidden', !j.stt);
      })
      .catch(function () {
        state.server = { ok: false, ai: false, stt: false };
        el.textContent = 'Không có máy chủ – app vẫn chạy đầy đủ chức năng phân tích ngay trên máy.';
        $('#btnAudioWrap').classList.add('hidden');
      })
      .then(function () { clearTimeout(timer); });
  }

  // ------------------------------------------------------------------ nhận nội dung "Chia sẻ" từ app khác (Android)
  function handleShareTarget() {
    var p = new URLSearchParams(location.search);
    var t = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join('\n').trim();
    if (!t) return;
    history.replaceState(null, '', location.pathname);
    setMode('text');
    $('#txtInput').value = t;
    analyze(t, 'text');
  }

  function registerSW() {
    if (NATIVE) return; // bản APK đã chứa sẵn toàn bộ app trong máy
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(function () { /* không hỗ trợ */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
