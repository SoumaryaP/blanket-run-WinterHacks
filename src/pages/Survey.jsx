import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, ClipboardCheck, House, Plus, Trash2 } from "lucide-react";
import { initialSurveys, readSurveys, writeSurveys } from "../services/surveys";
import { createSurvey } from "../services/cloudSurvey";
import SurveyLocation from "../components/SurveyLocation";
import { validPoint } from "../utils/geography";
import { inventoryRequest } from "../services/inventory";
// Only fictional records belong in this local exercise.
const emptyForm = {
  recipientUsername: "", locationSource: "manual", latitude: "", longitude: "",
  code: "", centre: "Pending allocation", members: "", children: "0", seniors: "0",
  shelter: "", income: "Not recorded", existing: "", requested: "",
};
const example = {
  recipientUsername: "winter_fox", locationSource: "manual", latitude: "", longitude: "",
  code: "HH-001", centre: "Pending allocation", members: "5", children: "2", seniors: "1",
  shelter: "Temporary shelter", income: "Below ₹5,000", existing: "1", requested: "3",
};
const countFields = [
  ["members", "Household size", 1],
  ["children", "Children under 18", 0],
  ["seniors", "Adults aged 60+", 0],
  ["existing", "Usable blankets now", 0],
  ["requested", "Extra blankets needed", 1],
];

// Illustrative weights for an NGO to review. Scores do not allocate stock.
function assess(form) {
  const exposure = { "Sleeping outdoors": 30, "Temporary shelter": 15, "Permanent housing": 0 };
  const income = { "Below ₹5,000": 20, "₹5,000–₹10,000": 10 };
  return [
    ["Exposure to cold", exposure[form.shelter] ?? 0],
    ["Blanket shortage", form.existing === "" ? 0 : Number(form.existing) === 0 ? 25 : 15],
    ["Household income", income[form.income] ?? 0],
    ["Older adults", Number(form.seniors) > 0 ? 15 : 0],
    ["Children", Number(form.children) > 0 ? 10 : 0],
  ];
}

const panel = "rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6";
const input = "mt-2 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base text-white focus:border-orange-400 focus:outline-none focus:ring-1 focus:ring-orange-400";

function Choice({ label, name, options, form, onChange }) {
  return (
    <label className="text-sm text-slate-300">
      {label}
      <select className={input} name={name} value={form[name]} onChange={onChange} required>
        <option value="" disabled>Choose an option</option>
        {options.map((item) => <option key={item}>{item}</option>)}
      </select>
    </label>
  );
}

