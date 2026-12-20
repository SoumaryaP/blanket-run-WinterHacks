import { useState } from "react";
import { LocateFixed } from "lucide-react";

const input = "mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base text-white";

export default function SurveyLocation({ form, onSelect, pending, setPending, cloud }) {
  const [problem, setProblem] = useState("");
  function locate() {
    if (!navigator.geolocation) return setProblem("Location unavailable. Enter coordinates below.");
    setPending(true);
    setProblem("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPending(false);
      onSelect({ latitude: coords.latitude.toFixed(3), longitude: coords.longitude.toFixed(3), locationSource: "gps" });
    }, () => {
      setPending(false);
      setProblem("Could not get the device location. Allow location access or enter coordinates below.");
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }
  return (
    <section className="mt-5 space-y-3 rounded-xl border border-slate-700 bg-slate-950/40 p-4 text-sm text-slate-300">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-white">Survey location</h3>
        <button type="button" onClick={locate} disabled={pending}
          className="inline-flex items-center gap-2 rounded-lg border border-orange-400/50 px-3 py-2 text-orange-300 disabled:opacity-60">
          <LocateFixed size={16} /> {pending ? "Locating…" : "Use current location"}
        </button>
      </div>
      <p>Capture the location at the household or enter coordinates manually. Inventory will find the nearest pickup centre when you generate allocation.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {["latitude","longitude"].map((field,i) => (
          <label key={field}>{i ? "Longitude" : "Latitude"}
            <input type="number" step="any" required name={field} className={input} disabled={pending}
              min={i ? -180 : -90} max={i ? 180 : 90} value={form[field]}
              onChange={e => { setProblem(""); onSelect({ [field]: e.target.value, locationSource: "manual" }); }} />
          </label>
        ))}
      </div>
      <p aria-live="polite" className="text-orange-200">{problem || (form.locationSource === "gps" && "Location captured · Centre assignment pending")}</p>
      <label className="flex items-start gap-2">
        <input name="locationConsent" type="checkbox" required className="mt-1 accent-orange-400" />
        I have permission to save this location rounded to three decimals {cloud ? "in AWS" : "in this browser"} for allocation.
      </label>
    </section>
  );
}
