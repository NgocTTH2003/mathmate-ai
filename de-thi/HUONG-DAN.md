# Hướng dẫn soạn đề MathMate

Mỗi bài học là **một file chữ** (`.md`), mở bằng Notepad, VS Code hay bất kỳ trình soạn thảo nào.
Soạn xong, chạy lệnh kiểm tra để máy báo lỗi theo số dòng, rồi chạy lệnh nạp để đưa câu hỏi lên web.

> **Bảo mật đáp án:** kho GitHub của MathMate đang công khai, nên các thư mục `toan-9`, `toan-10`,
> `toan-11`, `toan-12` trong `de-thi` và `noi-dung-bai-hoc` (có đáp án) **không được đưa lên GitHub**
> (đã cài trong `.gitignore`). Hãy tự sao lưu hai thư mục này (Google Drive, USB...) để không mất bài.

---

## 1. Cấu trúc thư mục

Có hai thư mục, cách soạn và lệnh nạp giống hệt nhau:

- `de-thi/`: đề thi, đề kiểm tra không gắn với một bài học cụ thể (đề thi thử, đề cuối kì...).
- `noi-dung-bai-hoc/`: nội dung từng chương của khóa học: lý thuyết, bài tập luyện tập, tài liệu.

```
de-thi/
  HUONG-DAN.md                  ← file này
  MAU-DE.md                     ← file mẫu, chép ra để soạn bài mới
  toan-9/
    de-thi-thu-cuoi-hki1/       ← mỗi đề (hoặc nhóm đề) một thư mục

noi-dung-bai-hoc/
  toan-11/
    chuong-06-ham-so-mu-va-logarit/
      ly-thuyet/
        ly-thuyet-bai-18-luy-thua-voi-so-mu-thuc.md   ← lý thuyết bài 18
      bai-tap/
        bai-18-luy-thua-voi-so-mu-thuc.md             ← bài tập bài 18
        bai-19-logarit.md
        bai-20-ham-so-mu-va-ham-so-logarit.md
        bai-21-phuong-trinh-bat-phuong-trinh-mu-va-logarit.md
        bai-tap-cuoi-chuong-6.md
      hinh/                     ← ảnh hình vẽ của chương (đồ thị, hình học...)
      tai-lieu/                 ← file Word, ghi chú riêng (máy bỏ qua khi nạp)
      tai-lieu-tham-khao/       ← PDF tham khảo (máy bỏ qua khi nạp)
```

Tên file đặt tùy ý, máy chỉ đọc **phần đầu file** để biết câu hỏi thuộc bài nào.

## 2. Phần đầu file

Mỗi file bắt đầu bằng mấy dòng nằm giữa hai dòng `---`:

```
---
lop: 11
chuong: 6
bai: 18                 // số bài; xem bảng bên dưới cho 15p, bt, gk1, thu1...
ten_de: Luyện tập Bài 18. Luỹ thừa với số mũ thực
loai: bai-tap           // bai-tap hoặc de-kiem-tra
thoi_gian: 20           // phút; 0 = không giới hạn
xuat_ban: khong         // co = hiện cho học sinh ngay khi nạp (chỉ admin)
---
```

- `lop`, `chuong`, `bai`: **bắt buộc**.
- `ten_de`: có dòng này thì khi nạp, máy **tự tạo một đề/bài tập** gồm toàn bộ câu trong file.
  Bỏ dòng này thì câu hỏi chỉ vào ngân hàng câu hỏi.
- Dòng bắt đầu bằng `//` là ghi chú, máy bỏ qua.

**Giá trị của `chuong` và `bai`** (quyết định đề hiện ở đâu trong trang Khóa học):

| Loại | `chuong` | `bai` | Hiện ở |
|---|---|---|---|
| Bài tập theo dạng của một bài | số chương | số bài, ví dụ `18` | dòng của bài đó (nút **Bài tập**) |
| Đề kiểm tra 15 phút | số chương | `15p` | cuối chương |
| Ôn tập chương (bài tập cuối chương) | số chương | `bt` | cuối chương |
| Đề giữa kì 1, cuối kì 1, giữa kì 2, cuối kì 2 | `0` | `gk1`, `ck1`, `gk2`, `ck2` | mục **Đề kiểm tra định kì** |
| Đề thi thử vào 10 (`lop: 9`) hoặc tốt nghiệp THPT (`lop: 12`) | `0` | `thu1`, `thu2`... | khóa ôn thi, mục **Đề thi thử** |
| Bài của chuyên đề ôn thi | `51` trở lên (chuyên đề 1 = 51) | số bài trong chuyên đề | khóa ôn thi |

