const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const INITIAL_SCORE = 50;
const ADJUSTMENTS = {
  accurateReport: 10,
  accurateCounterVote: 5,
  deliberateFalseReport: -15,
  reportSpamming: -20
};

function band(score) {
  if (score >= 80) return { classification: "Highly Trusted", weight: 1.5 };
  if (score >= 60) return { classification: "Trusted", weight: 1.25 };
  if (score >= 40) return { classification: "Normal", weight: 1 };
  if (score >= 20) return { classification: "Low Trust", weight: 0.5 };
  return { classification: "Restricted", weight: null };
}

function applyScore(record, score, adjustment, now, resetRecovery = false) {
  const previous = record.score;
  record.score = Math.max(0, Math.min(100, score));
  record.history.push({ ...adjustment, from: previous, to: record.score, at: new Date(now).toISOString() });
  record.recoverySince = record.score >= INITIAL_SCORE ? null :
    resetRecovery || record.recoverySince == null ? now : record.recoverySince;
}

function recover(record, now) {
  while (record.score < INITIAL_SCORE && record.recoverySince != null && now >= record.recoverySince + WEEK_MS) {
    const periodEnd = record.recoverySince + WEEK_MS;
    applyScore(record, Math.min(INITIAL_SCORE, record.score + 5), {
      reason: "recovery"
    }, periodEnd, true);
  }
  return record;
}

function studentTrust(store, uid, now, fallback = INITIAL_SCORE) {
  const record = store.credibility[uid];
  if (!record) return { score: fallback, ...band(fallback) };
  const current = recover(record, now);
  return { score: current.score, ...band(current.score) };
}

function adjustTrust(store, uid, adjustment, now) {
  const record = store.credibility[uid] ??= { score: INITIAL_SCORE, recoverySince: null, history: [] };
  recover(record, now);
  if (adjustment.key && record.history.some(entry => entry.key === adjustment.key)) return false;
  const delta = ADJUSTMENTS[adjustment.reason];
  const score = adjustment.reason === "correction" ? adjustment.score : record.score + delta;
  if (adjustment.reason === "correction" && score === record.score) return false;
  applyScore(record, score, adjustment, now, delta < 0);
  return true;
}

const ADMIN_REVIEW_REASONS = new Set(["correction", "deliberateFalseReport", "reportSpamming"]);

function studentNotices(store, uid) {
  const record = store.credibility[uid];
  if (!record || !Array.isArray(record.history)) return [];
  const ack = Number(record.acknowledgedAt || 0);
  return record.history
    .filter(entry => entry && (ADMIN_REVIEW_REASONS.has(entry.reason) || Boolean(entry.note)))
    .slice(-10)
    .reverse()
    .map(entry => ({
      reason: entry.reason,
      from: entry.from,
      to: entry.to,
      note: entry.note || "",
      ...(entry.requestId ? { requestId: entry.requestId } : {}),
      at: entry.at,
      unread: Date.parse(entry.at) > ack
    }));
}

function acknowledgeNotices(store, uid, now = Date.now()) {
  const record = store.credibility[uid] ??= { score: INITIAL_SCORE, recoverySince: null, history: [] };
  record.acknowledgedAt = Math.max(Number(record.acknowledgedAt || 0), now);
  return record;
}

module.exports = { INITIAL_SCORE, acknowledgeNotices, adjustTrust, band, studentNotices, studentTrust };
