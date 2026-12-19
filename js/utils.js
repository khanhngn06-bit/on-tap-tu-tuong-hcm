/**
 * js/utils.js
 * Các hàm tiện ích: xử lý chuỗi, định dạng văn bản học thuật, tìm kiếm tiếng Việt, trộn Fisher-Yates, định dạng thời gian.
 */
(function (global) {
  "use strict";

  const OPTION_LETTERS = ["A", "B", "C", "D"];

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Chuyển cú pháp **in đậm** thành <strong>...</strong> an toàn (escape HTML trước).
   */
  function renderRichText(text, highlightQuery) {
    if (!text) return "";
    let html = escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    if (highlightQuery && highlightQuery.trim()) {
      html = highlightHtmlText(html, highlightQuery);
    }
    return html;
  }

  /**
   * Chuẩn hóa tiếng Việt về chữ thường, bỏ dấu (dùng cho tìm kiếm nhanh không phân biệt dấu).
   */
  function normalizeVi(str) {
    if (!str) return "";
    return String(str)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  }

  function isWordChar(ch) {
    return /[a-z0-9]/.test(ch || "");
  }

  /**
   * Tạo danh sách các khoảng [start, end] khớp query trong chuỗi gốc (ưu tiên cụm từ & tôn trọng ranh giới từ).
   */
  function findMatchRanges(original, query) {
    const cleanQ = (query || "").trim();
    if (!cleanQ || !original) return [];
    const normQuery = normalizeVi(cleanQ).replace(/\s+/g, " ").trim();
    const tokens = normQuery.split(" ").filter((t) => t.length >= 1);
    if (!tokens.length) return [];

    // Xây dựng ánh xạ vị trí từ chuỗi đã chuẩn hóa về chuỗi gốc
    const normChars = [];
    const indexMap = [];
    for (let i = 0; i < original.length; i++) {
      const normPiece = normalizeVi(original[i]);
      for (let j = 0; j < normPiece.length; j++) {
        normChars.push(normPiece[j]);
        indexMap.push(i);
      }
    }
    const normStr = normChars.join("");
    const ranges = [];

    // Ưu tiên khớp chính xác cả cụm từ với ranh giới từ
    if (tokens.length > 1) {
      let pos = 0;
      while ((pos = normStr.indexOf(normQuery, pos)) !== -1) {
        const leftOk = pos === 0 || !isWordChar(normStr[pos - 1]);
        const endPos = pos + normQuery.length;
        const rightOk = endPos >= normStr.length || !isWordChar(normStr[endPos]);
        if (leftOk && rightOk) {
          ranges.push([indexMap[pos], indexMap[endPos - 1] + 1]);
        }
        pos += normQuery.length;
      }
    }

    // Nếu không có khớp nguyên cụm, khớp từng từ theo ranh giới từ
    if (!ranges.length) {
      tokens.forEach((tok) => {
        let pos = 0;
        while ((pos = normStr.indexOf(tok, pos)) !== -1) {
          const leftOk = pos === 0 || !isWordChar(normStr[pos - 1]);
          const endPos = pos + tok.length;
          const rightOk = endPos >= normStr.length || !isWordChar(normStr[endPos]);
          if (leftOk && rightOk) {
            ranges.push([indexMap[pos], indexMap[endPos - 1] + 1]);
          }
          pos += tok.length;
        }
      });
    }

    if (!ranges.length) return [];
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [ranges[0]];
    for (let i = 1; i < ranges.length; i++) {
      const prev = merged[merged.length - 1];
      if (ranges[i][0] <= prev[1]) {
        prev[1] = Math.max(prev[1], ranges[i][1]);
      } else {
        merged.push(ranges[i]);
      }
    }
    return merged;
  }

  /**
   * Tô sáng từ khóa trong văn bản thuần (escape HTML + chèn <mark class="search-hit">).
   */
  function highlightPlainText(text, query, maxLength) {
    if (!text) return "";
    let working = String(text);
    const ranges = findMatchRanges(working, query);

    // Nếu cần cắt đoạn trích quanh vị trí khớp đầu tiên
    if (maxLength && working.length > maxLength) {
      const firstHit = ranges.length ? ranges[0][0] : 0;
      const start = Math.max(0, firstHit - Math.floor(maxLength * 0.35));
      const end = Math.min(working.length, start + maxLength);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < working.length ? "…" : "";
      working = prefix + working.slice(start, end) + suffix;
      return highlightPlainText(working, query, 0);
    }

    if (!ranges.length) return escapeHtml(working);
    let out = "";
    let cursor = 0;
    ranges.forEach(([s, e]) => {
      out += escapeHtml(working.slice(cursor, s));
      out += `<mark class="search-hit">${escapeHtml(working.slice(s, e))}</mark>`;
      cursor = e;
    });
    out += escapeHtml(working.slice(cursor));
    return out;
  }

  /**
   * Tô sáng từ khóa trong HTML đơn giản (chỉ tác động lên phần text ngoài thẻ HTML).
   */
  function highlightHtmlText(html, query) {
    if (!query || !query.trim()) return html;
    return html.replace(/(<[^>]+>)|([^<]+)/g, (match, tag, text) => {
      if (tag) return tag;
      return highlightPlainText(decodeBasicEntities(text), query, 0);
    });
  }

  function decodeBasicEntities(str) {
    return str
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  /**
   * Trộn mảng theo thuật toán Fisher-Yates (trả về bản sao mới).
   */
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * Chuẩn bị câu hỏi cho một phiên làm bài (tùy chọn trộn đáp án và vẫn bảo toàn đáp án đúng).
   */
  function prepareQuestionItem(q, shouldShuffleOptions) {
    const indexed = q.options.map((text, origIdx) => ({ text, origIdx }));
    const finalOpts = shouldShuffleOptions ? shuffleArray(indexed) : indexed;
    const correctIndex = finalOpts.findIndex((o) => o.origIdx === q.answer);
    return {
      ...q,
      displayOptions: finalOpts.map((o) => o.text),
      optionOrigMap: finalOpts.map((o) => o.origIdx),
      correctDisplayIndex: correctIndex,
    };
  }

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  }

  function formatDateTime(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  function formatScore10(correct, total) {
    if (!total) return "0.0";
    return ((correct / total) * 10).toFixed(1);
  }

  function percent(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 100);
  }

  function getScoreFeedback(pct) {
    if (pct >= 90) return { label: "Xuất sắc", tone: "emerald", note: "Bạn nắm rất chắc kiến thức giáo trình và các mốc quan trọng!" };
    if (pct >= 75) return { label: "Khá giỏi", tone: "navy", note: "Nền tảng tốt! Hãy xem lại vài câu chưa chính xác để đạt điểm tối đa." };
    if (pct >= 50) return { label: "Đạt yêu cầu", tone: "amber", note: "Cần ôn kỹ lại các câu sai và hệ thống lại các mốc sự kiện, trích dẫn." };
    return { label: "Cần ôn tập thêm", tone: "crimson", note: "Hãy đọc lại phần Tóm tắt lý thuyết & Ghi nhớ nhanh trước khi thi lại nhé." };
  }

  global.HCM_UTILS = {
    OPTION_LETTERS,
    escapeHtml,
    renderRichText,
    normalizeVi,
    highlightPlainText,
    shuffleArray,
    prepareQuestionItem,
    formatDuration,
    formatDateTime,
    formatScore10,
    percent,
    getScoreFeedback,
  };
})(window);