Danh sách chương, bài, chuyên đề nằm trong `public/assets/js/curriculum.js`.

## 3. Ba dạng câu (theo đề thi tốt nghiệp THPT từ 2025)

Mỗi câu bắt đầu bằng dòng `# Câu <số>` kèm **nhãn dạng câu** và **nhãn mức độ**:

| Nhãn dạng | Ý nghĩa | Điểm |
|---|---|---|
| `[TN]` | Trắc nghiệm 4 phương án | 0,25 |
| `[ĐS]` | Đúng/sai 4 ý | 1 ý 0,1 · 2 ý 0,25 · 3 ý 0,5 · 4 ý 1 |
| `[TLN]` | Trả lời ngắn (đáp án là số) | 0,5 |

| Nhãn mức độ | `[NB]` nhận biết | `[TH]` thông hiểu | `[VD]` vận dụng | `[VDC]` vận dụng cao |
|---|---|---|---|---|

### Trắc nghiệm `[TN]`: đánh dấu `*` trước phương án đúng

```
# Câu 1 [TN] [NB]
Với $a>0$, biểu thức $a^{\frac{2}{3}}\cdot a^{\frac{1}{3}}$ bằng
A. $a^{\frac{2}{9}}$
*B. $a$
C. $a^2$
D. $a^{\frac{1}{3}}$
Lời giải: $a^{\frac{2}{3}}\cdot a^{\frac{1}{3}}=a^{\frac{2}{3}+\frac{1}{3}}=a^1=a$.
```

### Đúng/sai `[ĐS]`: cuối mỗi ý ghi `[Đ]` hoặc `[S]`

```
# Câu 2 [ĐS] [TH]
Cho số thực $a>1$. Xét tính đúng sai của các mệnh đề sau.
a) $a^{\sqrt{2}}>a$ [Đ]
b) $a^{-2}=\dfrac{1}{a^2}$ [Đ]
c) $\left(a^{\sqrt{3}}\right)^{\sqrt{3}}=a^9$ [S]
d) $\sqrt[3]{a^2}=a^{\frac{3}{2}}$ [S]
Lời giải:
a) Đúng vì $\sqrt{2}>1$ và $a>1$.
c) Sai: $\left(a^{\sqrt{3}}\right)^{\sqrt{3}}=a^{3}$.
d) Sai: $\sqrt[3]{a^2}=a^{\frac{2}{3}}$.
```

### Trả lời ngắn `[TLN]`: dòng `Đáp án:` là một số

```
# Câu 3 [TLN] [VD]
Tính giá trị của biểu thức $P=8^{\frac{2}{3}}+16^{0{,}25}$.
Đáp án: 6
Lời giải: $8^{\frac{2}{3}}=\left(2^3\right)^{\frac{2}{3}}=4$, $16^{0{,}25}=\left(2^4\right)^{\frac{1}{4}}=2$, nên $P=6$.
```

- Số thập phân dùng dấu phẩy: `0,5`. Phân số viết `1/4`.
- Nhiều đáp án cùng đúng: cách nhau bởi dấu chấm phẩy, ví dụ `Đáp án: 0,25; 1/4`.

## 4. Công thức và trình bày

- Công thức trong dòng: `$...$`. Công thức riêng một dòng, căn giữa: `$$...$$`.
- Cú pháp LaTeX quen thuộc: `\frac{a}{b}`, `\dfrac{a}{b}`, `\sqrt{x}`, `\sqrt[3]{x}`, `a^{x}`, `\log_a b`,
  `\ln x`, `e^{x}`, `\le`, `\ge`, `\ne`, `\in`, `\mathbb{R}`, `\left( \right)`, `\Leftrightarrow`.
- Số thập phân **trong công thức** viết `0{,}25` (có ngoặc nhọn quanh dấu phẩy) để không bị tách thành "0, 25".
  Riêng dòng `Đáp án:` thì cứ viết `0,25`.
- Câu hỏi, phương án, lời giải đều viết được **nhiều dòng**: cứ xuống dòng bình thường.
- Lời giải bắt đầu bằng `Lời giải:` và kéo dài đến hết câu (đến dòng `# Câu` tiếp theo).
- Hình vẽ: đặt ảnh trong thư mục `hinh/` rồi ghi `![](hinh/ten-anh.png)` ở chỗ muốn hiện hình.
  (Hình sẽ được tải lên khi kho ảnh Cloudflare R2 được bật.)

## 5. File lý thuyết

Mỗi bài có thể có thêm một file lý thuyết (tên nên bắt đầu bằng `ly-thuyet-`). Phần đầu file:

