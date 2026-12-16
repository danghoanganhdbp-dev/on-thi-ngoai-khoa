import {
  getTopicDisplayCode,
  normalizeAnswer,
  isGradableMcq,
  filterQuestions,
  evaluateAnswer,
  createExamSession,
  gradeExamSession,
  filterReviewResults
} from './quiz_engine.js';

const STORAGE_KEYS = {
  theme: 'nk_quiz_theme',
  prefs: 'nk_quiz_prefs',
  flagged: 'nk_quiz_flagged',
  wrong: 'nk_quiz_wrong',
  progress: 'nk_quiz_practice_progress'
};

function storageGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // Ignore restricted storage
  }
}

const ICONS = {
  cross: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  chevronLeft: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  chevronRight: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  grid: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
  book: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
  clipboard: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>',
  checkCircle: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  xCircle: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
  alertTriangle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  info: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  zoomIn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
  moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  shieldCheck: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
  bookmark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
  bookmarkFill: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
  search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  rotateCcw: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
};

const savedPrefs = storageGet(STORAGE_KEYS.prefs, {});

const state = {
  dataset: null,
  questionsById: new Map(),
  topicTitleById: new Map(),
  theme: loadTheme(),
  screen: 'home', // 'home' | 'practice' | 'exam' | 'result'
  navDir: 'fade',
  excludeDuplicates: savedPrefs.excludeDuplicates !== undefined ? Boolean(savedPrefs.excludeDuplicates) : true,
  excludeWarnings: Boolean(savedPrefs.excludeWarnings),
  searchQuery: '',
  flaggedIds: new Set(storageGet(STORAGE_KEYS.flagged, [])),
  wrongIds: new Set(storageGet(STORAGE_KEYS.wrong, [])),
  practiceProgressByTopic: storageGet(STORAGE_KEYS.progress, {}),
  // Active practice session
  practiceScopeKey: 'ALL',
  practiceTitle: 'Luyện tập',
  practiceQuestions: [],
  practiceIndex: 0,
  practiceAnswers: {}, // { [qId]: string[] }
  practiceDraft: {},   // { [qId]: string[] } for multiple-choice pending submit
  // Mock exam config & session
  examTopicId: 'ALL',
  examCount: 40,
  examMinutes: 30,
  examSession: null,
  examIndex: 0,
  examSecondsLeft: 0,
  examInitialSeconds: 0,
  examTimerId: null,
  examGrade: null,
  reviewFilter: 'all',
  expandedReviewIds: {},
  homeNotice: '',
  searchEmptyQuery: '',
  navFilter: 'all',
  sheetOpen: false,
  confirmOpen: false
};

const elShell = document.getElementById('app-shell');
const elHeader = document.getElementById('app-header');
const elProgressTrack = document.getElementById('top-progress-track');
const elProgressFill = document.getElementById('top-progress-fill');
const elScroll = document.getElementById('app-scroll');
const elBottomBar = document.getElementById('bottom-bar');
const elBackdrop = document.getElementById('overlay-backdrop');
const elSheet = document.getElementById('bottom-sheet');
const elConfirm = document.getElementById('confirm-dialog');
const elLightbox = document.getElementById('lightbox');
const elLightboxImg = document.getElementById('lightbox-img');
const elLightboxCaption = document.getElementById('lightbox-caption');

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanSourceAnswer(str) {
  return String(str || '').replace(/`/g, '').trim();
}

function renderInlineText(str) {
  const escaped = escapeHtml(str || '');
  return escaped.replace(/`([^`]+)`/g, '<span class="inline-code">$1</span>');
}

function formatReferenceSource(raw) {
  if (!raw) return 'Tài liệu ngoại khoa';
  const parts = String(raw).split(';').map((s) => s.trim().replace(/^`+|`+$/g, '')).filter(Boolean);
  if (!parts.length) return 'Tài liệu ngoại khoa';
  return parts.map((part) => {
    if (/^https?:\/\//i.test(part)) {
      let label = part;
      try {
        const u = new URL(part);
        label = u.hostname.replace(/^www\./, '');
      } catch {
        // Keep raw URL text if malformed
      }
      return `<a class="ref-link" href="${escapeHtml(part)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
    }
    const base = part.split('/').pop() || part;
    const cleanName = base.replace(/\.md$/i, '').trim();
    return escapeHtml(cleanName || part);
  }).join(' · ');
}

function formatSourcesList(sources) {
  if (!Array.isArray(sources) || !sources.length) return 'Bộ đề cương gốc';
  return sources.map((s) => {
    return String(s || '')
      .replace(/,\s*para\s+\d+(?:\.\.para\s+\d+)?/gi, '')
      .replace(/`/g, '')
      .trim();
  }).filter(Boolean).join(' • ');
}

function getTopicShortTitle(t) {
  const title = String(t && t.title ? t.title : '');
  const code = getTopicDisplayCode(t && t.topic_id ? t.topic_id : '');
  const stripped = title.replace(new RegExp(`^${code}\\s*[-—:]\\s*`, 'i'), '').trim();
  return stripped || title;
}

function resolveImageUrl(path) {
  const clean = String(path || '').trim().replace(/^(\.\/|quiz_data\/)+/, '');
  if (!clean) return '';
  return /^https?:\/\//i.test(clean) ? clean : './' + clean;
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('vi-VN');
}

function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', state.theme === 'dark' ? '#0A0E14' : '#F4F6F9');
  }
  saveTheme(state.theme);
}

function persistPrefs() {
  storageSet(STORAGE_KEYS.prefs, {
    excludeDuplicates: state.excludeDuplicates,
    excludeWarnings: state.excludeWarnings
  });
}

function persistFlags() {
  storageSet(STORAGE_KEYS.flagged, Array.from(state.flaggedIds));
}

function persistWrongIds() {
  storageSet(STORAGE_KEYS.wrong, Array.from(state.wrongIds));
}

function persistPracticeProgress() {
  if (!state.practiceScopeKey || state.practiceScopeKey.startsWith('__')) return;
  state.practiceProgressByTopic[state.practiceScopeKey] = {
    index: state.practiceIndex,
    answers: state.practiceAnswers
  };
  storageSet(STORAGE_KEYS.progress, state.practiceProgressByTopic);
}

function stopExamTimer() {
  if (state.examTimerId) {
    clearInterval(state.examTimerId);
    state.examTimerId = null;
  }
}

function startExamTimer() {
  stopExamTimer();
  if (state.examInitialSeconds <= 0) return;
  state.examTimerId = setInterval(() => {
    if (state.screen !== 'exam') {
      stopExamTimer();
      return;
    }
    if (state.examSecondsLeft > 0) {
      state.examSecondsLeft -= 1;
      const valEl = document.getElementById('exam-timer-val');
      const pillEl = document.getElementById('exam-timer-pill');
      if (valEl) valEl.textContent = formatClock(state.examSecondsLeft);
      if (pillEl && state.examSecondsLeft < 300) {
        pillEl.classList.add('is-low');
      }
    } else {
      submitExam();
    }
  }, 1000);
}

function getWarningLabel(tag) {
  if (tag === '[CANH_BAO: LECH_DAP_AN]') return 'Cảnh báo: Lệch đáp án';
  if (tag === '[CANH_BAO: ANH_BI_CUT]') return 'Cảnh báo: Ảnh bị cắt';
  if (tag === '[CANH_BAO: THIEU_DAP_AN]') return 'Cảnh báo: Thiếu đáp án';
  if (tag === '[CANH_BAO: CHUA_XAC_MINH]') return 'Cảnh báo: Chưa xác minh';
  return tag || 'Cảnh báo';
}

function renderStatusPill(q) {
  if (q.warning_tag && q.warning_tag !== 'none') {
    return `<span class="status-pill is-warning">${ICONS.alertTriangle} ${escapeHtml(getWarningLabel(q.warning_tag))}</span>`;
  }
  if (q.verification_status === 'verified_no_source_key') {
    return `<span class="status-pill is-lookup">${ICONS.info} Đáp án tra cứu từ tài liệu</span>`;
  }
  return `<span class="status-pill is-verified">${ICONS.shieldCheck} Đã đối chiếu nguồn</span>`;
}

function renderMediaGallery(q) {
  if (!q.images || !q.images.length) return '';
  const multiCls = q.images.length > 1 ? ' is-multi' : '';
  const topicLabel = state.topicTitleById.get(q.topic_id) || getTopicDisplayCode(q.topic_id);
  const items = q.images.map((imgPath, i) => {
    const src = resolveImageUrl(imgPath);
    const caption = `${q.id} — ${topicLabel}${q.images.length > 1 ? ` (Ảnh ${i + 1}/${q.images.length})` : ''}`;
    return (
      `<button class="q-image-btn" type="button" data-lightbox-src="${escapeHtml(src)}" data-lightbox-title="${escapeHtml(caption)}" aria-label="Mở ảnh lâm sàng kích thước lớn">` +
        `<img src="${escapeHtml(src)}" alt="Hình ảnh câu hỏi ${escapeHtml(q.id)}" loading="lazy" />` +
        `<span class="zoom-hint-pill">${ICONS.zoomIn} Chạm để phóng to</span>` +
      `</button>`
    );
  }).join('');
  return `<div class="q-media-wrap${multiCls}">${items}</div>`;
}

