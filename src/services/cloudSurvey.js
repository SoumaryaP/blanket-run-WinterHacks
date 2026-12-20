export async function getSurvey(code, session) {
  const response = await session.request("/surveys/" + encodeURIComponent(code), {
    cache: "no-store",
  });
  if (response.status === 403) throw new Error("You do not have access to this survey.");
  if (!response.ok) throw new Error("API error " + response.status + ". Check the route and Lambda logs.");
  const data = await response.json();
  if (!data.found) throw new Error(data.message || "No matching survey.");
  if (data.survey?.code !== code) throw new Error("Unexpected household returned. Check the Lambda code.");
  return data.survey;
}

async function reviewRequest(path, session, { decision, signal } = {}) {
  const headers = {};
  if (decision) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await session.request(path, {
      method: decision ? "PATCH" : "GET",
      headers, cache: "no-store",
      body: decision ? JSON.stringify(decision) : undefined,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error(decision
      ? "Could not confirm the decision. Refresh the queue before retrying."
      : "Cannot reach the AWS queue. Check the Step 20 stack and the allowed frontend origin.");
  }
  const data = await response.json().catch(() => null);
  if (response.status === 403) throw new Error("Reviewer access required. Check your Reviewers group membership and sign in again.");
  if (response.status === 404) throw new Error(data?.message || "Survey or review route not found.");
  if (response.status === 409 && decision) return { conflict: true };
  if (response.status === 429) throw new Error("Too many requests. Wait a few seconds, then refresh.");
  if (!response.ok || !data) throw new Error(data?.message || "AWS returned an error. Refresh before retrying.");
  return data;
}

export async function listCloudSurveys(session, signal) {
  const records = [];
  const seen = new Set();
  let after = null;
  do {
    const suffix = after ? "?after=" + encodeURIComponent(after) : "";
    const page = await reviewRequest("/surveys" + suffix, session, { signal });
    if (!Array.isArray(page.records) || seen.has(page.next)) throw new Error("Invalid AWS survey page. Please refresh.");
    records.push(...page.records);
    after = page.next;
    if (after) seen.add(after);
  } while (after);
  return records;
}

export async function reviewCloudSurvey(session, row, status, note) {
  const result = await reviewRequest("/surveys/" + encodeURIComponent(row.code) + "/review", session, {
    decision: { status, note: note.trim(), createdAt: row.createdAt },
  });
  if (!result.conflict && (result.survey?.code !== row.code || result.survey?.status !== status)) {
    throw new Error("Unexpected review response. Refresh before retrying.");
  }
  return result;
}

// Never fall back to browser storage when a cloud write fails.
export async function createSurvey(fields, session) {
  const response = await session.request("/surveys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 403) throw new Error("You do not have permission to create surveys.");
  if (response.status === 404) throw new Error("POST /surveys is missing. Check the Step 19 stack update.");
  const data = await response.json();
  if (response.status === 409) return { duplicate: true };
  if (response.status === 400) throw new Error(data.message || "Please check the survey.");
  if (response.status !== 201 || data.survey?.code !== fields.code) {
    throw new Error("Save could not be confirmed. Check AWS lookup before retrying.");
  }
  return data.survey;
}

export async function getPickupSurvey(code, session) {
  const result = await reviewRequest("/surveys?code=" + encodeURIComponent(code), session);
  if (result.survey?.code !== code) throw new Error("Could not verify the household. Refresh Inventory.");
  return result.survey;
}
