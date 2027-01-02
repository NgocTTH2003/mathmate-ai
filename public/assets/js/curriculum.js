/**
 * Mục lục các khóa học (theo sách Toán bộ Kết nối tri thức với cuộc sống).
 *
 * Mã bài (dùng trong phần đầu file đề / lý thuyết: lop, chuong, bai): "<lớp>.<chương>.<bài>"
 *   11.6.18      bài 18 chương 6 lớp 11 (lý thuyết + bài tập theo dạng)
 *   11.6.bt      ôn tập chương (bài tập cuối chương)
 *   11.6.15p     đề kiểm tra 15 phút của chương
 *   11.0.gk1     đề giữa kì 1 (chương ghi 0); ck1 cuối kì 1, gk2 giữa kì 2, ck2 cuối kì 2
 *   9.0.thu3     đề thi thử số 3 của khóa Ôn thi vào 10 (lớp 9, chương 0)
 *   12.0.thu3    đề thi thử số 3 của khóa Ôn thi tốt nghiệp THPT (lớp 12, chương 0)
 * Chuyên đề của hai khóa ôn thi đánh số chương từ 51 trở lên (lớp 9: vào 10, lớp 12: THPT).
 */
(function () {
  function ch(n, title, lessons) { return { n: n, title: title, lessons: lessons }; }
  var SEMESTER = [['gk1', 'Đề kiểm tra giữa học kì 1'], ['ck1', 'Đề kiểm tra cuối học kì 1'], ['gk2', 'Đề kiểm tra giữa học kì 2'], ['ck2', 'Đề kiểm tra cuối học kì 2']];
  var MOCK = function (n) { var a = []; for (var i = 1; i <= n; i++) a.push(['thu' + i, 'Đề thi thử số ' + i]); return a; };

  var COURSES = [
    { id: 'toan-9', grade: '9', title: 'Toán 9', name: 'Toán lớp 9', kind: 'grade',
      desc: 'Hệ phương trình, căn thức, hệ thức lượng, đường tròn, phương trình bậc hai, thống kê và xác suất.',
      exams: SEMESTER, chapters: [
        ch(1, 'Phương trình và hệ hai phương trình bậc nhất hai ẩn', [[1, 'Khái niệm phương trình và hệ hai phương trình bậc nhất hai ẩn'], [2, 'Giải hệ hai phương trình bậc nhất hai ẩn'], [3, 'Giải bài toán bằng cách lập hệ phương trình']]),
        ch(2, 'Phương trình và bất phương trình bậc nhất một ẩn', [[4, 'Phương trình quy về phương trình bậc nhất một ẩn'], [5, 'Bất đẳng thức và tính chất'], [6, 'Bất phương trình bậc nhất một ẩn']]),
        ch(3, 'Căn bậc hai và căn bậc ba', [[7, 'Căn bậc hai và căn thức bậc hai'], [8, 'Khai căn bậc hai với phép nhân và phép chia'], [9, 'Biến đổi đơn giản và rút gọn biểu thức chứa căn thức bậc hai'], [10, 'Căn bậc ba và căn thức bậc ba']]),
        ch(4, 'Hệ thức lượng trong tam giác vuông', [[11, 'Tỉ số lượng giác của góc nhọn'], [12, 'Một số hệ thức giữa cạnh, góc trong tam giác vuông và ứng dụng']]),
        ch(5, 'Đường tròn', [[13, 'Mở đầu về đường tròn'], [14, 'Cung và dây của một đường tròn'], [15, 'Độ dài của cung tròn. Diện tích hình quạt tròn và hình vành khuyên'], [16, 'Vị trí tương đối của đường thẳng và đường tròn'], [17, 'Vị trí tương đối của hai đường tròn']]),
        ch(6, 'Hàm số y = ax² (a ≠ 0). Phương trình bậc hai một ẩn', [[18, 'Hàm số y = ax² (a ≠ 0)'], [19, 'Phương trình bậc hai một ẩn'], [20, 'Định lí Viète và ứng dụng'], [21, 'Giải bài toán bằng cách lập phương trình']]),
        ch(7, 'Tần số và tần số tương đối', [[22, 'Bảng tần số và biểu đồ tần số'], [23, 'Bảng tần số tương đối và biểu đồ tần số tương đối'], [24, 'Bảng tần số, tần số tương đối ghép nhóm và biểu đồ']]),
        ch(8, 'Xác suất của biến cố trong một số mô hình xác suất đơn giản', [[25, 'Phép thử ngẫu nhiên và không gian mẫu'], [26, 'Xác suất của biến cố liên quan tới phép thử']]),
        ch(9, 'Đường tròn ngoại tiếp và đường tròn nội tiếp', [[27, 'Góc nội tiếp'], [28, 'Đường tròn ngoại tiếp và đường tròn nội tiếp của một tam giác'], [29, 'Tứ giác nội tiếp'], [30, 'Đa giác đều']]),
        ch(10, 'Một số hình khối trong thực tiễn', [[31, 'Hình trụ và hình nón'], [32, 'Hình cầu']])
      ] },
    { id: 'toan-10', grade: '10', title: 'Toán 10', name: 'Toán lớp 10', kind: 'grade',
      desc: 'Mệnh đề, tập hợp, hệ thức lượng, vectơ, hàm số bậc hai, tọa độ phẳng, tổ hợp và xác suất.',
      exams: SEMESTER, chapters: [
        ch(1, 'Mệnh đề và tập hợp', [[1, 'Mệnh đề'], [2, 'Tập hợp và các phép toán trên tập hợp']]),
        ch(2, 'Bất phương trình và hệ bất phương trình bậc nhất hai ẩn', [[3, 'Bất phương trình bậc nhất hai ẩn'], [4, 'Hệ bất phương trình bậc nhất hai ẩn']]),
        ch(3, 'Hệ thức lượng trong tam giác', [[5, 'Giá trị lượng giác của một góc từ 0° đến 180°'], [6, 'Hệ thức lượng trong tam giác']]),
        ch(4, 'Vectơ', [[7, 'Các khái niệm mở đầu'], [8, 'Tổng và hiệu của hai vectơ'], [9, 'Tích của một vectơ với một số'], [10, 'Vectơ trong mặt phẳng tọa độ'], [11, 'Tích vô hướng của hai vectơ']]),
        ch(5, 'Các số đặc trưng của mẫu số liệu không ghép nhóm', [[12, 'Số gần đúng và sai số'], [13, 'Các số đặc trưng đo xu thế trung tâm'], [14, 'Các số đặc trưng đo độ phân tán']]),
        ch(6, 'Hàm số, đồ thị và ứng dụng', [[15, 'Hàm số'], [16, 'Hàm số bậc hai'], [17, 'Dấu của tam thức bậc hai'], [18, 'Phương trình quy về phương trình bậc hai']]),
        ch(7, 'Phương pháp tọa độ trong mặt phẳng', [[19, 'Phương trình đường thẳng'], [20, 'Vị trí tương đối giữa hai đường thẳng. Góc và khoảng cách'], [21, 'Đường tròn trong mặt phẳng tọa độ'], [22, 'Ba đường conic']]),
        ch(8, 'Đại số tổ hợp', [[23, 'Quy tắc đếm'], [24, 'Hoán vị, chỉnh hợp và tổ hợp'], [25, 'Nhị thức Newton']]),
        ch(9, 'Tính xác suất theo định nghĩa cổ điển', [[26, 'Biến cố và định nghĩa cổ điển của xác suất'], [27, 'Thực hành tính xác suất theo định nghĩa cổ điển']])
      ] },
    { id: 'toan-11', grade: '11', title: 'Toán 11', name: 'Toán lớp 11', kind: 'grade',
      desc: 'Nội dung gồm các chủ đề về lượng giác, dãy số, giới hạn, hàm số mũ và logarit, hình học không gian, xác suất, đạo hàm.',
      exams: SEMESTER, chapters: [
        ch(1, 'Hàm số lượng giác và phương trình lượng giác', [[1, 'Giá trị lượng giác của góc lượng giác'], [2, 'Công thức lượng giác'], [3, 'Hàm số lượng giác'], [4, 'Phương trình lượng giác cơ bản']]),
        ch(2, 'Dãy số. Cấp số cộng và cấp số nhân', [[5, 'Dãy số'], [6, 'Cấp số cộng'], [7, 'Cấp số nhân']]),
        ch(3, 'Các số đặc trưng đo xu thế trung tâm của mẫu số liệu ghép nhóm', [[8, 'Mẫu số liệu ghép nhóm'], [9, 'Các số đặc trưng đo xu thế trung tâm']]),
        ch(4, 'Quan hệ song song trong không gian', [[10, 'Đường thẳng và mặt phẳng trong không gian'], [11, 'Hai đường thẳng song song'], [12, 'Đường thẳng và mặt phẳng song song'], [13, 'Hai mặt phẳng song song'], [14, 'Phép chiếu song song']]),
        ch(5, 'Giới hạn. Hàm số liên tục', [[15, 'Giới hạn của dãy số'], [16, 'Giới hạn của hàm số'], [17, 'Hàm số liên tục']]),
        ch(6, 'Hàm số mũ và hàm số lôgarit', [[18, 'Luỹ thừa với số mũ thực'], [19, 'Lôgarit'], [20, 'Hàm số mũ và hàm số lôgarit'], [21, 'Phương trình, bất phương trình mũ và lôgarit']]),
        ch(7, 'Quan hệ vuông góc trong không gian', [[22, 'Hai đường thẳng vuông góc'], [23, 'Đường thẳng vuông góc với mặt phẳng'], [24, 'Phép chiếu vuông góc. Góc giữa đường thẳng và mặt phẳng'], [25, 'Hai mặt phẳng vuông góc'], [26, 'Khoảng cách'], [27, 'Thể tích']]),
        ch(8, 'Các quy tắc tính xác suất', [[28, 'Biến cố hợp, biến cố giao, biến cố độc lập'], [29, 'Công thức cộng xác suất'], [30, 'Công thức nhân xác suất cho hai biến cố độc lập']]),
        ch(9, 'Đạo hàm', [[31, 'Định nghĩa và ý nghĩa của đạo hàm'], [32, 'Các quy tắc tính đạo hàm'], [33, 'Đạo hàm cấp hai']])
      ] },
    { id: 'toan-12', grade: '12', title: 'Toán 12', name: 'Toán lớp 12', kind: 'grade',
      desc: 'Ứng dụng đạo hàm, vectơ và tọa độ không gian, nguyên hàm, tích phân, xác suất có điều kiện.',
      exams: SEMESTER, chapters: [
        ch(1, 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị của hàm số', [[1, 'Tính đơn điệu và cực trị của hàm số'], [2, 'Giá trị lớn nhất và giá trị nhỏ nhất của hàm số'], [3, 'Đường tiệm cận của đồ thị hàm số'], [4, 'Khảo sát sự biến thiên và vẽ đồ thị của hàm số'], [5, 'Ứng dụng đạo hàm để giải quyết một số vấn đề liên quan đến thực tiễn']]),
        ch(2, 'Vectơ và hệ trục tọa độ trong không gian', [[6, 'Vectơ trong không gian'], [7, 'Hệ trục tọa độ trong không gian'], [8, 'Biểu thức tọa độ của các phép toán vectơ']]),
        ch(3, 'Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm', [[9, 'Khoảng biến thiên và khoảng tứ phân vị'], [10, 'Phương sai và độ lệch chuẩn']]),
        ch(4, 'Nguyên hàm và tích phân', [[11, 'Nguyên hàm'], [12, 'Tích phân'], [13, 'Ứng dụng hình học của tích phân']]),
        ch(5, 'Phương pháp tọa độ trong không gian', [[14, 'Phương trình mặt phẳng'], [15, 'Phương trình đường thẳng trong không gian'], [16, 'Công thức tính góc trong không gian'], [17, 'Phương trình mặt cầu']]),
        ch(6, 'Xác suất có điều kiện', [[18, 'Xác suất có điều kiện'], [19, 'Công thức xác suất toàn phần và công thức Bayes']])
      ] },
    { id: 'on-thi-vao-10', grade: '9', title: 'Ôn thi vào 10', name: 'Ôn thi vào lớp 10', kind: 'prep',
      big: 'Ôn thi vào 10', cardName: 'Đề tuyển sinh lớp 10 Hà Nội',
      desc: 'Ôn theo chuyên đề trọng tâm, bám sát cấu trúc đề tuyển sinh vào lớp 10 của Sở GD&ĐT Hà Nội, kèm đề thi thử có lời giải.',
      examsTitle: 'Đề thi thử vào lớp 10', exams: MOCK(10), chapters: [
        ch(51, 'Căn thức bậc hai và rút gọn biểu thức', [[1, 'Rút gọn biểu thức chứa căn'], [2, 'Bài toán phụ sau rút gọn: tìm x, so sánh, giá trị lớn nhất, nhỏ nhất']]),
        ch(52, 'Hệ phương trình bậc nhất hai ẩn', [[1, 'Giải hệ phương trình bậc nhất hai ẩn'], [2, 'Hệ phương trình chứa tham số']]),
        ch(53, 'Hàm số y = ax², phương trình bậc hai và định lí Viète', [[1, 'Đồ thị hàm số y = ax² và đường thẳng'], [2, 'Giải phương trình bậc hai, phương trình quy về bậc hai'], [3, 'Định lí Viète và bài toán tham số']]),
        ch(54, 'Giải bài toán bằng cách lập phương trình, hệ phương trình', [[1, 'Toán chuyển động, năng suất, công việc'], [2, 'Toán có nội dung hình học và thực tế']]),
        ch(55, 'Hệ thức lượng trong tam giác vuông', [[1, 'Tỉ số lượng giác và hệ thức cạnh, góc'], [2, 'Bài toán thực tế về hệ thức lượng']]),
        ch(56, 'Đường tròn và tứ giác nội tiếp', [[1, 'Chứng minh tứ giác nội tiếp'], [2, 'Tiếp tuyến, góc nội tiếp và hệ thức hình học'], [3, 'Bài toán hình học tổng hợp']]),
        ch(57, 'Thống kê và xác suất', [[1, 'Bảng tần số, biểu đồ'], [2, 'Xác suất của biến cố']]),
        ch(58, 'Hình khối trong thực tiễn', [[1, 'Hình trụ, hình nón, hình cầu']])
      ] },
    { id: 'on-thi-thpt', grade: '12', title: 'Ôn thi tốt nghiệp THPT', name: 'Ôn thi tốt nghiệp THPT', kind: 'prep',
      big: 'Ôn thi tốt nghiệp THPTQG', cardName: 'Theo cấu trúc đề mới từ 2025',
      desc: 'Ôn theo cấu trúc đề tốt nghiệp THPT mới: trắc nghiệm, đúng sai, trả lời ngắn. Đề thi thử chấm điểm ngay.',
      examsTitle: 'Đề thi thử tốt nghiệp THPT', exams: MOCK(10), chapters: [
        ch(51, 'Ứng dụng đạo hàm và khảo sát hàm số', [[1, 'Đơn điệu, cực trị, giá trị lớn nhất, nhỏ nhất'], [2, 'Tiệm cận và đọc đồ thị hàm số'], [3, 'Bài toán thực tế dùng đạo hàm']]),
        ch(52, 'Hàm số mũ và hàm số lôgarit', [[1, 'Lũy thừa, lôgarit và hàm số mũ, lôgarit'], [2, 'Phương trình, bất phương trình mũ và lôgarit']]),
        ch(53, 'Nguyên hàm và tích phân', [[1, 'Nguyên hàm và tích phân'], [2, 'Ứng dụng tích phân: diện tích, thể tích, chuyển động']]),
        ch(54, 'Hình học không gian', [[1, 'Góc và khoảng cách'], [2, 'Thể tích khối đa diện']]),
        ch(55, 'Phương pháp tọa độ trong không gian', [[1, 'Vectơ và tọa độ trong không gian'], [2, 'Mặt phẳng, đường thẳng, mặt cầu']]),
        ch(56, 'Thống kê', [[1, 'Các số đặc trưng của mẫu số liệu ghép nhóm']]),
        ch(57, 'Xác suất', [[1, 'Quy tắc tính xác suất'], [2, 'Xác suất có điều kiện, công thức Bayes']]),
        ch(58, 'Lượng giác, dãy số và cấp số', [[1, 'Phương trình lượng giác'], [2, 'Cấp số cộng, cấp số nhân']])
      ] }
  ];

  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  var BY_ID = {}, C = {};
  COURSES.forEach(function (c) { BY_ID[c.id] = c; if (c.kind === 'grade') C[c.grade] = c; });

  // Khóa học chứa một chương: chương 51 trở lên thuộc khóa ôn thi
  function courseOf(grade, chN) {
    return COURSES.filter(function (c) { return c.grade === String(grade) && (+chN >= 51 ? c.kind === 'prep' : c.kind === 'grade'); })[0] || null;
  }
  function findChapter(grade, chN) {
    var c = courseOf(grade, chN); if (!c) return null;
    return c.chapters.filter(function (x) { return x.n === +chN; })[0] || null;
  }
  function chapterName(c) { return c.n >= 51 ? 'Chuyên đề ' + (c.n - 50) : 'Chương ' + ROMAN[c.n]; }

  // Danh sách phẳng các bài của một chương, kèm "Ôn tập chương" (không có ở chuyên đề ôn thi)
  function lessonsOf(grade, chN) {
    var c = findChapter(grade, chN); if (!c) return [];
    var list = c.lessons.map(function (l) {
      return { id: grade + '.' + c.n + '.' + l[0], label: (c.n >= 51 ? '' : 'Bài ' + l[0] + '. ') + l[1] };
    });
    if (c.n < 51) list.push({ id: grade + '.' + c.n + '.bt', label: 'Bài tập cuối chương ' + ROMAN[c.n] });
    return list;
  }
  function chapterLabel(grade, chN) {
    var c = findChapter(grade, chN);
    return c ? chapterName(c) + '. ' + c.title : '';
  }
  function lessonLabel(id) {
    var p = String(id || '').split('.');
    if (p[1] === '0') {
      var all = COURSES.filter(function (c) { return c.grade === p[0]; });
      for (var i = 0; i < all.length; i++) {
        var e = (all[i].exams || []).filter(function (x) { return x[0] === p[2]; })[0];
        if (e) return e[1];
      }
      return '';
    }
    if (p[2] === '15p') { var c = findChapter(p[0], p[1]); return c ? 'Đề kiểm tra 15 phút ' + chapterName(c).toLowerCase() : ''; }
    var l = lessonsOf(p[0], p[1]).filter(function (x) { return x.id === id; })[0];
    return l ? l.label : '';
  }
  window.MMCurriculum = { courses: COURSES, byId: BY_ID, data: C, roman: ROMAN, courseOf: courseOf, chapterName: chapterName,
    lessonsOf: lessonsOf, chapterLabel: chapterLabel, lessonLabel: lessonLabel };
})();
      