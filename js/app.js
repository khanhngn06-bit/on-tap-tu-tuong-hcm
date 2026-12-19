/**
 * js/app.js
 * Bộ điều phối chính của ứng dụng:
 * - Điều hướng 4 màn hình: dashboard, theory, quiz, history
 * - Thanh điều hướng Sidebar (Desktop) & Drawer (Mobile)
 * - Chuyển đổi Dark Mode / Light Mode lưu localStorage
 * - Hộp thoại xác nhận (Confirm Modal) & Thông báo nhanh (Toast)
 */
(function (global) {
  "use strict";

  const ROUTE_TITLES = {
    dashboard: "Trang chủ",
    theory: "Ôn tập Lý thuyết",
    quiz: "Luyện tập Trắc nghiệm",
    history: "Lịch sử & Câu sai",
  };

  let currentRoute = "dashboard";
  let modalConfirmHandler = null;

  const mainEl = document.getElementById("app-main");
  const mobileTitleEl = document.getElementById("mobile-page-title");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const mobileBackdrop = document.getElementById("mobile-drawer-backdrop");
  const confirmModal = document.getElementById("confirm-modal");
  const toastContainer = document.getElementById("toast-container");

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.querySelectorAll("[data-theme-label]").forEach((el) => {
      el.textContent = isDark ? "Chế độ Sáng" : "Chế độ Tối";
    });
    document.querySelectorAll("[data-theme-icon-sun]").forEach((el) => {
      el.classList.toggle("hidden", !isDark);
    });
    document.querySelectorAll("[data-theme-icon-moon]").forEach((el) => {
      el.classList.toggle("hidden", isDark);
    });
  }

  function toggleTheme() {
    const next = global.HCM_STORAGE.getTheme() === "dark" ? "light" : "dark";
    global.HCM_STORAGE.setTheme(next);
    applyTheme(next);
  }

  function setDrawerOpen(open) {
    if (!mobileDrawer || !mobileBackdrop) return;
    mobileDrawer.classList.toggle("-translate-x-full", !open);
    mobileBackdrop.classList.toggle("hidden", !open);
    document.body.classList.toggle("overflow-hidden", open);
  }

  function updateNavActiveState() {
    document.querySelectorAll("[data-nav-route]").forEach((btn) => {
      const active = btn.dataset.navRoute === currentRoute;
      btn.setAttribute("aria-current", active ? "page" : "false");
      if (active) {
        btn.className =
          "nav-item w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-navy-700 text-white dark:bg-sky-600 shadow-xs transition cursor-pointer";
      } else {
        btn.className =
          "nav-item w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-ivory-200/80 dark:hover:bg-slate-ink-800 transition cursor-pointer";
      }
    });
    if (mobileTitleEl) {
      mobileTitleEl.textContent = ROUTE_TITLES[currentRoute] || "Tư tưởng Hồ Chí Minh";
    }
  }

  function updateNavBadges() {
    const db = global.HCM_DB;
    const storage = global.HCM_STORAGE;
    if (!db || !storage) return;
    const metrics = storage.getSummaryMetrics(db);

    document.querySelectorAll("[data-badge-wrong]").forEach((el) => {
      if (metrics.wrongBankCount > 0) {
        el.textContent = metrics.wrongBankCount;
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    });

    document.querySelectorAll("[data-badge-theory]").forEach((el) => {
      el.textContent = `${metrics.theoryPercent}%`;
    });

    document.querySelectorAll("[data-badge-quiz]").forEach((el) => {
      el.textContent = `${metrics.totalQuestions} câu`;
    });

    document.querySelectorAll("[data-sidebar-progress-bar]").forEach((el) => {
      const overall = Math.round(
        (metrics.theoryPercent +
          (metrics.totalQuestions
            ? Math.round((metrics.masteredQuestions / metrics.totalQuestions) * 100)
            : 0)) /
          2
      );
      el.style.width = `${overall}%`;
    });

    document.querySelectorAll("[data-sidebar-progress-text]").forEach((el) => {
      el.textContent = `${metrics.masteredQuestions}/${metrics.totalQuestions} câu nắm vững`;
    });
  }

  function showToast(message, type) {
    if (!toastContainer) return;
    const el = document.createElement("div");
    const tone =
      type === "warning"
        ? "bg-amber-900 text-amber-50 border-amber-700"
        : type === "error"
        ? "bg-rose-900 text-rose-50 border-rose-700"
        : "bg-navy-900 dark:bg-slate-800 text-white border-navy-700 dark:border-slate-600";
    el.className = `toast-item pointer-events-auto max-w-sm px-4 py-3 rounded-xl border shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2.5 ${tone}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  function showConfirm(opts) {
    if (!confirmModal) return;
    const titleEl = document.getElementById("confirm-modal-title");
    const msgEl = document.getElementById("confirm-modal-message");
    const okBtn = document.getElementById("confirm-modal-ok");

    titleEl.textContent = opts.title || "Xác nhận";
    msgEl.textContent = opts.message || "";
    okBtn.textContent = opts.confirmText || "Đồng ý";

    if (opts.confirmTone === "danger") {
      okBtn.className =
        "px-4 py-2 rounded-xl text-sm font-semibold bg-burgundy-600 hover:bg-burgundy-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white transition cursor-pointer";
    } else {
      okBtn.className =
        "px-4 py-2 rounded-xl text-sm font-semibold bg-navy-700 hover:bg-navy-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white transition cursor-pointer";
    }

    modalConfirmHandler = opts.onConfirm || null;
    confirmModal.classList.remove("hidden");
    confirmModal.setAttribute("aria-hidden", "false");
    okBtn.focus();
  }

  function closeConfirm() {
    if (!confirmModal) return;
    confirmModal.classList.add("hidden");
    confirmModal.setAttribute("aria-hidden", "true");
    modalConfirmHandler = null;
  }

  function isModalOpen() {
    return confirmModal && !confirmModal.classList.contains("hidden");
  }

  function performNavigate(route, params) {
    currentRoute = route;
    setDrawerOpen(false);
    updateNavActiveState();
    updateNavBadges();

    if (route === "dashboard") {
      global.HCM_DASHBOARD.render(mainEl, appApi);
    } else if (route === "theory") {
      global.HCM_THEORY.render(mainEl, appApi, params);
    } else if (route === "quiz") {
      global.HCM_QUIZ.render(mainEl, appApi, params);
    } else if (route === "history") {
      global.HCM_HISTORY.render(mainEl, appApi, params);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function navigate(route, params) {
    if (!ROUTE_TITLES[route]) route = "dashboard";
    // Nếu đang ở giữa bài thi chưa nộp và người dùng bấm chuyển sang trang khác -> hỏi xác nhận
    if (
      currentRoute === "quiz" &&
      route !== "quiz" &&
      global.HCM_QUIZ &&
      global.HCM_QUIZ.hasActiveSession()
    ) {
      setDrawerOpen(false);
      showConfirm({
        title: "Rời khỏi bài làm đang dang dở?",
        message:
          "Bạn đang làm bài trắc nghiệm chưa nộp. Nếu chuyển trang, tiến độ phiên hiện tại sẽ không được lưu vào lịch sử.",
        confirmText: "Rời khỏi bài làm",
        confirmTone: "danger",
        onConfirm: () => {
          global.HCM_QUIZ.abortSession();
          performNavigate(route, params);
        },
      });
      return;
    }
    performNavigate(route, params);
  }

  function startWrongPractice(mode, scope) {
    const targetScope = scope || "wrong";
    const chId = targetScope.startsWith("wrong-")
      ? Number(targetScope.split("-")[1])
      : null;
    const count = global.HCM_STORAGE.getWrongCount(chId);
    if (count === 0) {
      showToast("Hiện không có câu sai nào để ôn lại!", "warning");
      return;
    }
    performNavigate("quiz", {
      autoStart: true,
      presetScope: targetScope,
      presetMode: mode || "practice",
    });
  }

  const appApi = {
    navigate,
    startWrongPractice,
    updateNavBadges,
    showToast,
    showConfirm,
    isModalOpen,
    getCurrentRoute: () => currentRoute,
  };

  function init() {
    // Theme
    applyTheme(global.HCM_STORAGE.getTheme());

    // Bind nav items (both desktop sidebar & mobile drawer)
    document.querySelectorAll("[data-nav-route]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.navRoute));
    });

    // Bind theme toggles
    document.querySelectorAll("[data-toggle-theme]").forEach((btn) => {
      btn.addEventListener("click", toggleTheme);
    });

    // Bind reset progress buttons
    document.querySelectorAll("[data-reset-progress]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setDrawerOpen(false);
        showConfirm({
          title: "Đặt lại toàn bộ tiến độ học tập?",
          message:
            "Mọi dữ liệu tiến độ đọc lý thuyết, điểm số, lịch sử làm bài và danh sách câu sai sẽ bị xóa trắng. Hành động này không thể hoàn tác.",
          confirmText: "Đặt lại tất cả",
          confirmTone: "danger",
          onConfirm: () => {
            if (global.HCM_QUIZ && global.HCM_QUIZ.hasActiveSession()) {
              global.HCM_QUIZ.abortSession();
            }
            global.HCM_STORAGE.resetAllProgress();
            updateNavBadges();
            showToast("Đã đặt lại toàn bộ dữ liệu ôn tập.");
            performNavigate("dashboard");
          },
        });
      });
    });

    // Mobile drawer handlers
    const openMenuBtn = document.getElementById("mobile-menu-btn");
    const closeMenuBtn = document.getElementById("mobile-drawer-close");
    if (openMenuBtn) openMenuBtn.addEventListener("click", () => setDrawerOpen(true));
    if (closeMenuBtn) closeMenuBtn.addEventListener("click", () => setDrawerOpen(false));
    if (mobileBackdrop) mobileBackdrop.addEventListener("click", () => setDrawerOpen(false));

    // Confirm modal handlers
    const cancelBtn = document.getElementById("confirm-modal-cancel");
    const okBtn = document.getElementById("confirm-modal-ok");
    if (cancelBtn) cancelBtn.addEventListener("click", closeConfirm);
    if (okBtn) {
      okBtn.addEventListener("click", () => {
        const fn = modalConfirmHandler;
        closeConfirm();
        if (typeof fn === "function") fn();
      });
    }
    if (confirmModal) {
      confirmModal.addEventListener("click", (e) => {
        if (e.target === confirmModal) closeConfirm();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (isModalOpen()) closeConfirm();
        else setDrawerOpen(false);
      }
    });

    // Subscribe storage updates to keep badges synced
    global.HCM_STORAGE.subscribe(() => updateNavBadges());

    // Initial render
    performNavigate("dashboard");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.HCM_APP = appApi;
})(window);