function renderExplanationBlock(q, showRetry) {
  let warnHtml = '';
  const srcAns = cleanSourceAnswer(q.source_answer);
  const verifiedKeys = normalizeAnswer(q.verified_answer);
  const verifiedDisplay = verifiedKeys.length
    ? verifiedKeys.map((k) => `${k}${q.options && q.options[k] ? ` — ${q.options[k]}` : ''}`).join(' ; ')
    : 'Chưa có đáp án chuẩn (N/A)';

  if (q.verification_status === 'conflict_outline_vs_ref' || q.warning_tag === '[CANH_BAO: LECH_DAP_AN]') {
    warnHtml =
      `<div class="warning-banner">` +
        `<div class="warning-banner-head">${ICONS.alertTriangle} Cảnh báo: Lệch đáp án đề cương & tài liệu</div>` +
        `<div class="warning-banner-body">` +
          `Đáp án giữa đề cương gốc và tài liệu tham chiếu có sai khác:` +
          `<div class="conflict-compare">` +
            `<div class="conflict-box"><div class="conflict-label">Đáp án đề cương gốc</div><div class="conflict-val">${escapeHtml(srcAns || 'Không có')}</div></div>` +
            `<div class="conflict-box is-ref"><div class="conflict-label">Đáp án tài liệu tham chiếu</div><div class="conflict-val">${escapeHtml(verifiedDisplay)}</div></div>` +
          `</div>` +
        `</div>` +
      `</div>`;
  } else if (q.warning_tag && q.warning_tag !== 'none') {
    let warnHead = 'Cảnh báo: Câu hỏi cần kiểm tra thêm';
    let bodyMsg = 'Câu hỏi này đang thiếu đáp án đầy đủ hoặc cần đối chiếu thêm từ tài liệu chuyên ngành.';
    if (q.warning_tag === '[CANH_BAO: ANH_BI_CUT]') {
      warnHead = 'Cảnh báo: Ảnh đề gốc bị cắt mép';
      bodyMsg = q.images && q.images.length > 0
        ? 'Ảnh chụp gốc bị cắt một phần chữ ở mép ảnh. Hãy mở ảnh đính kèm để tự kiểm tra trực tiếp.'
        : 'Ảnh chụp đề gốc bị cắt một phần chữ ở mép ảnh; nội dung đã được khôi phục tối đa từ ngữ cảnh để bạn tham khảo.';
    } else if (q.warning_tag === '[CANH_BAO: THIEU_DAP_AN]') {
      warnHead = 'Cảnh báo: Đề thiếu đáp án gốc';
    }
    warnHtml =
      `<div class="warning-banner">` +
        `<div class="warning-banner-head">${ICONS.alertTriangle} ${escapeHtml(warnHead)}</div>` +
        `<div class="warning-banner-body">${escapeHtml(bodyMsg)}${srcAns && srcAns !== 'none' ? ` (Nguồn gốc ghi: <span class="inline-code">${escapeHtml(srcAns)}</span>)` : ''}</div>` +
      `</div>`;
  }

  const ansBadge = verifiedKeys.length
    ? `<span class="explanation-ans">Đáp án đúng: ${escapeHtml(verifiedKeys.join(', '))}</span>`
    : `<span class="explanation-ans" style="color:var(--amber-text)">Không chấm tự động (N/A)</span>`;

  const retryBtn = showRetry && isGradableMcq(q)
    ? `<button class="retry-inline-btn" type="button" data-action="retry-question">${ICONS.rotateCcw} Làm lại câu này</button>`
    : '';

  return (
    warnHtml +
    `<div class="explanation-box">` +
      `<div class="explanation-head">` +
        `<span class="explanation-title">${ICONS.book} Giải thích lâm sàng & Tài liệu</span>` +
        ansBadge +
      `</div>` +
      `<p class="explanation-text">${renderInlineText(q.explanation || 'Chưa có giải thích chi tiết.')}</p>` +
      `<div class="ref-box">` +
        `<div><strong>Nguồn tài liệu:</strong> <span class="ref-path">${formatReferenceSource(q.reference_source)}</span></div>` +
        `<div><strong>Bộ đề gốc:</strong> <span class="ref-path">${escapeHtml(formatSourcesList(q.sources))}</span></div>` +
      `</div>` +
      retryBtn +
    `</div>`
  );
}

function renderNavigatorCard(mode, questions, activeIdx) {
  const answersMap = mode === 'practice'
    ? state.practiceAnswers
    : (state.examSession ? state.examSession.answers : {});
  const flagsMap = state.examSession && mode === 'exam' ? state.examSession.flags : null;

  let answeredCount = 0;
  let unansweredCount = 0;
  let wrongOrAnsweredCount = 0;
  let flaggedCount = 0;
  let warningCount = 0;

  const entries = questions.map((q, idx) => {
    const sel = normalizeAnswer(answersMap[q.id]);
    const hasAns = sel.length > 0;
    let isWrong = false;
    let isRight = false;
    if (hasAns) {
      answeredCount += 1;
      if (mode === 'practice') {
        const res = evaluateAnswer(q, sel);
        if (res.isGradable) {
          isRight = res.isCorrect;
          isWrong = !res.isCorrect;
          if (isWrong) wrongOrAnsweredCount += 1;
        }
      } else {
        wrongOrAnsweredCount += 1;
      }
    } else {
      unansweredCount += 1;
    }

    const isFlagged = state.flaggedIds.has(q.id) || Boolean(flagsMap && flagsMap[q.id]);
    if (isFlagged) flaggedCount += 1;
    const isWarn = Boolean(q.warning_tag && q.warning_tag !== 'none');
    if (isWarn) warningCount += 1;

    return { q, idx, hasAns, isRight, isWrong, isFlagged, isWarn };
  });

  const activeFilter = state.navFilter || 'all';
  const filterDefs = [
    ['all', `Tất cả (${questions.length})`],
    ['unanswered', `Chưa làm (${unansweredCount})`],
    [mode === 'practice' ? 'wrong' : 'answered', mode === 'practice' ? `Sai (${wrongOrAnsweredCount})` : `Đã chọn (${wrongOrAnsweredCount})`],
    ['flagged', `Đánh dấu (${flaggedCount})`],
    ['warning', `Cảnh báo (${warningCount})`]
  ];

  const filtersHtml = filterDefs.map(([key, label]) => (
    `<button class="sheet-filter-pill${activeFilter === key ? ' is-active' : ''}" type="button" data-nav-filter="${key}">${label}</button>`
  )).join('');

  const filteredEntries = entries.filter((item) => {
    if (activeFilter === 'unanswered') return !item.hasAns;
    if (activeFilter === 'wrong') return item.isWrong;
    if (activeFilter === 'answered') return item.hasAns;
    if (activeFilter === 'flagged') return item.isFlagged;
    if (activeFilter === 'warning') return item.isWarn;
    return true;
  });

  const tilesHtml = filteredEntries.length
    ? filteredEntries.map(({ q, idx, hasAns, isRight, isWrong, isFlagged, isWarn }) => {
        let cls = 'nav-tile';
        if (idx === activeIdx) cls += ' is-current';
        if (hasAns) {
          if (mode === 'practice') {
            if (isRight) cls += ' is-right';
            else if (isWrong) cls += ' is-wrong';
            else cls += ' is-answered';
          } else {
            cls += ' is-answered';
          }
        }
        const flagDot = isFlagged ? '<span class="nav-tile-flag-dot" title="Đã đánh dấu"></span>' : '';
        const warnDot = isWarn ? '<span class="nav-tile-warn-dot" title="Câu có cảnh báo"></span>' : '';
        return (
          `<button class="${cls}" type="button" data-nav-idx="${idx}" aria-label="Chuyển tới câu ${idx + 1}">` +
            `${idx + 1}${flagDot}${warnDot}` +
          `</button>`
        );
      }).join('')
    : `<div class="nav-empty-msg">Không có câu hỏi nào trong mục lọc này.</div>`;

  const legendHtml = mode === 'practice'
    ? `<span class="legend-item"><span class="legend-dot" style="background:var(--emerald)"></span>Đúng</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--rose)"></span>Sai</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--accent)"></span>Đánh dấu</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--amber)"></span>Cảnh báo</span>`
    : `<span class="legend-item"><span class="legend-tile-swatch"></span>Đã chọn</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--border-strong)"></span>Chưa làm</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--accent)"></span>Đánh dấu</span>` +
      `<span class="legend-item"><span class="legend-dot" style="background:var(--amber)"></span>Cảnh báo</span>`;

  const submitCta = mode === 'exam'
    ? `<button class="header-submit-btn" style="width:100%;margin-top:14px;" type="button" data-action="open-confirm">Nộp bài (${answeredCount}/${questions.length})</button>`
    : '';

  return (
    `<div class="nav-card">` +
      `<div class="nav-card-head">` +
        `<span class="nav-card-title">Danh sách câu hỏi</span>` +
        `<span class="section-meta">${answeredCount}/${questions.length} đã làm</span>` +
      `</div>` +
      `<div class="sheet-filters">${filtersHtml}</div>` +
      `<div class="nav-grid">${tilesHtml}</div>` +
      `<div class="nav-legend">${legendHtml}</div>` +
      submitCta +
    `</div>`
  );
}

