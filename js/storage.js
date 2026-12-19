/**
 * js/storage.js
 * Quản lý lưu trữ localStorage cho toàn bộ ứng dụng:
 * - Tiến độ đọc lý thuyết theo từng mục (readSections)
 * - Trạng thái từng câu hỏi đã làm & đúng/sai (questionStats)
 * - Ngân hàng câu trả lời sai cần ôn lại (wrongBank)
 * - Lịch sử các bài làm trắc nghiệm (history)
 * - Giao diện Sáng / Tối (theme) & chương đang xem gần nhất
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "hcm_study_app_v1";

  const DEFAULT_STATE = {
    version: 1,
    theme: "light", // "light" | "dark"
    lastTheoryChapter: 1,
    readSections: {}, // { [sectionId]: true }
    /**
     * questionStats: {
     *   [questionId]: {
     *     attempts: number,
     *     correct: number,
     *     wrong: number,
     *     lastCorrect: boolean,
     *     lastAnsweredAt: ISOString
     *   }
     * }
     */
    questionStats: {},
    /**
     * wrongBank: {
     *   [questionId]: {
     *     questionId: string,
     *     chapterId: number,
     *     wrongCount: number,
     *     lastWrongOptionOrigIdx: number | null,
     *     lastWrongAt: ISOString
     *   }
     * }
     */
    wrongBank: {},
    /**
     * history: Array<{
     *   id: string,
     *   date: ISOString,
     *   scopeType: "chapter" | "all" | "wrong",
     *   scopeLabel: string,
     *   chapterId: number | null,
     *   mode: "practice" | "exam",
     *   total: number,
     *   correct: number,
     *   wrong: number,
     *   unanswered: number,
     *   durationSeconds: number,
     *   details: Array<{
     *     questionId: string,
     *     chapterId: number,
     *     selectedOrigIdx: number | null,
     *     correctOrigIdx: number,
     *     isCorrect: boolean,
     *     bookmarked: boolean
     *   }>
     * }>
     */
    history: [],
  };

  function cloneDefault() {
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  let state = loadState();
  const listeners = new Set();

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefault();
      const parsed = JSON.parse(raw);
      return {
        ...cloneDefault(),
        ...parsed,
        readSections: parsed.readSections || {},
        questionStats: parsed.questionStats || {},
        wrongBank: parsed.wrongBank || {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    } catch (e) {
      console.warn("Không thể đọc localStorage, dùng trạng thái mặc định:", e);
      return cloneDefault();
    }
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Không thể lưu localStorage:", e);
    }
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (err) {
        console.error(err);
      }
    });
  }

  global.HCM_STORAGE = {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    getState() {
      return state;
    },

    // ---- Theme ----
    getTheme() {
      return state.theme === "dark" ? "dark" : "light";
    },

    setTheme(theme) {
      state.theme = theme === "dark" ? "dark" : "light";
      saveState();
    },

    // ---- Last theory chapter ----
    getLastTheoryChapter() {
      return state.lastTheoryChapter || 1;
    },

    setLastTheoryChapter(chapterId) {
      state.lastTheoryChapter = Number(chapterId) || 1;
      saveState();
    },

    // ---- Theory Reading Progress ----
    isSectionRead(sectionId) {
      return Boolean(state.readSections[sectionId]);
    },

    toggleSectionRead(sectionId, forceValue) {
      const next =
        typeof forceValue === "boolean"
          ? forceValue
          : !state.readSections[sectionId];
      if (next) {
        state.readSections[sectionId] = true;
      } else {
        delete state.readSections[sectionId];
      }
      saveState();
      return next;
    },

    markChapterRead(chapter, isRead) {
      if (!chapter || !Array.isArray(chapter.sections)) return;
      chapter.sections.forEach((sec) => {
        if (isRead) state.readSections[sec.id] = true;
        else delete state.readSections[sec.id];
      });
      saveState();
    },

    getChapterTheoryProgress(chapter) {
      const secs = (chapter && chapter.sections) || [];
      const read = secs.filter((s) => state.readSections[s.id]).length;
      return {
        read,
        total: secs.length,
        percent: secs.length ? Math.round((read / secs.length) * 100) : 0,
      };
    },

    // ---- Question Stats & Wrong Bank ----
    recordAnswer(question, selectedOrigIdx, isCorrect, opts) {
      const autoRemoveWrong = !opts || opts.autoRemoveWrong !== false;
      const qid = question.id;
      const now = new Date().toISOString();
      const prev = state.questionStats[qid] || {
        attempts: 0,
        correct: 0,
        wrong: 0,
        lastCorrect: false,
        lastAnsweredAt: null,
      };
      prev.attempts += 1;
      if (isCorrect) prev.correct += 1;
      else prev.wrong += 1;
      prev.lastCorrect = Boolean(isCorrect);
      prev.lastAnsweredAt = now;
      state.questionStats[qid] = prev;

      if (!isCorrect) {
        const prevWrong = state.wrongBank[qid];
        state.wrongBank[qid] = {
          questionId: qid,
          chapterId: question.chapterId,
          wrongCount: prevWrong ? prevWrong.wrongCount + 1 : 1,
          lastWrongOptionOrigIdx:
            typeof selectedOrigIdx === "number" ? selectedOrigIdx : null,
          lastWrongAt: now,
        };
      } else if (autoRemoveWrong && state.wrongBank[qid]) {
        delete state.wrongBank[qid];
      }
      saveState();
    },

    removeWrongQuestion(questionId) {
      if (state.wrongBank[questionId]) {
        delete state.wrongBank[questionId];
        saveState();
        return true;
      }
      return false;
    },

    clearWrongBank(chapterId) {
      if (chapterId) {
        Object.keys(state.wrongBank).forEach((qid) => {
          if (state.wrongBank[qid].chapterId === Number(chapterId)) {
            delete state.wrongBank[qid];
          }
        });
      } else {
        state.wrongBank = {};
      }
      saveState();
    },

    getWrongEntries(chapterId) {
      const all = Object.values(state.wrongBank);
      const filtered = chapterId
        ? all.filter((e) => e.chapterId === Number(chapterId))
        : all;
      return filtered.sort((a, b) =>
        (b.lastWrongAt || "").localeCompare(a.lastWrongAt || "")
      );
    },

    getWrongCount(chapterId) {
      return this.getWrongEntries(chapterId).length;
    },

    // ---- Quiz History ----
    addHistoryRecord(record) {
      const entry = {
        id: "hist_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        date: new Date().toISOString(),
        ...record,
      };
      state.history.unshift(entry);
      if (state.history.length > 50) {
        state.history = state.history.slice(0, 50);
      }
      saveState();
      return entry;
    },

    getHistory() {
      return state.history.slice();
    },

    getHistoryById(id) {
      return state.history.find((h) => h.id === id) || null;
    },

    deleteHistoryRecord(id) {
      state.history = state.history.filter((h) => h.id !== id);
      saveState();
    },

    clearHistory() {
      state.history = [];
      saveState();
    },

    // ---- Aggregate Metrics ----
    getSummaryMetrics(db) {
      const chapters = db.getChapters();
      const totalSections = db.getTotalSectionCount();
      const readSectionsCount = Object.keys(state.readSections).filter((id) =>
        db.allSections.some((s) => s.id === id)
      ).length;

      const totalQuestions = db.getTotalQuestionCount();
      let uniqueAnswered = 0;
      let masteredQuestions = 0;
      let totalAttempts = 0;
      let totalCorrect = 0;
      let totalWrong = 0;

      db.allQuestions.forEach((q) => {
        const st = state.questionStats[q.id];
        if (st && st.attempts > 0) {
          uniqueAnswered += 1;
          if (st.lastCorrect) masteredQuestions += 1;
          totalAttempts += st.attempts;
          totalCorrect += st.correct;
          totalWrong += st.wrong;
        }
      });

      const accuracy = totalAttempts
        ? Math.round((totalCorrect / totalAttempts) * 100)
        : 0;

      const chapterMetrics = chapters.map((ch) => {
        const th = this.getChapterTheoryProgress(ch);
        const qs = db.getQuestionsByChapter(ch.id);
        let qDone = 0;
        let qMastered = 0;
        let qWrongActive = 0;
        qs.forEach((q) => {
          const st = state.questionStats[q.id];
          if (st && st.attempts > 0) {
            qDone += 1;
            if (st.lastCorrect) qMastered += 1;
          }
          if (state.wrongBank[q.id]) qWrongActive += 1;
        });
        return {
          chapterId: ch.id,
          theoryRead: th.read,
          theoryTotal: th.total,
          theoryPercent: th.percent,
          quizDone: qDone,
          quizMastered: qMastered,
          quizTotal: qs.length,
          quizPercent: qs.length ? Math.round((qMastered / qs.length) * 100) : 0,
          wrongCount: qWrongActive,
        };
      });

      return {
        totalSections,
        readSectionsCount,
        theoryPercent: totalSections
          ? Math.round((readSectionsCount / totalSections) * 100)
          : 0,
        totalQuestions,
        uniqueAnswered,
        masteredQuestions,
        totalAttempts,
        totalCorrect,
        totalWrong,
        accuracy,
        wrongBankCount: Object.keys(state.wrongBank).length,
        historyCount: state.history.length,
        chapterMetrics,
      };
    },

    // ---- Reset All ----
    resetAllProgress() {
      const currentTheme = state.theme;
      state = cloneDefault();
      state.theme = currentTheme;
      saveState();
    },
  };
})(window);
