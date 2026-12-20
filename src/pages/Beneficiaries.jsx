import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ChevronDown, ClipboardCheck, Plus, RefreshCw, Search } from "lucide-react";
import { initialSurveys, reviewSurvey } from "../services/surveys";
import { listCloudSurveys, reviewCloudSurvey } from "../services/cloudSurvey";

const labels = { PENDING_REVIEW: "Pending", APPROVED: "Approved", REJECTED: "Rejected", ALL: "All" };
const colours = {
  PENDING_REVIEW: "bg-orange-400/10 text-orange-300",
  APPROVED: "bg-emerald-400/10 text-emerald-300",
  REJECTED: "bg-rose-400/10 text-rose-300",
};
const control = "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:outline-2 focus:outline-orange-400";

function ReviewDetails({ row, onReview, saving }) {
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const rejecting = decision === "REJECTED";
  const canSave = !saving && decision && (!rejecting || note.trim().length > 0);
  const facts = [
    ["Household size", row.members], ["Children", row.children],
    ["Older adults", row.seniors], ["Usable blankets", row.existing],
    ["Living conditions", row.shelter], ["Monthly income", row.income],
    ["Recipient username", row.recipientUsername ? "@" + row.recipientUsername : "Not recorded"],
    ["Location source", row.locationSource === "gps" ? "GPS" : "Manual"],
    ["Survey location", row.latitude != null ? "Captured · assigned in Inventory" : row.centre], ["QR pass", row.smsRequested ? "SMS requested" : "Manual"], ["Extra blankets needed", row.requested],
  ];
  return (
    <div id={"review-" + row.code} className="border-t border-slate-800 p-5">
      <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-1 text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {row.status === "PENDING_REVIEW" ? (
        <form className="mt-6 space-y-4 border-t border-slate-800 pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave) onReview(row, decision, note);
          }}>
          <fieldset disabled={saving}>
            <legend className="mb-2 text-sm font-semibold">Review decision for {row.code}</legend>
            <div className="flex flex-wrap gap-5">
              {["APPROVED", "REJECTED"].map((value) => (
                <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input className="size-4 accent-orange-400" type="radio" name="decision"
                    value={value} checked={decision === value} onChange={() => setDecision(value)} required />
                  {value === "APPROVED" ? "Approve" : "Reject"}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm text-slate-300">
            {rejecting ? "Reason for rejection (required)" : "Reviewer note (optional)"}
            <textarea disabled={saving} className={control + " mt-2 block w-full"} name="note" rows={2} maxLength={240}
              required={rejecting} value={note} onChange={(event) => setNote(event.target.value)}
              placeholder="Use fictional details only. Leave out personal identifiers." />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-400">Decisions are final in this demo. Approval leaves stock unchanged.</p>
            <button type="submit" disabled={!canSave}
              className="rounded-lg bg-orange-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40">
              {saving ? "Saving…" : rejecting ? "Confirm rejection" : decision ? "Confirm approval" : "Confirm decision"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-5 border-t border-slate-800 pt-4 text-sm">
          <p className="text-slate-400">{labels[row.status]} · {new Date(row.reviewedAt).toLocaleString("en-IN")}</p>
          <p className="mt-2 whitespace-pre-wrap break-words">{row.reviewNote || "No reviewer note."}</p>
        </div>
      )}
    </div>
  );
}

export default function Beneficiaries({ session }) {
  const [params, setParams] = useSearchParams();
  const cloud = params.get("source") !== "local";
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-orange-300">
            Winter relief 2026 · {cloud ? "AWS Mumbai" : "Local demo"}
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Beneficiaries</h1>
          <p className="mt-2 text-sm text-slate-300">Review household requests before allocating blankets.</p>
        </div>
        <Link to={cloud ? "/survey" : "/survey?source=local"} className="inline-flex items-center gap-2 rounded-lg bg-orange-400 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-orange-300">
          <Plus size={18} /> New survey
        </Link>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <button aria-pressed={cloud} className={control + (cloud ? " text-orange-300 ring-1 ring-orange-400" : "")}
          onClick={() => setParams({})}>AWS · DynamoDB</button>
        <button aria-pressed={!cloud} className={control + (!cloud ? " text-orange-300 ring-1 ring-orange-400" : "")}
          onClick={() => setParams({ source: "local" })}>Local demo</button>
      </div>
      <Queue key={cloud ? "cloud" : "local"} cloud={cloud} session={session} />
    </div>
  );
}

function Queue({ cloud, session }) {
  const [records, setRecords] = useState(() => cloud ? [] : initialSurveys());
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(cloud);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("PENDING_REVIEW");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("priority");
  const [open, setOpen] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cloud) return;
    const controller = new AbortController();
    const { signal } = controller;
    listCloudSurveys(session, signal)
      .then((rows) => { if (!signal.aborted) setRecords(rows); })
      .catch((err) => { if (!signal.aborted) setLoadError(err.message); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cloud, session, reload]);

  function refresh(info = "") {
    setOpen(null);
    setLoading(true);
    setLoadError("");
    setMessage(info);
    setError("");
    setReload((n) => n + 1);
  }

  if (loading) return <p role="status" className="text-slate-300">Loading surveys from DynamoDB…</p>;
  if (loadError) return (
    <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5">
      <p role="alert" className="text-rose-300">{loadError}</p>
      <button onClick={() => refresh()} className={control}>Retry AWS</button>
    </section>
  );

  if (records === null) {
    return <p role="alert" className="p-8 text-rose-300">Could not read local surveys. Check browser storage and reload. No records were changed.</p>;
  }

  // Filter first, then sort the copy so the original survey order stays intact.
  const matches = (row, status) => status === "ALL" || row.status === status;
  const search = query.trim().toLowerCase();
  const visible = records
    .filter((row) => matches(row, filter) && (row.code + " " + row.centre + " @" + (row.recipientUsername || "")).toLowerCase().includes(search))
    .sort((a, b) => {
      if (sort === "newest") return b.createdAt.localeCompare(a.createdAt);
      return b.score - a.score || a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code);
    });

  async function review(row, status, note) {
    if (saving) return;
    setMessage("");
    setError("");
    setSaving(true);
    try {
      if (cloud) {
        const result = await reviewCloudSurvey(session, row, status, note);
        if (result.conflict) {
          refresh(row.code + " changed before you submitted. Your decision was not saved. Check All for the latest status.");
          return;
        }
        setRecords((rows) => rows.map((item) => item.code === row.code ? result.survey : item));
      } else {
        const result = reviewSurvey(row, status, note);
        setRecords(result.records);
        if (result.conflict) {
          setOpen(null);
          setError("This request changed elsewhere. The list was refreshed without saving your decision.");
          return;
        }
      }
      setOpen(null);
      setMessage(row.code + " " + labels[status].toLowerCase() + (cloud ? " in AWS" : " locally") + ". View it under " + labels[status] + ".");
    } catch (err) {
      setError(cloud ? err.message : "Could not save the decision. Check local storage and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Review status">
        {Object.entries(labels).map(([status, label]) => (
          <button key={status} disabled={saving} aria-pressed={status === filter}
            onClick={() => { setFilter(status); setOpen(null); setMessage(""); setError(""); }}
            className={"rounded-lg border px-3 py-2 text-sm font-medium " + (status === filter
              ? "border-orange-400 bg-orange-400/10 text-orange-300"
              : "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800")}>
            {label} · {records.filter((row) => matches(row, status)).length}
          </button>
        ))}
        {cloud && <button disabled={saving} onClick={() => refresh()}
          className="ml-auto inline-flex items-center gap-2 px-3 py-2 text-sm text-orange-300 hover:underline">
          <RefreshCw size={15} /> Refresh
        </button>}
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-0 grow">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input type="search" disabled={saving} aria-label="Search by code, username or centre" placeholder="Search code, username or centre"
            className={control + " w-full pl-10"} value={query}
            onChange={(event) => { setQuery(event.target.value); setOpen(null); }} />
        </label>
        <select className={control} aria-label="Sort requests" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="priority">Highest priority first</option>
          <option value="newest">Newest first</option>
        </select>
      </div>
      {message && <p className="text-sm text-emerald-300" role="status">{message}</p>}
      {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}

      {visible.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 px-4 py-10 text-center">
          <ClipboardCheck className="mx-auto mb-3 text-orange-300" />
          <p>{!records.length ? "No surveys yet. Start with New survey." : search ? "No matching households." :
            filter === "PENDING_REVIEW" ? "No households are waiting for review." : "No records with this status yet."}</p>
          {search && <button className="mt-3 text-sm text-orange-300" onClick={() => setQuery("")}>Clear search</button>}
        </div>
      )}
      <ul className="space-y-3">
        {visible.map((row) => (
          <li className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900" key={row.code}>
            <button disabled={saving} aria-expanded={open === row.code} aria-controls={open === row.code ? "review-" + row.code : undefined}
              onClick={() => { setOpen(open === row.code ? null : row.code); setMessage(""); setError(""); }}
              className="flex w-full flex-wrap items-center gap-4 p-5 text-left hover:bg-slate-800/60">
              <span className="min-w-32 flex-1">
                <strong className="block break-words">{row.code}{row.recipientUsername && " · @" + row.recipientUsername}</strong>
                <span className="text-sm text-slate-400">{row.centre} · {row.requested} requested</span>
              </span>
              <span className="text-sm font-medium tabular-nums text-slate-200">{row.score}/100</span>
              <span className={"rounded-md px-2.5 py-1 text-xs font-semibold " + colours[row.status]}>{labels[row.status]}</span>
              <ChevronDown size={18} className={open === row.code ? "rotate-180" : ""} />
            </button>
            {open === row.code && <ReviewDetails row={row} onReview={review} saving={saving} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
