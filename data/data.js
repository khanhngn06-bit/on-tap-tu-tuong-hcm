/**
 * data/data.js
 * Bộ tổng hợp dữ liệu giáo trình & ngân hàng câu hỏi Tư tưởng Hồ Chí Minh (6 chương).
 * Mỗi chương được tách riêng tại data/chapter1.js ... data/chapter6.js để dễ bảo trì và mở rộng.
 */
(function (global) {
  "use strict";

  const rawChapters = (global.HCM_DATA && Array.isArray(global.HCM_DATA.chapters))
    ? global.HCM_DATA.chapters.slice().sort((a, b) => a.id - b.id)
    : [];

  const chapterMap = new Map();
  const questionMap = new Map();
  const allQuestions = [];
  const allSections = [];

  rawChapters.forEach((ch) => {
    chapterMap.set(ch.id, ch);
    (ch.sections || []).forEach((sec) => {
      allSections.push({
        chapterId: ch.id,
        chapterTitle: ch.title,
        chapterShortTitle: ch.shortTitle,
        ...sec,
      });
    });
    (ch.questions || []).forEach((q, idx) => {
      const enriched = {
        ...q,
        chapterId: ch.id,
        chapterShortTitle: ch.shortTitle,
        orderInChapter: idx + 1,
      };
      questionMap.set(q.id, enriched);
      allQuestions.push(enriched);
    });
  });

  function extractBlockText(block) {
    if (!block) return "";
    switch (block.type) {
      case "paragraph":
      case "highlight":
        return block.text || "";
      case "quote":
        return [block.text, block.source].filter(Boolean).join(" — ");
      case "list":
        return [block.title, ...(block.items || [])].filter(Boolean).join(" ");
      case "timeline":
        return [
          block.title,
          ...(block.items || []).map((i) => `${i.time}: ${i.event}`),
        ]
          .filter(Boolean)
          .join(" ");
      case "table":
        return [
          block.title,
          ...(block.headers || []),
          ...(block.rows || []).flat(),
        ]
          .filter(Boolean)
          .join(" ");
      case "terms":
        return (block.items || [])
          .map((i) => `${i.term}: ${i.definition}`)
          .join(" ");
      default:
        return "";
    }
  }

  global.HCM_DB = {
    chapters: rawChapters,
    allQuestions,
    allSections,

    getChapters() {
      return rawChapters;
    },

    getChapter(id) {
      return chapterMap.get(Number(id)) || null;
    },

    getQuestion(id) {
      return questionMap.get(id) || null;
    },

    getQuestionsByChapter(chapterId) {
      const ch = chapterMap.get(Number(chapterId));
      if (!ch) return [];
      return allQuestions.filter((q) => q.chapterId === ch.id);
    },

    getAllQuestions() {
      return allQuestions.slice();
    },

    getTotalSectionCount() {
      return allSections.length;
    },

    getTotalQuestionCount() {
      return allQuestions.length;
    },

    /**
     * Lấy bộ câu hỏi tổng hợp 6 chương cân đối theo số lượng mong muốn
     */
    sampleBalancedQuestions(count, shuffleFn) {
      const total = allQuestions.length;
      if (!count || count >= total) {
        return shuffleFn ? shuffleFn(allQuestions) : allQuestions.slice();
      }
      const perChapter = Math.floor(count / rawChapters.length);
      let remainder = count - perChapter * rawChapters.length;
      const chosen = [];
      const leftover = [];

      rawChapters.forEach((ch) => {
        const pool = shuffleFn
          ? shuffleFn(this.getQuestionsByChapter(ch.id))
          : this.getQuestionsByChapter(ch.id);
        const take = Math.min(pool.length, perChapter + (remainder > 0 ? 1 : 0));
        if (remainder > 0) remainder--;
        chosen.push(...pool.slice(0, take));
        leftover.push(...pool.slice(take));
      });

      if (chosen.length < count && leftover.length > 0) {
        const extra = shuffleFn ? shuffleFn(leftover) : leftover;
        chosen.push(...extra.slice(0, count - chosen.length));
      }
      return shuffleFn ? shuffleFn(chosen) : chosen;
    },

    /**
     * Tìm kiếm lý thuyết trên toàn bộ 6 chương (hỗ trợ có dấu & không dấu, ưu tiên khớp từ hoàn chỉnh)
     */
    searchTheory(query, normalizeFn) {
      const cleanQuery = (query || "").trim();
      if (!cleanQuery) return [];
      const normQ = normalizeFn ? normalizeFn(cleanQuery) : cleanQuery.toLowerCase();
      const tokens = normQ.split(/\s+/).filter(Boolean);
      if (!tokens.length) return [];

      const tokenRegexes = tokens.map((t) => {
        const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`);
      });
      const matchesAll = (normText) => tokenRegexes.every((re) => re.test(normText));

      const results = [];

      rawChapters.forEach((ch) => {
        // Kiểm tra keyPoints của chương
        (ch.keyPoints || []).forEach((kp, idx) => {
          const plain = kp.replace(/\*\*/g, "");
          const norm = normalizeFn ? normalizeFn(plain) : plain.toLowerCase();
          if (matchesAll(norm)) {
            results.push({
              chapterId: ch.id,
              chapterShortTitle: ch.shortTitle,
              sectionId: null,
              sectionHeading: `Ghi nhớ nhanh #${idx + 1}`,
              blockType: "keyPoint",
              snippet: plain,
            });
          }
        });

        // Kiểm tra các mục nội dung
        (ch.sections || []).forEach((sec) => {
          const headingNorm = normalizeFn
            ? normalizeFn(sec.heading)
            : sec.heading.toLowerCase();
          let matchedInSec = false;

          (sec.blocks || []).forEach((blk) => {
            const rawText = extractBlockText(blk).replace(/\*\*/g, "");
            const norm = normalizeFn
              ? normalizeFn(rawText)
              : rawText.toLowerCase();
            if (matchesAll(norm)) {
              matchedInSec = true;
              results.push({
                chapterId: ch.id,
                chapterShortTitle: ch.shortTitle,
                sectionId: sec.id,
                sectionHeading: sec.heading,
                blockType: blk.type,
                snippet: rawText,
              });
            }
          });

          if (!matchedInSec && matchesAll(headingNorm)) {
            results.push({
              chapterId: ch.id,
              chapterShortTitle: ch.shortTitle,
              sectionId: sec.id,
              sectionHeading: sec.heading,
              blockType: "heading",
              snippet: sec.heading,
            });
          }
        });
      });

      return results;
    },
  };
})(window);
