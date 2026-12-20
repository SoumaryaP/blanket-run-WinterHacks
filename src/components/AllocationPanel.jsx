import { useEffect, useRef, useState } from "react";

import { allocateBlankets } from "../utils/allocation";
import { listCloudSurveys } from "../services/cloudSurvey";
import { inventoryRequest } from "../services/inventory";

export default function AllocationPanel({
  session,
  setBusy,
  onFinish,
}) {
  const [pool, setPool] = useState(true);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  const active = useRef(true);
  const lock = useRef(false);

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  async function getLatestPlan() {
    const inventory = await inventoryRequest(session);

    if (!inventory.canEdit) {
      throw new Error("Reviewer access required.");
    }

    if (inventory.pickupMode !== "QR") throw new Error("Update the existing AWS stack to Step 29 first.");
    const surveys = await listCloudSurveys(session);

    if (inventory.routingVersion !== 2) throw new Error("Deploy Step 29 before reserving.");
    return { ...allocateBlankets(surveys, inventory, pool), smsEnabled: inventory.smsEnabled };
  }

  async function generatePreview() {
    setLoading(true);
    setError("");
    setPlan(null);

    try {
      const result = await getLatestPlan();

      if (active.current) {
        setPlan(result);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmAllocation() {
    if (!plan || lock.current) return;

    const confirmed = window.confirm(
      "Reserve " + plan.totalAllocated + " blankets for " + plan.allocated.length + " households and transfer " +
      plan.totalTransferred + " blankets on the inventory ledger?" +
      (plan.smsEnabled ? " This will request paid SMS for consenting households." : "")
    );

    if (!confirmed) return;

    lock.current = true;
    setBusy(true);
    setError("");

    let completed = 0;
    let transferred = 0;
    const batch = crypto.randomUUID();

    try {
      // Check whether inventory or approvals changed.
      const latestPlan = await getLatestPlan();

      if (!active.current) return;

      if (
        JSON.stringify(latestPlan) !== JSON.stringify(plan)
      ) {
        setPlan(latestPlan);

        setError(
          "Allocation has changed. Review the updated preview."
        );

        return;
      }

      for (const household of plan.allocated) {
        if (!active.current) return;

        setProgress(
          `Reserving ${completed + 1} of ${plan.allocated.length}`
        );

        await inventoryRequest(session, {
          requestId: crypto.randomUUID(),
          action: "RESERVE", batch, sources: household.sources,
          centre: household.centreId,
          code: household.code,
          qty: household.requested,
        });

        completed++;
        transferred += household.sources.reduce((sum, source) => sum + source.qty, 0);

        // Space requests to reduce API throttling.
        await new Promise((resolve) =>
          setTimeout(resolve, 350)
        );
      }

      if (active.current) {
        onFinish(
          `${completed} households reserved · ${transferred} blankets transferred. See the transfer report.`,
          false
        );
      }
    } catch (err) {
      if (active.current) {
        onFinish(
          `${completed} reservations confirmed. ` +
          `${err.message} Refresh before retrying.`,
          true
        );
      }
    } finally {
      lock.current = false;
      setProgress("");
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <h2 className="text-xl font-bold">
        Automatic Allocation
      </h2>

      <p className="mt-2 text-sm text-slate-400">
        Generate a fresh plan using current centre coordinates and approved households in priority order.
        Review before confirming. Existing reservations are excluded.
      </p>
      <label className="mt-5 flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="size-5 accent-orange-400" checked={pool} disabled={loading}
          onChange={e => { setPool(e.target.checked); setPlan(null); setError(""); }} />
        Auto-transfer from available stock
      </label>
      <p className="mt-2 text-sm text-slate-400">{pool ?
        "Reserve at the nearest mapped centre. Move only its shortfall from other sites after covering funded local demand." :
        "Reserve at the nearest mapped site with enough stock. No automatic transfers."}</p>

      <button
        onClick={generatePreview}
        disabled={loading}
        className="mt-5 rounded-lg bg-orange-400 px-5 py-3 font-semibold text-slate-950 hover:bg-orange-300 disabled:opacity-50"
      >
        {loading ? "Calculating..." : "Generate allocation"}
      </button>

      {error && (
        <p className="mt-4 text-rose-400">
          {error}
        </p>
      )}

      {progress && (
        <p className="mt-4 text-orange-300">
          {progress}
        </p>
      )}

      {plan && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-800 p-5">
              <p className="text-slate-400">
                Proposed households
              </p>

              <p className="text-3xl font-bold text-emerald-400">
                {plan.allocated.length}
              </p>
            </div>

            <div className="rounded-xl bg-slate-800 p-5">
              <p className="text-slate-400">
                Blankets required
              </p>

              <p className="text-3xl font-bold text-orange-400">
                {plan.totalAllocated}
              </p>
            </div>

            <div className="rounded-xl bg-slate-800 p-5">
              <p className="text-slate-400">
                Waitlisted
              </p>

              <p className="text-3xl font-bold text-rose-400">
                {plan.waitlisted.length}
              </p>
            </div>
          </div>

          {plan.groups.length > 0 && (
            <section className="mt-6" aria-label="Distribution by centre">
              <h3 className="font-semibold">Distribution by centre</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {plan.groups.map(group => (
                  <div key={group.name} className="rounded-xl border border-slate-700 p-4">
                    <strong className="text-orange-200">{group.name}</strong>
                    <p className="my-2 text-xs text-slate-400">Local need {group.demand} · Available {group.available} · Incoming {group.inbound}</p>
                    <p className="mt-1 text-sm">{group.households} household{group.households === 1 ? "" : "s"} · {group.blankets} blankets</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          {pool && <section className="mt-5 rounded-xl border border-slate-700 p-4">
            <h3 className="font-semibold">Planned transfers · {plan.totalTransferred} blankets</h3>
            {plan.transfers.map(move => <p key={JSON.stringify([move.from,move.to])} className="mt-2 text-sm">
              {move.from} → {move.to} · {move.qty} blankets
            </p>)}
            {!plan.transfers.length && <p className="mt-2 text-sm text-slate-400">No transfers proposed.</p>}
          </section>}
          <h3 className="mt-8 text-lg font-semibold">
            Proposed allocation
          </h3>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-800 text-slate-300">
                <tr>
                  <th className="p-3">Household</th>
                  <th className="p-3">Score</th>
                  <th className="p-3">Blankets</th>
                  <th className="p-3">Nearest</th>
                  <th className="p-3">Assigned</th>
                </tr>
              </thead>

              <tbody>
                {plan.allocated.map((item) => (
                  <tr
                    key={item.code}
                    className="border-b border-slate-800"
                  >
                    <td className="p-3">{item.code}
                      {item.recipientUsername && <span className="block text-xs text-slate-400">@{item.recipientUsername}</span>}
                    </td>

                    <td className="p-3 text-orange-400">
                      {item.score}
                    </td>

                    <td className="p-3">
                      {item.requested}
                    </td>

                    <td className="p-3">
                      {item.preferredCentre}<span className="block text-xs text-slate-400">{item.source}</span>
                    </td>

                    <td className="p-3 text-emerald-400">
                      {item.centreName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {plan.waitlisted.length > 0 && (
            <>
              <h3 className="mt-8 text-lg font-semibold text-rose-400">
                Waiting list
              </h3>

              {plan.waitlisted.map((item) => (
                <div
                  key={item.code}
                  className="mt-3 rounded-lg bg-slate-800 p-4"
                >
                  <p>
                    {item.code} · Score {item.score}
                  </p>

                  <p className="text-sm text-slate-400">
                    {item.requested} blankets required
                  </p>

                  <p className="text-sm text-rose-400">
                    {item.reason}
                  </p>
                </div>
              ))}
            </>
          )}

          <button
            onClick={confirmAllocation}
            disabled={
              loading || plan.allocated.length === 0
            }
            className="mt-6 rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            Confirm allocation
          </button>
        </>
      )}
    </section>
  );
}