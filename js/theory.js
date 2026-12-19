/**
 * js/theory.js
 * Trang Ôn tập Lý thuyết (6 chương):
 * - Thanh tìm kiếm nhanh xuyên suốt 6 chương (hỗ trợ có dấu & không dấu, tô sáng từ khóa, nhảy thẳng tới mục)
 * - Chuyển đổi nhanh giữa 6 chương
 * - Thẻ "Ghi nhớ nhanh" trọng tâm
 * - Accordion có đánh dấu "Đã ôn" lưu localStorage
 * - Hiển thị đa dạng: đoạn văn, danh sách, trích dẫn (quote), dòng thời gian (timeline), bảng so sánh (table), thuật ngữ cốt lõi (terms), hộp trọng tâm (highlight)
 */
(function (global) {
  "use strict";

  const { escapeHtml, renderRichText, normalizeVi, highlightPlainText } = global.HCM_UTILS;

  const state = {
    activeChapterId: 1,
    searchQuery: "",
    openSections: new Set(),
    initializedChapters: new Set(),
  };

  const BLOCK_LABELS = {
    keyPoint: "Ghi nhớ nhanh",
    quote: "Trích dẫn",
    timeline: "Mốc thời gian",
    table: "Bảng so sánh",
    terms: "Thuật ngữ",
    highlight: "Trọng tâm",
    list: "Danh sách",
    paragraph: "Lý thuyết",
    heading: "Tiêu đề mục",
  };

  function ensureChapterOpenDefaults(chapter) {
    if (!chapter) return;
    if (!state.initializedChapters.has(chapter.id)) {
      state.initializedChapters.add(chapter.id);
      // Mở sẵn mục đầu tiên của chương để đọc ngay
      if (chapter.sections && chapter.sections[0]) {
        state.openSections.add(chapter.sections[0].id);
      }
    }
  }

  function renderBlock(block, highlightQ) {
    switch (block.type) {
      case "paragraph":
        return `<p class="theory-paragraph text-slate-700 dark:text-slate-300">${renderRichText(
          block.text,
          highlightQ
        )}</p>`;

      case "list":
        return `
          <div class="theory-list space-y-2">
            ${
              block.title
                ? `<h4 class="text-sm font-semibold text-navy-900 dark:text-slate-100">${renderRichText(
                    block.title,
                    highlightQ
                  )}</h4>`
                : ""
            }
            <ul class="space-y-2 pl-1">
              ${(block.items || [])
                .map(
                  (item) => `
                <li class="flex items-start gap-2.5 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                  <span class="mt-2 w-1.5 h-1.5 rounded-full bg-burgundy-600 dark:bg-rose-400 shrink-0"></span>
                  <span>${renderRichText(item, highlightQ)}</span>
                </li>`
                )
                .join("")}
            </ul>
          </div>
        `;

      case "quote":
        return `
          <blockquote class="academic-quote rounded-r-xl px-5 py-4 space-y-2">
            <p class="font-academic italic text-[15.5px] leading-relaxed text-navy-900 dark:text-slate-100">
              “${renderRichText(block.text, highlightQ)}”
            </p>
            ${
              block.source
                ? `<footer class="text-xs font-medium text-burgundy-700 dark:text-rose-300/90 flex items-center gap-1.5">
                    <span>—</span>
                    <span>${renderRichText(block.source, highlightQ)}</span>
                  </footer>`
                : ""
            }
          </blockquote>
        `;

      case "timeline":
        return `
          <div class="theory-timeline space-y-3">
            ${
              block.title
                ? `<h4 class="text-sm font-semibold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                    <svg class="w-4 h-4 text-burgundy-600 dark:text-rose-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    <span>${renderRichText(block.title, highlightQ)}</span>
                  </h4>`
                : ""
            }
            <div class="timeline-rail space-y-3 pl-6">
              ${(block.items || [])
                .map(
                  (item) => `
                <div class="relative">
                  <span class="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-navy-700 dark:bg-sky-400 ring-4 ring-white dark:ring-slate-ink-900"></span>
                  <div class="rounded-xl bg-ivory-100/80 dark:bg-slate-ink-800/70 border border-ivory-300/70 dark:border-slate-ink-700 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3">
                    <span class="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-navy-700 dark:bg-sky-500/20 text-white dark:text-sky-300 shrink-0 self-start tabular-nums">
                      ${renderRichText(item.time, highlightQ)}
                    </span>
                    <span class="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      ${renderRichText(item.event, highlightQ)}
                    </span>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>
        `;

      case "table":
        return `
          <div class="theory-table space-y-2">
            ${
              block.title
                ? `<h4 class="text-sm font-semibold text-navy-900 dark:text-slate-100">${renderRichText(
                    block.title,
                    highlightQ
                  )}</h4>`
                : ""
            }
            <div class="overflow-x-auto rounded-xl border border-ivory-300 dark:border-slate-ink-700">
              <table class="w-full text-left border-collapse text-sm">
                <thead>
                  <tr class="bg-navy-50 dark:bg-slate-ink-800 text-navy-900 dark:text-slate-100">
                    ${(block.headers || [])
                      .map(
                        (h) =>
                          `<th class="px-4 py-2.5 font-semibold border-b border-ivory-300 dark:border-slate-ink-700 whitespace-nowrap">${renderRichText(
                            h,
                            highlightQ
                          )}</th>`
                      )
                      .join("")}
                  </tr>
                </thead>
                <tbody class="divide-y divide-ivory-200 dark:divide-slate-ink-700/80">
                  ${(block.rows || [])
                    .map(
                      (row, rIdx) => `
                    <tr class="${
                      rIdx % 2 === 1
                        ? "bg-ivory-50 dark:bg-slate-ink-800/40"
                        : "bg-white dark:bg-transparent"
                    }">
                      ${row
                        .map(
                          (cell, cIdx) =>
                            `<td class="px-4 py-2.5 align-top leading-relaxed ${
                              cIdx === 0
                                ? "font-medium text-navy-900 dark:text-slate-100"
                                : "text-slate-700 dark:text-slate-300"
                            }">${renderRichText(cell, highlightQ)}</td>`
                        )
                        .join("")}
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;

      case "terms":
        return `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${(block.items || [])
              .map(
                (t) => `
              <div class="rounded-xl bg-ivory-100/90 dark:bg-slate-ink-800/70 border border-ivory-300/80 dark:border-slate-ink-700 p-3.5 space-y-1">
                <div class="text-xs font-bold uppercase tracking-wide text-navy-700 dark:text-sky-300">
                  ${renderRichText(t.term, highlightQ)}
                </div>
                <p class="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  ${renderRichText(t.definition, highlightQ)}
                </p>
              </div>`
              )
              .join("")}
          </div>
        `;

      case "highlight":
        return `
          <div class="theory-highlight rounded-xl bg-ochre-50 dark:bg-amber-500/10 border border-ochre-100 dark:border-amber-500/30 px-4 py-3.5 flex items-start gap-3">
            <span class="mt-0.5 w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-ochre-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
            </span>
            <div class="text-sm leading-relaxed text-slate-800 dark:text-amber-100/95">
              <span class="font-bold text-ochre-700 dark:text-amber-300 uppercase text-xs tracking-wide mr-1.5">Trọng tâm:</span>
              ${renderRichText(block.text, highlightQ)}
            </div>
          </div>
        `;

      default:
        return "";
    }
  }

  function renderSearchResults(query, db) {
    const hits = db.searchTheory(query, normalizeVi);
    if (hits.length === 0) {
      return `
        <div class="academic-card rounded-2xl p-8 text-center space-y-2">
          <div class="w-11 h-11 mx-auto rounded-full bg-ivory-200 dark:bg-slate-ink-800 flex items-center justify-center text-slate-400">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          </div>
          <p class="font-semibold text-navy-900 dark:text-slate-100">Không tìm thấy kết quả cho “${escapeHtml(query)}”</p>
          <p class="text-sm text-slate-500 dark:text-slate-400">Thử từ khóa ngắn hơn (ví dụ: <em>Đại hội VII</em>, <em>UNESCO</em>, <em>độc lập</em>, <em>cần kiệm</em>, <em>mặt trận</em>…).</p>
        </div>
      `;
    }

    const capped = hits.slice(0, 40);
    return `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>Tìm thấy <strong class="text-navy-800 dark:text-slate-100">${hits.length}</strong> đoạn nội dung khớp trên cả 6 chương${
      hits.length > 40 ? " (hiển thị 40 kết quả đầu)" : ""
    }</span>
          <button id="theory-clear-search-inline" class="font-semibold text-burgundy-600 dark:text-rose-400 hover:underline cursor-pointer">Đóng tìm kiếm</button>
        </div>
        <div class="grid grid-cols-1 gap-2.5">
          ${capped
            .map(
              (h) => `
            <button data-jump-chapter="${h.chapterId}" data-jump-section="${escapeHtml(h.sectionId || "")}"
              class="academic-card academic-card-interactive rounded-xl p-4 text-left w-full space-y-1.5 cursor-pointer group">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="px-2 py-0.5 rounded-md bg-navy-50 dark:bg-sky-500/15 text-navy-700 dark:text-sky-300 text-xs font-bold shrink-0">
                    Chương ${h.chapterId}
                  </span>
                  <span class="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                    ${escapeHtml(h.sectionHeading)}
                  </span>
                </div>
                <span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-ivory-200 dark:bg-slate-ink-700 text-slate-600 dark:text-slate-300 shrink-0">
                  ${BLOCK_LABELS[h.blockType] || "Nội dung"}
                </span>
              </div>
              <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                ${highlightPlainText(h.snippet, query, 220)}
              </p>
              <div class="text-xs font-semibold text-navy-700 dark:text-sky-400 group-hover:underline">
                Đi tới mục này →
              </div>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderTheory(container, app, params) {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;
    const chapters = db.getChapters();

    if (params && params.chapterId) {
      state.activeChapterId = Number(params.chapterId);
      storage.setLastTheoryChapter(state.activeChapterId);
    } else if (!db.getChapter(state.activeChapterId)) {
      state.activeChapterId = storage.getLastTheoryChapter() || (chapters[0] && chapters[0].id) || 1;
    }

    if (params && params.sectionId) {
      state.openSections.add(params.sectionId);
    }

    const chapter = db.getChapter(state.activeChapterId) || chapters[0];
    if (!chapter) {
      container.innerHTML = `<div class="p-8 text-center text-slate-500">Chưa có dữ liệu chương học.</div>`;
      return;
    }

    ensureChapterOpenDefaults(chapter);
    const prog = storage.getChapterTheoryProgress(chapter);
    const allOpen = chapter.sections.every((s) => state.openSections.has(s.id));
    const allRead = prog.total > 0 && prog.read === prog.total;
    const qTrim = state.searchQuery.trim();

    container.innerHTML = `
      <div class="view-enter space-y-6 pb-12">
        <!-- Page Header & Global Search -->
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 class="font-academic text-2xl font-bold text-navy-900 dark:text-slate-100">Ôn tập Lý thuyết 6 Chương</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Tóm tắt trọng tâm, trích dẫn nguyên văn, bảng so sánh &amp; mốc lịch sử chuẩn giáo trình.</p>
          </div>

          <!-- Search Box across all 6 chapters -->
          <div class="relative w-full md:w-96">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            </span>
            <input id="theory-search-input" type="text" autocomplete="off" aria-label="Tìm từ khóa cả 6 chương" value="${escapeHtml(state.searchQuery)}"
              placeholder="Tìm từ khóa cả 6 chương (vd: Đại hội VII, UNESCO...)"
              class="w-full pl-10 pr-9 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 text-navy-900 dark:text-slate-100 placeholder:text-slate-400 shadow-xs transition" />
            ${
              qTrim
                ? `<button id="theory-search-clear" type="button" title="Xóa từ khóa" aria-label="Xóa từ khóa"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>`
                : ""
            }
          </div>
        </div>

        <!-- Search Results View OR Chapter Study View -->
        <div id="theory-search-results-slot" class="${qTrim ? "" : "hidden"}">
          ${qTrim ? renderSearchResults(qTrim, db) : ""}
        </div>

        <div id="theory-chapter-view" class="${qTrim ? "hidden" : "space-y-6"}">
          <!-- 6-Chapter Selector Grid (All 6 chapters visible at once, zero horizontal scroll clipping) -->
          <nav aria-label="Chọn chương" class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
            ${chapters
              .map((c) => {
                const isActive = c.id === chapter.id;
                const cp = storage.getChapterTheoryProgress(c);
                const done = cp.total > 0 && cp.read === cp.total;
                return `
                  <button type="button" data-select-chapter="${c.id}"
                    class="text-left px-3 py-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-0.5 ${
                      isActive
                        ? "bg-navy-700 text-white border-navy-700 dark:bg-sky-600 dark:border-sky-600 shadow-xs"
                        : "bg-white dark:bg-slate-ink-800 text-slate-700 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700 hover:bg-ivory-100 dark:hover:bg-slate-ink-700"
                    }">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-xs font-bold tracking-wide">Chương ${c.id}</span>
                      ${
                        done
                          ? `<svg class="w-3.5 h-3.5 shrink-0 ${isActive ? "text-emerald-300" : "text-emerald-600 dark:text-emerald-400"}" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>`
                          : `<span class="text-[10px] tabular-nums opacity-70">${cp.read}/${cp.total}</span>`
                      }
                    </div>
                    <span class="text-[11px] leading-snug line-clamp-1 ${isActive ? "text-white/90" : "text-slate-500 dark:text-slate-400"}">
                      ${escapeHtml(c.shortTitle)}
                    </span>
                  </button>
                `;
              })
              .join("")}
          </nav>

          <!-- Chapter Banner Card -->
          <section class="academic-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div class="space-y-1.5">
                <span class="text-xs font-bold uppercase tracking-wider text-burgundy-600 dark:text-rose-400">
                  Chương ${chapter.id} / ${chapters.length}
                </span>
                <h2 class="font-academic text-xl sm:text-2xl font-bold text-navy-900 dark:text-slate-100 leading-snug">
                  ${escapeHtml(chapter.title)}
                </h2>
                <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                  ${escapeHtml(chapter.summary)}
                </p>
              </div>
              <button id="theory-quiz-this-chapter" data-quiz-chapter="${chapter.id}"
                class="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white text-sm font-semibold shadow-xs transition cursor-pointer self-start">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                Làm ${chapter.questions.length} câu Chương ${chapter.id}
              </button>
            </div>

            <!-- Progress + Bulk Controls -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-ivory-200 dark:border-slate-ink-700">
              <div class="flex items-center gap-3 flex-1 max-w-md">
                <div class="flex-1 h-2 rounded-full bg-ivory-200 dark:bg-slate-ink-700 overflow-hidden">
                  <div class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300" style="width:${prog.percent}%"></div>
                </div>
                <span class="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Đã ôn ${prog.read}/${prog.total} mục (${prog.percent}%)
                </span>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <button id="theory-toggle-all-accordions"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-ivory-100 hover:bg-ivory-200 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-slate-700 dark:text-slate-200 border border-ivory-300 dark:border-slate-ink-700 transition cursor-pointer">
                  ${allOpen ? "Thu gọn tất cả" : "Mở tất cả mục"}
                </button>
                <button id="theory-toggle-chapter-read"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    allRead
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                      : "bg-navy-50 text-navy-700 border border-navy-100 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30 hover:bg-navy-100"
                  }">
                  ${allRead ? "✓ Đã hoàn thành chương" : "Đánh dấu đã ôn cả chương"}
                </button>
              </div>
            </div>
          </section>

          <!-- Key Points ("Ghi nhớ nhanh") Card -->
          ${
            chapter.keyPoints && chapter.keyPoints.length
              ? `<section class="academic-card rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-white to-ivory-100/80 dark:from-slate-ink-900 dark:to-slate-ink-800/80">
                  <div class="flex items-center gap-2.5 mb-3.5">
                    <span class="w-8 h-8 rounded-xl bg-ochre-50 dark:bg-amber-500/15 text-ochre-600 dark:text-amber-300 flex items-center justify-center">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg>
                    </span>
                    <div>
                      <h3 class="font-academic text-base font-bold text-navy-900 dark:text-slate-100">Ghi nhớ nhanh trước khi thi</h3>
                      <p class="text-xs text-slate-500 dark:text-slate-400">${chapter.keyPoints.length} ý cốt lõi thường ra đề trắc nghiệm ở Chương ${chapter.id}</p>
                    </div>
                  </div>
                  <ol class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    ${chapter.keyPoints
                      .map(
                        (kp, idx) => `
                      <li class="flex items-start gap-2.5 p-3 rounded-xl bg-white/80 dark:bg-slate-ink-900/60 border border-ivory-200 dark:border-slate-ink-700/80 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        <span class="w-5 h-5 rounded-md bg-navy-700 dark:bg-sky-500/20 text-white dark:text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">${
                          idx + 1
                        }</span>
                        <span>${renderRichText(kp)}</span>
                      </li>`
                      )
                      .join("")}
                  </ol>
                </section>`
              : ""
          }

          <!-- Sections Accordion List -->
          <section class="space-y-3" aria-label="Các mục lý thuyết">
            ${chapter.sections
              .map((sec, sIdx) => {
                const isOpen = state.openSections.has(sec.id);
                const isRead = storage.isSectionRead(sec.id);
                return `
                  <article id="section-${escapeHtml(sec.id)}" class="academic-card rounded-2xl overflow-hidden">
                    <div class="flex items-center justify-between gap-3 px-5 py-4 hover:bg-ivory-100/70 dark:hover:bg-slate-ink-800/60 transition">
                      <button type="button" data-toggle-section="${escapeHtml(sec.id)}"
                        aria-expanded="${isOpen ? "true" : "false"}"
                        class="accordion-trigger flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer">
                        <span class="w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                          isRead
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-navy-50 text-navy-700 dark:bg-slate-ink-700 dark:text-sky-300"
                        }">${sIdx + 1}</span>
                        <span class="font-academic font-bold text-[15.5px] sm:text-base text-navy-900 dark:text-slate-100 leading-snug">
                          ${escapeHtml(sec.heading)}
                        </span>
                      </button>

                      <div class="flex items-center gap-2 shrink-0">
                        <button type="button" data-mark-read="${escapeHtml(sec.id)}"
                          title="${isRead ? "Bỏ đánh dấu đã ôn" : "Đánh dấu đã ôn mục này"}"
                          class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            isRead
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                              : "bg-white dark:bg-slate-ink-800 text-slate-500 dark:text-slate-400 border-ivory-300 dark:border-slate-ink-700 hover:text-navy-700 dark:hover:text-sky-300"
                          }">
                          ${isRead ? "✓ Đã ôn" : "Đánh dấu"}
                        </button>
                        <button type="button" data-toggle-section="${escapeHtml(sec.id)}"
                          aria-expanded="${isOpen ? "true" : "false"}"
                          aria-label="Mở hoặc thu gọn mục"
                          class="accordion-trigger p-1.5 rounded-lg text-slate-400 hover:text-navy-700 dark:hover:text-slate-200 cursor-pointer">
                          <svg class="accordion-chevron w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                        </button>
                      </div>
                    </div>

                    <div class="accordion-body ${isOpen ? "open" : ""}" data-accordion-body="${escapeHtml(sec.id)}">
                      <div>
                        <div class="px-5 pb-6 pt-2 border-t border-ivory-200 dark:border-slate-ink-700/80 space-y-4">
                          ${(sec.blocks || []).map((b) => renderBlock(b)).join("")}
                          <div class="pt-3 flex items-center justify-between border-t border-ivory-200/80 dark:border-slate-ink-700/60">
                            <span class="text-xs text-slate-400 dark:text-slate-500">Chương ${chapter.id} · Mục ${sIdx + 1}/${chapter.sections.length}</span>
                            <button type="button" data-mark-read="${escapeHtml(sec.id)}"
                              class="text-xs font-semibold ${
                                isRead
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-navy-700 dark:text-sky-400 hover:underline"
                              } cursor-pointer">
                              ${isRead ? "✓ Đã hoàn thành mục này" : "Hoàn thành mục này ✓"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </section>

          <!-- Prev / Next Chapter Footer Navigation -->
          <div class="flex items-center justify-between gap-3 pt-2">
            ${
              chapter.id > 1
                ? `<button data-select-chapter="${chapter.id - 1}"
                    class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl academic-card text-sm font-semibold text-navy-800 dark:text-slate-200 hover:border-navy-500 transition cursor-pointer">
                    ← Chương ${chapter.id - 1}
                  </button>`
                : `<span></span>`
            }
            ${
              chapter.id < chapters.length
                ? `<button data-select-chapter="${chapter.id + 1}"
                    class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl academic-card text-sm font-semibold text-navy-800 dark:text-slate-200 hover:border-navy-500 transition cursor-pointer">
                    Chương ${chapter.id + 1} →
                  </button>`
                : `<button data-quiz-chapter="all"
                    class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 text-white text-sm font-semibold transition cursor-pointer">
                    Thi thử tổng hợp 6 chương →
                  </button>`
            }
          </div>
        </div>
      </div>
    `;

    // Bind Search Input (debounced-free live update without losing focus!)
    const searchInput = container.querySelector("#theory-search-input");
    const searchSlot = container.querySelector("#theory-search-results-slot");
    const chapterView = container.querySelector("#theory-chapter-view");

    function updateSearchUI() {
      const val = searchInput.value;
      state.searchQuery = val;
      const trimmed = val.trim();
      const existingClear = container.querySelector("#theory-search-clear");
      if (trimmed) {
        searchSlot.innerHTML = renderSearchResults(trimmed, db);
        searchSlot.classList.remove("hidden");
        chapterView.classList.add("hidden");
        bindSearchJumpHandlers();
        if (!existingClear) {
          const btn = document.createElement("button");
          btn.id = "theory-search-clear";
          btn.title = "Xóa từ khóa";
          btn.setAttribute("aria-label", "Xóa từ khóa");
          btn.className =
            "absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer";
          btn.innerHTML = `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>`;
          btn.addEventListener("click", clearSearch);
          searchInput.parentElement.appendChild(btn);
        }
      } else {
        searchSlot.innerHTML = "";
        searchSlot.classList.add("hidden");
        chapterView.classList.remove("hidden");
        if (existingClear) existingClear.remove();
      }
    }

    function clearSearch() {
      state.searchQuery = "";
      searchInput.value = "";
      updateSearchUI();
      searchInput.focus();
    }

    function bindSearchJumpHandlers() {
      const inlineClear = container.querySelector("#theory-clear-search-inline");
      if (inlineClear) inlineClear.addEventListener("click", clearSearch);

      container.querySelectorAll("[data-jump-chapter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const chId = Number(btn.dataset.jumpChapter);
          const secId = btn.dataset.jumpSection;
          state.searchQuery = "";
          state.activeChapterId = chId;
          storage.setLastTheoryChapter(chId);
          if (secId) state.openSections.add(secId);
          renderTheory(container, app, { chapterId: chId, sectionId: secId });
          if (secId) {
            requestAnimationFrame(() => {
              const el = document.getElementById(`section-${secId}`);
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "start" });
                el.classList.add("ring-2", "ring-ochre-600");
                setTimeout(() => el.classList.remove("ring-2", "ring-ochre-600"), 1600);
              }
            });
          }
        });
      });
    }

    searchInput.addEventListener("input", updateSearchUI);
    const clearBtn = container.querySelector("#theory-search-clear");
    if (clearBtn) clearBtn.addEventListener("click", clearSearch);
    if (qTrim) bindSearchJumpHandlers();

    // Chapter tabs & prev/next
    container.querySelectorAll("[data-select-chapter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chId = Number(btn.dataset.selectChapter);
        state.activeChapterId = chId;
        storage.setLastTheoryChapter(chId);
        renderTheory(container, app);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Quiz this chapter button
    container.querySelectorAll("[data-quiz-chapter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.quizChapter;
        app.navigate("quiz", {
          presetScope: target === "all" ? "all" : `chapter-${target}`,
        });
      });
    });

    // Expand / Collapse all accordions
    const toggleAllBtn = container.querySelector("#theory-toggle-all-accordions");
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", () => {
        if (allOpen) {
          chapter.sections.forEach((s) => state.openSections.delete(s.id));
        } else {
          chapter.sections.forEach((s) => state.openSections.add(s.id));
        }
        renderTheory(container, app);
      });
    }

    // Mark entire chapter read/unread
    const markChBtn = container.querySelector("#theory-toggle-chapter-read");
    if (markChBtn) {
      markChBtn.addEventListener("click", () => {
        storage.markChapterRead(chapter, !allRead);
        app.showToast(
          !allRead
            ? `Đã đánh dấu hoàn thành lý thuyết Chương ${chapter.id}`
            : `Đã bỏ đánh dấu Chương ${chapter.id}`
        );
        renderTheory(container, app);
      });
    }

    // Toggle individual accordion
    container.querySelectorAll("[data-toggle-section]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.dataset.toggleSection;
        const body = container.querySelector(`[data-accordion-body="${sid}"]`);
        const isNowOpen = !state.openSections.has(sid);
        if (isNowOpen) state.openSections.add(sid);
        else state.openSections.delete(sid);

        if (body) body.classList.toggle("open", isNowOpen);
        container
          .querySelectorAll(`[data-toggle-section="${sid}"]`)
          .forEach((t) => t.setAttribute("aria-expanded", isNowOpen ? "true" : "false"));
      });
    });

    // Toggle section read status
    container.querySelectorAll("[data-mark-read]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sid = btn.dataset.markRead;
        const nowRead = storage.toggleSectionRead(sid);
        if (nowRead) app.showToast("Đã đánh dấu hoàn thành mục lý thuyết ✓");
        renderTheory(container, app);
      });
    });

    // Scroll to requested section if jumped from elsewhere
    if (params && params.sectionId) {
      requestAnimationFrame(() => {
        const el = document.getElementById(`section-${params.sectionId}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  global.HCM_THEORY = { render: renderTheory };
})(window);