export default function Survey({ session }) {
  const [params] = useSearchParams();
  const [cloud, setCloud] = useState(params.get("source") !== "local");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [revision, setRevision] = useState(0);
  const [lookup, setLookup] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [surveys, setSurveys] = useState(initialSurveys);
  const pending = surveys?.filter((row) => row.status === "PENDING_REVIEW");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const breakdown = assess(form);
  const score = breakdown.reduce((sum, [, points]) => sum + points, 0);
  const invalidCounts = form.members !== "" &&
    Number(form.children) + Number(form.seniors) > Number(form.members);

  function update(next) {
    setForm(next);
    setLookup("");
    setError("");
    setNotice("");
  }

  function change(event) {
    update({ ...form, [event.target.name]: event.target.value });
  }

  function persist(records) {
    writeSurveys(records);
    setSurveys(records);
    setError("");
  }

  async function save(event) {
    event.preventDefault();
    if (invalidCounts || busy || locating) return;
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{2,29}$/.test(form.recipientUsername) || /\d{10}/.test(form.recipientUsername)) {
      setError("Choose a 3–30 character username starting with a letter. Leave out phone and ID numbers.");
      return;
    }
    const code = form.code.trim().toUpperCase();
    const entries = new FormData(event.currentTarget);
    if (!entries.has("locationConsent") || form.latitude === "" || form.longitude === "" ||
        !validPoint(Number(form.latitude),Number(form.longitude))) {
      setError("Capture or enter the survey location and confirm permission.");
      return;
    }
    const fields = { ...form, code, latitude: +Number(form.latitude).toFixed(3),
      longitude: +Number(form.longitude).toFixed(3), locationConsent: true };
    for (const [field] of countFields) fields[field] = Number(form[field]);
    if (cloud) {
      const mobile = String(entries.get("mobile") || "").replace(/[\s()-]/g,"").replace(/^\+91/,"");
      if (mobile || entries.has("smsConsent")) {
        if (!/^[6-9]\d{9}$/.test(mobile) || !entries.has("smsConsent")) {
          setError("Enter a valid Indian mobile number and confirm SMS permission, or leave both blank.");
          return;
        }
        fields.mobile = "+91" + mobile;
        fields.smsConsent = true;
      }
      setBusy(true);
      setNotice("");
      setError("");
      setLookup("");
      try {
        const api = await inventoryRequest(session);
        if (api.pickupMode !== "QR" || api.routingVersion !== 2) {
          setError("Deploy Step 29 before saving surveys. Nothing was saved.");
          return;
        }
        const result = await createSurvey({ ...fields, identityChecked: entries.has("identityChecked") }, session);
        setLookup(code);
        if (result.duplicate) {
          setError(code + " already exists in AWS. The original survey was kept.");
          return;
        }
        if (result.recipientUsername !== fields.recipientUsername) {
          setError("The household was saved without a confirmed username. Check Beneficiaries before retrying.");
          return;
        }
        setRevision(n => n + 1);
        setForm(emptyForm);
        setNotice(code + " saved in AWS · Pending review · Score " + result.score + "/100");
      } catch (err) {
        setLookup(code);
        setError(err.name === "Error" ? err.message : "Could not confirm this save. Check AWS lookup before retrying.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const record = { ...fields, score, status: "PENDING_REVIEW", createdAt: new Date().toISOString() };
    try {
      const records = readSurveys();
      if (records.some((row) => row.code === code)) {
        setError(code + " already has a survey. Open Beneficiaries and choose All to find it.");
        setSurveys(records);
        return;
      }
      persist([record, ...records]);
      setRevision(n => n + 1);
      setForm(emptyForm);
      setNotice(code + " saved for review · " + record.requested + " requested · Score " + score + "/100");
    } catch {
      setError("Could not save in this browser. Your entries are still in the form.");
    }
  }

  function remove(code) {
    if (!window.confirm("Remove " + code + " from this browser’s demo records?")) return;
    try {
      const records = readSurveys();
      if (!records.some((row) => row.code === code && row.status === "PENDING_REVIEW")) {
        setSurveys(records);
        setNotice("");
        setError("This request is no longer pending. The list has been refreshed.");
        return;
      }
      persist(records.filter((row) => row.code !== code));
      setNotice(code + " removed.");
    } catch {
      setError("The record could not be removed.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:p-10">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-orange-300">
        <ArrowLeft size={16} /> Dashboard
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-orange-300">Winter relief 2026 · {cloud ? "AWS Mumbai" : "Local demo"}</p>
          <h1 className="text-3xl font-bold tracking-tight">Household Survey</h1>
          <p className="mt-2 text-sm text-slate-300">Use test details for the demo. Never enter Aadhaar numbers or document images.</p>
        </div>
        <button type="button" disabled={busy || locating} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
          onClick={() => {
            if (form === emptyForm || window.confirm("Replace current entries with example data?")) {
              setRevision(n => n + 1);
              update({ ...example, code: cloud ? "HH-102" : example.code });
            }
          }}>
          Load example
        </button>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-slate-300">Save to
          <select aria-label="Save to" className="ml-3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
            disabled={busy || locating} value={cloud ? "aws" : "local"}
            onChange={(event) => {
              if (form !== emptyForm && !window.confirm("Discard the current draft and switch destinations?")) return;
              setCloud(event.target.value === "aws");
              update(emptyForm);
            }}>
            <option value="aws">AWS · DynamoDB</option>
            <option value="local">Local demo</option>
          </select>
        </label>
      </div>
      {cloud && <p className="text-sm text-slate-300">Saved surveys go to the AWS review queue.{" "}
        <Link className="font-semibold text-orange-300 hover:underline" to="/beneficiaries">Open Beneficiaries →</Link>
      </p>}
      <form key={revision} className="grid items-start gap-5 xl:grid-cols-3" onSubmit={save} autoComplete="off">
        <fieldset disabled={busy} className={panel + " min-w-0 xl:col-span-2"}>
          <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold">
            <House size={19} className="text-orange-300" /> Household details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-slate-300">
              Household code
              <input className={input} name="code" value={form.code} onChange={change}
                placeholder="HH-001" pattern="[Hh][Hh]-[0-9]{3,6}" maxLength={9}
                title="Use HH- followed by 3 to 6 digits, such as HH-001" required />
            </label>
            <label className="text-sm text-slate-300">
              Recipient username
              <input className={input} name="recipientUsername" value={form.recipientUsername} onChange={change}
                autoCapitalize="none" spellCheck={false} placeholder="e.g. winter_fox" required minLength={3} maxLength={30}
                pattern="[a-zA-Z][a-zA-Z0-9_\-]{2,29}" title="Start with a letter. Use letters, digits, underscores or hyphens." />
              <span className="mt-1 block text-xs text-slate-400">Use a public alias for review. No ID numbers or full names.</span>
            </label>
            <Choice label="Living conditions" name="shelter" options={["Sleeping outdoors", "Temporary shelter", "Permanent housing"]} form={form} onChange={change} />
            <Choice label="Monthly income (optional)" name="income" options={["Not recorded", "Below ₹5,000", "₹5,000–₹10,000", "Above ₹10,000"]} form={form} onChange={change} />
          </div>
          <SurveyLocation key={cloud ? "aws" : "local"} form={form} cloud={cloud}
            pending={locating} setPending={setLocating}
            onSelect={area => {
              setForm(current => ({ ...current, ...area }));
              setNotice(""); setError(""); setLookup("");
            }} />
          {cloud && <section key={"sms-" + form.code} className="mt-5 space-y-3 rounded-xl border border-slate-700 p-4 text-sm text-slate-300">
            <h3 className="font-semibold text-white">QR pass by SMS</h3>
            <label className="block">Recipient mobile number (India)
              <input className={input} name="mobile" type="tel" autoComplete="off" maxLength={18} placeholder="+91 or 10 digits" />
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="smsConsent" className="mt-1 accent-orange-400" />
              The recipient agrees to store this number in AWS and receive a pickup link when blankets are reserved.
            </label>
            <p className="text-xs text-slate-400">For a manual pass, leave both blank. Preview mode sends no messages.</p>
          </section>}
          {cloud && <label key={"check-" + form.code} className="mt-5 flex items-start gap-2 text-sm text-slate-300">
            <input type="checkbox" name="identityChecked" required className="mt-1 accent-orange-400" />
            I checked the recipient’s identity in person with their consent.
          </label>}
          <div className="mt-6 grid gap-4 border-t border-slate-800 pt-5 sm:grid-cols-2">
            {countFields.map(([name, label, min]) => (
              <label key={name} className="text-sm text-slate-300">
                {label}
                <input type="number" className={input} name={name} value={form[name]} min={min}
                  max={9999} step={1} required onChange={change} />
              </label>
            ))}
          </div>
          {invalidCounts && <p role="alert" className="mt-4 text-sm text-rose-300">Children and older adults together cannot exceed household size.</p>}
        </fieldset>

        <section className={panel}>
          <h2 className="flex items-center gap-2 font-semibold">
            <ClipboardCheck size={19} className="text-orange-300" /> Priority preview
          </h2>
          <p className="my-4 text-4xl font-bold tabular-nums text-orange-300" aria-live="polite">
            {invalidCounts ? "—" : score}<span className="text-lg text-slate-400"> / 100</span>
          </p>
          <dl className="space-y-2 text-sm text-slate-300">
            {breakdown.map(([factor, value]) => (
              <div key={factor} className="flex justify-between gap-3">
                <dt>{factor}</dt><dd className="tabular-nums">+{value}</dd>
              </div>
            ))}
          </dl>
          <p className="my-5 border-t border-slate-800 pt-4 text-sm text-slate-400">
            Sample weights only. An NGO reviewer must assess the request before any stock is reserved.
          </p>
          <button type="submit" disabled={busy || locating || invalidCounts || (!cloud && surveys === null)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-400 px-3 py-3 font-semibold text-slate-950 hover:bg-orange-300 disabled:opacity-50">
            <Plus size={18} /> {busy ? "Saving…" : cloud ? "Save to AWS" : "Save for review"}
          </button>
          {!cloud && surveys === null && <p role="alert" className="mt-3 text-sm text-rose-300">Local records could not be read. Check browser storage before saving.</p>}
          {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
          {notice && <p role="status" className="mt-3 text-sm text-emerald-300">{notice}</p>}
          {cloud && lookup && <Link className="mt-3 inline-block text-sm font-semibold text-orange-300 underline"
            to={"/lookup?code=" + encodeURIComponent(lookup)}>Verify {lookup} in AWS lookup →</Link>}
        </section>
      </form>

      {!cloud && <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Pending review · {pending?.length ?? "—"}</h2>
          <Link className="text-sm font-semibold text-orange-300 hover:underline" to="/beneficiaries?source=local">Review requests →</Link>
        </div>
        <p className="mt-1 text-sm text-slate-400">Saved in this browser only. Clearing site data removes these records.</p>
        <ul className="mt-3 divide-y divide-slate-800">
          {pending?.map((row) => (
            <li key={row.code} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <strong>{row.code}</strong>
              <span className="flex-1 text-slate-300">{row.recipientUsername && "@"+row.recipientUsername+" · "}{row.centre} · {row.requested} requested</span>
              <span className="font-medium text-orange-300">{row.score}/100</span>
              <button type="button" aria-label={"Remove " + row.code} onClick={() => remove(row.code)}
                className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-300">
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}

