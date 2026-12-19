/**
 * js/history.js
 * Trang Lịch sử làm bài & Ôn lại câu sai:
 * - Tab 1: Ngân hàng câu sai (lọc theo chương, chế độ ẩn/hiện đáp án tự nhẩm, luyện lại riêng cho đến khi thuộc)
 * - Tab 2: Lịch sử các bài làm đã lưu (xem lại chi tiết từng câu, làm lại đề, xóa bản ghi)
 */
(function (global) {
  "use strict";

  const {
    OPTION_LETTERS,
    escapeHtml,
    renderRichText,
    formatDuration,
    formatDateTime,
    formatScore10,
    percent,
  } = global.HCM_UTILS;

  const state = {
    activeTab: "wrong", // "wrong" | "history"
    wrongChapterFilter: "all", // "all" | "1".."6"
    revealAllAnswers: false,
    revealedIds: new Set(),
    reviewingHistoryId: null,
  };

  function renderWrongTab(db, storage) {
    const chapters = db.getChapters();
    const allWrong = storage.getWrongEntries();
    const chFilter = state.wrongChapterFilter === "all" ? null : Number(state.wrongChapterFilter);
    const filteredEntries = storage.getWrongEntries(chFilter);

    if (allWrong.length === 0) {
      return `
        <div class="academic-card rounded-2xl p-10 text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <svg class="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <h2 class="font-academic text-lg font-bold text-navy-900 dark:text-slate-100">Tuyệt vời! Bạn không còn câu sai nào</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Mỗi khi bạn trả lời chưa đúng trong quá trình ôn tập hoặc thi thử, câu hỏi sẽ tự động được lưu tại đây để bạn luyện lại riêng cho đến khi thuộc hẳn.
          </p>
          <div class="pt-2">
            <button data-goto-quiz="all"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 text-white text-sm font-semibold transition cursor-pointer">
              Đi làm trắc nghiệm ngay
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="space-y-5">
        <!-- Action Banner -->
        <section class="academic-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="space-y-1">
            <h2 class="font-academic text-lg font-bold text-navy-900 dark:text-slate-100">
              Còn <span class="text-burgundy-600 dark:text-rose-400 tabular-nums">${filteredEntries.length}</span> câu sai${
                chFilter ? ` ở Chương ${chFilter}` : " cần chinh phục"
              }
            </h2>
            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Khi bạn bấm luyện lại và trả lời đúng, câu hỏi sẽ tự động được đánh dấu <strong>Đã thuộc</strong> và gỡ khỏi danh sách này.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <button id="wrong-practice-btn" type="button" ${filteredEntries.length === 0 ? "disabled" : ""}
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-40">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              Ôn lại ${filteredEntries.length} câu sai ngay
            </button>
            <button id="wrong-exam-btn" type="button" ${filteredEntries.length === 0 ? "disabled" : ""}
              class="px-4 py-2.5 rounded-xl bg-ivory-200 hover:bg-ivory-300 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-navy-900 dark:text-slate-100 text-sm font-semibold transition cursor-pointer disabled:opacity-40">
              Thi thử lại
            </button>
          </div>
        </section>

        <!-- Chapter Filter & Reveal Toggle -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button type="button" data-wrong-filter="all"
              class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                state.wrongChapterFilter === "all"
                  ? "bg-navy-700 text-white border-navy-700 dark:bg-sky-600 dark:border-sky-600"
                  : "bg-white dark:bg-slate-ink-800 text-slate-600 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700"
              }">Tất cả (${allWrong.length})</button>
            ${chapters
              .map((c) => {
                const cnt = storage.getWrongCount(c.id);
                if (cnt === 0) return "";
                const active = state.wrongChapterFilter === String(c.id);
                return `
                  <button type="button" data-wrong-filter="${c.id}"
                    class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-navy-700 text-white border-navy-700 dark:bg-sky-600 dark:border-sky-600"
                        : "bg-white dark:bg-slate-ink-800 text-slate-600 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700"
                    }">Chương ${c.id} (${cnt})</button>
                `;
              })
              .join("")}
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button id="wrong-toggle-reveal-all" type="button"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 text-slate-700 dark:text-slate-200 hover:border-navy-500 transition cursor-pointer">
              ${state.revealAllAnswers ? "Ẩn đáp án (tự nhẩm)" : "Hiện tất cả đáp án"}
            </button>
          </div>
        </div>

        <!-- Wrong Question Cards -->
        <div class="space-y-3">
          ${filteredEntries
            .map((entry, idx) => {
              const q = db.getQuestion(entry.questionId);
              if (!q) return "";
              const revealed = state.revealAllAnswers || state.revealedIds.has(q.id);
              const lastWrongText =
                typeof entry.lastWrongOptionOrigIdx === "number" && q.options[entry.lastWrongOptionOrigIdx]
                  ? q.options[entry.lastWrongOptionOrigIdx]
                  : null;
              return `
                <article class="academic-card rounded-2xl p-5 space-y-3.5">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-2">
                      <span class="px-2.5 py-0.5 rounded-lg bg-navy-50 dark:bg-sky-500/15 text-navy-700 dark:text-sky-300 text-xs font-bold">
                        Chương ${q.chapterId}
                      </span>
                      <span class="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-semibold tabular-nums">
                        Sai ${entry.wrongCount} lần
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <button type="button" data-toggle-reveal="${escapeHtml(q.id)}"
                        class="px-2.5 py-1 rounded-lg text-xs font-semibold text-navy-700 dark:text-sky-400 hover:bg-navy-50 dark:hover:bg-sky-500/10 transition cursor-pointer">
                        ${revealed ? "Ẩn đáp án" : "Xem đáp án"}
                      </button>
                      <button type="button" data-mark-mastered="${escapeHtml(q.id)}"
                        class="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition cursor-pointer">
                        ✓ Đã thuộc
                      </button>
                    </div>
                  </div>

                  <h3 class="font-semibold text-[15.5px] text-navy-900 dark:text-slate-100 leading-relaxed">
                    ${idx + 1}. ${escapeHtml(q.question)}
                  </h3>

                  ${
                    lastWrongText
                      ? `<div class="text-xs text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 rounded-lg px-3 py-2">
                          <strong>Lần gần nhất bạn chọn nhầm:</strong> ${escapeHtml(lastWrongText)}
                        </div>`
                      : ""
                  }

                  ${
                    revealed
                      ? `<div class="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-4 space-y-2">
                          <div class="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                            ✓ Đáp án đúng: ${escapeHtml(q.options[q.answer])}
                          </div>
                          <p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                            <strong>Giải thích:</strong> ${renderRichText(q.explanation)}
                          </p>
                          <div class="text-xs text-slate-500 dark:text-slate-400">
                            Nguồn: <strong>${escapeHtml(q.source)}</strong>
                          </div>
                        </div>`
                      : `<div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                          ${q.options
                            .map(
                              (opt, oIdx) => `
                            <div class="px-3 py-2 rounded-lg bg-ivory-100/80 dark:bg-slate-ink-800/60 border border-ivory-200 dark:border-slate-ink-700 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                              <span class="font-bold mr-1">${OPTION_LETTERS[oIdx]}.</span>${escapeHtml(opt)}
                            </div>`
                            )
                            .join("")}
                        </div>`
                  }
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  function renderHistoryReviewDetail(entry, db) {
    const pct = percent(entry.correct, entry.total);
    const score10 = formatScore10(entry.correct, entry.total);
    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <button id="history-back-list" type="button"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl academic-card text-xs sm:text-sm font-semibold text-navy-800 dark:text-slate-100 hover:border-navy-500 transition cursor-pointer">
            ← Quay lại danh sách lịch sử
          </button>
          <span class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">${formatDateTime(entry.date)}</span>
        </div>

        <section class="academic-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-md text-xs font-bold ${
                entry.mode === "exam"
                  ? "bg-burgundy-50 text-burgundy-700 dark:bg-rose-500/15 dark:text-rose-300"
                  : "bg-navy-50 text-navy-700 dark:bg-sky-500/15 dark:text-sky-300"
              }">${entry.mode === "exam" ? "Thi thử" : "Ôn tập"}</span>
              <span class="text-xs text-slate-500 dark:text-slate-400">Thời gian: ${formatDuration(
                entry.durationSeconds
              )}</span>
            </div>
            <h2 class="font-academic text-xl font-bold text-navy-900 dark:text-slate-100">${escapeHtml(
              entry.scopeLabel
            )}</h2>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right">
              <div class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">${score10} / 10</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Đúng ${entry.correct}/${entry.total} câu (${pct}%)
              </div>
            </div>
          </div>
        </section>

        <div class="space-y-3">
          ${(entry.details || [])
            .map((d, idx) => {
              const q = db.getQuestion(d.questionId);
              if (!q) return "";
              return `
                <article class="academic-card rounded-2xl p-5 space-y-3">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold tabular-nums ${
                      d.isCorrect
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                    }">Câu ${idx + 1} · ${
                      d.isCorrect ? "Đúng" : d.selectedOrigIdx === null ? "Bỏ trống" : "Sai"
                    }</span>
                    <span class="text-xs text-slate-500 dark:text-slate-400">Chương ${q.chapterId}</span>
                    ${d.bookmarked ? `<span class="text-xs font-semibold text-ochre-600 dark:text-amber-300">★ Đã đánh dấu</span>` : ""}
                  </div>
                  <h3 class="font-semibold text-[15px] text-navy-900 dark:text-slate-100 leading-relaxed">
                    ${escapeHtml(q.question)}
                  </h3>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                    ${q.options
                      .map((opt, oIdx) => {
                        const isRight = oIdx === d.correctOrigIdx;
                        const isChosen = oIdx === d.selectedOrigIdx;
                        let cls =
                          "border-ivory-200 dark:border-slate-ink-700 bg-ivory-50/70 dark:bg-slate-ink-800/40 text-slate-600 dark:text-slate-300";
                        if (isRight) {
                          cls =
                            "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-100 font-medium";
                        } else if (isChosen && !isRight) {
                          cls =
                            "border-rose-400 bg-rose-50 dark:bg-rose-500/15 text-rose-950 dark:text-rose-100";
                        }
                        return `
                          <div class="px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2 ${cls}">
                            <span class="font-bold shrink-0">${OPTION_LETTERS[oIdx]}.</span>
                            <span class="flex-1">${escapeHtml(opt)}</span>
                            ${isRight ? `<span class="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>` : ""}
                            ${isChosen && !isRight ? `<span class="text-rose-600 dark:text-rose-400 font-bold">✗</span>` : ""}
                          </div>
                        `;
                      })
                      .join("")}
                  </div>
                  <div class="rounded-xl bg-ivory-100 dark:bg-slate-ink-800/80 px-4 py-3 text-sm space-y-1">
                    <p class="text-slate-700 dark:text-slate-200"><strong>Giải thích:</strong> ${renderRichText(q.explanation)}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400">Nguồn: <strong>${escapeHtml(q.source)}</strong></p>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  function renderHistoryTab(db, storage) {
    if (state.reviewingHistoryId) {
      const entry = storage.getHistoryById(state.reviewingHistoryId);
      if (entry) return renderHistoryReviewDetail(entry, db);
      state.reviewingHistoryId = null;
    }

    const list = storage.getHistory();
    if (list.length === 0) {
      return `
        <div class="academic-card rounded-2xl p-10 text-center space-y-3">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-navy-50 dark:bg-sky-500/15 text-navy-700 dark:text-sky-400 flex items-center justify-center">
            <svg class="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <h2 class="font-academic text-lg font-bold text-navy-900 dark:text-slate-100">Chưa có lịch sử làm bài</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Sau khi hoàn thành bài luyện tập hoặc thi thử, kết quả điểm số và chi tiết từng câu sẽ được lưu lại tại đây.
          </p>
        </div>
      `;
    }

    const scores = list.map((h) => (h.total ? (h.correct / h.total) * 10 : 0));
    const avgScore = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
    const maxScore = Math.max(...scores).toFixed(1);

    return `
      <div class="space-y-5">
        <!-- History Summary Strip -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="academic-card rounded-2xl p-4">
            <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tổng số bài đã làm</div>
            <div class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100 mt-1">${list.length}</div>
          </div>
          <div class="academic-card rounded-2xl p-4">
            <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Điểm trung bình</div>
            <div class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100 mt-1">${avgScore} <span class="text-sm font-normal text-slate-400">/ 10</span></div>
          </div>
          <div class="academic-card rounded-2xl p-4 flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Điểm cao nhất</div>
              <div class="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">${maxScore} <span class="text-sm font-normal text-slate-400">/ 10</span></div>
            </div>
            <button id="history-clear-all-btn" type="button"
              class="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">
              Xóa lịch sử
            </button>
          </div>
        </div>

        <!-- History Table / Cards -->
        <div class="space-y-2.5">
          ${list
            .map((item) => {
              const pct = percent(item.correct, item.total);
              const score10 = formatScore10(item.correct, item.total);
              const scoreCls =
                pct >= 80
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                  : pct >= 50
                  ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                  : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
              return `
                <article class="academic-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="px-2 py-0.5 rounded-md text-xs font-bold ${
                        item.mode === "exam"
                          ? "bg-burgundy-50 text-burgundy-700 dark:bg-rose-500/15 dark:text-rose-300"
                          : "bg-navy-50 text-navy-700 dark:bg-sky-500/15 dark:text-sky-300"
                      }">${item.mode === "exam" ? "Thi thử" : "Ôn tập"}</span>
                      <h3 class="font-bold text-sm sm:text-base text-navy-900 dark:text-slate-100 truncate">
                        ${escapeHtml(item.scopeLabel)}
                      </h3>
                    </div>
                    <div class="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                      <span>${formatDateTime(item.date)}</span>
                      <span>Đúng ${item.correct}/${item.total} câu (${pct}%)</span>
                      <span>Thời gian: ${formatDuration(item.durationSeconds)}</span>
                    </div>
                  </div>

                  <div class="flex items-center gap-2.5 shrink-0">
                    <span class="px-3 py-1.5 rounded-xl border text-sm font-bold tabular-nums ${scoreCls}">${score10}đ</span>
                    <button type="button" data-review-history="${escapeHtml(item.id)}"
                      class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition cursor-pointer">
                      Xem chi tiết
                    </button>
                    <button type="button" data-delete-history="${escapeHtml(item.id)}" title="Xóa bản ghi"
                      aria-label="Xóa bản ghi lịch sử"
                      class="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  function renderHistoryPage(container, app, params) {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;

    if (params) {
      if (params.tab === "wrong" || params.tab === "history") {
        state.activeTab = params.tab;
      }
      if (params.reviewId) {
        state.activeTab = "history";
        state.reviewingHistoryId = params.reviewId;
      } else if (params.tab) {
        state.reviewingHistoryId = null;
      }
    }

    const wrongTotal = storage.getWrongCount();
    const histTotal = storage.getHistory().length;

    container.innerHTML = `
      <div class="view-enter space-y-6 pb-12 max-w-5xl mx-auto">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 class="font-academic text-2xl font-bold text-navy-900 dark:text-slate-100">Lịch sử &amp; Ôn lại câu sai</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Theo dõi quá trình tiến bộ và rèn luyện triệt để các câu hỏi hay nhầm lẫn.
            </p>
          </div>

          <!-- Two Main Tabs -->
          <div class="inline-flex p-1 rounded-xl bg-ivory-200 dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 self-start">
            <button id="tab-wrong-btn" type="button" data-switch-tab="wrong"
              class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                state.activeTab === "wrong"
                  ? "bg-white dark:bg-slate-ink-700 text-navy-900 dark:text-slate-100 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-navy-900 dark:hover:text-slate-200"
              }">
              <span>Ôn lại câu sai</span>
              <span class="px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                wrongTotal > 0
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                  : "bg-ivory-200 text-slate-500 dark:bg-slate-ink-900 dark:text-slate-400"
              }">${wrongTotal}</span>
            </button>
            <button id="tab-history-btn" type="button" data-switch-tab="history"
              class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                state.activeTab === "history"
                  ? "bg-white dark:bg-slate-ink-700 text-navy-900 dark:text-slate-100 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-navy-900 dark:hover:text-slate-200"
              }">
              <span>Lịch sử làm bài</span>
              <span class="px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums bg-ivory-200 text-slate-600 dark:bg-slate-ink-900 dark:text-slate-300">${histTotal}</span>
            </button>
          </div>
        </div>

        <div id="history-tab-content">
          ${state.activeTab === "wrong" ? renderWrongTab(db, storage) : renderHistoryTab(db, storage)}
        </div>
      </div>
    `;

    // Bind Tab Switcher
    container.querySelectorAll("[data-switch-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.switchTab;
        state.reviewingHistoryId = null;
        renderHistoryPage(container, app);
      });
    });

    // Bind Wrong Tab Actions
    container.querySelectorAll("[data-goto-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        app.navigate("quiz", { presetScope: btn.dataset.gotoQuiz });
      });
    });

    container.querySelectorAll("[data-wrong-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.wrongChapterFilter = btn.dataset.wrongFilter;
        renderHistoryPage(container, app);
      });
    });

    const revealAllBtn = container.querySelector("#wrong-toggle-reveal-all");
    if (revealAllBtn) {
      revealAllBtn.addEventListener("click", () => {
        state.revealAllAnswers = !state.revealAllAnswers;
        if (!state.revealAllAnswers) state.revealedIds.clear();
        renderHistoryPage(container, app);
      });
    }

    container.querySelectorAll("[data-toggle-reveal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qid = btn.dataset.toggleReveal;
        if (state.revealedIds.has(qid)) state.revealedIds.delete(qid);
        else state.revealedIds.add(qid);
        renderHistoryPage(container, app);
      });
    });

    container.querySelectorAll("[data-mark-mastered]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qid = btn.dataset.markMastered;
        storage.removeWrongQuestion(qid);
        app.updateNavBadges();
        app.showToast("Đã gỡ câu hỏi khỏi danh sách câu sai ✓");
        renderHistoryPage(container, app);
      });
    });

    const practiceWrongBtn = container.querySelector("#wrong-practice-btn");
    if (practiceWrongBtn) {
      practiceWrongBtn.addEventListener("click", () => {
        const scope = state.wrongChapterFilter === "all" ? "wrong" : `wrong-${state.wrongChapterFilter}`;
        app.startWrongPractice("practice", scope);
      });
    }

    const examWrongBtn = container.querySelector("#wrong-exam-btn");
    if (examWrongBtn) {
      examWrongBtn.addEventListener("click", () => {
        const scope = state.wrongChapterFilter === "all" ? "wrong" : `wrong-${state.wrongChapterFilter}`;
        app.startWrongPractice("exam", scope);
      });
    }

    // Bind History Tab Actions
    const backBtn = container.querySelector("#history-back-list");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        state.reviewingHistoryId = null;
        renderHistoryPage(container, app);
      });
    }

    container.querySelectorAll("[data-review-history]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewingHistoryId = btn.dataset.reviewHistory;
        renderHistoryPage(container, app);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    container.querySelectorAll("[data-delete-history]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.deleteHistory;
        app.showConfirm({
          title: "Xóa bản ghi lịch sử này?",
          message: "Bản ghi kết quả làm bài sẽ bị xóa khỏi trình duyệt.",
          confirmText: "Xóa",
          confirmTone: "danger",
          onConfirm: () => {
            storage.deleteHistoryRecord(id);
            app.showToast("Đã xóa bản ghi lịch sử.");
            renderHistoryPage(container, app);
          },
        });
      });
    });

    const clearAllBtn = container.querySelector("#history-clear-all-btn");
    if (clearAllBtn) {
      clearAllBtn.addEventListener("click", () => {
        app.showConfirm({
          title: "Xóa toàn bộ lịch sử làm bài?",
          message: "Tất cả lịch sử điểm số sẽ bị xóa. Tiến độ đọc lý thuyết và danh sách câu sai vẫn được giữ nguyên.",
          confirmText: "Xóa toàn bộ lịch sử",
          confirmTone: "danger",
          onConfirm: () => {
            storage.clearHistory();
            app.showToast("Đã xóa toàn bộ lịch sử làm bài.");
            renderHistoryPage(container, app);
          },
        });
      });
    }
  }

  global.HCM_HISTORY = { render: renderHistoryPage };
})(window);