function renderThemeButton() {
  const isDark = state.theme === 'dark';
  return (
    `<button class="icon-btn" type="button" data-action="toggle-theme" aria-label="Chuyển giao diện Sáng hoặc Tối">` +
      `${isDark ? ICONS.moon : ICONS.sun}` +
      `<span class="theme-label-text">${isDark ? 'Tối' : 'Sáng'}</span>` +
    `</button>`
  );
}

function renderBookmarkButton(qId) {
  const isFlagged = state.flaggedIds.has(qId);
  return (
    `<button class="icon-btn${isFlagged ? ' is-flagged' : ''}" type="button" data-toggle-flag="${escapeHtml(qId)}" aria-pressed="${isFlagged}" aria-label="${isFlagged ? 'Bỏ đánh dấu câu hỏi' : 'Đánh dấu câu hỏi'}">` +
      `${isFlagged ? ICONS.bookmarkFill : ICONS.bookmark}` +
    `</button>`
  );
}

function renderHeader() {
  if (state.screen === 'home') {
    elProgressTrack.hidden = true;
    const summary = state.dataset ? state.dataset.summary : null;
    const uniqueCount = summary ? summary.unique_questions : 1376;
    const topicCount = state.dataset && state.dataset.topics ? state.dataset.topics.length : 7;
    elHeader.innerHTML =
      `<div class="header-left">` +
        `<div class="brand-mark">${ICONS.cross}</div>` +
        `<div class="app-title-group">` +
          `<div class="app-title">Ngoại khoa Master</div>` +
          `<div class="app-subtitle">${formatNumber(uniqueCount)} câu duy nhất · ${topicCount} chuyên khoa</div>` +
        `</div>` +
      `</div>` +
      `<div class="header-right">${renderThemeButton()}</div>`;
    return;
  }

  if (state.screen === 'practice') {
    const total = state.practiceQuestions.length;
    const idx = Math.min(state.practiceIndex, Math.max(0, total - 1));
    const pct = total ? Math.round(((idx + 1) / total) * 100) : 0;
    const currentQ = state.practiceQuestions[idx];
    elProgressTrack.hidden = false;
    elProgressFill.style.width = `${pct}%`;

    elHeader.innerHTML =
      `<div class="header-left">` +
        `<button class="icon-btn" type="button" data-action="go-home" aria-label="Quay lại Trang chủ">${ICONS.back}</button>` +
        `<div class="app-title-group">` +
          `<div class="app-title">${escapeHtml(state.practiceTitle)}</div>` +
          `<div class="app-subtitle">${total ? `Câu ${idx + 1} / ${total}` : 'Không có câu phù hợp'}</div>` +
        `</div>` +
      `</div>` +
      `<div class="header-right">` +
        `${currentQ ? renderBookmarkButton(currentQ.id) : ''}` +
        `${renderThemeButton()}` +
      `</div>`;
    return;
  }

  if (state.screen === 'exam' && state.examSession) {
    const items = state.examSession.items;
    const answeredCount = items.filter((q) => normalizeAnswer(state.examSession.answers[q.id]).length > 0).length;
    const pct = items.length ? Math.round((answeredCount / items.length) * 100) : 0;
    const currentQ = items[state.examIndex];
    elProgressTrack.hidden = false;
    elProgressFill.style.width = `${pct}%`;

    const timerHtml = state.examInitialSeconds > 0
      ? `<div class="timer-pill${state.examSecondsLeft < 300 ? ' is-low' : ''}" id="exam-timer-pill">` +
          `${ICONS.clock}<span id="exam-timer-val">${formatClock(state.examSecondsLeft)}</span>` +
        `</div>`
      : '';

    elHeader.innerHTML =
      `<div class="header-left">` +
        `<button class="icon-btn" type="button" data-action="go-home" aria-label="Thoát thi thử">${ICONS.back}</button>` +
        `<div class="app-title-group">` +
          `<div class="app-title">Thi thử</div>` +
          `<div class="app-subtitle">Câu ${state.examIndex + 1}/${items.length} · Đã làm ${answeredCount}</div>` +
        `</div>` +
      `</div>` +
      `<div class="header-right">` +
        `${timerHtml}` +
        `${currentQ ? renderBookmarkButton(currentQ.id) : ''}` +
        `<button class="header-submit-btn" type="button" data-action="open-confirm">Nộp bài</button>` +
      `</div>`;
    return;
  }

  if (state.screen === 'result') {
    elProgressTrack.hidden = true;
    elHeader.innerHTML =
      `<div class="header-left">` +
        `<button class="icon-btn" type="button" data-action="go-home" aria-label="Về trang chủ">${ICONS.back}</button>` +
        `<div class="app-title-group">` +
          `<div class="app-title">Kết quả bài thi thử</div>` +
          `<div class="app-subtitle">Tổng hợp điểm & rà soát đáp án</div>` +
        `</div>` +
      `</div>` +
      `<div class="header-right">${renderThemeButton()}</div>`;
  }
}

function getPoolCount(opts) {
  if (!state.dataset) return 0;
  return filterQuestions(state.dataset.questions, {
    excludeDuplicates: state.excludeDuplicates,
    excludeWarnings: state.excludeWarnings,
    ...opts
  }).length;
}

function countBreakdown(questions) {
  let match = 0;
  let lookup = 0;
  let warn = 0;
  for (const q of questions) {
    if (q.warning_tag && q.warning_tag !== 'none') warn += 1;
    else if (q.verification_status === 'verified_no_source_key') lookup += 1;
    else match += 1;
  }
  return { match, lookup, warn, total: questions.length };
}