```
---
lop: 11
chuong: 6
bai: 18
loai: ly-thuyet         // bắt buộc, để máy biết đây là lý thuyết
tieu_de: Luỹ thừa với số mũ thực
mo_ta: Một câu giới thiệu bài, hiện dưới tên bài
thoi_luong: 25          // số phút đọc ước tính
xuat_ban: khong
---
```

Nội dung viết như sau:

- `## 1. Tên mục` : mục lớn (hiện ở mục lục bên phải). `### Tên mục nhỏ` : mục nhỏ.
- Đoạn văn: viết bình thường, cách nhau bằng một dòng trống. `**chữ đậm**`, `*chữ nghiêng*`.
- Danh sách: mỗi dòng bắt đầu bằng `- `.
- **Hộp kiến thức** mở bằng `::: loại Tiêu đề` và đóng bằng `:::`. Các loại hộp:

| Loại | Hiện là | Loại | Hiện là |
|---|---|---|---|
| `dinh-nghia` | Định nghĩa | `chu-y` | Chú ý |
| `dinh-ly` | Định lý | `nhan-xet` | Nhận xét |
| `tinh-chat` | Tính chất | `meo` | Mẹo nhớ |
| `cong-thuc` | Công thức | `sai-lam` | Sai lầm thường gặp |
| `vi-du` | Ví dụ | `bai-tap` | Bài tập (tự luyện) |
| `phuong-phap` | Phương pháp | `muc-tieu` | Mục tiêu bài học |

- Trong hộp `vi-du` hoặc `bai-tap`, dòng `--- lời giải` tách đề và lời giải. Lời giải được **ẩn**, học sinh bấm
  "Xem lời giải" mới hiện (để tự làm trước).

```
::: vi-du 1
Tính $27^{\frac{2}{3}}$.
--- lời giải
$27^{\frac{2}{3}}=\left(\sqrt[3]{27}\right)^2=9$.
:::
```

- **Hình vẽ:** viết `![Chú thích hình](hinh/ten-file.png)` trên một dòng riêng. Tên file chỉ dùng chữ thường không dấu,
  số và dấu `-` (ví dụ `bai-18-bai-13.png`). Ảnh đặt ở `public/assets/hinh/<lớp>-<chương>/` (ví dụ `public/assets/hinh/9-6/`)
  rồi đưa lên web cùng mã nguồn. Đây là thư mục công khai: **chỉ để hình đề bài, hình minh họa**, không để ảnh chụp đáp án.

Xem file mẫu đầy đủ: `noi-dung-bai-hoc/toan-11/chuong-06-ham-so-mu-va-logarit/ly-thuyet/ly-thuyet-bai-18-luy-thua-voi-so-mu-thuc.md`.
Lệnh kiểm tra và nạp dùng chung với file bài tập (xem mục dưới). Sau khi nạp và xuất bản, bài giảng
hiện ở trang Khóa học (nút **Vào học**).

## 6. Kiểm tra và nạp đề

Mở terminal ở thư mục dự án `mathmate-ai`, rồi chạy:

```
node tools/de.js kiem-tra noi-dung-bai-hoc/toan-11/chuong-06-ham-so-mu-va-logarit
```

Máy đọc mọi file trong thư mục, báo số câu từng file, và chỉ ra lỗi kèm số dòng, ví dụ:

```
✗ bai-19-logarit.md
   dòng 24: Câu 3: chưa đánh dấu phương án đúng (thêm * trước chữ cái, ví dụ *C.)
```

Không còn lỗi thì nạp lên web:

```
node tools/de.js nap noi-dung-bai-hoc/toan-11/chuong-06-ham-so-mu-va-logarit
```

Đề thi thì trỏ vào thư mục trong `de-thi`, ví dụ `node tools/de.js nap de-thi/toan-9/de-thi-thu-cuoi-hki1`.

Lệnh hỏi email và mật khẩu (admin gõ `admin` và mật khẩu quản trị; giáo viên đã duyệt dùng tài khoản của mình).
Mặc định nạp lên trang thật; muốn thử trên máy thì thêm `--may` (dùng server `npx wrangler dev`).

- **Sửa rồi nạp lại không bị trùng:** máy nhận ra câu theo *tên file + số câu*. Sửa nội dung câu 3 rồi
  nạp lại thì câu 3 trên web được cập nhật.
- **Đổi số câu** (ví dụ chèn câu mới vào giữa) sẽ làm máy hiểu là câu khác. Nên thêm câu mới ở cuối file.
- Đề của giáo viên cần admin duyệt mới hiện cho học sinh.
