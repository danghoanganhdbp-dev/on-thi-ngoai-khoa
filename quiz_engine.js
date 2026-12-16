const TOPIC_DISPLAY_CODES = {
  "05_B9_phau_thuat_than_kinh": "B9",
  "07_tong_hop_ngoai_khoa": "TH",
};

export function getTopicDisplayCode(topicId) {
  if (!topicId) return "";
  return TOPIC_DISPLAY_CODES[topicId] ?? topicId;
}

export function stripBackticks(value) {
  if (value == null) return "";
  return String(value).trim().replace(/^`+|`+$/g, "").trim();
}

export function hasWarning(question) {
  const tag = question?.warning_tag;
  if (!tag) return false;
  const normalized = String(tag).trim().toLowerCase();
  return normalized !== "" && normalized !== "none";
}

export function normalizeAnswer(ans) {
  if (ans == null) return [];
  let parts;
  if (Array.isArray(ans)) {
    parts = ans;
  } else {
    const raw = stripBackticks(ans);
    if (!raw) return [];
    const upper = raw.toUpperCase();
    if (upper === "N/A" || upper === "NONE" || upper === "NULL") return [];
    parts = raw.split(/[\s,;]+/);
  }

  const keys = new Set();
  for (const part of parts) {
    if (part == null) continue;
    const token = String(part).trim().replace(/^`+|`+$/g, "").toUpperCase();
    if (!token || token === "N/A" || token === "NONE" || token === "NULL") continue;
    keys.add(token);
  }
  return Array.from(keys).sort();
}

export function isGradableMcq(question) {
  if (!question || question.question_type === "recall_note") return false;
  return normalizeAnswer(question.verified_answer).length > 0;
}

export function filterQuestions(questions, opts = {}) {
  if (!Array.isArray(questions)) return [];
  const {
    topicId = "ALL",
    excludeDuplicates = false,
    excludeWarnings = false,
    onlyWrongIds = null,
    searchQuery = "",
    gradableOnly = false,
  } = opts;

  let wrongSet = null;
  if (onlyWrongIds != null) {
    wrongSet = onlyWrongIds instanceof Set ? onlyWrongIds : new Set(onlyWrongIds);
  }

  const query = typeof searchQuery === "string" ? searchQuery.trim().toLowerCase() : "";

  return questions.filter((q) => {
    if (!q) return false;
    if (topicId && topicId !== "ALL" && q.topic_id !== topicId) return false;
    if (excludeDuplicates && q.canonical_id != null && q.canonical_id !== "none" && q.canonical_id !== "") {
      return false;
    }
    if (excludeWarnings && hasWarning(q)) return false;
    if (wrongSet && !wrongSet.has(q.id)) return false;
    if (gradableOnly && !isGradableMcq(q)) return false;

    if (query) {
      const idMatch = q.id && String(q.id).toLowerCase().includes(query);
      const stemMatch = q.stem && String(q.stem).toLowerCase().includes(query);
      let optionMatch = false;
      if (q.options && typeof q.options === "object") {
        for (const val of Object.values(q.options)) {
          if (val && String(val).toLowerCase().includes(query)) {
            optionMatch = true;
            break;
          }
        }
      }
      if (!idMatch && !stemMatch && !optionMatch) return false;
    }

    return true;
  });
}

export function evaluateAnswer(question, userSelection) {
  const correctKeys = normalizeAnswer(question?.verified_answer);
  const selectedKeys = normalizeAnswer(userSelection);
  const isGradable = Boolean(question && question.question_type !== "recall_note" && correctKeys.length > 0);
  const isCorrect =
    isGradable &&
    selectedKeys.length === correctKeys.length &&
    selectedKeys.every((key, idx) => key === correctKeys[idx]);

  return {
    isGradable,
    isCorrect,
    selectedKeys,
    correctKeys,
  };
}

export function createExamSession(questions, { count = 20, shuffle = true } = {}) {
  const pool = Array.isArray(questions) ? questions.filter(isGradableMcq) : [];

  if (shuffle) {
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
  }

  let limit = pool.length;
  if (count !== "all" && count != null) {
    const parsed = Number(count);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(pool.length, Math.floor(parsed));
    }
  }

  return {
    items: pool.slice(0, limit),
    answers: {},
    flags: {},
    startedAt: Date.now(),
    submitted: false,
  };
}

export function gradeExamSession(session) {
  const items = Array.isArray(session?.items) ? session.items : [];
  const answers = session?.answers || {};
  const flags = session?.flags || {};

  let answered = 0;
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  const breakdownByTopic = {};
  const results = [];

  for (const item of items) {
    const evalRes = evaluateAnswer(item, answers[item.id]);
    const isAnswered = evalRes.selectedKeys.length > 0;
    const isCorrect = evalRes.isCorrect;
    const isFlagged = Boolean(flags[item.id]);
    const itemHasWarning = hasWarning(item);

    if (!isAnswered) {
      unanswered += 1;
    } else {
      answered += 1;
      if (isCorrect) {
        correct += 1;
      } else {
        wrong += 1;
      }
    }

    const tid = item.topic_id || "UNKNOWN";
    if (!breakdownByTopic[tid]) {
      breakdownByTopic[tid] = {
        topic_id: tid,
        displayCode: getTopicDisplayCode(tid),
        total: 0,
        answered: 0,
        correct: 0,
        wrong: 0,
        unanswered: 0,
        percent: 0,
      };
    }
    const tb = breakdownByTopic[tid];
    tb.total += 1;
    if (!isAnswered) {
      tb.unanswered += 1;
    } else {
      tb.answered += 1;
      if (isCorrect) tb.correct += 1;
      else tb.wrong += 1;
    }

    results.push({
      id: item.id,
      topic_id: tid,
      isCorrect,
      isAnswered,
      isFlagged,
      hasWarning: itemHasWarning,
      selectedKeys: evalRes.selectedKeys,
      correctKeys: evalRes.correctKeys,
      question: item,
    });
  }

  for (const tb of Object.values(breakdownByTopic)) {
    tb.percent = tb.total > 0 ? Math.round((tb.correct / tb.total) * 1000) / 10 : 0;
  }

  const total = items.length;
  const percent = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0;

  return {
    total,
    answered,
    correct,
    wrong,
    unanswered,
    percent,
    breakdownByTopic,
    results,
  };
}

export function filterReviewResults(results, filterKey = "all") {
  if (!Array.isArray(results)) return [];
  switch (filterKey) {
    case "wrong":
      return results.filter((r) => !r.isCorrect);
    case "flagged":
      return results.filter((r) => Boolean(r.isFlagged));
    case "warning":
      return results.filter((r) => Boolean(r.hasWarning));
    case "all":
    default:
      return results;
  }
}
