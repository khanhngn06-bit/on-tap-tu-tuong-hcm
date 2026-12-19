# Ôn tập môn Tư tưởng Hồ Chí Minh (6 Chương)

Ứng dụng web ôn tập lý thuyết trọng tâm và làm bài tập trắc nghiệm khách quan dành cho sinh viên bậc đại học (không chuyên ngành lý luận chính trị), biên soạn bám sát **Giáo trình Tư tưởng Hồ Chí Minh – Bộ Giáo dục và Đào tạo (Hà Nội, 8/2021)**.

## Cấu trúc thư mục

```text
on-tap-tu-tuong-hcm/
├── index.html                  # Trang ứng dụng chính (SPA)
├── package.json                # Script biên dịch Tailwind CSS & kiểm tra dữ liệu
├── src/
│   └── input.css               # Nguồn Tailwind CSS v4 & bảng màu học thuật
├── css/
│   ├── tailwind.css            # CSS Tailwind đã biên dịch sẵn (chạy được offline)
│   └── styles.css              # Typography học thuật, Dark/Light mode, hiệu ứng
├── data/
│   ├── SCHEMA.md               # Hướng dẫn cấu trúc dữ liệu để thêm/sửa câu hỏi
│   ├── chapter1.js             # Chương 1: 7 mục lý thuyết + 20 câu trắc nghiệm
│   ├── chapter2.js             # Chương 2: 7 mục lý thuyết + 20 câu trắc nghiệm
│   ├── chapter3.js             # Chương 3: 7 mục lý thuyết + 20 câu trắc nghiệm
│   ├── chapter4.js             # Chương 4: 8 mục lý thuyết + 20 câu trắc nghiệm
│   ├── chapter5.js             # Chương 5: 8 mục lý thuyết + 20 câu trắc nghiệm
│   ├── chapter6.js             # Chương 6: 9 mục lý thuyết + 20 câu trắc nghiệm
│   └── data.js                 # Bộ tổng hợp dữ liệu (HCM_DB) & tìm kiếm toàn văn
├── js/
│   ├── utils.js                # Chuẩn hóa tiếng Việt không dấu, trộn Fisher-Yates, định dạng
│   ├── storage.js              # Lưu tiến độ, điểm số, lịch sử & câu sai bằng localStorage
│   ├── dashboard.js            # Trang chủ (Dashboard)
│   ├── theory.js               # Ôn tập Lý thuyết 6 chương & tìm kiếm nhanh
│   ├── quiz.js                 # Luyện tập Trắc nghiệm (Ôn tập & Thi thử tính giờ)
│   ├── history.js              # Lịch sử làm bài & Ngân hàng ôn lại câu sai
│   └── app.js                  # Điều hướng, Sidebar/Drawer responsive, Dark/Light mode
└── scripts/
    └── validate-data.js        # Kiểm tra hợp lệ cấu trúc, ID, đáp án & phân bố A/B/C/D
```

## Cách chạy ứng dụng

- **Mở trực tiếp:** Mở file `index.html` bằng trình duyệt (không cần backend, chạy offline).
- **Hoặc chạy qua máy chủ tĩnh:**
  ```bash
  python3 -m http.server 4173
  ```
  Sau đó mở `http://localhost:4173`.

## Cách bổ sung thêm câu hỏi hoặc lý thuyết

1. Mở file chương tương ứng trong `data/chapter1.js` … `data/chapter6.js` (xem quy ước tại `data/SCHEMA.md`).
2. Thêm phần tử mới vào mảng `questions` với `id` duy nhất, đủ 4 đáp án `options` và chỉ số đáp án đúng `answer` (`0..3`).
3. Chạy lệnh kiểm tra tự động:
   ```bash
   npm run validate
   ```
4. Nếu chỉnh sửa class Tailwind mới trong HTML/JS, biên dịch lại CSS:
   ```bash
   npm run build:css
   ```
