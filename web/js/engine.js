/*
 * BỘ MÁY PHÁT HIỆN LỪA ĐẢO – bản JavaScript (chạy ngay trên điện thoại, không cần Internet)
 * -----------------------------------------------------------------------------------------
 * Bản này làm ĐÚNG các bước như bản Python (detector/engine.py):
 *   1. Chuẩn hóa: chữ thường + bỏ dấu  ("Trúng Thưởng" -> "trung thuong")
 *   2. So khớp mẫu câu lừa đảo trong rules.json (có xử lý phủ định "không/đừng")
 *   3. Kiểm tra đường link (tên miền lạ, giả mạo ngân hàng, link rút gọn...)
 *   4. Học máy Naive Bayes (model.json do scripts/train.py tạo ra)
 *   5. Kết hợp (v1.1): tin ≥ 4 từ: R = max(0,7·D + 0,3·p ; 0,5·p) × S ; tin ngắn hơn: R = D × S
 *      Điểm = 100·R -> An toàn (< 35) / Đáng ngờ (35–59) / Nguy cơ cao (≥ 60)
 * Kiểm tra 2 bản cho kết quả giống nhau: python tests/test_parity.py
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScamEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEP = '(?:[\\s\\-_.*]+)';
  var VN_WORD = 'a-z0-9\\u00c0-\\u024f\\u1e00-\\u1eff';
  var ACC_LEFT = '(^|[^' + VN_WORD + '])';
  var ACC_RIGHT = '(?![' + VN_WORD + '])';
  var NEG_WORDS = { 'không': 1, 'khong': 1, 'ko': 1, 'kh': 1, 'hok': 1, 'đừng': 1, 'dung': 1, 'cấm': 1, 'chớ': 1, 'chẳng': 1 };
  var NEG_TOKEN_RE = new RegExp('[' + VN_WORD + ']+', 'g');
  var CLAUSE_END = '.!?;\n';
  var INVISIBLE = '​‌‍﻿ ';

  // ---------------------------------------------------------------- 1. chuẩn hóa
  // v1.1.1: chữ Kirin / Hy Lạp giả dạng chữ Latin ("ОТР" viết bằng chữ Nga) – giống hệt bảng trong engine.py
  var HOMO_FROM = 'АВЕКМНОРСТХаеорсухіјѕԁԛԝΑΒΕΖΗΙΚΜΝΟΡΤΥΧοιν';
  var HOMO_TO = 'ABEKMHOPCTXaeopcyxijsdqwABEZHIKMNOPTYXoiv';
  var HOMO = {};
  for (var hi = 0; hi < HOMO_FROM.length; hi++) HOMO[HOMO_FROM[hi]] = HOMO_TO[hi];

  /** Đưa ký tự né lọc về chữ Latin: bảng giả dạng + NFKC (ｏ -> o, ０ -> 0) nếu ra đúng 1 ký tự. */
  function foldChar(c) {
    if (HOMO[c]) c = HOMO[c];
    var o = c.charCodeAt(0);
    if (o > 127 && !(o >= 0xC0 && o <= 0x1EFF) && !(o >= 0xD800 && o <= 0xDFFF)) {
      var k = c.normalize('NFKC');
      if (k.length === 1) c = k;
    }
    return c;
  }

  function baseChar(c) {
    if (c === 'đ') return 'd';
    var d = c.normalize('NFD');
    return d.length ? d[0] : c;
  }

  /** Trả về {original, lower, norm} – 3 chuỗi cùng độ dài, vị trí ký tự khớp 1-1. */
  function normalize(text) {
    var original = String(text || '').normalize('NFC');
    var lower = '', norm = '';
    for (var i = 0; i < original.length; i++) {
      var c = original[i];
      var f = foldChar(c);
      var lc = f.toLowerCase();
      if (lc.length !== 1) lc = f;
      if (INVISIBLE.indexOf(lc) >= 0) lc = ' ';
      lower += lc;
      norm += baseChar(lc);
    }
    return { original: original, lower: lower, norm: norm };
  }

  // ---------------------------------------------------------------- 4. tách từ cho học máy
  var TOKEN_RE = /[a-z0-9]+/g;
  var NUM_RE = /^[0-9]+([a-z]{0,4})$/;

  function tokenizeForML(norm) {
    var out = [], m = norm.match(TOKEN_RE) || [];
    for (var i = 0; i < m.length; i++) {
      var n = NUM_RE.exec(m[i]);
      out.push(n ? 'num' + n[1] : m[i]);
    }
    return out;
  }

  function featuresForML(tokens) {
    var set = {};
    for (var i = 0; i < tokens.length; i++) {
      set[tokens[i]] = 1;
      if (i + 1 < tokens.length) set[tokens[i] + '_' + tokens[i + 1]] = 1;
    }
    return Object.keys(set).sort();
  }

  function round(v) { return Math.floor(v + 0.5); }

  function stripSpans(s, spans) {
    var chars = s.split('');
    spans.forEach(function (sp) { for (var i = sp[0]; i < sp[1]; i++) chars[i] = ' '; });
    return chars.join('');
  }

  // ---------------------------------------------------------------- bộ phát hiện
  function ScamDetector(rules, model) {
    this.rules = rules;
    this.model = model || null;
    this._compile();
  }

  ScamDetector.prototype._compile = function () {
    function compNorm(p) { return new RegExp('\\b(?:' + p.split(' ').join(SEP) + ')(?![a-z0-9])', 'g'); }
    function compAcc(p) { return new RegExp(ACC_LEFT + '(' + p.split(' ').join(SEP) + ')' + ACC_RIGHT, 'g'); }
    function comp(rule) {
      var r = Object.assign({}, rule);
      r._re = (rule.p || []).map(compNorm);
      r._reAcc = (rule.pa || []).map(compAcc);
      return r;
    }
    this._rules = this.rules.rules.map(comp);
    this._safe = (this.rules.safe_signals || []).map(comp);
    var u = this.rules.url;
    var tlds = u.tlds.slice().sort(function (a, b) { return b.length - a.length; });
    this._urlRe = new RegExp(
      '(?:https?://|www\\.)[^\\s<>"\']+' +
      '|\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:' + tlds.join('|') + ')(?![a-z0-9-])(?:[/?#][^\\s<>"\']*)?', 'g');
    this._susTlds = toSet(u.suspicious_tlds);
    this._shorteners = toSet(u.shorteners);
    this._official = u.official_domains;
    // v1.1.1: trang do người dùng tạo trên tên miền lớn (sites.google.com...) -> không coi là chính thống
    this._userContent = u.user_content_hosts || [];
    this._brands = u.brand_keywords;
    this._badKw = u.bad_keywords;
    this._uw = u.weights;
    var kc = {};
    Object.keys(u.keyword_category || {}).forEach(function (cat) {
      u.keyword_category[cat].forEach(function (k) { if (!(k in kc)) kc[k] = cat; });
    });
    this._kwCat = kc;
  };

  function toSet(arr) { var s = {}; arr.forEach(function (x) { s[x] = 1; }); return s; }

  ScamDetector.prototype._isNegated = function (lower, start) {
    var seg = lower.slice(Math.max(0, start - 40), start);
    var cut = -1;
    for (var i = 0; i < CLAUSE_END.length; i++) cut = Math.max(cut, seg.lastIndexOf(CLAUSE_END[i]));
    if (cut >= 0) seg = seg.slice(cut + 1);
    var words = (seg.match(NEG_TOKEN_RE) || []).slice(-3);
    for (var j = 0; j < words.length; j++) if (NEG_WORDS[words[j]]) return true;
    return false;
  };

  ScamDetector.prototype._matchRule = function (rule, original, lower, norm) {
    var self = this, matches = [];
    rule._re.forEach(function (rx) {
      rx.lastIndex = 0;
      var m;
      while ((m = rx.exec(norm)) !== null) {
        var s = m.index, e = m.index + m[0].length;
        if (m[0].length === 0) { rx.lastIndex++; continue; }
        if (rule.neg && self._isNegated(lower, s)) continue;
        matches.push([s, e]);
      }
    });
    rule._reAcc.forEach(function (rx) {
      rx.lastIndex = 0;
      var m;
      while ((m = rx.exec(lower)) !== null) {
        var s = m.index + m[1].length, e = s + m[2].length;
        if (m[0].length === 0) { rx.lastIndex++; continue; }
        if (e <= s) continue;
        if (rule.neg && self._isNegated(lower, s)) continue;
        matches.push([s, e]);
      }
    });
    matches.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var out = [], seen = {};
    matches.forEach(function (se) {
      var k = se[0] + ':' + se[1];
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ start: se[0], end: se[1], text: original.slice(se[0], se[1]) });
    });
    return out.slice(0, 6);
  };

  // ---------------------------------------------------------------- 3. đường link
  ScamDetector.prototype._isOfficial = function (host) {
    var m = function (d) { return host === d || host.endsWith('.' + d); };
    if (this._userContent.some(m)) return false;
    return this._official.some(m);
  };

  ScamDetector.prototype.analyzeUrl = function (url) {
    var u = url.toLowerCase();
    var scheme = u.indexOf('https://') === 0 ? 'https' : (u.indexOf('http://') === 0 ? 'http' : null);
    var rest = u.replace(/^https?:\/\//, '');
    var host = rest.split(/[/?#:]/)[0];
    if (host.indexOf('www.') === 0) host = host.slice(4);
    host = host.replace(/^\.+|\.+$/g, '');
    var result = { url: url, host: host, risk: 0, official: false, signals: [], keywords: [] };
    if (!host) return result;
    if (this._isOfficial(host)) { result.official = true; return result; }

    var sig = result.signals, w = this._uw;
    var labels = host.split('.');
    var isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    var tld = labels[labels.length - 1];
    var nameLabels = labels.slice(0, -1);
    if (nameLabels.length >= 2 && ['com', 'net', 'org', 'edu', 'gov'].indexOf(nameLabels[nameLabels.length - 1]) >= 0) {
      nameLabels = nameLabels.slice(0, -1);
    }
    var namePart = nameLabels.join('.');
    var compact = namePart.replace(/-/g, '').replace(/\./g, '');
    var nameTokens = toSet(namePart.split(/[.\-]/));

    if (isIp) sig.push({ id: 'ip', w: w.ip, text: 'Dùng địa chỉ IP thay cho tên miền' });
    if (host.indexOf('xn--') >= 0) sig.push({ id: 'punycode', w: w.punycode, text: 'Tên miền chứa ký tự giả mạo (punycode)' });
    if (!isIp) {
      var brands = this._brands.filter(function (b) {
        return (b.length >= 5 && compact.indexOf(b) >= 0) || (b.length < 5 && nameTokens[b]);
      });
      if (brands.length) {
        sig.push({ id: 'brand_impersonation', w: w.brand_impersonation,
          text: "Mang tên thương hiệu '" + brands[0] + "' nhưng KHÔNG phải tên miền chính thức" });
        result.keywords = result.keywords.concat(brands);
      }
      if (this._susTlds[tld]) sig.push({ id: 'suspicious_tld', w: w.suspicious_tld, text: "Đuôi tên miền '." + tld + "' thường bị dùng cho trang lừa đảo" });
      if (this._shorteners[host]) sig.push({ id: 'shortener', w: w.shortener, text: 'Link rút gọn che giấu địa chỉ thật' });
      var kws = this._badKw.filter(function (k) { return compact.indexOf(k) >= 0; });
      if (kws.length) {
        sig.push({ id: 'bad_keyword', w: w.bad_keyword, text: 'Tên miền chứa từ khóa dụ dỗ: ' + kws.slice(0, 3).join(', ') });
        result.keywords = result.keywords.concat(kws);
      }
      if ((host.match(/-/g) || []).length >= 2) sig.push({ id: 'many_hyphens', w: w.many_hyphens, text: 'Tên miền có nhiều dấu gạch ngang' });
      if (/\d/.test(namePart)) sig.push({ id: 'digits_in_name', w: w.digits_in_name, text: 'Tên miền chèn chữ số bất thường' });
      if (labels.some(function (x) { return x.length > 20; })) sig.push({ id: 'long_name', w: w.long_name, text: 'Tên miền dài bất thường' });
      if (labels.length >= 5) sig.push({ id: 'deep_subdomain', w: w.deep_subdomain, text: 'Nhiều tầng tên miền phụ' });
    }
    if (scheme === 'http') sig.push({ id: 'no_https', w: w.no_https, text: 'Không dùng kết nối bảo mật HTTPS' });

    var prod = 1;
    sig.forEach(function (s) { prod *= 1 - s.w; });
    result.risk = 1 - prod;
    return result;
  };

  ScamDetector.prototype.extractUrls = function (original, norm) {
    var found = [], rx = this._urlRe, m;
    rx.lastIndex = 0;
    while ((m = rx.exec(norm)) !== null) {
      var s = m.index, e = m.index + m[0].length;
      if (m[0].length === 0) { rx.lastIndex++; continue; }
      if (s > 0 && norm[s - 1] === '@') continue;
      while (e > s && '.,;:!?)]}\'"'.indexOf(norm[e - 1]) >= 0) e--;
      if (e <= s) continue;
      found.push({ start: s, end: e, text: original.slice(s, e), norm: norm.slice(s, e) });
    }
    return found;
  };

  // ---------------------------------------------------------------- 4. học máy
  ScamDetector.prototype.mlProbability = function (norm) {
    var tokens = tokenizeForML(norm);
    if (!this.model) return { p: null, n: tokens.length };
    var feats = featuresForML(tokens);
    var sSafe = this.model.log_prior[0], sScam = this.model.log_prior[1];
    var ll = this.model.loglik;
    for (var i = 0; i < feats.length; i++) {
      var v = ll[feats[i]];
      if (v !== undefined && Object.prototype.hasOwnProperty.call(ll, feats[i])) { sSafe += v[0]; sScam += v[1]; }
    }
    var z = (sScam - sSafe) / (this.model.temperature || 1);
    z = Math.max(-30, Math.min(30, z));
    return { p: 1 / (1 + Math.exp(-z)), n: tokens.length };
  };

  // ---------------------------------------------------------------- 5. phân tích tổng hợp
  ScamDetector.prototype.analyze = function (text) {
    var nz = normalize(text), original = nz.original, lower = nz.lower, norm = nz.norm;
    var cfg = this.rules, self = this;
    var reasons = [], safeReasons = [];

    this._rules.forEach(function (rule) {
      var ms = self._matchRule(rule, original, lower, norm);
      if (ms.length) reasons.push({ id: rule.id, kind: 'rule', cat: rule.cat, label: rule.label, explain: rule.explain, weight: rule.w, matches: ms });
    });
    this._safe.forEach(function (rule) {
      var ms = self._matchRule(rule, original, lower, norm);
      if (ms.length) safeReasons.push({ id: rule.id, kind: 'safe', label: rule.label, explain: rule.explain, weight: rule.w, matches: ms });
    });

    var urls = this.extractUrls(original, norm).map(function (u) {
      var info = self.analyzeUrl(u.norm);
      info.url = u.text; info.start = u.start; info.end = u.end;
      return info;
    });
    var risky = urls.filter(function (u) { return u.risk > 0; });
    if (risky.length) {
      var worst = risky[0];
      risky.forEach(function (u) { if (u.risk > worst.risk) worst = u; });
      var urlCat = 'general';
      for (var k = 0; k < worst.keywords.length; k++) {
        if (self._kwCat[worst.keywords[k]]) { urlCat = self._kwCat[worst.keywords[k]]; break; }
      }
      reasons.push({
        id: 'URL', kind: 'url', cat: urlCat,
        label: 'Đường link đáng ngờ: ' + worst.host,
        explain: worst.signals.map(function (s) { return s.text; }).join('; '),
        weight: worst.risk,
        matches: risky.slice(0, 6).map(function (u) { return { start: u.start, end: u.end, text: u.url }; })
      });
    } else if (urls.length && urls.every(function (u) { return u.official; })) {
      var hosts = {}; urls.forEach(function (u) { hosts[u.host] = 1; });
      safeReasons.push({
        id: 'SAFE_URL', kind: 'safe', label: 'Đường link thuộc tên miền chính thống',
        explain: 'Tên miền: ' + Object.keys(hosts).sort().join(', '),
        weight: this._uw.official_safe,
        matches: urls.slice(0, 6).map(function (u) { return { start: u.start, end: u.end, text: u.url }; })
      });
    }

    var prod = 1;
    reasons.forEach(function (r) { prod *= 1 - r.weight; });
    var dangerRisk = 1 - prod;
    var safeFactor = 1;
    safeReasons.forEach(function (s) { safeFactor *= 1 - s.weight; });
    var ruleRisk = dangerRisk * safeFactor;

    var ml = this.mlProbability(norm);
    var textTokens = tokenizeForML(stripSpans(norm, urls.map(function (u) { return [u.start, u.end]; }))).length;
    var h = cfg.hybrid;
    var useMl = ml.p !== null && textTokens >= h.min_tokens_for_ml;
    // kết hợp (v1.1): max(luật + học máy ; học máy một mình × hệ số) × hệ số an toàn
    var mlAlone = h.ml_alone_weight || 0;
    var combined = useMl ? h.rule_weight * dangerRisk + h.ml_weight * ml.p : 0;
    var alone = useMl ? mlAlone * ml.p : 0;
    var final = useMl ? Math.max(combined, alone) * safeFactor : ruleRisk;
    var score = Math.max(0, Math.min(100, round(final * 100)));

    var th = cfg.thresholds;
    var level = score >= th.danger ? 'danger' : (score >= th.suspicious ? 'suspicious' : 'safe');
    if (useMl && mlAlone && alone > combined && level !== 'safe') {
      reasons.push({
        id: 'ML', kind: 'ml', cat: 'general', label: 'Văn phong giống tin lừa đảo (học máy)',
        explain: 'Mô hình học máy Naive Bayes ước tính khoảng ' + round(ml.p * 100) + '% khả năng đây là tin ' +
          'lừa đảo dựa trên cách dùng từ, dù chưa khớp luật cụ thể nào. Hãy kiểm tra kỹ trước khi làm theo.',
        weight: alone, matches: []
      });
    }

    var catScore = {};
    reasons.forEach(function (r) { catScore[r.cat] = (catScore[r.cat] || 0) + r.weight; });
    var category = null;
    if (level !== 'safe' && Object.keys(catScore).length) {
      var specific = {};
      Object.keys(catScore).forEach(function (kk) { if (kk !== 'general') specific[kk] = catScore[kk]; });
      var pool = Object.keys(specific).length ? specific : catScore;
      var best = null;
      Object.keys(pool).sort().forEach(function (kk) { if (best === null || pool[kk] > pool[best]) best = kk; });
      category = { id: best, name: cfg.categories[best].name };
    }

    var advice = [];
    if (level !== 'safe') {
      if (category) advice = advice.concat(cfg.categories[category.id].advice);
      advice = advice.concat(cfg.common_advice);
    } else {
      advice.push('Chưa thấy dấu hiệu lừa đảo, nhưng vẫn nên cẩn thận nếu được yêu cầu chuyển tiền hoặc cung cấp thông tin.');
    }

    var byWeight = function (a, b) { return (b.weight - a.weight) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); };
    reasons.sort(byWeight);
    safeReasons.sort(byWeight);
    var lv = cfg.levels[level];
    return {
      score: score,
      level: level,
      level_label: lv.label,
      level_short: lv.short,
      rule_score: round(ruleRisk * 100),
      ml_score: useMl ? round(ml.p * 100) : null,
      category: category,
      reasons: reasons,
      safe_reasons: safeReasons,
      urls: urls,
      advice: advice,
      highlights: highlights(reasons, safeReasons),
      text: original,
      n_tokens: ml.n
    };
  };

  function highlights(reasons, safeReasons) {
    var spans = [];
    reasons.forEach(function (r) { r.matches.forEach(function (m) { spans.push([m.start, m.end, 'danger']); }); });
    safeReasons.forEach(function (r) { r.matches.forEach(function (m) { spans.push([m.start, m.end, 'safe']); }); });
    spans.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var merged = [];
    spans.forEach(function (sp) {
      var last = merged[merged.length - 1];
      if (last && sp[0] < last[1]) {
        last[1] = Math.max(last[1], sp[1]);
        if (sp[2] === 'danger') last[2] = 'danger';
      } else merged.push(sp.slice());
    });
    return merged.map(function (m) { return { start: m[0], end: m[1], kind: m[2] }; });
  }

  /** Che thông tin cá nhân (SĐT, số tài khoản, email) trước khi lưu/chia sẻ – theo yêu cầu bảo mật của cuộc thi. */
  function maskPII(text) {
    return String(text || '')
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
      .replace(/(\+?84|0)(\s?\d){9,10}\b/g, '[SĐT]')
      .replace(/\b\d{8,19}\b/g, '[số TK]');
  }

  return { ScamDetector: ScamDetector, normalize: normalize, tokenizeForML: tokenizeForML, featuresForML: featuresForML, maskPII: maskPII };
});
