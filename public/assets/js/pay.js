/* MathMate: mua khóa học bằng mã QR chuyển khoản.
 * Mã QR và số tài khoản đều do máy chủ tạo; trang này chỉ hiển thị, không tự ghép số tài khoản. */
(function () {
  if (!window.MM) return;
  var modal = null;
  function vnd(n) { return Number(n || 0).toLocaleString('vi-VN') + ' đ'; }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }

  function close() { if (modal) { modal.hidden = true; document.body.classList.remove('modal-open'); } }

  function copyBtn(text, label) {
    return '<button class="btn btn-ghost btn-sm pay-copy" type="button" data-copy="' + esc(text) + '">Sao chép ' + label + '</button>';
  }

  function render(o, onChange) {
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'auth-modal pay-modal';
      modal.hidden = true;
      document.body.appendChild(modal);
      modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.closest('.am-close')) close();
        var c = e.target.closest('[data-copy]');
        if (c) {
          var t = c.getAttribute('data-copy');
          var done = function () { toast('Đã sao chép: ' + t, 'ok'); };
          if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { toast('Không sao chép được, bạn chép tay giúp nhé.', 'err'); });
        }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal && !modal.hidden) close(); });
    }
    var p = o.pay;
    var qr = '';
    if (window.qrcode && p) {
      var q = window.qrcode(0, 'M'); q.addData(p.qr); q.make();
      qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
    }
    modal.innerHTML =
      '<div class="auth-dialog pay-dialog" role="dialog" aria-modal="true" aria-labelledby="pay-title">' +
        '<button class="am-close" type="button" aria-label="Đóng"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
        '<h2 id="pay-title">Mua ' + esc(o.courseTitle) + '</h2>' +
        '<p class="am-sub">Mở ứng dụng ngân hàng, quét mã QR bên dưới. Số tiền và nội dung chuyển khoản đã được điền sẵn.</p>' +
        '<div class="pay-qr">' + qr + '</div>' +
        '<dl class="pay-info">' +
          '<div><dt>Số tiền</dt><dd><b>' + vnd(o.amount) + '</b></dd></div>' +
          '<div><dt>Nội dung</dt><dd><b class="pay-code">' + esc(p.content) + '</b>' + copyBtn(p.content, 'nội dung') + '</dd></div>' +
          '<div><dt>Ngân hàng</dt><dd>' + esc(p.bankName || 'Theo mã QR') + '</dd></div>' +
          '<div><dt>Số tài khoản</dt><dd>' + esc(p.account) + copyBtn(p.account, 'số tài khoản') + '</dd></div>' +
          '<div><dt>Chủ tài khoản</dt><dd><b>' + esc(p.accountName) + '</b></dd></div>' +
        '</dl>' +
        '<div class="pay-warn"><b>Để an toàn:</b> trước khi chuyển, kiểm tra tên chủ tài khoản hiện trong ứng dụng ngân hàng phải là <b>' + esc(p.accountName) + '</b>. ' +
          'MathMate không bao giờ nhắn tin yêu cầu bạn chuyển vào tài khoản khác. Nhớ giữ đúng nội dung <b>' + esc(p.content) + '</b> để hệ thống nhận ra đơn của bạn.</div>' +
        '<p class="pay-note">Sau khi nhận được tiền, quản trị viên sẽ xác nhận và mở khóa học cho bạn, thường trong vòng vài giờ.</p>' +
        '<div class="pay-actions">' +
          '<button class="btn btn-primary btn-block" type="button" id="pay-done">Tôi đã chuyển khoản</button>' +
          '<button class="btn btn-ghost btn-block" type="button" id="pay-cancel">Hủy đơn này</button>' +
        '</div>' +
      '</div>';
    modal.hidden = false;
    document.body.classList.add('modal-open');
    modal.querySelector('#pay-done').onclick = function () {
      close();
      toast('Cảm ơn bạn! Đơn ' + p.content + ' đang chờ xác nhận. Khóa học sẽ mở ngay khi tiền về.', 'ok');
      if (onChange) onChange();
    };
    modal.querySelector('#pay-cancel').onclick = function () {
      MM.api('/api/orders/cancel', { code: o.code }).then(function () {
        close(); toast('Đã hủy đơn ' + o.code + '.'); if (onChange) onChange();
      });
    };
  }

  // Mở hộp thanh toán cho một khóa học (tạo đơn mới hoặc lấy lại đơn đang chờ)
  MM.buyCourse = function (courseId, onChange) {
    if (!MM.getUser()) { MM.openAuth(location.pathname.replace(/^.*\//, '') || 'khoa-hoc.html', false); return; }
    MM.api('/api/orders/create', { course: courseId }).then(function (r) {
      if (!r.ok) { toast(r.data.error || 'Không tạo được đơn', 'err'); return; }
      render(r.data.order, onChange);
    }, function () { toast('Không kết nối được máy chủ, bạn thử lại nhé.', 'err'); });
  };

  MM.vnd = vnd;
})();
