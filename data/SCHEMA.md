# Cấu trúc dữ liệu chương (data/chapterN.js)

Mỗi chương là một file JavaScript thuần (không dùng ES module để có thể mở `index.html` trực tiếp bằng `file://`).

```js
window.HCM_DATA = window.HCM_DATA || { chapters: [] };
window.HCM_DATA.chapters.push({
  id: 1,                                   // số chương 1..6
  title: "Khái niệm, đối tượng, phương pháp nghiên cứu và ý nghĩa học tập môn Tư tưởng Hồ Chí Minh",
  shortTitle: "Nhập môn TTHCM",            // ≤ 30 ký tự, dùng cho thẻ/menu
  summary: "1–2 câu giới thiệu nội dung chương.",
  keyPoints: [                             // 5–8 ý "ghi nhớ nhanh", mỗi ý 1 câu
    "..."
  ],
  sections: [                              // Accordion: mỗi mục lớn trong giáo trình
    {
      id: "c1-s1",
      heading: "I. KHÁI NIỆM TƯ TƯỞNG HỒ CHÍ MINH",
      blocks: [
        { type: "paragraph", text: "Văn bản; có thể dùng **in đậm** để nhấn mạnh." },
        { type: "list", title: "Tiêu đề (không bắt buộc)", items: ["ý 1", "ý 2"] },
        { type: "quote", text: "Câu nói nguyên văn", source: "Hồ Chí Minh: Toàn tập, t.12, tr.403" },
        { type: "timeline", title: "(không bắt buộc)", items: [{ time: "5/6/1911", event: "..." }] },
        { type: "table", title: "Bảng so sánh ...", headers: ["Tiêu chí", "A", "B"], rows: [["...", "...", "..."]] },
        { type: "terms", items: [{ term: "Thuật ngữ", definition: "Định nghĩa" }] },
        { type: "highlight", text: "Ý trọng tâm cần nhớ (hiển thị dạng callout)." }
      ]
    }
  ],
  questions: [
    {
      id: "c1-q01",                        // duy nhất toàn ứng dụng
      question: "Nội dung câu hỏi?",
      options: ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"], // đúng 4 phương án, KHÔNG có tiền tố "A."
      answer: 2,                           // chỉ số 0..3 của đáp án đúng
      explanation: "Giải thích ngắn gọn vì sao đúng.",
      source: "Chương 1 – Mục I.1. Khái niệm tư tưởng Hồ Chí Minh"
    }
  ]
});
```

Quy tắc:
- Văn bản hỗ trợ cú pháp `**in đậm**` (được hiển thị nổi bật). Không dùng HTML.
- Không dùng phương án "Tất cả các đáp án trên"/"Cả A, B, C" vì đáp án sẽ bị trộn ngẫu nhiên.
- Để thêm câu hỏi: thêm object mới vào mảng `questions` với `id` chưa trùng.
- Kiểm tra dữ liệu: `node scripts/validate-data.js`.