function renderHome() {
  elBottomBar.hidden = true;
  elShell.classList.remove('has-bottom-bar');
  const { summary, topics } = state.dataset;
  const activePool = filterQuestions(state.dataset.questions, {
    topicId: 'ALL',
    excludeDuplicates: state.excludeDuplicates,
    excludeWarnings: state.excludeWarnings
  });
  const activeStats = countBreakdown(activePool);
  const activeTotal = activeStats.total;
  const activeVerified = activeStats.match + activeStats.lookup;
  const examPoolCount = getPoolCount({ topicId: state.examTopicId, gradableOnly: true });
  const allExamCount = getPoolCount({ topicId: 'ALL', gradableOnly: true });
  const wrongCount = state.wrongIds.size;
  const flaggedCount = state.flaggedIds.size;

  const topicOptionsHtml =
    `<option value="ALL"${state.examTopicId === 'ALL' ? ' selected' : ''}>Tất cả chuyên khoa (${formatNumber(allExamCount)} câu)</option>` +
    topics.map((t) => {
      const code = getTopicDisplayCode(t.topic_id);
      const cnt = getPoolCount({ topicId: t.topic_id, gradableOnly: true });
      const shortTitle = getTopicShortTitle(t);
      return `<option value="${escapeHtml(t.topic_id)}"${state.examTopicId === t.topic_id ? ' selected' : ''}>${escapeHtml(code)} — ${escapeHtml(shortTitle)} (${formatNumber(cnt)} câu)</option>`;
    }).join('');

  const countPillsHtml = [20, 40, 60, 'all'].map((cnt) => {
    const active = state.examCount === cnt ? ' is-active' : '';
    const label = cnt === 'all' ? 'Tất cả' : `${cnt} câu`;
    return `<button class="seg-pill${active}" type="button" data-exam-count="${cnt}">${label}</button>`;
  }).join('');

  const timePillsHtml = [0, 15, 30, 45, 60].map((m) => {
    const active = state.examMinutes === m ? ' is-active' : '';
    const label = m === 0 ? 'Không hẹn giờ' : `${m} phút`;
    return `<button class="seg-pill${active}" type="button" data-exam-minutes="${m}">${label}</button>`;
  }).join('');

  const topicsHtml = topics.map((t) => {
    const code = getTopicDisplayCode(t.topic_id);
    const shortTitle = getTopicShortTitle(t);
    const topicFiltered = filterQuestions(state.dataset.questions, {
      topicId: t.topic_id,
      excludeDuplicates: state.excludeDuplicates,
      excludeWarnings: state.excludeWarnings
    });
    const tb = countBreakdown(topicFiltered);
    const denom = tb.total || 1;
    const pMatch = Math.round((tb.match / denom) * 100);
    const pLookup = Math.round((tb.lookup / denom) * 100);
    const pWarn = tb.total ? Math.max(0, 100 - pMatch - pLookup) : 0;
    const prog = state.practiceProgressByTopic[t.topic_id];
    const answeredDone = prog && prog.answers ? Object.keys(prog.answers).length : 0;

    return (
      `<button class="topic-card" type="button" data-topic-launch="${escapeHtml(t.topic_id)}">` +
        `<div class="topic-top">` +
          `<div>` +
            `<span class="topic-code">${escapeHtml(code)}</span>` +
            `<div class="topic-name">${escapeHtml(shortTitle)}</div>` +
          `</div>` +
          `<span class="topic-count-badge">${formatNumber(tb.total)} câu</span>` +
        `</div>` +
        `<div class="topic-bar" aria-hidden="true">` +
          `<div class="bar-seg-match" style="width:${pMatch}%"></div>` +
          `<div class="bar-seg-lookup" style="width:${pLookup}%"></div>` +
          `<div class="bar-seg-warn" style="width:${pWarn}%"></div>` +
        `</div>` +
        `<div class="topic-foot">` +
          `<span>${tb.match} khớp • ${tb.lookup} tra cứu • ${tb.warn} cảnh báo</span>` +
          `<span class="topic-launch-pill">${answeredDone > 0 ? `Tiếp tục (${Math.min(answeredDone, tb.total)}/${tb.total})` : 'Luyện tập'} ${ICONS.chevronRight}</span>` +
        `</div>` +
      `</button>`
    );
  }).join('');

  const clearBtnHtml = state.searchQuery
    ? `<button class="search-clear-btn" type="button" data-action="clear-search" aria-label="Xóa từ khóa tìm kiếm">${ICONS.close}</button>`
    : '';

  const emptySearchHtml = state.searchEmptyQuery
    ? `<div class="search-empty-note" role="status">` +
        `<span>Không tìm thấy câu hỏi nào khớp "${escapeHtml(state.searchEmptyQuery)}" trong bộ lọc hiện tại.</span>` +
        `<button class="search-empty-reset" type="button" data-action="clear-search">Xóa từ khóa</button>` +
      `</div>`
    : '';

  elScroll.innerHTML =
    `<div class="home-grid screen-enter">` +
      `<div class="home-left-col">` +
        `<section class="summary-card" aria-label="Tổng quan ngân hàng câu hỏi">` +
          `<div class="summary-eyebrow">${ICONS.shieldCheck} Tactical Clinical Study Hub</div>` +
          `<h1 class="summary-heading">Ôn tập Ngoại khoa B1–B12</h1>` +
          `<p class="summary-desc">Đã đối chiếu tài liệu PTT/BM và nguồn y khoa chính thức.</p>` +

          `<div class="stats-strip">` +
            `<div class="stat-box"><div class="stat-val">${formatNumber(activeTotal)}</div><div class="stat-lbl">Đang chọn (${formatNumber(summary.total_deck_questions)} tổng)</div></div>` +
            `<div class="stat-box"><div class="stat-val is-emerald">${formatNumber(activeVerified)}</div><div class="stat-lbl">Đã xác minh</div></div>` +
            `<div class="stat-box"><div class="stat-val is-amber">${formatNumber(activeStats.warn)}</div><div class="stat-lbl">Có cảnh báo</div></div>` +
          `</div>` +

          `<form class="search-row" id="home-search-form">` +
            `<div class="search-input-wrap">` +
              `<span class="search-icon">${ICONS.search}</span>` +
              `<input class="search-input" id="home-search-input" type="search" placeholder="Tìm mã câu (B1-001) hoặc từ khóa" value="${escapeHtml(state.searchQuery)}" aria-label="Tìm kiếm câu hỏi" />` +
              `${clearBtnHtml}` +
            `</div>` +
            `<button class="search-go-btn" type="submit">Tìm</button>` +
          `</form>` +
          `${emptySearchHtml}` +

          `<div class="switch-stack">` +
            `<div class="switch-row">` +
              `<div class="switch-copy">` +
                `<div class="switch-title">Loại bỏ câu trùng ở Tổng hợp</div>` +
                `<div class="switch-hint">Bộ lọc hiện tại: <strong>${formatNumber(activeTotal)} câu</strong></div>` +
              `</div>` +
              `<button class="toggle-switch" type="button" role="switch" aria-checked="${state.excludeDuplicates}" aria-label="Loại bỏ câu trùng ở Tổng hợp" data-action="toggle-duplicates">` +
                `<span class="toggle-track"><span class="toggle-thumb"></span></span>` +
              `</button>` +
            `</div>` +

            `<div class="switch-row${state.excludeWarnings ? ' is-clean' : ' is-warn-active'}">` +
              `<div class="switch-copy">` +
                `<div class="switch-title">${ICONS.alertTriangle} Ẩn câu có cảnh báo</div>` +
                `<div class="switch-hint">${state.excludeWarnings ? 'Đã ẩn câu lệch đáp án / ảnh cắt / thiếu ĐA' : 'Đang hiện cả câu có cảnh báo đối chiếu'}</div>` +
              `</div>` +
              `<button class="toggle-switch" type="button" role="switch" aria-checked="${state.excludeWarnings}" aria-label="Ẩn câu có cảnh báo" data-action="toggle-warnings">` +
                `<span class="toggle-track"><span class="toggle-thumb"></span></span>` +
              `</button>` +
            `</div>` +
          `</div>` +

          (state.homeNotice ? `<div class="q-study-note" style="margin-bottom:12px;">${ICONS.info} ${escapeHtml(state.homeNotice)}</div>` : '') +

          `<div class="cta-pair">` +
            `<button class="cta-btn is-primary" type="button" data-action="start-practice-all">` +
              `<span class="cta-btn-main">${ICONS.book}<span><div class="cta-btn-title">Luyện tập bộ lọc hiện tại</div><div class="cta-btn-sub">${formatNumber(activeTotal)} câu • Chấm ngay & hiện giải thích</div></span></span>` +
              `${ICONS.chevronRight}` +
            `</button>` +
            (wrongCount > 0
              ? `<button class="cta-btn is-warning" type="button" data-action="start-wrong-review">` +
                  `<span class="cta-btn-main">${ICONS.alertTriangle}<span><div class="cta-btn-title">Ôn lại câu làm sai (${wrongCount})</div><div class="cta-btn-sub">Tập trung sửa các câu bạn từng chọn nhầm</div></span></span>` +
                  `${ICONS.chevronRight}` +
                `</button>`
              : '') +
            (flaggedCount > 0
              ? `<button class="cta-btn is-secondary" type="button" data-action="start-flagged-review">` +
                  `<span class="cta-btn-main">${ICONS.bookmarkFill}<span><div class="cta-btn-title">Câu đã đánh dấu (${flaggedCount})</div><div class="cta-btn-sub">Mở nhanh các câu bạn đã lưu</div></span></span>` +
                  `${ICONS.chevronRight}` +
                `</button>`
              : '') +
          `</div>` +
        `</section>` +

        `<section class="exam-config-card" aria-label="Cấu hình Thi thử">` +
          `<div class="section-head" style="margin-bottom:0">` +
            `<h2 class="section-title">Thi thử (Mock Exam)</h2>` +
            `<span class="section-meta">${formatNumber(examPoolCount)} câu đủ ĐA</span>` +
          `</div>` +
          `<div class="config-group">` +
            `<label class="config-label" for="exam-topic-select">Chuyên khoa thi thử</label>` +
            `<select class="config-select" id="exam-topic-select">${topicOptionsHtml}</select>` +
          `</div>` +
          `<div class="config-group">` +
            `<span class="config-label">Số lượng câu hỏi</span>` +
            `<div class="pill-row">${countPillsHtml}</div>` +
          `</div>` +
          `<div class="config-group">` +
            `<span class="config-label">Giới hạn thời gian</span>` +
            `<div class="pill-row">${timePillsHtml}</div>` +
          `</div>` +
          `<button class="cta-btn is-primary" type="button" data-action="start-exam">` +
            `<span class="cta-btn-main">${ICONS.clipboard}<span><div class="cta-btn-title">Bắt đầu Thi thử</div><div class="cta-btn-sub">${state.examCount === 'all' ? examPoolCount : Math.min(state.examCount, examPoolCount)} câu • ${state.examMinutes === 0 ? 'Không hẹn giờ' : `${state.examMinutes} phút`}</div></span></span>` +
            `${ICONS.chevronRight}` +
          `</button>` +
        `</section>` +
      `</div>` +

      `<section aria-label="7 chuyên khoa ngoại khoa">` +
        `<div class="section-head">` +
          `<h2 class="section-title">7 Chuyên khoa Ngoại khoa</h2>` +
          `<span class="section-meta">Chạm để luyện tập theo chuyên khoa</span>` +
        `</div>` +
        `<div class="topics-list">${topicsHtml}</div>` +
      `</section>` +
    `</div>`;
}

function getOrderedOptionKeys(q) {
  return Object.keys(q.options || {}).sort();
}

