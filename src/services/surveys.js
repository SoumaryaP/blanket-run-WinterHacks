// Keep the Step 14 key so existing surveys stay available. Fictional data only.
const key = "blanketrun.winter2026.demo.surveys.v1";
const statuses = ["PENDING_REVIEW", "APPROVED", "REJECTED"];

export function readSurveys() {
  const data = JSON.parse(localStorage.getItem(key) ?? "[]");
  const valid = (row) =>
    row && typeof row.code === "string" && typeof row.centre === "string" &&
    typeof row.createdAt === "string" && statuses.includes(row.status) &&
    typeof row.shelter === "string" && typeof row.income === "string" &&
    Number.isFinite(row.score) &&
    ["members", "children", "seniors", "existing", "requested"].every((field) =>
      Number.isInteger(row[field]) && row[field] >= 0
    );
  if (!Array.isArray(data) || !data.every(valid) ||
      new Set(data.map((row) => row.code)).size !== data.length) {
    throw new Error("Invalid survey records");
  }
  return data;
}

export function initialSurveys() {
  try {
    return readSurveys();
  } catch {
    return null;
  }
}

export function writeSurveys(records) {
  localStorage.setItem(key, JSON.stringify(records));
}

// Recheck the record just before saving. This local demo is for one reviewer.
// In AWS, enforce roles and the state transition in a conditional database write.
export function reviewSurvey(survey, status, note) {
  const records = readSurveys();
  const row = records.find((item) => item.code === survey.code);
  if (!row || row.createdAt !== survey.createdAt || row.status !== "PENDING_REVIEW") {
    return { records, conflict: true };
  }
  if (!["APPROVED", "REJECTED"].includes(status) || (status === "REJECTED" && !note.trim())) {
    throw new Error("Invalid review");
  }
  const updated = records.map((item) =>
    item.code === row.code
      ? { ...item, status, reviewNote: note.trim(), reviewedAt: new Date().toISOString() }
      : item
  );
  writeSurveys(updated);
  return { records: updated, conflict: false };
}
