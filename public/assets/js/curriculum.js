/**
 * Mục lục các khóa học (theo sách Toán, bộ Kết nối tri thức) dùng cho ngân hàng câu hỏi và đề.
 * Mã bài: "<lớp>.<chương>.<bài>", ví dụ "11.6.18"; bài tập cuối chương dùng "bt": "11.6.bt".
 * Thêm lớp khác: thêm một mục vào CURRICULUM, không cần sửa máy chủ.
 */
(function () {
  var C = {
    '11': {
      title: 'Toán 11',
      chapters: [
        { n: 1, title: 'Hàm số lượng giác và phương trình lượng giác', lessons: [
          [1, 'Giá trị lượng giác của góc lượng giác'], [2, 'Công thức lượng giác'], [3, 'Hàm số lượng giác'], [4, 'Phương trình lượng giác cơ bản']] },
        { n: 2, title: 'Dãy số. Cấp số cộng và cấp số nhân', lessons: [
          [5, 'Dãy số'], [6, 'Cấp số cộng'], [7, 'Cấp số nhân']] },
        { n: 3, title: 'Các số đặc trưng đo xu thế trung tâm của mẫu số liệu ghép nhóm', lessons: [
          [8, 'Mẫu số liệu ghép nhóm'], [9, 'Các số đặc trưng đo xu thế trung tâm']] },
        { n: 4, title: 'Quan hệ song song trong không gian', lessons: [
          [10, 'Đường thẳng và mặt phẳng trong không gian'], [11, 'Hai đường thẳng song song'], [12, 'Đường thẳng và mặt phẳng song song'],
          [13, 'Hai mặt phẳng song song'], [14, 'Phép chiếu song song']] },
        { n: 5, title: 'Giới hạn. Hàm số liên tục', lessons: [
          [15, 'Giới hạn của dãy số'], [16, 'Giới hạn của hàm số'], [17, 'Hàm số liên tục']] },
        { n: 6, title: 'Hàm số mũ và hàm số lôgarit', lessons: [
          [18, 'Luỹ thừa với số mũ thực'], [19, 'Lôgarit'], [20, 'Hàm số mũ và hàm số lôgarit'], [21, 'Phương trình, bất phương trình mũ và lôgarit']] },
        { n: 7, title: 'Quan hệ vuông góc trong không gian', lessons: [
          [22, 'Hai đường thẳng vuông góc'], [23, 'Đường thẳng vuông góc với mặt phẳng'], [24, 'Phép chiếu vuông góc. Góc giữa đường thẳng và mặt phẳng'],
          [25, 'Hai mặt phẳng vuông góc'], [26, 'Khoảng cách'], [27, 'Thể tích']] },
        { n: 8, title: 'Các quy tắc tính xác suất', lessons: [
          [28, 'Biến cố hợp, biến cố giao, biến cố độc lập'], [29, 'Công thức cộng xác suất'], [30, 'Công thức nhân xác suất cho hai biến cố độc lập']] },
        { n: 9, title: 'Đạo hàm', lessons: [
          [31, 'Định nghĩa và ý nghĩa của đạo hàm'], [32, 'Các quy tắc tính đạo hàm'], [33, 'Đạo hàm cấp hai']] }
      ]
    }
  };
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  // Danh sách phẳng các bài của một chương, kèm "Bài tập cuối chương"
  function lessonsOf(grade, ch) {
    var g = C[grade]; if (!g) return [];
    var c = g.chapters.filter(function (x) { return x.n === +ch; })[0]; if (!c) return [];
    var list = c.lessons.map(function (l) { return { id: grade + '.' + c.n + '.' + l[0], label: 'Bài ' + l[0] + '. ' + l[1] }; });
    list.push({ id: grade + '.' + c.n + '.bt', label: 'Bài tập cuối chương ' + ROMAN[c.n] });
    return list;
  }
  function chapterLabel(grade, ch) {
    var g = C[grade]; if (!g) return '';
    var c = g.chapters.filter(function (x) { return x.n === +ch; })[0];
    return c ? 'Chương ' + ROMAN[c.n] + '. ' + c.title : '';
  }
  function lessonLabel(id) {
    var p = String(id || '').split('.');
    var l = lessonsOf(p[0], p[1]).filter(function (x) { return x.id === id; })[0];
    return l ? l.label : '';
  }
  window.MMCurriculum = { data: C, roman: ROMAN, lessonsOf: lessonsOf, chapterLabel: chapterLabel, lessonLabel: lessonLabel };
})();