function renderPractice() {
  const qs = state.practiceQuestions;
  if (!qs.length) {
    elBottomBar.hidden = true;
    elShell.classList.remove('has-bottom-bar');
    elScroll.innerHTML =
      `<div class="q-card screen-enter">` +
        `<h2 class="q-stem">Không tìm thấy câu hỏi nào khớp bộ lọc hiện tại.</h2>` +
        `<p class="summary-desc">Hãy thử đổi từ khóa tìm kiếm hoặc tắt bớt bộ lọc ẩn cảnh báo.</p>` +
        `<button class="btn-pill is-primary" type="button" data-action="go-home">Quay lại Trang chủ</button>` +
      `</div>`;
    return;
  }

  if (state.practiceIndex >= qs.length) state.practiceIndex = qs.length - 1;
  if (state.practiceIndex < 0) state.practiceIndex = 0;

  const q = qs[state.practiceIndex];
  const gradable = isGradableMcq(q);
  const submittedKeys = normalizeAnswer(state.practiceAnswers[q.id]);
  const isAnswered = submittedKeys.length > 0;
  const draftKeys = normalizeAnswer(state.practiceDraft[q.id]);
  const isMultiple = q.question_type === 'multiple';
  const correctKeys = normalizeAnswer(q.verified_answer);
  const topicLabel = state.topicTitleById.get(q.topic_id) || getTopicDisplayCode(q.topic_id);
  const optionKeys = getOrderedOptionKeys(q);

  const studyNoteHtml = !gradable
    ? `<div class="q-study-note">${ICONS.info} ${q.question_type === 'recall_note' ? 'Thẻ ghi nhớ lâm sàng (không chấm tự động)' : 'Câu hỏi chưa có đáp án chuẩn để chấm tự động (N/A)'}</div>`
    : (isMultiple ? `<div class="q-study-note">${ICONS.info} Câu hỏi nhiều đáp án — chọn các phương án rồi bấm "Kiểm tra đáp án"</div>` : '');

  const optionsHtml = optionKeys.map((key) => {
    let cls = 'opt-btn';
    let iconHtml = '';
    if (!gradable) {
      return (
        `<button class="${cls}" type="button" disabled>` +
          `<span class="opt-key">${escapeHtml(key)}</span>` +
          `<span class="opt-text">${escapeHtml(q.options[key])}</span>` +
        `</button>`
      );
    }

    if (isAnswered) {
      const isRightKey = correctKeys.includes(key);
      const isChosenKey = submittedKeys.includes(key);
      if (isRightKey) {
        cls += ' is-correct';
        iconHtml = `<span class="opt-state-icon">${ICONS.checkCircle}</span>`;
      } else if (isChosenKey) {
        cls += ' is-wrong';
        iconHtml = `<span class="opt-state-icon">${ICONS.xCircle}</span>`;
      }
    } else if (isMultiple && draftKeys.includes(key)) {
      cls += ' is-selected';
    }

    return (
      `<button class="${cls}" type="button" data-practice-opt="${escapeHtml(key)}"${isAnswered ? ' disabled' : ''}>` +
        `<span class="opt-key">${escapeHtml(key)}</span>` +
        `<span class="opt-text">${escapeHtml(q.options[key])}</span>` +
        `${iconHtml}` +
      `</button>`
    );
  }).join('');

  const multiCheckHtml = gradable && isMultiple && !isAnswered
    ? `<div class="multi-check-bar">` +
        `<button class="btn-pill is-primary" type="button" data-action="check-multi"${draftKeys.length === 0 ? ' disabled' : ''}>Kiểm tra đáp án</button>` +
      `</div>`
    : '';

  const showReveal = isAnswered || !gradable;
  const motionCls = state.navDir === 'next' ? 'slide-next' : state.navDir === 'prev' ? 'slide-prev' : 'screen-enter';
  const canonicalBadge = q.canonical_id && q.canonical_id !== 'none'
    ? `<span class="status-pill is-neutral">Trùng ${escapeHtml(q.canonical_id)}</span>`
    : '';

  const mainCard =
    `<article class="q-card ${motionCls}" aria-label="Câu hỏi luyện tập">` +
      `<div class="q-meta-row">` +
        `<div class="q-badges-left">` +
          `<span class="q-id-pill">${escapeHtml(q.id)}</span>` +
          `${renderStatusPill(q)}` +
          `${canonicalBadge}` +
        `</div>` +
      `</div>` +
      `<div class="q-topic-label">${escapeHtml(topicLabel)}</div>` +
      `<h2 class="q-stem">${escapeHtml(q.stem)}</h2>` +
      `${studyNoteHtml}` +
      `${renderMediaGallery(q)}` +
      `<div class="options-list">${optionsHtml}</div>` +
      `${multiCheckHtml}` +
      `<div class="reveal-wrap${showReveal ? ' is-open' : ''}" aria-live="polite">` +
        `<div class="reveal-inner">${showReveal ? renderExplanationBlock(q, true) : ''}</div>` +
      `</div>` +
    `</article>`;

  elScroll.innerHTML =
    `<div class="study-layout">` +
      `<div class="study-main">${mainCard}</div>` +
      `<aside class="desktop-sidebar" aria-label="Điều hướng câu hỏi">${renderNavigatorCard('practice', qs, state.practiceIndex)}</aside>` +
    `</div>`;

  elBottomBar.hidden = false;
  elShell.classList.add('has-bottom-bar');
  elBottomBar.innerHTML =
    `<button class="thumb-btn" type="button" data-action="prev-q"${state.practiceIndex === 0 ? ' disabled' : ''}>${ICONS.chevronLeft} Câu trước</button>` +
    `<button class="thumb-btn" type="button" data-action="open-sheet">${ICONS.grid} Danh sách</button>` +
    `<button class="thumb-btn is-next" type="button" data-action="next-q"${state.practiceIndex >= qs.length - 1 ? ' disabled' : ''}>Câu tiếp ${ICONS.chevronRight}</button>`;
}

function renderExam() {
  const session = state.examSession;
  if (!session || !session.items.length) return;
  const qs = session.items;
  if (state.examIndex >= qs.length) state.examIndex = qs.length - 1;
  if (state.examIndex < 0) state.examIndex = 0;

  const q = qs[state.examIndex];
  const chosenKeys = normalizeAnswer(session.answers[q.id]);
  const topicLabel = state.topicTitleById.get(q.topic_id) || getTopicDisplayCode(q.topic_id);
  const optionKeys = getOrderedOptionKeys(q);

  const optionsHtml = optionKeys.map((key) => {
    const isSel = chosenKeys.includes(key);
    return (
      `<button class="opt-btn${isSel ? ' is-selected' : ''}" type="button" data-exam-opt="${escapeHtml(key)}" aria-pressed="${isSel}">` +
        `<span class="opt-key">${escapeHtml(key)}</span>` +
        `<span class="opt-text">${escapeHtml(q.options[key])}</span>` +
      `</button>`
    );
  }).join('');

  const motionCls = state.navDir === 'next' ? 'slide-next' : state.navDir === 'prev' ? 'slide-prev' : 'screen-enter';
  const mainCard =
    `<article class="q-card ${motionCls}" aria-label="Câu hỏi thi thử">` +
      `<div class="q-meta-row">` +
        `<div class="q-badges-left">` +
          `<span class="q-id-pill">Câu ${state.examIndex + 1} • ${escapeHtml(q.id)}</span>` +
          `${q.warning_tag && q.warning_tag !== 'none' ? renderStatusPill(q) : ''}` +
          `${q.question_type === 'multiple' ? `<span class="status-pill is-lookup">Chọn nhiều đáp án</span>` : ''}` +
        `</div>` +
      `</div>` +
      `<div class="q-topic-label">${escapeHtml(topicLabel)}</div>` +
      `<h2 class="q-stem">${escapeHtml(q.stem)}</h2>` +
      `${renderMediaGallery(q)}` +
      `<div class="options-list">${optionsHtml}</div>` +
    `</article>`;

  elScroll.innerHTML =
    `<div class="study-layout">` +
      `<div class="study-main">${mainCard}</div>` +
      `<aside class="desktop-sidebar" aria-label="Bảng câu hỏi thi thử">${renderNavigatorCard('exam', qs, state.examIndex)}</aside>` +
    `</div>`;

  elBottomBar.hidden = false;
  elShell.classList.add('has-bottom-bar');
  elBottomBar.innerHTML =
    `<button class="thumb-btn" type="button" data-action="prev-q"${state.examIndex === 0 ? ' disabled' : ''}>${ICONS.chevronLeft} Câu trước</button>` +
    `<button class="thumb-btn" type="button" data-action="open-sheet">${ICONS.grid} Danh sách</button>` +
    (state.examIndex >= qs.length - 1
      ? `<button class="thumb-btn is-next" type="button" data-action="open-confirm">Nộp bài</button>`
      : `<button class="thumb-btn is-next" type="button" data-action="next-q">Câu tiếp ${ICONS.chevronRight}</button>`);
}

