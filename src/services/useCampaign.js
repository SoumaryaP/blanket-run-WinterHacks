import { useEffect, useRef, useState } from "react";
import { inventoryRequest } from "./inventory";
import { listCloudSurveys } from "./cloudSurvey";
import { surveySummary } from "../utils/analytics";

async function readCampaign(session, analytics, signal) {
  const { campaign, canEdit, centres, archivedCentres = [], events, households } = await inventoryRequest(session, null, signal);
  // Keep historic rows in campaign reports only. Routing uses the active list.
  const history = archivedCentres.filter(c => c.donated || c.incoming || c.outgoing || c.distributed)
    .map(c => ({ ...c, name: c.name + " (removed)" }));
  const data = { campaign, canEdit, centres: centres.concat(history), events, archivedCentres };
  if (analytics && canEdit) {
    try {
      const surveys = await listCloudSurveys(session, signal);
      data.surveys = surveySummary(surveys, households);
      data.served = households.filter(t => t.status === "DISTRIBUTED").length;
    } catch (error) {
      data.surveyError = error.message;
    }
  }
  return data;
}

export function useCampaign(session, analytics) {
  const [snapshot,setSnapshot] = useState(null);
  const reload = useRef(null);
  useEffect(() => {
    let active = true, pending = false, timer, controller;
    let previous = {};
    const publish = extra => {
      if (active) setSnapshot({ ...previous, session, analytics, ...extra });
    };
    async function refresh() {
      if (!active || pending || document.hidden) return;
      clearTimeout(timer);
      pending = true;
      controller = new AbortController();
      publish({ updating: true });
      try {
        const data = await readCampaign(session, analytics, controller.signal);
        previous = { data, at: Date.now() };
        publish({});
      } catch (error) {
        if (error.declined) previous = {};
        publish({ error: error.message });
      } finally {
        pending = false;
        if (active && !document.hidden) timer = setTimeout(refresh, 30000);
      }
    }
    function visibility() {
      if (document.hidden) clearTimeout(timer);
      else refresh();
    }
    reload.current = refresh;
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", refresh);
    refresh();
    return () => {
      active = false;
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", refresh);
      reload.current = null;
    };
  }, [session, analytics]);
  const current = snapshot?.session === session && snapshot.analytics === analytics ? snapshot : {};
  return { ...current, refresh: () => reload.current?.() };
}
