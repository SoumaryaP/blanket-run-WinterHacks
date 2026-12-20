import { useEffect, useState } from "react";

export async function inventoryRequest(session, change, signal) {
  const headers = {};
  if (change) headers["Content-Type"] = "application/json";
  const timeout = AbortSignal.timeout(20000);
  let response;
  try {
    response = await session.request("/inventory", {
      method: change ? "POST" : "GET", headers, cache: "no-store",
      body: change ? JSON.stringify(change) : undefined,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new Error("Could not reach inventory. Check your connection and the inventory API address.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const reason = {
      403: "Reviewer access required. Check the Reviewers group and sign in again.",
      404: "Inventory route missing. Check the inventory API deployment.",
      429: "Too many requests. Wait a few seconds and refresh.",
    };
    const error = new Error(reason[response.status] || data?.message || "Unexpected response from AWS.");
    error.declined = response.status >= 400 && response.status < 500;
    throw error;
  }
  if (change ? data.requestId !== change.requestId || !data.applied :
    ![data.centres, data.households, data.events].every(Array.isArray)) {
    throw new Error("Could not verify the AWS response.");
  }
  return data;
}

export function useInventory(session) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    inventoryRequest(session, null, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ version, session, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ version, session, error: error.message });
    });
    return () => controller.abort();
  }, [session, version]);
  const current = result?.session === session && result?.version === version ? result : null;
  return { data: current?.data, error: current?.error, refresh: () => setVersion(v => v + 1) };
}

export function activityFor({ centres, archivedCentres = [], events }) {
  const name = id => centres.concat(archivedCentres).find(c => c.id === id)?.name ?? id;
  return events.map(({ id, at, action, centre, destination, qty }) => ({
    id, centre: name(centre), destination: destination && name(destination),
    time: new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short",
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }),
    event: {
      REMOVE_CENTRE: "Centre removed", RESTORE_CENTRE: "Centre restored",
      REGISTER: "Centre registered", MAP_CENTRE: "Centre location saved", DONATE: qty + " donated",
      TRANSFER: qty + " moved to " + name(destination), RESERVE: qty + " reserved",
      RELEASE: qty + " released", DISTRIBUTE: qty + " handed out",
    }[action],
  }));
}