function renderResult() {
  elBottomBar.hidden = true;
  elShell.classList.remove('has-bottom-bar');
  const grade = state.examGrade;
  if (!grade) return;

  const pct = Math.round(grade.percent || 0);
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const elapsedSec = state.examInitialSeconds > 0 ? Math.max(0, state.examInitialSeconds - state.examSecondsLeft) : 0;

  const breakdownHtml = Object.entries(grade.breakdownByTopic || {}).map(([tid, stats]) => {
    const code = getTopicDisplayCode(tid);
    return `<span class="breakdown-pill">${escapeHtml(code)}: ${stats.correct}/${stats.total}</span>`;
  }).join('');

  const filteredResults = filterReviewResults(grade.results || [], state.reviewFilter);
  const indexById = new Map();
  (state.examSession ? state.examSession.items : []).forEach((q, idx) => indexById.set(q.id, idx + 1));

  const filterBtnsHtml = [
    ['all', `Tất cả (${(grade.results || []).length})`],
    ['wrong', `Chưa đúng (${filterReviewResults(grade.results || [], 'wrong').length})`],
    ['flagged', `Đã đánh dấu (${filterReviewResults(grade.results || [], 'flagged').length})`],
    ['warning', `Có cảnh báo (${filterReviewResults(grade.results || [], 'warning').length})`]
  ].map(([key, label]) => (
    `<button class="seg-pill${state.reviewFilter === key ? ' is-active' : ''}" type="button" data-review-filter="${key}">${label}</button>`
  )).join('');

  const reviewHtml = filteredResults.length
    ? filteredResults.map((r) => {
        const q = state.questionsById.get(r.id);
        if (!q) return '';
        const qNum = indexById.get(r.id) || '';
        const isExpanded = Boolean(state.expandedReviewIds[r.id]);
        const chosenText = r.selectedKeys && r.selectedKeys.length ? r.selectedKeys.join(', ') : 'Chưa chọn';
        const correctText = r.correctKeys && r.correctKeys.length ? r.correctKeys.join(', ') : 'N/A';

        const statusBadge = !r.selectedKeys || !r.selectedKeys.length
          ? `<span class="status-pill is-warning">Bỏ trống</span>`
          : r.isCorrect
            ? `<span class="status-pill is-verified">${ICONS.checkCircle} Đúng</span>`
            : `<span class="status-pill is-wrong-badge">${ICONS.xCircle} Sai</span>`;

        const reviewOptionsHtml = isExpanded
          ? `<div class="review-options">` +
              getOrderedOptionKeys(q).map((k) => {
                const isRight = (r.correctKeys || []).includes(k);
                const isChosen = (r.selectedKeys || []).includes(k);
                let rowCls = 'review-opt-row';
                let tagHtml = '';
                if (isRight) {
                  rowCls += ' is-correct';
                  tagHtml = `<span class="review-opt-tag is-correct">${isChosen ? 'Bạn chọn · Đúng' : 'Đáp án đúng'}</span>`;
                } else if (isChosen) {
                  rowCls += ' is-wrong';
                  tagHtml = `<span class="review-opt-tag is-wrong">Bạn chọn</span>`;
                }
                return (
                  `<div class="${rowCls}">` +
                    `<span class="review-opt-key">${escapeHtml(k)}.</span>` +
                    `<span class="review-opt-text">${escapeHtml((q.options && q.options[k]) || '')}</span>` +
                    `${tagHtml}` +
                  `</div>`
                );
              }).join('') +
            `</div>`
          : '';

        return (
          `<div class="review-item">` +
            `<div class="review-head">` +
              `<div class="q-badges-left">` +
                `<span class="q-id-pill">Câu ${qNum} • ${escapeHtml(q.id)}</span>` +
                `${statusBadge}` +
                `${r.hasWarning || (q.warning_tag && q.warning_tag !== 'none') ? renderStatusPill(q) : ''}` +
                `${r.isFlagged ? `<span class="status-pill is-lookup">Đã đánh dấu</span>` : ''}` +
              `</div>` +
              `<button class="review-toggle-btn" type="button" data-toggle-review="${escapeHtml(q.id)}">${isExpanded ? 'Thu gọn' : 'Xem giải thích'}</button>` +
            `</div>` +
            `<div class="review-stem">${escapeHtml(q.stem)}</div>` +
            `<div class="review-ans-row">` +
              `<span>Bạn chọn: <strong style="color:${r.isCorrect ? 'var(--emerald-text)' : 'var(--rose-text)'}">${escapeHtml(chosenText)}</strong></span>` +
              `<span>•</span>` +
              `<span>Đáp án chuẩn: <strong style="color:var(--emerald-text)">${escapeHtml(correctText)}</strong></span>` +
            `</div>` +
            `<div class="reveal-wrap${isExpanded ? ' is-open' : ''}">` +
              `<div class="reveal-inner">${isExpanded ? reviewOptionsHtml + renderExplanationBlock(q, false) : ''}</div>` +
            `</div>` +
          `</div>`
        );
      }).join('')
    : `<div class="q-card"><p class="summary-desc" style="margin:0;">Không có câu hỏi nào trong mục lọc này.</p></div>`;

  const wrongInExamCount = (grade.results || []).filter((r) => !r.isCorrect).length;

  elScroll.innerHTML =
    `<div class="screen-enter">` +
      `<section class="result-hero">` +
        `<div class="score-ring-wrap">` +
          `<svg class="score-ring-svg" viewBox="0 0 124 124" aria-hidden="true">` +
            `<circle class="score-ring-bg" cx="62" cy="62" r="${radius}"></circle>` +
            `<circle class="score-ring-fg" id="score-ring-fg" cx="62" cy="62" r="${radius}" stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${circumference.toFixed(1)}"></circle>` +
          `</svg>` +
          `<div class="score-ring-center">` +
            `<div class="score-pct" id="score-pct-val">0%</div>` +
            `<div class="score-frac">${grade.correct}/${grade.total} câu</div>` +
          `</div>` +
        `</div>` +
        `<h1 class="result-title">${pct >= 70 ? 'Hoàn thành tốt bài thi!' : 'Cần ôn tập thêm các câu sai'}</h1>` +
        `<p class="result-sub">Đúng ${grade.correct} • Sai ${grade.wrong} • Bỏ trống ${grade.unanswered}${state.examInitialSeconds > 0 ? ` • Thời gian: ${formatClock(elapsedSec)}` : ''}</p>` +
        `${breakdownHtml ? `<div class="breakdown-strip">${breakdownHtml}</div>` : ''}` +
        `<div class="result-actions">` +
          `<button class="btn-pill is-primary" type="button" data-action="start-exam">Làm lại đề mới</button>` +
          (wrongInExamCount > 0 ? `<button class="btn-pill is-ghost" type="button" data-action="practice-exam-wrong">Ôn ${wrongInExamCount} câu chưa đúng</button>` : '') +
          `<button class="btn-pill is-ghost" type="button" data-action="go-home">Về trang chủ</button>` +
        `</div>` +
      `</section>` +
      `<div class="section-head"><h2 class="section-title">Rà soát chi tiết</h2></div>` +
      `<div class="filter-pills">${filterBtnsHtml}</div>` +
      `<div class="review-list">${reviewHtml}</div>` +
    `</div>`;

  requestAnimationFrame(() => {
    const ring = document.getElementById('score-ring-fg');
    if (ring) ring.style.strokeDashoffset = offset.toFixed(1);
    const pctEl = document.getElementById('score-pct-val');
    if (!pctEl) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pctEl.textContent = `${pct}%`;
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 640);
      const eased = 1 - Math.pow(1 - t, 3);
      pctEl.textContent = `${Math.round(eased * pct)}%`;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function renderApp(navDir = 'fade') {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    const tag = document.activeElement.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
      document.activeElement.blur();
    }
  }
  state.navDir = navDir;
  renderHeader();
  if (state.screen === 'home') renderHome();
  else if (state.screen === 'practice') renderPractice();
  else if (state.screen === 'exam') renderExam();
  else if (state.screen === 'result') renderResult();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function commitPracticeAnswer(q, selectedKeys) {
  state.practiceAnswers[q.id] = selectedKeys;
  delete state.practiceDraft[q.id];
  const res = evaluateAnswer(q, selectedKeys);
  if (res.isGradable) {
    if (res.isCorrect) state.wrongIds.delete(q.id);
    else state.wrongIds.add(q.id);
    persistWrongIds();
  }
  persistPracticeProgress();

  const optionBtns = document.querySelectorAll('[data-practice-opt]');
  optionBtns.forEach((btn) => {
    const k = btn.getAttribute('data-practice-opt');
    btn.disabled = true;
    btn.classList.remove('is-selected');
    if (res.correctKeys.includes(k)) {
      btn.classList.add('is-correct');
      btn.insertAdjacentHTML('beforeend', `<span class="opt-state-icon">${ICONS.checkCircle}</span>`);
    } else if (res.selectedKeys.includes(k)) {
      btn.classList.add('is-wrong');
      btn.insertAdjacentHTML('beforeend', `<span class="opt-state-icon">${ICONS.xCircle}</span>`);
    }
  });

  const checkBar = elScroll.querySelector('.multi-check-bar');
  if (checkBar) checkBar.remove();

  const revealWrap = elScroll.querySelector('.reveal-wrap');
  const revealInner = elScroll.querySelector('.reveal-inner');
  if (revealWrap && revealInner) {
    revealInner.innerHTML = renderExplanationBlock(q, true);
    requestAnimationFrame(() => revealWrap.classList.add('is-open'));
  }

  const sidebar = elScroll.querySelector('.desktop-sidebar');
  if (sidebar) {
    sidebar.innerHTML = renderNavigatorCard('practice', state.practiceQuestions, state.practiceIndex);
  }
}

function updateExamSelectionInPlace(q) {
  const chosen = normalizeAnswer(state.examSession.answers[q.id]);
  document.querySelectorAll('[data-exam-opt]').forEach((btn) => {
    const isSel = chosen.includes(btn.getAttribute('data-exam-opt'));
    btn.classList.toggle('is-selected', isSel);
    btn.setAttribute('aria-pressed', String(isSel));
  });
  const sidebar = elScroll.querySelector('.desktop-sidebar');
  if (sidebar) {
    sidebar.innerHTML = renderNavigatorCard('exam', state.examSession.items, state.examIndex);
  }
  renderHeader();
}

function startPracticeSession({ scopeKey, title, questions, resume }) {
  stopExamTimer();
  closeOverlays();
  if (!questions.length) {
    state.homeNotice = 'Không có câu hỏi nào phù hợp với bộ lọc hiện tại.';
    state.screen = 'home';
    renderApp();
    return;
  }
  state.homeNotice = '';
  state.searchEmptyQuery = '';
  state.navFilter = 'all';
  state.practiceScopeKey = scopeKey;
  state.practiceTitle = title;
  state.practiceQuestions = questions;
  state.practiceDraft = {};

  const saved = resume ? state.practiceProgressByTopic[scopeKey] : null;
  state.practiceAnswers = saved && saved.answers ? { ...saved.answers } : {};
  state.practiceIndex = saved && Number.isInteger(saved.index)
    ? Math.min(Math.max(0, saved.index), questions.length - 1)
    : 0;
  state.screen = 'practice';
  renderApp();
}

function startExamSession() {
  const pool = filterQuestions(state.dataset.questions, {
    topicId: state.examTopicId,
    excludeDuplicates: state.excludeDuplicates,
    excludeWarnings: state.excludeWarnings,
    gradableOnly: true
  });
  if (!pool.length) {
    state.homeNotice = 'Không có câu hỏi đủ điều kiện chấm điểm trong chuyên khoa này.';
    renderHome();
    return;
  }
  state.homeNotice = '';
  state.searchEmptyQuery = '';
  state.navFilter = 'all';
  const session = createExamSession(pool, { count: state.examCount, shuffle: true });
  session.items.forEach((q) => {
    if (state.flaggedIds.has(q.id)) session.flags[q.id] = true;
  });
  state.examSession = session;
  state.examIndex = 0;
  state.examGrade = null;
  state.reviewFilter = 'all';
  state.expandedReviewIds = {};
  state.examInitialSeconds = state.examMinutes * 60;
  state.examSecondsLeft = state.examInitialSeconds;
  state.screen = 'exam';
  startExamTimer();
  renderApp();
}

function submitExam() {
  if (!state.examSession) return;
  closeOverlays();
  stopExamTimer();
  state.examSession.submitted = true;
  const grade = gradeExamSession(state.examSession);
  state.examGrade = grade;
  (grade.results || []).forEach((r) => {
    if (r.selectedKeys && r.selectedKeys.length > 0) {
      if (r.isCorrect) state.wrongIds.delete(r.id);
      else state.wrongIds.add(r.id);
    }
  });
  persistWrongIds();
  state.screen = 'result';
  renderApp();
}

function openSheet() {
  const isPractice = state.screen === 'practice';
  const qs = isPractice ? state.practiceQuestions : (state.examSession ? state.examSession.items : []);
  const activeIdx = isPractice ? state.practiceIndex : state.examIndex;
  state.sheetOpen = true;
  elSheet.innerHTML =
    `<div class="sheet-handle" aria-hidden="true"></div>` +
    `<div style="display:flex;justify-content:space-between;align-items:center;">` +
      `<span style="font-size:15px;font-weight:700;">Điều hướng nhanh</span>` +
      `<button class="icon-btn" type="button" data-action="close-overlays" aria-label="Đóng danh sách">${ICONS.close}</button>` +
    `</div>` +
    `${renderNavigatorCard(isPractice ? 'practice' : 'exam', qs, activeIdx)}`;
  elBackdrop.classList.add('is-open');
  elSheet.classList.add('is-open');
}

function openConfirmDialog() {
  if (!state.examSession) return;
  const qs = state.examSession.items;
  const answeredCount = qs.filter((q) => normalizeAnswer(state.examSession.answers[q.id]).length > 0).length;
  const missing = qs.length - answeredCount;
  state.confirmOpen = true;
  elConfirm.innerHTML =
    `<h3 id="confirm-title" style="margin:0 0 6px;font-size:16px;font-weight:700;">Xác nhận nộp bài?</h3>` +
    `<p style="margin:0 0 16px;font-size:13px;color:var(--text-secondary);">` +
      (missing > 0
        ? `Bạn còn <strong>${missing} câu chưa chọn đáp án</strong>. Bạn vẫn muốn nộp bài ngay?`
        : `Bạn đã hoàn thành đủ ${qs.length}/${qs.length} câu. Sẵn sàng xem kết quả?`) +
    `</p>` +
    `<div class="dialog-actions">` +
      `<button class="btn-pill is-ghost" type="button" data-action="close-overlays">Làm tiếp</button>` +
      `<button class="btn-pill is-primary" type="button" data-action="confirm-submit">Nộp bài</button>` +
    `</div>`;
  elBackdrop.classList.add('is-open');
  elConfirm.classList.add('is-open');
}

function closeOverlays() {
  state.sheetOpen = false;
  state.confirmOpen = false;
  elBackdrop.classList.remove('is-open');
  elSheet.classList.remove('is-open');
  elConfirm.classList.remove('is-open');
  elSheet.innerHTML = '';
  elConfirm.innerHTML = '';
}

function openLightbox(src, title) {
  elLightboxImg.classList.remove('is-zoomed');
  elLightboxImg.src = src;
  elLightboxCaption.textContent = title || 'Hình ảnh lâm sàng';
  elLightbox.classList.add('is-open');
}

function closeLightbox() {
  elLightbox.classList.remove('is-open');
  elLightboxImg.classList.remove('is-zoomed');
}

/* =====================================================================
   EVENT DELEGATION
   ===================================================================== */
document.addEventListener('submit', (e) => {
  if (e.target && e.target.id === 'home-search-form') {
    e.preventDefault();
    const input = document.getElementById('home-search-input');
    const query = input ? input.value.trim() : '';
    state.searchQuery = query;
    const qs = filterQuestions(state.dataset.questions, {
      topicId: 'ALL',
      excludeDuplicates: state.excludeDuplicates,
      excludeWarnings: state.excludeWarnings,
      searchQuery: query
    });
    if (query && !qs.length) {
      state.searchEmptyQuery = query;
      state.homeNotice = '';
      renderHome();
      return;
    }
    state.searchEmptyQuery = '';
    startPracticeSession({
      scopeKey: query ? `__search__${query}` : 'ALL',
      title: query ? `Tìm: "${query}"` : 'Tất cả chuyên khoa',
      questions: qs,
      resume: !query
    });
  }
});

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'exam-topic-select') {
    state.examTopicId = e.target.value;
    renderHome();
  }
});

