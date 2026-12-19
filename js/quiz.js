/**
 * js/quiz.js
 * Hệ thống Luyện tập Trắc nghiệm hoàn chỉnh:
 * - Chọn làm theo từng chương (1..6), đề tổng hợp 6 chương, hoặc ôn lại câu sai
 * - 2 chế độ: Ôn tập (chấm ngay + giải thích) & Thi thử (đếm ngược, bảng câu hỏi nhảy nhanh, bookmark, nộp bài mới chấm)
 * - Nút Trộn câu hỏi & trộn đáp án mỗi lần làm lại
 * - Phím tắt (1–4 chọn đáp án, ←/→ chuyển câu, M đánh dấu xem lại)
 */
(function (global) {
  "use strict";

  const {
    OPTION_LETTERS,
    escapeHtml,
    renderRichText,
    shuffleArray,
    prepareQuestionItem,
    formatDuration,
    formatScore10,
    percent,
    getScoreFeedback,
  } = global.HCM_UTILS;

  const setupConfig = {
    scope: "chapter-1", // "chapter-1".."chapter-6" | "all" | "wrong"
    mode: "practice", // "practice" | "exam"
    allCount: 40, // 20 | 30 | 40 | 60 | 120 (khi scope === "all")
    examMinutes: 20, // phút cho chế độ thi thử
    customTime: false,
    shuffleQuestions: true,
    shuffleOptions: true,
  };

  let session = null; // null = màn hình cấu hình; object = đang làm bài hoặc đã nộp
  let timerId = null;
  let activeContainer = null;
  let activeApp = null;
  let keyHandlerBound = false;

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function defaultMinutesForCount(count) {
    if (count <= 15) return 15;
    if (count <= 20) return 20;
    if (count <= 35) return 30;
    if (count <= 50) return 45;
    if (count <= 70) return 60;
    return 90;
  }

  function getScopeDetails(scope, db, storage, countOverride) {
    if (scope === "all") {
      const totalAvail = db.getTotalQuestionCount();
      const target = Math.min(countOverride || setupConfig.allCount, totalAvail);
      return {
        scopeType: "all",
        chapterId: null,
        label: `Đề tổng hợp 6 chương (${target} câu)`,
        poolCount: target,
        getRawQuestions: () =>
          db.sampleBalancedQuestions(
            target,
            setupConfig.shuffleQuestions ? shuffleArray : null
          ),
      };
    }

    if (scope === "wrong" || scope.startsWith("wrong-")) {
      const chId = scope.startsWith("wrong-") ? Number(scope.split("-")[1]) : null;
      const entries = storage.getWrongEntries(chId);
      const qs = entries
        .map((e) => db.getQuestion(e.questionId))
        .filter(Boolean);
      return {
        scopeType: "wrong",
        chapterId: chId,
        label: chId ? `Ôn lại câu sai – Chương ${chId}` : "Ôn lại tất cả câu sai",
        poolCount: qs.length,
        getRawQuestions: () => (setupConfig.shuffleQuestions ? shuffleArray(qs) : qs.slice()),
      };
    }

    const chId = Number(scope.replace("chapter-", "")) || 1;
    const ch = db.getChapter(chId) || db.getChapters()[0];
    const qs = db.getQuestionsByChapter(ch.id);
    return {
      scopeType: "chapter",
      chapterId: ch.id,
      label: `Chương ${ch.id}: ${ch.shortTitle}`,
      poolCount: qs.length,
      getRawQuestions: () => (setupConfig.shuffleQuestions ? shuffleArray(qs) : qs.slice()),
    };
  }

  function startSession(opts) {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;
    stopTimer();

    const scope = (opts && opts.scope) || setupConfig.scope;
    const mode = (opts && opts.mode) || setupConfig.mode;
    const doShuffleQ =
      opts && typeof opts.shuffleQuestions === "boolean"
        ? opts.shuffleQuestions
        : setupConfig.shuffleQuestions;
    const doShuffleO =
      opts && typeof opts.shuffleOptions === "boolean"
        ? opts.shuffleOptions
        : setupConfig.shuffleOptions;

    let rawQuestions = [];
    let scopeMeta;

    if (opts && Array.isArray(opts.explicitQuestions) && opts.explicitQuestions.length) {
      rawQuestions = doShuffleQ
        ? shuffleArray(opts.explicitQuestions)
        : opts.explicitQuestions.slice();
      scopeMeta = {
        scopeType: opts.scopeType || "wrong",
        chapterId: opts.chapterId || null,
        label: opts.scopeLabel || `Luyện lại (${rawQuestions.length} câu)`,
      };
    } else {
      const prevShuf = setupConfig.shuffleQuestions;
      setupConfig.shuffleQuestions = doShuffleQ;
      scopeMeta = getScopeDetails(scope, db, storage, opts && opts.allCount);
      rawQuestions = scopeMeta.getRawQuestions();
      setupConfig.shuffleQuestions = prevShuf;
    }

    if (!rawQuestions.length) {
      if (activeApp) activeApp.showToast("Không có câu hỏi nào trong phạm vi đã chọn!", "warning");
      return false;
    }

    const questions = rawQuestions.map((q) => prepareQuestionItem(q, doShuffleO));
    const examMins =
      opts && opts.examMinutes
        ? opts.examMinutes
        : setupConfig.customTime
        ? setupConfig.examMinutes
        : defaultMinutesForCount(questions.length);

    session = {
      scope,
      scopeType: scopeMeta.scopeType,
      chapterId: scopeMeta.chapterId,
      scopeLabel: scopeMeta.label,
      mode, // "practice" | "exam"
      shuffleQuestions: doShuffleQ,
      shuffleOptions: doShuffleO,
      questions,
      answers: new Array(questions.length).fill(null), // displayIndex 0..3 or null
      locked: new Array(questions.length).fill(false), // dùng cho practice mode
      bookmarks: new Set(),
      currentIndex: 0,
      navFilter: "all", // "all" | "unanswered" | "bookmarked"
      reviewFilter: "all", // "all" | "wrong" | "correct" | "bookmarked"
      startedAt: Date.now(),
      elapsedSeconds: 0,
      totalLimitSeconds: mode === "exam" ? examMins * 60 : 0,
      remainingSeconds: mode === "exam" ? examMins * 60 : 0,
      submitted: false,
      historyEntryId: null,
      mobileNavOpen: false,
    };

    startClock();
    renderCurrent();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }

  function startClock() {
    stopTimer();
    timerId = setInterval(() => {
      if (!session || session.submitted) {
        stopTimer();
        return;
      }
      session.elapsedSeconds += 1;
      if (session.mode === "exam") {
        session.remainingSeconds = Math.max(0, session.totalLimitSeconds - session.elapsedSeconds);
        updateTimerDom();
        if (session.remainingSeconds <= 0) {
          stopTimer();
          if (activeApp) {
            activeApp.showToast("Hết thời gian làm bài! Hệ thống tự động nộp bài.", "warning");
          }
          submitSession(true);
        }
      } else {
        updateTimerDom();
      }
    }, 1000);
  }

  function updateTimerDom() {
    const el = document.getElementById("quiz-timer-display");
    if (!el || !session) return;
    if (session.mode === "exam") {
      el.textContent = formatDuration(session.remainingSeconds);
      const urgent = session.remainingSeconds <= 120;
      const box = document.getElementById("quiz-timer-box");
      if (box) {
        box.classList.toggle("timer-urgent", urgent);
        box.classList.toggle("bg-rose-50", urgent);
        box.classList.toggle("text-rose-700", urgent);
        box.classList.toggle("border-rose-300", urgent);
        box.classList.toggle("dark:bg-rose-500/20", urgent);
        box.classList.toggle("dark:text-rose-300", urgent);
        box.classList.toggle("dark:border-rose-500/40", urgent);
      }
    } else {
      el.textContent = formatDuration(session.elapsedSeconds);
    }
  }

  function selectAnswer(displayIdx) {
    if (!session || session.submitted) return;
    const idx = session.currentIndex;
    if (session.mode === "practice" && session.locked[idx]) return;

    session.answers[idx] = displayIdx;
    if (session.mode === "practice") {
      session.locked[idx] = true;
      const q = session.questions[idx];
      const origIdx = q.optionOrigMap[displayIdx];
      const isCorrect = displayIdx === q.correctDisplayIndex;
      global.HCM_STORAGE.recordAnswer(q, origIdx, isCorrect, {
        autoRemoveWrong: true,
      });
      if (activeApp) activeApp.updateNavBadges();
    }
    renderCurrent();
  }

  function submitSession(isAuto) {
    if (!session || session.submitted) return;
    stopTimer();
    session.submitted = true;
    const storage = global.HCM_STORAGE;

    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    const details = [];

    session.questions.forEach((q, idx) => {
      const selDisp = session.answers[idx];
      const selOrig = selDisp !== null ? q.optionOrigMap[selDisp] : null;
      const isCorrect = selDisp === q.correctDisplayIndex;
      if (selDisp === null) unanswered += 1;
      else if (isCorrect) correct += 1;
      else wrong += 1;

      // Ở chế độ thi thử, lúc nộp mới ghi thống kê & câu sai (chỉ tính các câu người dùng đã chọn đáp án, tránh làm loãng danh sách câu sai khi nộp sớm).
      // Câu bỏ trống vẫn tính 0 điểm trong kết quả bài thi và hiển thị ở mục "Chưa đúng" khi xem lại.
      if (session.mode === "exam" && selDisp !== null) {
        storage.recordAnswer(q, selOrig, isCorrect, { autoRemoveWrong: true });
      }

      details.push({
        questionId: q.id,
        chapterId: q.chapterId,
        selectedOrigIdx: selOrig,
        correctOrigIdx: q.answer,
        isCorrect,
        bookmarked: session.bookmarks.has(idx),
      });
    });

    const entry = storage.addHistoryRecord({
      scopeType: session.scopeType,
      scopeLabel: session.scopeLabel,
      chapterId: session.chapterId,
      mode: session.mode,
      total: session.questions.length,
      correct,
      wrong,
      unanswered,
      durationSeconds: session.elapsedSeconds,
      details,
    });
    session.historyEntryId = entry.id;

    if (activeApp) {
      activeApp.updateNavBadges();
      if (!isAuto) {
        activeApp.showToast(`Đã nộp bài! Kết quả: ${correct}/${session.questions.length} câu đúng.`);
      }
    }
    renderCurrent();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reshuffleAndRestart() {
    if (!session) return;
    const prevQuestions = session.questions.map((q) => global.HCM_DB.getQuestion(q.id)).filter(Boolean);
    startSession({
      scope: session.scope,
      mode: session.mode,
      shuffleQuestions: true,
      shuffleOptions: true,
      explicitQuestions: prevQuestions,
      scopeType: session.scopeType,
      chapterId: session.chapterId,
      scopeLabel: session.scopeLabel,
      examMinutes: session.totalLimitSeconds ? Math.round(session.totalLimitSeconds / 60) : undefined,
    });
    if (activeApp) activeApp.showToast("Đã trộn mới thứ tự câu hỏi và đáp án!");
  }

  function retryWrongFromResult() {
    if (!session || !session.submitted) return;
    const wrongQs = session.questions
      .filter((q, idx) => session.answers[idx] !== q.correctDisplayIndex)
      .map((q) => global.HCM_DB.getQuestion(q.id))
      .filter(Boolean);
    if (!wrongQs.length) return;
    startSession({
      scope: "wrong",
      mode: "practice",
      shuffleQuestions: true,
      shuffleOptions: true,
      explicitQuestions: wrongQs,
      scopeType: "wrong",
      chapterId: session.chapterId,
      scopeLabel: `Làm lại ${wrongQs.length} câu vừa sai`,
    });
  }

  // ---- Setup Screen ----
  function renderSetup(container, app) {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;
    const chapters = db.getChapters();
    const metrics = storage.getSummaryMetrics(db);
    const wrongCount = storage.getWrongCount();
    const totalQ = db.getTotalQuestionCount();

    const scopeInfo = getScopeDetails(setupConfig.scope, db, storage);
    const estMinutes = setupConfig.customTime
      ? setupConfig.examMinutes
      : defaultMinutesForCount(scopeInfo.poolCount);

    container.innerHTML = `
      <div class="view-enter space-y-6 pb-12 max-w-5xl mx-auto">
        <div>
          <h1 class="font-academic text-2xl font-bold text-navy-900 dark:text-slate-100">Luyện tập &amp; Thi thử Trắc nghiệm</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Chọn phạm vi kiến thức và chế độ làm bài phù hợp. Tất cả kết quả &amp; câu sai đều tự động lưu vào trình duyệt.
          </p>
        </div>

        <!-- Step 1: Scope Selection -->
        <section class="academic-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-bold uppercase tracking-wider text-navy-700 dark:text-sky-300">
              1. Chọn phạm vi câu hỏi
            </h2>
            <span class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">Kho đề: ${totalQ} câu</span>
          </div>

          <!-- Special Scopes: Comprehensive & Wrong Bank -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button type="button" data-pick-scope="all"
              class="text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                setupConfig.scope === "all"
                  ? "border-navy-700 bg-navy-50/70 dark:border-sky-400 dark:bg-sky-500/10"
                  : "border-ivory-300 dark:border-slate-ink-700 hover:border-navy-500/60 bg-ivory-50 dark:bg-slate-ink-800/50"
              }">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-sm text-navy-900 dark:text-slate-100">Đề tổng hợp cả 6 chương</span>
                <span class="px-2 py-0.5 rounded-md text-xs font-bold bg-burgundy-50 text-burgundy-700 dark:bg-rose-500/15 dark:text-rose-300">Chuẩn thi kết thúc HP</span>
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Rút câu hỏi cân đối đều cả 6 chương (tùy chọn 20, 30, 40, 60 hoặc toàn bộ ${totalQ} câu).
              </p>
            </button>

            <button type="button" data-pick-scope="wrong" ${wrongCount === 0 ? "disabled" : ""}
              class="text-left p-4 rounded-xl border-2 transition ${
                wrongCount === 0 ? "opacity-55 cursor-not-allowed" : "cursor-pointer"
              } ${
                setupConfig.scope === "wrong"
                  ? "border-burgundy-600 bg-burgundy-50/70 dark:border-rose-400 dark:bg-rose-500/10"
                  : "border-ivory-300 dark:border-slate-ink-700 hover:border-burgundy-500/60 bg-ivory-50 dark:bg-slate-ink-800/50"
              }">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-sm text-navy-900 dark:text-slate-100">Ôn lại ngân hàng câu sai</span>
                <span class="px-2 py-0.5 rounded-md text-xs font-bold tabular-nums ${
                  wrongCount > 0
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                    : "bg-ivory-200 text-slate-500 dark:bg-slate-ink-700 dark:text-slate-400"
                }">${wrongCount} câu</span>
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ${
                  wrongCount > 0
                    ? "Tập trung làm lại những câu từng sai. Trả lời đúng sẽ tự động đánh dấu đã thuộc."
                    : "Chưa có câu sai nào được lưu. Khi làm sai, câu hỏi sẽ tự xuất hiện tại đây."
                }
              </p>
            </button>
          </div>

          <!-- Number of Questions selector when "all" is chosen -->
          ${
            setupConfig.scope === "all"
              ? `<div class="p-3.5 rounded-xl bg-ivory-100 dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 flex flex-wrap items-center justify-between gap-3">
                  <span class="text-xs font-semibold text-navy-800 dark:text-slate-200">Số lượng câu hỏi đề tổng hợp:</span>
                  <div class="flex flex-wrap gap-2">
                    ${[20, 30, 40, 60, totalQ]
                      .filter((v, i, arr) => v <= totalQ && arr.indexOf(v) === i)
                      .map(
                        (cnt) => `
                      <button type="button" data-pick-count="${cnt}"
                        class="px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums transition cursor-pointer ${
                          setupConfig.allCount === cnt
                            ? "bg-navy-700 text-white dark:bg-sky-600"
                            : "bg-white dark:bg-slate-ink-900 text-slate-700 dark:text-slate-300 border border-ivory-300 dark:border-slate-ink-700 hover:border-navy-500"
                        }">
                        ${cnt === totalQ ? `Tất cả (${cnt})` : `${cnt} câu`}
                      </button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          <!-- 6 Chapters Picker -->
          <div>
            <div class="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Hoặc chọn luyện riêng từng chương:</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              ${chapters
                .map((ch) => {
                  const key = `chapter-${ch.id}`;
                  const active = setupConfig.scope === key;
                  const cm = metrics.chapterMetrics.find((m) => m.chapterId === ch.id);
                  return `
                    <button type="button" data-pick-scope="${key}"
                      class="text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                        active
                          ? "border-navy-700 bg-navy-50/70 dark:border-sky-400 dark:bg-sky-500/10"
                          : "border-ivory-300 dark:border-slate-ink-700 hover:border-navy-500/50 bg-white dark:bg-slate-ink-800/40"
                      }">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-navy-700 dark:text-sky-300">CHƯƠNG ${ch.id}</span>
                        <span class="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          ${cm ? `${cm.quizMastered}/${cm.quizTotal} thuộc` : `${ch.questions.length} câu`}
                        </span>
                      </div>
                      <div class="text-sm font-semibold text-navy-900 dark:text-slate-100 mt-1 line-clamp-1">
                        ${escapeHtml(ch.shortTitle)}
                      </div>
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>
        </section>

        <!-- Step 2: Mode & Settings -->
        <section class="academic-card rounded-2xl p-5 sm:p-6 space-y-5">
          <h2 class="text-sm font-bold uppercase tracking-wider text-navy-700 dark:text-sky-300">
            2. Chọn chế độ làm bài &amp; tùy chọn
          </h2>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <!-- Practice Mode -->
            <button type="button" id="mode-practice-btn" data-pick-mode="practice"
              class="text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                setupConfig.mode === "practice"
                  ? "border-navy-700 bg-navy-50/70 dark:border-sky-400 dark:bg-sky-500/10"
                  : "border-ivory-300 dark:border-slate-ink-700 hover:border-navy-500/50 bg-white dark:bg-slate-ink-800/40"
              }">
              <div class="flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </span>
                <div>
                  <div class="font-bold text-sm text-navy-900 dark:text-slate-100">Chế độ Ôn tập (Luyện ngay)</div>
                  <div class="text-xs text-slate-500 dark:text-slate-400">Không giới hạn thời gian</div>
                </div>
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
                Chọn đáp án xong hiện ngay <strong>Đúng / Sai</strong> kèm lời giải thích chi tiết và vị trí mục trong giáo trình.
              </p>
            </button>

            <!-- Exam Mode -->
            <button type="button" id="mode-exam-btn" data-pick-mode="exam"
              class="text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                setupConfig.mode === "exam"
                  ? "border-burgundy-600 bg-burgundy-50/60 dark:border-rose-400 dark:bg-rose-500/10"
                  : "border-ivory-300 dark:border-slate-ink-700 hover:border-burgundy-500/50 bg-white dark:bg-slate-ink-800/40"
              }">
              <div class="flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-lg bg-burgundy-50 dark:bg-rose-500/15 text-burgundy-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </span>
                <div>
                  <div class="font-bold text-sm text-navy-900 dark:text-slate-100">Chế độ Thi thử (Tính giờ)</div>
                  <div class="text-xs text-slate-500 dark:text-slate-400">Mô phỏng phòng thi thật</div>
                </div>
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
                Đồng hồ đếm ngược, bảng nhảy nhanh câu hỏi, nút <strong>Đánh dấu xem lại</strong>, chỉ chấm điểm &amp; xem giải thích sau khi bấm <strong>Nộp bài</strong>.
              </p>
            </button>
          </div>

          <!-- Exam Duration Selector -->
          ${
            setupConfig.mode === "exam"
              ? `<div class="p-3.5 rounded-xl bg-ivory-100 dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 flex flex-wrap items-center justify-between gap-3">
                  <span class="text-xs font-semibold text-navy-800 dark:text-slate-200">Thời gian làm bài thi thử:</span>
                  <div class="flex flex-wrap gap-2">
                    ${[15, 20, 30, 45, 60, 90]
                      .map(
                        (m) => `
                      <button type="button" data-pick-time="${m}"
                        class="px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums transition cursor-pointer ${
                          estMinutes === m
                            ? "bg-burgundy-600 text-white dark:bg-rose-600"
                            : "bg-white dark:bg-slate-ink-900 text-slate-700 dark:text-slate-300 border border-ivory-300 dark:border-slate-ink-700 hover:border-burgundy-500"
                        }">
                        ${m} phút
                      </button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          <!-- Shuffle Checkboxes -->
          <div class="flex flex-wrap items-center gap-5 pt-1">
            <label class="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input id="opt-shuffle-questions" type="checkbox" ${setupConfig.shuffleQuestions ? "checked" : ""}
                class="w-4 h-4 rounded accent-navy-700 dark:accent-sky-500 cursor-pointer" />
              <span>Trộn thứ tự câu hỏi</span>
            </label>
            <label class="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input id="opt-shuffle-options" type="checkbox" ${setupConfig.shuffleOptions ? "checked" : ""}
                class="w-4 h-4 rounded accent-navy-700 dark:accent-sky-500 cursor-pointer" />
              <span>Trộn thứ tự đáp án (A, B, C, D)</span>
            </label>
          </div>

          <!-- Start CTA Bar -->
          <div class="pt-4 border-t border-ivory-200 dark:border-slate-ink-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="text-sm text-slate-600 dark:text-slate-300">
              Đã chọn: <strong class="text-navy-900 dark:text-slate-100">${escapeHtml(scopeInfo.label)}</strong> ·
              <span class="tabular-nums font-semibold">${scopeInfo.poolCount} câu</span>${
                setupConfig.mode === "exam" ? ` · <span class="tabular-nums">${estMinutes} phút</span>` : ""
              }
            </div>
            <button id="quiz-start-btn" type="button" ${scopeInfo.poolCount === 0 ? "disabled" : ""}
              class="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm transition cursor-pointer disabled:opacity-50 ${
                setupConfig.mode === "exam"
                  ? "bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500"
                  : "bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500"
              }">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              ${setupConfig.mode === "exam" ? "Bắt đầu Thi thử" : "Bắt đầu Ôn tập"}
            </button>
          </div>
        </section>
      </div>
    `;

    // Bind Setup Events
    container.querySelectorAll("[data-pick-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setupConfig.scope = btn.dataset.pickScope;
        setupConfig.customTime = false;
        renderSetup(container, app);
      });
    });

    container.querySelectorAll("[data-pick-count]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setupConfig.allCount = Number(btn.dataset.pickCount);
        setupConfig.customTime = false;
        renderSetup(container, app);
      });
    });

    container.querySelectorAll("[data-pick-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setupConfig.mode = btn.dataset.pickMode;
        renderSetup(container, app);
      });
    });

    container.querySelectorAll("[data-pick-time]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setupConfig.examMinutes = Number(btn.dataset.pickTime);
        setupConfig.customTime = true;
        renderSetup(container, app);
      });
    });

    container.querySelector("#opt-shuffle-questions").addEventListener("change", (e) => {
      setupConfig.shuffleQuestions = e.target.checked;
    });

    container.querySelector("#opt-shuffle-options").addEventListener("change", (e) => {
      setupConfig.shuffleOptions = e.target.checked;
    });

    container.querySelector("#quiz-start-btn").addEventListener("click", () => {
      startSession({
        scope: setupConfig.scope,
        mode: setupConfig.mode,
        examMinutes: estMinutes,
      });
    });
  }

  // ---- Active Quiz Screen ----
  function renderActiveQuiz(container, app) {
    const s = session;
    const total = s.questions.length;
    const idx = s.currentIndex;
    const q = s.questions[idx];
    const selected = s.answers[idx];
    const isLocked = s.mode === "practice" && s.locked[idx];
    const isBookmarked = s.bookmarks.has(idx);

    const answeredCount = s.answers.filter((a) => a !== null).length;
    const practiceCorrect =
      s.mode === "practice"
        ? s.questions.reduce(
            (acc, item, i) => acc + (s.locked[i] && s.answers[i] === item.correctDisplayIndex ? 1 : 0),
            0
          )
        : 0;
    const practiceWrong =
      s.mode === "practice"
        ? s.questions.reduce(
            (acc, item, i) => acc + (s.locked[i] && s.answers[i] !== item.correctDisplayIndex ? 1 : 0),
            0
          )
        : 0;

    // Build filtered indices for navigator
    const navIndices = [];
    for (let i = 0; i < total; i++) {
      if (s.navFilter === "unanswered" && s.answers[i] !== null) continue;
      if (s.navFilter === "bookmarked" && !s.bookmarks.has(i)) continue;
      navIndices.push(i);
    }

    const urgent = s.mode === "exam" && s.remainingSeconds <= 120;

    container.innerHTML = `
      <div class="view-enter space-y-5 pb-12">
        <!-- Sticky Quiz Top Bar -->
        <div class="academic-card rounded-2xl px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
              s.mode === "exam"
                ? "bg-burgundy-50 text-burgundy-700 dark:bg-rose-500/15 dark:text-rose-300"
                : "bg-navy-50 text-navy-700 dark:bg-sky-500/15 dark:text-sky-300"
            }">${s.mode === "exam" ? "Thi thử" : "Ôn tập"}</span>
            <span class="text-sm font-bold text-navy-900 dark:text-slate-100 truncate">${escapeHtml(s.scopeLabel)}</span>
          </div>

          <div class="flex items-center gap-2.5 flex-wrap">
            ${
              s.mode === "practice"
                ? `<div class="flex items-center gap-2 text-xs font-semibold tabular-nums px-3 py-1.5 rounded-xl bg-ivory-100 dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700">
                    <span class="text-emerald-700 dark:text-emerald-400">✓ ${practiceCorrect}</span>
                    <span class="text-slate-300 dark:text-slate-600">|</span>
                    <span class="text-rose-600 dark:text-rose-400">✗ ${practiceWrong}</span>
                  </div>`
                : ""
            }

            <!-- Timer Box -->
            <div id="quiz-timer-box" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold font-mono tabular-nums ${
              urgent
                ? "timer-urgent bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40"
                : "bg-ivory-100 dark:bg-slate-ink-800 text-navy-900 dark:text-slate-100 border-ivory-300 dark:border-slate-ink-700"
            }">
              <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              <span id="quiz-timer-display">${formatDuration(
                s.mode === "exam" ? s.remainingSeconds : s.elapsedSeconds
              )}</span>
            </div>

            <button id="quiz-reshuffle-btn" type="button" title="Trộn lại câu hỏi và đáp án"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-ivory-100 hover:bg-ivory-200 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-slate-700 dark:text-slate-200 border border-ivory-300 dark:border-slate-ink-700 transition cursor-pointer">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              Trộn lại
            </button>

            <button id="quiz-exit-btn" type="button"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-ivory-200 dark:hover:bg-slate-ink-700 transition cursor-pointer">
              Thoát
            </button>
          </div>
        </div>

        <!-- Progress bar -->
        <div class="w-full h-1.5 rounded-full bg-ivory-200 dark:bg-slate-ink-800 overflow-hidden">
          <div class="h-full rounded-full bg-navy-700 dark:bg-sky-400 transition-all duration-300" style="width:${percent(
            answeredCount,
            total
          )}%"></div>
        </div>

        <!-- Main 2-Column Layout (Question + Navigator Palette) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Question Card -->
          <div class="lg:col-span-8 space-y-4">
            <article class="academic-card rounded-2xl p-5 sm:p-7 space-y-5">
              <!-- Question Meta Header -->
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-2">
                  <span class="px-2.5 py-1 rounded-lg bg-navy-700 dark:bg-sky-600 text-white text-xs font-bold tabular-nums">
                    Câu ${idx + 1} / ${total}
                  </span>
                  <span class="px-2.5 py-1 rounded-lg bg-ivory-200 dark:bg-slate-ink-800 text-slate-600 dark:text-slate-300 text-xs font-medium">
                    Chương ${q.chapterId}
                  </span>
                </div>

                <button id="quiz-bookmark-btn" type="button"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isBookmarked
                      ? "bg-ochre-50 text-ochre-700 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40"
                      : "bg-white dark:bg-slate-ink-800 text-slate-600 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700 hover:border-amber-400"
                  }">
                  <svg class="w-4 h-4" fill="${isBookmarked ? "currentColor" : "none"}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>
                  ${isBookmarked ? "Đã đánh dấu xem lại" : "Đánh dấu xem lại"}
                </button>
              </div>

              <!-- Question Stem -->
              <h2 class="font-academic text-lg sm:text-[19px] font-bold text-navy-900 dark:text-slate-100 leading-relaxed">
                ${escapeHtml(q.question)}
              </h2>

              <!-- 4 Options -->
              <div class="space-y-2.5" role="radiogroup" aria-label="Các phương án trả lời">
                ${q.displayOptions
                  .map((optText, oIdx) => {
                    const isPicked = selected === oIdx;
                    const isCorrectOpt = oIdx === q.correctDisplayIndex;

                    let cardCls =
                      "border-ivory-300 dark:border-slate-ink-700 bg-white dark:bg-slate-ink-800/50 text-slate-800 dark:text-slate-200";
                    let badgeCls =
                      "bg-ivory-200 dark:bg-slate-ink-700 text-navy-800 dark:text-slate-200";
                    let statusIcon = "";

                    if (isLocked) {
                      if (isCorrectOpt) {
                        cardCls =
                          "border-emerald-500 bg-emerald-50/90 dark:bg-emerald-500/15 dark:border-emerald-400 text-emerald-950 dark:text-emerald-100";
                        badgeCls = "bg-emerald-600 text-white";
                        statusIcon = `<span class="text-emerald-600 dark:text-emerald-400 shrink-0 font-bold text-sm">✓</span>`;
                      } else if (isPicked && !isCorrectOpt) {
                        cardCls =
                          "border-rose-500 bg-rose-50/90 dark:bg-rose-500/15 dark:border-rose-400 text-rose-950 dark:text-rose-100";
                        badgeCls = "bg-rose-600 text-white";
                        statusIcon = `<span class="text-rose-600 dark:text-rose-400 shrink-0 font-bold text-sm">✗</span>`;
                      } else {
                        cardCls =
                          "border-ivory-200 dark:border-slate-ink-700/60 bg-ivory-50/50 dark:bg-slate-ink-900/40 text-slate-500 dark:text-slate-400 opacity-75";
                      }
                    } else if (isPicked) {
                      cardCls =
                        "border-navy-700 dark:border-sky-400 bg-navy-50/80 dark:bg-sky-500/15 text-navy-900 dark:text-slate-100 ring-1 ring-navy-700/20 dark:ring-sky-400/20";
                      badgeCls = "bg-navy-700 dark:bg-sky-500 text-white";
                    }

                    return `
                      <button type="button" data-select-opt="${oIdx}" ${isLocked ? "disabled" : ""}
                        class="quiz-option w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 ${
                          isLocked ? "cursor-default" : "cursor-pointer"
                        } ${cardCls}">
                        <span class="w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}">
                          ${OPTION_LETTERS[oIdx]}
                        </span>
                        <span class="flex-1 text-[15px] leading-relaxed">${escapeHtml(optText)}</span>
                        ${statusIcon}
                      </button>
                    `;
                  })
                  .join("")}
              </div>

              <!-- Instant Feedback Box (Practice Mode ONLY after answering) -->
              ${
                isLocked
                  ? (() => {
                      const right = selected === q.correctDisplayIndex;
                      return `
                        <div class="rounded-xl p-4 sm:p-5 border space-y-2 ${
                          right
                            ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30"
                            : "bg-rose-50/80 border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30"
                        }">
                          <div class="flex items-center justify-between gap-2 flex-wrap">
                            <span class="text-sm font-bold ${
                              right
                                ? "text-emerald-800 dark:text-emerald-300"
                                : "text-rose-800 dark:text-rose-300"
                            }">
                              ${
                                right
                                  ? "Chính xác! Làm tốt lắm."
                                  : `Chưa chính xác — Đáp án đúng là ${OPTION_LETTERS[q.correctDisplayIndex]}`
                              }
                            </span>
                            ${
                              !right
                                ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">Đã lưu vào mục Câu sai</span>`
                                : ""
                            }
                          </div>
                          <p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                            <strong>Giải thích:</strong> ${renderRichText(q.explanation)}
                          </p>
                          <div class="flex items-center justify-between gap-2 flex-wrap pt-1 text-xs">
                            <span class="font-medium text-slate-500 dark:text-slate-400">
                              Nguồn giáo trình: <strong class="text-navy-800 dark:text-slate-200">${escapeHtml(q.source)}</strong>
                            </span>
                            <button type="button" data-open-source-chapter="${q.chapterId}"
                              class="font-semibold text-navy-700 dark:text-sky-400 hover:underline cursor-pointer">
                              Xem lý thuyết Chương ${q.chapterId} →
                            </button>
                          </div>
                        </div>
                      `;
                    })()
                  : ""
              }

              <!-- Navigation Footer -->
              <div class="pt-4 border-t border-ivory-200 dark:border-slate-ink-700 flex items-center justify-between gap-2">
                <button id="quiz-prev-btn" type="button" ${idx === 0 ? "disabled" : ""}
                  class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 bg-ivory-100 hover:bg-ivory-200 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-navy-900 dark:text-slate-100 border border-ivory-300 dark:border-slate-ink-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer">
                  ← Câu trước
                </button>

                <span class="hidden xl:inline text-[11px] text-slate-400 dark:text-slate-500 text-center">
                  Phím tắt: 1–4 chọn · ←/→ chuyển câu · M đánh dấu
                </span>

                ${
                  idx < total - 1
                    ? `<button id="quiz-next-btn" type="button"
                        class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition cursor-pointer">
                        Câu tiếp theo →
                      </button>`
                    : `<button id="quiz-finish-inline-btn" type="button"
                        class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white transition cursor-pointer">
                        ${s.mode === "exam" ? "Nộp bài thi ✓" : "Xem tổng kết ✓"}
                      </button>`
                }
              </div>
            </article>
          </div>

          <!-- Right Sidebar: Question Navigator Palette -->
          <aside class="lg:col-span-4 academic-card rounded-2xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-6">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-navy-900 dark:text-slate-100">Bảng câu hỏi</h3>
              <span class="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                Đã làm ${answeredCount}/${total}
              </span>
            </div>

            <!-- Filter Pills -->
            <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-ivory-100 dark:bg-slate-ink-800 text-[11px]">
              ${[
                ["all", "Tất cả", total],
                ["unanswered", "Chưa làm", total - answeredCount],
                ["bookmarked", "Đánh dấu", s.bookmarks.size],
              ]
                .map(
                  ([key, lbl, cnt]) => `
                <button type="button" data-nav-filter="${key}"
                  class="py-1.5 px-1 rounded-lg font-semibold transition cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                    s.navFilter === key
                      ? "bg-white dark:bg-slate-ink-700 text-navy-900 dark:text-slate-100 shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-navy-800 dark:hover:text-slate-200"
                  }"><span>${lbl}</span><span class="opacity-70 tabular-nums">(${cnt})</span></button>`
                )
                .join("")}
            </div>

            <!-- Question Grid -->
            <div class="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-0.5">
              ${
                navIndices.length === 0
                  ? `<div class="col-span-full py-5 text-center text-xs text-slate-400">Không có câu hỏi nào trong mục lọc này.</div>`
                  : navIndices
                      .map((i) => {
                        const isCur = i === idx;
                        const isAns = s.answers[i] !== null;
                        const isBm = s.bookmarks.has(i);
                        let cls =
                          "bg-ivory-100 dark:bg-slate-ink-800 text-slate-700 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700";

                        if (s.mode === "practice" && s.locked[i]) {
                          const ok = s.answers[i] === s.questions[i].correctDisplayIndex;
                          cls = ok
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-rose-600 text-white border-rose-600";
                        } else if (isAns) {
                          cls =
                            "bg-navy-700 dark:bg-sky-600 text-white border-navy-700 dark:border-sky-600";
                        }

                        if (isCur) {
                          cls += " ring-2 ring-offset-2 ring-navy-700 dark:ring-sky-400 dark:ring-offset-slate-ink-900";
                        }

                        return `
                          <button type="button" data-jump-q="${i}"
                            class="relative h-9 rounded-lg border text-xs font-bold tabular-nums transition cursor-pointer hover:opacity-90 ${cls}">
                            ${i + 1}
                            ${
                              isBm
                                ? `<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-ink-900" title="Đã đánh dấu xem lại"></span>`
                                : ""
                            }
                          </button>
                        `;
                      })
                      .join("")
              }
            </div>

            <!-- Legend -->
            <div class="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-ivory-200 dark:border-slate-ink-700">
              ${
                s.mode === "exam"
                  ? `<span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-xs bg-navy-700 dark:bg-sky-600"></span>Đã chọn</span>
                     <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-xs bg-ivory-200 dark:bg-slate-ink-700 border border-ivory-300 dark:border-slate-ink-600"></span>Chưa làm</span>`
                  : `<span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-xs bg-emerald-600"></span>Đúng</span>
                     <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-xs bg-rose-600"></span>Sai</span>`
              }
              <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-amber-400"></span>Đánh dấu</span>
            </div>

            <!-- Submit Button -->
            <button id="quiz-submit-btn" type="button"
              class="w-full py-3 rounded-xl font-bold text-sm text-white shadow-sm transition cursor-pointer ${
                s.mode === "exam"
                  ? "bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500"
                  : "bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500"
              }">
              ${s.mode === "exam" ? "Nộp bài &amp; Chấm điểm" : "Kết thúc &amp; Xem tổng kết"}
            </button>
          </aside>
        </div>
      </div>
    `;

    // Bind Active Quiz Events
    container.querySelectorAll("[data-select-opt]").forEach((btn) => {
      btn.addEventListener("click", () => selectAnswer(Number(btn.dataset.selectOpt)));
    });

    const bmBtn = container.querySelector("#quiz-bookmark-btn");
    if (bmBtn) {
      bmBtn.addEventListener("click", () => {
        if (s.bookmarks.has(idx)) s.bookmarks.delete(idx);
        else s.bookmarks.add(idx);
        renderCurrent();
      });
    }

    const prevBtn = container.querySelector("#quiz-prev-btn");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (s.currentIndex > 0) {
          s.currentIndex -= 1;
          renderCurrent();
        }
      });
    }

    const nextBtn = container.querySelector("#quiz-next-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (s.currentIndex < total - 1) {
          s.currentIndex += 1;
          renderCurrent();
        }
      });
    }

    const triggerSubmit = () => {
      const unanswered = s.answers.filter((a) => a === null).length;
      const bmCount = s.bookmarks.size;
      app.showConfirm({
        title: s.mode === "exam" ? "Xác nhận nộp bài thi?" : "Kết thúc phiên ôn tập?",
        message:
          `Bạn đã trả lời ${answeredCount}/${total} câu hỏi` +
          (unanswered > 0 ? ` (còn ${unanswered} câu chưa chọn)` : "") +
          (bmCount > 0 ? ` và có ${bmCount} câu đang đánh dấu xem lại` : "") +
          ". Sau khi nộp bài, kết quả sẽ được chấm và lưu vào Lịch sử.",
        confirmText: s.mode === "exam" ? "Nộp bài ngay" : "Xem tổng kết",
        confirmTone: s.mode === "exam" ? "danger" : "primary",
        onConfirm: () => submitSession(false),
      });
    };

    const submitBtn = container.querySelector("#quiz-submit-btn");
    if (submitBtn) submitBtn.addEventListener("click", triggerSubmit);
    const finishInline = container.querySelector("#quiz-finish-inline-btn");
    if (finishInline) finishInline.addEventListener("click", triggerSubmit);

    container.querySelectorAll("[data-nav-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.navFilter = btn.dataset.navFilter;
        renderCurrent();
      });
    });

    container.querySelectorAll("[data-jump-q]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.currentIndex = Number(btn.dataset.jumpQ);
        renderCurrent();
      });
    });

    container.querySelector("#quiz-reshuffle-btn").addEventListener("click", () => {
      app.showConfirm({
        title: "Trộn lại bộ câu hỏi?",
        message: "Tiến độ câu đang làm trong phiên này sẽ được tạo mới với thứ tự câu hỏi và đáp án ngẫu nhiên.",
        confirmText: "Trộn & Làm lại",
        onConfirm: reshuffleAndRestart,
      });
    });

    container.querySelector("#quiz-exit-btn").addEventListener("click", () => {
      app.showConfirm({
        title: "Thoát khỏi bài làm hiện tại?",
        message: "Bài làm chưa nộp sẽ không được lưu vào lịch sử thi.",
        confirmText: "Thoát về chọn đề",
        confirmTone: "danger",
        onConfirm: () => {
          stopTimer();
          session = null;
          renderCurrent();
        },
      });
    });

    container.querySelectorAll("[data-open-source-chapter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chId = Number(btn.dataset.openSourceChapter);
        app.showConfirm({
          title: `Chuyển sang Lý thuyết Chương ${chId}?`,
          message: "Bạn có muốn tạm rời bài luyện tập hiện tại để đọc lại phần lý thuyết này không?",
          confirmText: "Mở lý thuyết",
          onConfirm: () => {
            stopTimer();
            session = null;
            app.navigate("theory", { chapterId: chId });
          },
        });
      });
    });
  }

  // ---- Results & Full Review Screen ----
  function renderResults(container, app) {
    const s = session;
    const total = s.questions.length;
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    const byChapter = new Map();

    s.questions.forEach((q, idx) => {
      const sel = s.answers[idx];
      const ok = sel === q.correctDisplayIndex;
      if (sel === null) unanswered += 1;
      else if (ok) correct += 1;
      else wrong += 1;

      if (!byChapter.has(q.chapterId)) {
        byChapter.set(q.chapterId, { chapterId: q.chapterId, shortTitle: q.chapterShortTitle, correct: 0, total: 0 });
      }
      const stat = byChapter.get(q.chapterId);
      stat.total += 1;
      if (ok) stat.correct += 1;
    });

    const pct = percent(correct, total);
    const score10 = formatScore10(correct, total);
    const feedback = getScoreFeedback(pct);
    const wrongTotal = total - correct;
    const chapterStats = Array.from(byChapter.values()).sort((a, b) => a.chapterId - b.chapterId);

    const reviewItems = s.questions
      .map((q, idx) => ({
        q,
        idx,
        sel: s.answers[idx],
        ok: s.answers[idx] === q.correctDisplayIndex,
        bm: s.bookmarks.has(idx),
      }))
      .filter((item) => {
        if (s.reviewFilter === "wrong") return !item.ok;
        if (s.reviewFilter === "correct") return item.ok;
        if (s.reviewFilter === "bookmarked") return item.bm;
        return true;
      });

    const toneCls =
      feedback.tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
        : feedback.tone === "navy"
        ? "bg-navy-50 text-navy-700 border-navy-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30"
        : feedback.tone === "amber"
        ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
        : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";

    container.innerHTML = `
      <div class="view-enter space-y-6 pb-12 max-w-5xl mx-auto">
        <!-- Result Summary Card -->
        <section class="academic-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div class="space-y-2">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-1 rounded-lg text-xs font-bold border ${toneCls}">${feedback.label}</span>
                <span class="text-xs font-medium text-slate-500 dark:text-slate-400">
                  ${s.mode === "exam" ? "Thi thử tính giờ" : "Chế độ Ôn tập"} · ${escapeHtml(s.scopeLabel)}
                </span>
              </div>
              <h1 class="font-academic text-2xl sm:text-3xl font-bold text-navy-900 dark:text-slate-100">
                Kết quả: ${score10} / 10 điểm
              </h1>
              <p class="text-sm text-slate-600 dark:text-slate-300 max-w-xl">
                ${feedback.note}
              </p>
            </div>

            <!-- Numeric Breakdown -->
            <div class="grid grid-cols-3 gap-3 shrink-0">
              <div class="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-center">
                <div class="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">${correct}</div>
                <div class="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-300/80">Đúng</div>
              </div>
              <div class="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 text-center">
                <div class="text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">${wrong + unanswered}</div>
                <div class="text-[11px] font-semibold text-rose-700/80 dark:text-rose-300/80">Sai / Bỏ</div>
              </div>
              <div class="px-4 py-3 rounded-xl bg-ivory-100 dark:bg-slate-ink-800 border border-ivory-300 dark:border-slate-ink-700 text-center">
                <div class="text-xl font-bold tabular-nums font-mono text-navy-900 dark:text-slate-100">${formatDuration(
                  s.elapsedSeconds
                )}</div>
                <div class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Thời gian</div>
              </div>
            </div>
          </div>

          <!-- Per-chapter breakdown (when multi-chapter) -->
          ${
            chapterStats.length > 1
              ? `<div class="pt-4 border-t border-ivory-200 dark:border-slate-ink-700 space-y-2.5">
                  <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Phân tích độ chính xác theo chương</h2>
                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    ${chapterStats
                      .map((cs) => {
                        const cp = percent(cs.correct, cs.total);
                        return `
                          <div class="p-3 rounded-xl bg-ivory-100/80 dark:bg-slate-ink-800/70 border border-ivory-300/70 dark:border-slate-ink-700 space-y-1.5">
                            <div class="flex justify-between text-xs">
                              <span class="font-semibold text-navy-900 dark:text-slate-100 truncate">Chương ${cs.chapterId}: ${escapeHtml(cs.shortTitle)}</span>
                              <span class="font-bold tabular-nums shrink-0 ml-2 ${
                                cp >= 75
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : cp >= 50
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }">${cs.correct}/${cs.total}</span>
                            </div>
                            <div class="h-1.5 rounded-full bg-ivory-300 dark:bg-slate-ink-700 overflow-hidden">
                              <div class="h-full rounded-full ${
                                cp >= 75 ? "bg-emerald-600" : cp >= 50 ? "bg-amber-500" : "bg-rose-500"
                              }" style="width:${cp}%"></div>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          <!-- Action Buttons -->
          <div class="flex flex-wrap items-center gap-3 pt-2">
            <button id="result-reshuffle-btn" type="button"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold transition cursor-pointer">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              Trộn câu hỏi &amp; trộn đáp án – Làm lại
            </button>
            ${
              wrongTotal > 0
                ? `<button id="result-retry-wrong-btn" type="button"
                    class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white text-sm font-semibold transition cursor-pointer">
                    Làm lại ${wrongTotal} câu chưa đúng
                  </button>`
                : ""
            }
            <button id="result-new-quiz-btn" type="button"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ivory-200 hover:bg-ivory-300 dark:bg-slate-ink-800 dark:hover:bg-slate-ink-700 text-navy-900 dark:text-slate-100 text-sm font-semibold transition cursor-pointer">
              Chọn đề khác
            </button>
          </div>
        </section>

        <!-- Detailed Review List -->
        <section class="space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 class="font-academic text-xl font-bold text-navy-900 dark:text-slate-100">
              Xem lại đáp án &amp; giải thích chi tiết
            </h2>
            <div class="flex flex-wrap gap-1.5">
              ${[
                ["all", `Tất cả (${total})`],
                ["wrong", `Chưa đúng (${wrongTotal})`],
                ["correct", `Đúng (${correct})`],
                ["bookmarked", `Đã đánh dấu (${s.bookmarks.size})`],
              ]
                .map(
                  ([key, lbl]) => `
                <button type="button" data-review-filter="${key}"
                  class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    s.reviewFilter === key
                      ? "bg-navy-700 text-white border-navy-700 dark:bg-sky-600 dark:border-sky-600"
                      : "bg-white dark:bg-slate-ink-800 text-slate-600 dark:text-slate-300 border-ivory-300 dark:border-slate-ink-700 hover:border-navy-500"
                  }">${lbl}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="space-y-3">
            ${
              reviewItems.length === 0
                ? `<div class="academic-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">Không có câu hỏi nào trong bộ lọc này.</div>`
                : reviewItems
                    .map(({ q, idx, sel, ok, bm }) => `
                      <article class="academic-card rounded-2xl p-5 space-y-3.5">
                        <div class="flex items-center justify-between gap-2 flex-wrap">
                          <div class="flex items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg text-xs font-bold tabular-nums ${
                              ok
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                            }">Câu ${idx + 1} · ${ok ? "Đúng" : sel === null ? "Bỏ trống" : "Sai"}</span>
                            <span class="text-xs text-slate-500 dark:text-slate-400">Chương ${q.chapterId}</span>
                            ${
                              bm
                                ? `<span class="text-xs font-semibold text-ochre-600 dark:text-amber-300">★ Đã đánh dấu</span>`
                                : ""
                            }
                          </div>
                        </div>

                        <h3 class="font-semibold text-[15.5px] text-navy-900 dark:text-slate-100 leading-relaxed">
                          ${escapeHtml(q.question)}
                        </h3>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                          ${q.displayOptions
                            .map((txt, oIdx) => {
                              const isRight = oIdx === q.correctDisplayIndex;
                              const isChosen = oIdx === sel;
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
                                <div class="px-3.5 py-2.5 rounded-xl border text-sm flex items-start gap-2.5 ${cls}">
                                  <span class="font-bold shrink-0">${OPTION_LETTERS[oIdx]}.</span>
                                  <span class="flex-1">${escapeHtml(txt)}</span>
                                  ${isRight ? `<span class="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">✓</span>` : ""}
                                  ${isChosen && !isRight ? `<span class="text-rose-600 dark:text-rose-400 font-bold shrink-0">✗</span>` : ""}
                                </div>
                              `;
                            })
                            .join("")}
                        </div>

                        <div class="rounded-xl bg-ivory-100 dark:bg-slate-ink-800/80 border border-ivory-300/70 dark:border-slate-ink-700 px-4 py-3 text-sm space-y-1">
                          <p class="text-slate-700 dark:text-slate-200 leading-relaxed">
                            <strong>Giải thích:</strong> ${renderRichText(q.explanation)}
                          </p>
                          <p class="text-xs text-slate-500 dark:text-slate-400">
                            Nguồn: <strong>${escapeHtml(q.source)}</strong>
                          </p>
                        </div>
                      </article>
                    `)
                    .join("")
            }
          </div>
        </section>
      </div>
    `;

    container.querySelector("#result-reshuffle-btn").addEventListener("click", reshuffleAndRestart);
    const retryWrongBtn = container.querySelector("#result-retry-wrong-btn");
    if (retryWrongBtn) retryWrongBtn.addEventListener("click", retryWrongFromResult);
    container.querySelector("#result-new-quiz-btn").addEventListener("click", () => {
      session = null;
      renderCurrent();
    });

    container.querySelectorAll("[data-review-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.reviewFilter = btn.dataset.reviewFilter;
        renderCurrent();
      });
    });
  }

  function renderCurrent() {
    if (!activeContainer || !activeApp) return;
    if (!session) {
      renderSetup(activeContainer, activeApp);
    } else if (session.submitted) {
      renderResults(activeContainer, activeApp);
    } else {
      renderActiveQuiz(activeContainer, activeApp);
    }
  }

  function bindKeyboardOnce() {
    if (keyHandlerBound) return;
    keyHandlerBound = true;
    document.addEventListener("keydown", (e) => {
      if (!session || session.submitted) return;
      if (activeApp && activeApp.getCurrentRoute() !== "quiz") return;
      if (activeApp && activeApp.isModalOpen()) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (session.currentIndex < session.questions.length - 1) {
          session.currentIndex += 1;
          renderCurrent();
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (session.currentIndex > 0) {
          session.currentIndex -= 1;
          renderCurrent();
        }
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        selectAnswer(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        if (session.bookmarks.has(session.currentIndex)) {
          session.bookmarks.delete(session.currentIndex);
        } else {
          session.bookmarks.add(session.currentIndex);
        }
        renderCurrent();
      }
    });
  }

  global.HCM_QUIZ = {
    render(container, app, params) {
      activeContainer = container;
      activeApp = app;
      bindKeyboardOnce();

      if (params && params.autoStart) {
        if (params.presetScope) setupConfig.scope = params.presetScope;
        if (params.presetMode) setupConfig.mode = params.presetMode;
        startSession({
          scope: params.presetScope || setupConfig.scope,
          mode: params.presetMode || setupConfig.mode,
          shuffleQuestions: true,
          shuffleOptions: true,
          explicitQuestions: params.explicitQuestions,
          scopeType: params.scopeType,
          chapterId: params.chapterId,
          scopeLabel: params.scopeLabel,
        });
        return;
      }

      if (params && (params.presetScope || params.presetMode)) {
        if (!session || session.submitted) {
          session = null;
          if (params.presetScope) setupConfig.scope = params.presetScope;
          if (params.presetMode) setupConfig.mode = params.presetMode;
          setupConfig.customTime = false;
        }
      }

      renderCurrent();
    },

    hasActiveSession() {
      return Boolean(session && !session.submitted);
    },

    abortSession() {
      stopTimer();
      session = null;
    },
  };
})(window);
