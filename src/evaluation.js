export const EVALUATION_RUBRIC = [
  { key: "batting", label: "Batting", max: 20, description: "Shot selection, control, scoring intent and execution." },
  { key: "bowling", label: "Bowling", max: 20, description: "Accuracy, variation, control and impact." },
  { key: "adaptability", label: "Adaptability", max: 20, description: "Reading the situation and adjusting decisions." },
  { key: "fielding", label: "Fielding", max: 10, description: "Movement, catching, throwing and awareness." },
  { key: "captaincy", label: "Captaincy", max: 10, description: "Communication, leadership and tactical decisions." },
  { key: "discipline", label: "Discipline", max: 10, description: "Conduct, focus and respect for the game." },
  { key: "reliability", label: "Reliability", max: 10, description: "Preparation, consistency and dependability." }
];

export const EVALUATION_MAX = EVALUATION_RUBRIC.reduce((sum, item) => sum + item.max, 0);

export function emptyEvaluationScores() {
  return Object.fromEntries(EVALUATION_RUBRIC.map(({ key }) => [key, 0]));
}

export function clampEvaluationScore(value, maximum) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(maximum, Math.max(0, parsed));
}

export function normalizeEvaluationScores(scores = {}) {
  return Object.fromEntries(EVALUATION_RUBRIC.map(({ key, max }) => [key, clampEvaluationScore(scores?.[key], max)]));
}

export function calculateEvaluationTotal(scores = {}) {
  return EVALUATION_RUBRIC.reduce((total, item) => total + clampEvaluationScore(scores?.[item.key], item.max), 0);
}

export function normalizeEvaluation(record) {
  record = record || {};
  const scores = normalizeEvaluationScores(record.scores || {});
  return {
    ...record,
    id: String(record.id || ""),
    player: String(record.player || "").trim(),
    evaluator: String(record.evaluator || "").trim(),
    date: String(record.date || ""),
    context: String(record.context || "").trim(),
    notes: String(record.notes || "").trim(),
    scores,
    total: calculateEvaluationTotal(scores)
  };
}

export function sortEvaluations(records = []) {
  return (records || []).filter(Boolean).map(normalizeEvaluation).sort((a, b) => b.total - a.total || a.player.localeCompare(b.player) || String(b.date).localeCompare(String(a.date)));
}
