import { useState } from "react";
import { Cloud, Search } from "lucide-react";
import { useSearchParams } from "react-router";
import { getSurvey } from "../services/cloudSurvey";

const input = "block w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white focus:outline-orange-400";
const button = "rounded-lg bg-orange-400 px-5 py-3 font-semibold text-slate-950 hover:bg-orange-300 disabled:opacity-50";

export default function SurveyLookup({ session }) {
  const [params] = useSearchParams();
  const initialCode = params.get("code") || "HH-101";
  const [busy, setBusy] = useState(false);
  const [survey, setSurvey] = useState(null);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError("");
    setSurvey(null);
    try {
      const code = values.get("code").trim().toUpperCase();
      const result = await getSurvey(code, session);
      setSurvey(result);
    } catch (err) {
      setError(err.name === "TypeError" ? "Network error. Check the API address, internet connection and allowed frontend origin." : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-5 py-8 lg:p-10">
      <header>
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-orange-300">
          <Cloud size={18} /> Mumbai · Winter 2026
        </p>
        <h1 className="text-3xl font-bold tracking-tight">AWS lookup</h1>
        <p className="mt-2 text-sm text-slate-300">Read a survey from DynamoDB. Local demo surveys stay in this browser.</p>
      </header>
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="code" className="font-semibold">Household code</label>
          </div>
          <div className="flex flex-wrap gap-3">
            <input className={input + " min-w-0 flex-1 basis-40"} id="code" name="code" defaultValue={initialCode}
              required pattern="[Hh][Hh]-[0-9]{3,6}" title="Use HH- followed by 3 to 6 digits." disabled={busy}
              onChange={() => { setSurvey(null); setError(""); }} />
            <button disabled={busy} className={button + " flex items-center gap-2"}>
              <Search size={17} /> {busy ? "Looking up…" : "Look up"}
            </button>
          </div>
        </form>
        {error && <p role="alert" className="mt-4 text-rose-300">{error}</p>}
      </section>
      {survey && (
        <section aria-live="polite" className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-xl font-bold">{survey.code} · {survey.centre}</h2>
          <dl className="mt-5 grid gap-5 sm:grid-cols-3">
            {[["Requested", survey.requested + " blankets"], ["Priority", survey.score + "/100"],
              ["Status", survey.status.replaceAll("_", " ")]].map(([label, value]) => (
              <div key={label}><dt className="text-sm text-slate-400">{label}</dt>
                <dd className="mt-1 font-semibold text-orange-300">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