document.addEventListener('click', (e) => {
  const lbBtn = e.target.closest('[data-lightbox-src]');
  if (lbBtn) {
    openLightbox(lbBtn.getAttribute('data-lightbox-src'), lbBtn.getAttribute('data-lightbox-title'));
    return;
  }

  const flagBtn = e.target.closest('[data-toggle-flag]');
  if (flagBtn) {
    const qId = flagBtn.getAttribute('data-toggle-flag');
    if (state.flaggedIds.has(qId)) state.flaggedIds.delete(qId);
    else state.flaggedIds.add(qId);
    if (state.examSession) {
      state.examSession.flags[qId] = state.flaggedIds.has(qId);
    }
    persistFlags();
    renderHeader();
    const sidebar = elScroll.querySelector('.desktop-sidebar');
    if (sidebar) {
      const isPractice = state.screen === 'practice';
      const qs = isPractice ? state.practiceQuestions : (state.examSession ? state.examSession.items : []);
      const idx = isPractice ? state.practiceIndex : state.examIndex;
      sidebar.innerHTML = renderNavigatorCard(isPractice ? 'practice' : 'exam', qs, idx);
    }
    return;
  }

  const topicBtn = e.target.closest('[data-topic-launch]');
  if (topicBtn && state.dataset) {
    const tid = topicBtn.getAttribute('data-topic-launch');
    const qs = filterQuestions(state.dataset.questions, {
      topicId: tid,
      excludeDuplicates: state.excludeDuplicates,
      excludeWarnings: state.excludeWarnings
    });
    const code = getTopicDisplayCode(tid);
    startPracticeSession({
      scopeKey: tid,
      title: `Luyện tập • ${code}`,
      questions: qs,
      resume: true
    });
    return;
  }

  const cntBtn = e.target.closest('[data-exam-count]');
  if (cntBtn) {
    const raw = cntBtn.getAttribute('data-exam-count');
    state.examCount = raw === 'all' ? 'all' : parseInt(raw, 10);
    renderHome();
    return;
  }

  const minBtn = e.target.closest('[data-exam-minutes]');
  if (minBtn) {
    state.examMinutes = parseInt(minBtn.getAttribute('data-exam-minutes'), 10);
    renderHome();
    return;
  }

  const pOpt = e.target.closest('[data-practice-opt]');
  if (pOpt && !pOpt.disabled) {
    const q = state.practiceQuestions[state.practiceIndex];
    if (!q || !isGradableMcq(q)) return;
    if (normalizeAnswer(state.practiceAnswers[q.id]).length > 0) return;

    const key = pOpt.getAttribute('data-practice-opt');
    if (q.question_type === 'multiple') {
      const cur = new Set(normalizeAnswer(state.practiceDraft[q.id]));
      if (cur.has(key)) cur.delete(key);
      else cur.add(key);
      state.practiceDraft[q.id] = Array.from(cur).sort();
      document.querySelectorAll('[data-practice-opt]').forEach((btn) => {
        btn.classList.toggle('is-selected', cur.has(btn.getAttribute('data-practice-opt')));
      });
      const checkBtn = elScroll.querySelector('[data-action="check-multi"]');
      if (checkBtn) checkBtn.disabled = cur.size === 0;
    } else {
      commitPracticeAnswer(q, [key]);
    }
    return;
  }

  const eOpt = e.target.closest('[data-exam-opt]');
  if (eOpt && state.examSession) {
    const q = state.examSession.items[state.examIndex];
    if (!q) return;
    const key = eOpt.getAttribute('data-exam-opt');
    if (q.question_type === 'multiple') {
      const cur = new Set(normalizeAnswer(state.examSession.answers[q.id]));
      if (cur.has(key)) cur.delete(key);
      else cur.add(key);
      state.examSession.answers[q.id] = Array.from(cur).sort();
    } else {
      state.examSession.answers[q.id] = [key];
    }
    updateExamSelectionInPlace(q);
    return;
  }

  const navFilterBtn = e.target.closest('[data-nav-filter]');
  if (navFilterBtn) {
    state.navFilter = navFilterBtn.getAttribute('data-nav-filter') || 'all';
    const isPractice = state.screen === 'practice';
    const qs = isPractice ? state.practiceQuestions : (state.examSession ? state.examSession.items : []);
    const activeIdx = isPractice ? state.practiceIndex : state.examIndex;
    const sidebar = elScroll.querySelector('.desktop-sidebar');
    if (sidebar) {
      sidebar.innerHTML = renderNavigatorCard(isPractice ? 'practice' : 'exam', qs, activeIdx);
    }
    if (state.sheetOpen) {
      openSheet();
    }
    return;
  }

  const navTile = e.target.closest('[data-nav-idx]');
  if (navTile) {
    const idx = parseInt(navTile.getAttribute('data-nav-idx'), 10);
    let dir = 'fade';
    if (state.screen === 'practice') {
      dir = idx > state.practiceIndex ? 'next' : idx < state.practiceIndex ? 'prev' : 'fade';
      state.practiceIndex = idx;
      persistPracticeProgress();
    } else if (state.screen === 'exam') {
      dir = idx > state.examIndex ? 'next' : idx < state.examIndex ? 'prev' : 'fade';
      state.examIndex = idx;
    }
    closeOverlays();
    renderApp(dir);
    return;
  }

  const revFilter = e.target.closest('[data-review-filter]');
  if (revFilter) {
    state.reviewFilter = revFilter.getAttribute('data-review-filter');
    renderResult();
    return;
  }

  const revBtn = e.target.closest('[data-toggle-review]');
  if (revBtn) {
    const id = revBtn.getAttribute('data-toggle-review');
    state.expandedReviewIds[id] = !state.expandedReviewIds[id];
    renderResult();
    return;
  }

  const actionBtn = e.target.closest('[data-action]');
  if (!actionBtn) return;
  const act = actionBtn.getAttribute('data-action');

  if (act === 'toggle-theme') {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    renderHeader();
  } else if (act === 'clear-search') {
    state.searchQuery = '';
    state.searchEmptyQuery = '';
    renderHome();
    const inp = document.getElementById('home-search-input');
    if (inp) inp.focus();
  } else if (act === 'toggle-duplicates') {
    state.excludeDuplicates = !state.excludeDuplicates;
    state.searchEmptyQuery = '';
    persistPrefs();
    renderHome();
  } else if (act === 'toggle-warnings') {
    state.excludeWarnings = !state.excludeWarnings;
    state.searchEmptyQuery = '';
    persistPrefs();
    renderHome();
  } else if (act === 'go-home') {
    stopExamTimer();
    closeOverlays();
    state.searchEmptyQuery = '';
    state.screen = 'home';
    renderApp();
  } else if (act === 'start-practice-all') {
    const qs = filterQuestions(state.dataset.questions, {
      topicId: 'ALL',
      excludeDuplicates: state.excludeDuplicates,
      excludeWarnings: state.excludeWarnings
    });
    startPracticeSession({ scopeKey: 'ALL', title: 'Luyện tập • Tất cả', questions: qs, resume: true });
  } else if (act === 'start-wrong-review') {
    const qs = filterQuestions(state.dataset.questions, {
      topicId: 'ALL',
      onlyWrongIds: state.wrongIds
    });
    startPracticeSession({ scopeKey: '__wrong__', title: 'Ôn lại câu làm sai', questions: qs, resume: false });
  } else if (act === 'start-flagged-review') {
    const qs = state.dataset.questions.filter((q) => state.flaggedIds.has(q.id));
    startPracticeSession({ scopeKey: '__flagged__', title: 'Câu đã đánh dấu', questions: qs, resume: false });
  } else if (act === 'practice-exam-wrong' && state.examGrade) {
    const wrongSet = new Set((state.examGrade.results || []).filter((r) => !r.isCorrect).map((r) => r.id));
    const qs = state.dataset.questions.filter((q) => wrongSet.has(q.id));
    startPracticeSession({ scopeKey: '__exam_wrong__', title: 'Ôn câu sai bài thi', questions: qs, resume: false });
  } else if (act === 'start-exam') {
    startExamSession();
  } else if (act === 'check-multi') {
    const q = state.practiceQuestions[state.practiceIndex];
    if (q) {
      const draft = normalizeAnswer(state.practiceDraft[q.id]);
      if (draft.length > 0) commitPracticeAnswer(q, draft);
    }
  } else if (act === 'retry-question') {
    const q = state.practiceQuestions[state.practiceIndex];
    if (q) {
      delete state.practiceAnswers[q.id];
      delete state.practiceDraft[q.id];
      persistPracticeProgress();
      renderPractice();
    }
  } else if (act === 'prev-q') {
    if (state.screen === 'practice' && state.practiceIndex > 0) {
      state.practiceIndex -= 1;
      persistPracticeProgress();
      renderApp('prev');
    } else if (state.screen === 'exam' && state.examIndex > 0) {
      state.examIndex -= 1;
      renderApp('prev');
    }
  } else if (act === 'next-q') {
    if (state.screen === 'practice' && state.practiceIndex < state.practiceQuestions.length - 1) {
      state.practiceIndex += 1;
      persistPracticeProgress();
      renderApp('next');
    } else if (state.screen === 'exam' && state.examSession && state.examIndex < state.examSession.items.length - 1) {
      state.examIndex += 1;
      renderApp('next');
    }
  } else if (act === 'open-sheet') {
    openSheet();
  } else if (act === 'open-confirm') {
    closeOverlays();
    openConfirmDialog();
  } else if (act === 'confirm-submit') {
    submitExam();
  } else if (act === 'close-overlays') {
    closeOverlays();
  } else if (act === 'reload-data') {
    init();
  }
});

