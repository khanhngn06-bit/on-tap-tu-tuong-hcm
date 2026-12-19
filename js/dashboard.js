/**
 * js/dashboard.js
 * Trang chủ (Dashboard): Tổng quan tiến độ ôn tập, số câu trắc nghiệm đã làm, tỷ lệ đúng/sai,
 * danh sách 6 chương và hoạt động làm bài gần đây.
 */
(function (global) {
  "use strict";

  const { escapeHtml, formatDateTime, formatScore10, percent } = global.HCM_UTILS;

  function renderProgressRing(pct, size, strokeWidth, colorClass) {
    const r = (size - strokeWidth) / 2;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="shrink-0" aria-hidden="true">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" class="text-ivory-300 dark:text-slate-ink-700" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          class="progress-ring-circle ${colorClass}" />
      </svg>
    `;
  }

  function renderDashboard(container, app) {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;
    const metrics = storage.getSummaryMetrics(db);
    const chapters = db.getChapters();
    const recentHistory = storage.getHistory().slice(0, 4);

    const overallProgress = Math.round(
      (metrics.theoryPercent + percent(metrics.masteredQuestions, metrics.totalQuestions)) / 2
    );

    const lastCh = db.getChapter(storage.getLastTheoryChapter()) || chapters[0];

    container.innerHTML = `
      <div class="view-enter space-y-7 pb-10">
        <!-- Hero Overview Card -->
        <section class="academic-card rounded-2xl p-6 sm:p-8 relative overflow-hidden">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div class="space-y-3 max-w-2xl">
              <div class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-burgundy-600 dark:text-burgundy-400">
                <span class="w-2 h-2 rounded-full bg-burgundy-600 dark:bg-burgundy-400 shrink-0"></span>
                <span>Giáo trình Bộ GD&amp;ĐT (2021) · Không chuyên ngành LLCT</span>
              </div>
              <h1 class="font-academic text-2xl sm:text-3xl font-bold tracking-tight text-navy-900 dark:text-slate-100 leading-snug">
                Ôn tập môn Tư tưởng Hồ Chí Minh
              </h1>
              <p class="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Hệ thống tóm tắt lý thuyết trọng tâm 6 chương và ngân hàng <strong>${metrics.totalQuestions} câu hỏi trắc nghiệm</strong> chuẩn giáo trình, hỗ trợ luyện tập tức thì, thi thử tính giờ và ghi nhớ câu sai tự động.
              </p>
              <div class="flex flex-wrap items-center gap-3 pt-1">
                <button id="dash-start-exam" data-action="quick-exam"
                  class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold shadow-sm transition cursor-pointer">
                  <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
                  <span>Làm đề tổng hợp 6 chương</span>
                </button>
                ${
                  lastCh
                    ? `<button id="dash-continue-theory" data-action="open-theory" data-chapter="${lastCh.id}"
                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ivory-200 hover:bg-ivory-300 dark:bg-slate-ink-700 dark:hover:bg-slate-700 text-navy-800 dark:text-slate-100 text-sm font-semibold transition cursor-pointer text-left">
                        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                        <span>Đọc Chương ${lastCh.id}: ${escapeHtml(lastCh.shortTitle)}</span>
                      </button>`
                    : ""
                }
                ${
                  metrics.wrongBankCount > 0
                    ? `<button id="dash-review-wrong" data-action="practice-wrong"
                        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-burgundy-50 hover:bg-burgundy-100 dark:bg-burgundy-600/20 dark:hover:bg-burgundy-600/30 text-burgundy-700 dark:text-rose-300 border border-burgundy-100 dark:border-rose-500/30 text-sm font-semibold transition cursor-pointer">
                        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                        <span>Ôn lại ${metrics.wrongBankCount} câu sai</span>
                      </button>`
                    : ""
                }
              </div>
            </div>

            <!-- Overall Progress Ring -->
            <div class="flex items-center gap-4 px-5 py-4 rounded-xl bg-ivory-100 dark:bg-slate-ink-800/80 border border-ivory-300/80 dark:border-slate-ink-700 shrink-0 self-start lg:self-center">
              <div class="relative flex items-center justify-center">
                ${renderProgressRing(overallProgress, 76, 6.5, "text-navy-700 dark:text-sky-400")}
                <span class="absolute text-base font-bold tabular-nums text-navy-900 dark:text-slate-100">${overallProgress}%</span>
              </div>
              <div>
                <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tiến độ chung</div>
                <div class="text-sm font-semibold text-navy-900 dark:text-slate-100 mt-0.5">
                  ${metrics.readSectionsCount}/${metrics.totalSections} mục lý thuyết
                </div>
                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ${metrics.masteredQuestions}/${metrics.totalQuestions} câu đã nắm vững
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 4 Key Statistics Cards -->
        <section aria-label="Thống kê học tập" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <!-- Card 1: Theory Progress -->
          <div class="academic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tiến độ Lý thuyết</span>
              <span class="w-9 h-9 rounded-xl bg-navy-50 dark:bg-sky-500/15 text-navy-700 dark:text-sky-400 flex items-center justify-center">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
              </span>
            </div>
            <div>
              <div class="flex items-baseline gap-2">
                <span class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">${metrics.theoryPercent}%</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">(${metrics.readSectionsCount}/${metrics.totalSections} mục)</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-ivory-200 dark:bg-slate-ink-700 mt-2.5 overflow-hidden">
                <div class="h-full rounded-full bg-navy-700 dark:bg-sky-400 transition-all duration-500" style="width:${metrics.theoryPercent}%"></div>
              </div>
            </div>
          </div>

          <!-- Card 2: Quiz Answered -->
          <div class="academic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Câu hỏi đã làm</span>
              <span class="w-9 h-9 rounded-xl bg-ochre-50 dark:bg-amber-500/15 text-ochre-600 dark:text-amber-400 flex items-center justify-center">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              </span>
            </div>
            <div>
              <div class="flex items-baseline gap-2">
                <span class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">${metrics.uniqueAnswered}</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">/ ${metrics.totalQuestions} câu (${metrics.totalAttempts} lượt trả lời)</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-ivory-200 dark:bg-slate-ink-700 mt-2.5 overflow-hidden">
                <div class="h-full rounded-full bg-ochre-600 dark:bg-amber-400 transition-all duration-500" style="width:${percent(metrics.uniqueAnswered, metrics.totalQuestions)}%"></div>
              </div>
            </div>
          </div>

          <!-- Card 3: Accuracy Rate -->
          <div class="academic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tỷ lệ Đúng / Sai</span>
              <span class="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              </span>
            </div>
            <div>
              <div class="flex items-baseline gap-2">
                <span class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">${metrics.totalAttempts ? metrics.accuracy + "%" : "—"}</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">
                  <span class="text-emerald-700 dark:text-emerald-400 font-medium">${metrics.totalCorrect} đúng</span> ·
                  <span class="text-rose-600 dark:text-rose-400 font-medium">${metrics.totalWrong} sai</span>
                </span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-rose-100 dark:bg-rose-500/20 mt-2.5 overflow-hidden">
                <div class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500" style="width:${metrics.totalAttempts ? metrics.accuracy : 0}%"></div>
              </div>
            </div>
          </div>

          <!-- Card 4: Wrong Questions Bank -->
          <div class="academic-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Câu sai cần ôn lại</span>
              <span class="w-9 h-9 rounded-xl bg-burgundy-50 dark:bg-rose-500/15 text-burgundy-600 dark:text-rose-400 flex items-center justify-center">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              </span>
            </div>
            <div class="flex items-end justify-between gap-2">
              <div class="min-w-0">
                <div class="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">${metrics.wrongBankCount}</div>
                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ${metrics.wrongBankCount > 0 ? "Tự gỡ khi trả lời đúng lại" : "Chưa có câu sai nào"}
                </div>
              </div>
              ${
                metrics.wrongBankCount > 0
                  ? `<button data-action="goto-wrong" class="text-xs font-semibold text-burgundy-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer">Xem &amp; Ôn →</button>`
                  : ""
              }
            </div>
          </div>
        </section>

        <!-- 6 Chapters Overview Grid -->
        <section aria-labelledby="chapters-heading" class="space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="chapters-heading" class="font-academic text-xl font-bold text-navy-900 dark:text-slate-100">
                Danh sách 6 chương học phần
              </h2>
              <p class="text-sm text-slate-500 dark:text-slate-400">
                Chọn từng chương để đọc tóm tắt trọng tâm hoặc luyện tập bộ 20 câu trắc nghiệm chuyên đề.
              </p>
            </div>
            <span class="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              Tổng cộng ${chapters.length} chương · ${metrics.totalQuestions} câu hỏi
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            ${chapters
              .map((ch) => {
                const cm = metrics.chapterMetrics.find((m) => m.chapterId === ch.id) || {
                  theoryRead: 0,
                  theoryTotal: ch.sections.length,
                  theoryPercent: 0,
                  quizDone: 0,
                  quizMastered: 0,
                  quizTotal: ch.questions.length,
                  quizPercent: 0,
                  wrongCount: 0,
                };
                return `
                  <article class="academic-card academic-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div class="space-y-2.5">
                      <div class="flex items-center justify-between gap-2">
                        <span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-navy-50 dark:bg-sky-500/15 text-navy-700 dark:text-sky-300 text-xs font-bold tracking-wide">
                          CHƯƠNG ${ch.id}
                        </span>
                        <div class="flex items-center gap-1.5 text-xs">
                          ${
                            cm.wrongCount > 0
                              ? `<span class="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 font-medium">${cm.wrongCount} sai</span>`
                              : ""
                          }
                          <span class="text-slate-500 dark:text-slate-400 tabular-nums">${cm.quizTotal} câu</span>
                        </div>
                      </div>

                      <h3 class="font-academic text-[16px] font-bold text-navy-900 dark:text-slate-100 leading-snug">
                        ${escapeHtml(ch.title)}
                      </h3>

                      <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        ${escapeHtml(ch.summary)}
                      </p>
                    </div>

                    <div class="space-y-3 pt-1 border-t border-ivory-200 dark:border-slate-ink-700/80">
                      <!-- Mini progress bars -->
                      <div class="grid grid-cols-2 gap-3 text-xs pt-2">
                        <div>
                          <div class="flex justify-between text-slate-500 dark:text-slate-400 mb-1">
                            <span>Lý thuyết</span>
                            <span class="tabular-nums font-semibold text-slate-700 dark:text-slate-200">${cm.theoryRead}/${cm.theoryTotal}</span>
                          </div>
                          <div class="h-1.5 rounded-full bg-ivory-200 dark:bg-slate-ink-700 overflow-hidden">
                            <div class="h-full rounded-full bg-navy-600 dark:bg-sky-400" style="width:${cm.theoryPercent}%"></div>
                          </div>
                        </div>
                        <div>
                          <div class="flex justify-between text-slate-500 dark:text-slate-400 mb-1">
                            <span>Nắm vững</span>
                            <span class="tabular-nums font-semibold text-slate-700 dark:text-slate-200">${cm.quizMastered}/${cm.quizTotal}</span>
                          </div>
                          <div class="h-1.5 rounded-full bg-ivory-200 dark:bg-slate-ink-700 overflow-hidden">
                            <div class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400" style="width:${cm.quizPercent}%"></div>
                          </div>
                        </div>
                      </div>

                      <!-- Chapter actions -->
                      <div class="grid grid-cols-2 gap-2">
                        <button data-action="open-theory" data-chapter="${ch.id}"
                          class="px-3 py-2 rounded-xl text-xs font-semibold bg-ivory-100 hover:bg-ivory-200 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-navy-800 dark:text-slate-200 border border-ivory-300 dark:border-slate-ink-700 transition cursor-pointer">
                          Ôn lý thuyết
                        </button>
                        <button data-action="open-chapter-quiz" data-chapter="${ch.id}"
                          class="px-3 py-2 rounded-xl text-xs font-semibold bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition cursor-pointer">
                          Luyện trắc nghiệm
                        </button>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        </section>

        <!-- Recent History Strip -->
        <section aria-labelledby="recent-heading" class="space-y-3">
          <div class="flex items-center justify-between">
            <h2 id="recent-heading" class="font-academic text-lg font-bold text-navy-900 dark:text-slate-100">
              Hoạt động làm bài gần đây
            </h2>
            ${
              metrics.historyCount > 0
                ? `<button data-action="goto-history" class="text-xs font-semibold text-navy-700 dark:text-sky-400 hover:underline cursor-pointer">Xem tất cả (${metrics.historyCount}) →</button>`
                : ""
            }
          </div>

          ${
            recentHistory.length === 0
              ? `<div class="academic-card rounded-2xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Bạn chưa hoàn thành bài trắc nghiệm nào. Hãy chọn một chương ở trên hoặc bắt đầu bài thi thử tổng hợp!
                </div>`
              : `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  ${recentHistory
                    .map((item) => {
                      const pct = percent(item.correct, item.total);
                      const score10 = formatScore10(item.correct, item.total);
                      const badgeClass =
                        pct >= 80
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : pct >= 50
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
                      return `
                        <div class="academic-card rounded-xl p-4 flex items-center justify-between gap-3">
                          <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="text-xs px-2 py-0.5 rounded-md font-medium ${
                                item.mode === "exam"
                                  ? "bg-burgundy-50 text-burgundy-700 dark:bg-rose-500/15 dark:text-rose-300"
                                  : "bg-navy-50 text-navy-700 dark:bg-sky-500/15 dark:text-sky-300"
                              }">${item.mode === "exam" ? "Thi thử" : "Ôn tập"}</span>
                              <span class="text-sm font-semibold text-navy-900 dark:text-slate-100 truncate">${escapeHtml(
                                item.scopeLabel
                              )}</span>
                            </div>
                            <div class="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                              ${formatDateTime(item.date)} · Đúng ${item.correct}/${item.total} câu
                            </div>
                          </div>
                          <div class="flex items-center gap-3 shrink-0">
                            <span class="px-2.5 py-1 rounded-lg text-sm font-bold tabular-nums ${badgeClass}">${score10}đ</span>
                            <button data-action="view-history-item" data-history-id="${escapeHtml(item.id)}"
                              class="text-xs font-semibold text-navy-700 dark:text-sky-400 hover:underline cursor-pointer">
                              Chi tiết
                            </button>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </section>
      </div>
    `;

    // Bind events
    container.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        if (action === "open-theory") {
          app.navigate("theory", { chapterId: Number(btn.dataset.chapter) });
        } else if (action === "open-chapter-quiz") {
          app.navigate("quiz", { presetScope: `chapter-${btn.dataset.chapter}` });
        } else if (action === "quick-exam") {
          app.navigate("quiz", { presetScope: "all", presetMode: "exam" });
        } else if (action === "practice-wrong") {
          app.startWrongPractice("practice");
        } else if (action === "goto-wrong") {
          app.navigate("history", { tab: "wrong" });
        } else if (action === "goto-history") {
          app.navigate("history", { tab: "history" });
        } else if (action === "view-history-item") {
          app.navigate("history", { tab: "history", reviewId: btn.dataset.historyId });
        }
      });
    });
  }

  global.HCM_DASHBOARD = { render: renderDashboard };
})(window);