elBackdrop.addEventListener('click', closeOverlays);
document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
elLightboxImg.addEventListener('click', () => elLightboxImg.classList.toggle('is-zoomed'));
const elLightboxStage = document.getElementById('lightbox-stage');
elLightbox.addEventListener('click', (e) => {
  if (e.target === elLightbox || e.target === elLightboxStage) closeLightbox();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (elLightbox.classList.contains('is-open')) closeLightbox();
    else if (state.sheetOpen || state.confirmOpen) closeOverlays();
    return;
  }
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (elLightbox.classList.contains('is-open') || state.sheetOpen || state.confirmOpen) return;

  if (e.key === 'ArrowLeft') {
    const prevBtn = document.querySelector('[data-action="prev-q"]');
    if (prevBtn && !prevBtn.disabled) prevBtn.click();
  } else if (e.key === 'ArrowRight') {
    const nextBtn = document.querySelector('[data-action="next-q"]');
    if (nextBtn && !nextBtn.disabled) nextBtn.click();
  }
});

async function init() {
  applyTheme(state.theme);
  renderHeader();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    const res = await fetch('./data/questions.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.dataset = data;
    state.questionsById = new Map((data.questions || []).map((q) => [q.id, q]));
    state.topicTitleById = new Map((data.topics || []).map((t) => [t.topic_id, t.title]));
    renderApp();
  } catch (err) {
    elScroll.innerHTML =
      `<div class="loading-card">` +
        `<h2 style="margin:0 0 8px;font-size:16px;">Không thể tải dữ liệu câu hỏi</h2>` +
        `<p style="margin:0 0 14px;font-size:13px;color:var(--text-secondary);">${escapeHtml(err && err.message ? err.message : 'Lỗi kết nối')}</p>` +
        `<button class="btn-pill is-primary" type="button" data-action="reload-data">Thử lại</button>` +
      `</div>`;
  }
}

init();
