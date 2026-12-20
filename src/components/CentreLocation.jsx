import { useEffect, useRef, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import { pointFor } from "../utils/geography";
import { findPlaces } from "../utils/placeSearch";
import CentreMap from "./CentreMap";

const input = "mt-2 block w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 p-3";
const blank = { latitude: "", longitude: "" };

export function Coordinates({ centre, centres }) {
  const point = pointFor(centre);
  const [location, setLocation] = useState({ latitude: point?.lat ?? "", longitude: point?.lon ?? "" });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const searchInput = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  function reset() {
    pending.current?.abort();
    setBusy(false);
    setResults([]);
    setMessage("");
  }

  function select(lat, lon, label) {
    pending.current?.abort();
    setBusy(false);
    setLocation({ latitude: lat.toFixed(6), longitude: lon.toFixed(6) });
    setMessage(label || "Pin set. Check the entrance before saving.");
    if (!label) setResults([]);
  }

  function start(message) {
    reset();
    setBusy(true);
    setLocation(blank);
    setMessage(message);
    pending.current = new AbortController();
    return pending.current.signal;
  }

  async function search() {
    const term = query.trim() || centre?.name || searchInput.current.form.elements.namedItem("name")?.value.trim();
    if (!term || term.length < 3) {
      setMessage("Type a place or street with its town or city.");
      searchInput.current.focus();
      return;
    }
    setQuery(term);
    const signal = start("Finding places…");
    try {
      const places = await findPlaces(term, AbortSignal.any([signal, AbortSignal.timeout(10000)]));
      if (signal.aborted) return;
      setBusy(false);
      if (!places.length) return setMessage("No match. Try a nearby landmark and city or tap the map.");
      setResults(places);
      if (places.length === 1) select(places[0].lat, places[0].lon, places[0].label);
      else setMessage("Choose a match to fill both coordinates.");
    } catch {
      if (signal.aborted) return;
      setBusy(false);
      setMessage("Search unavailable. Tap the map, use GPS or enter coordinates.");
    }
  }

  function locate() {
    if (!navigator.geolocation) return setMessage("GPS unavailable. Search for the place or tap the map.");
    const signal = start("Locating…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!signal.aborted) select(coords.latitude, coords.longitude);
    }, () => {
      if (signal.aborted) return;
      setBusy(false);
      setMessage("GPS unavailable. Search for the place or tap the map.");
    }, { timeout: 12000, enableHighAccuracy: true });
  }

  return (
    <div className="space-y-3">
      <label className="block" htmlFor="centre-search">Address or landmark</label>
      <div className="flex gap-2">
        <input type="search" id="centre-search" ref={searchInput} maxLength={180} autoComplete="off"
          className={input + " mt-0 flex-1"} placeholder="Place, city, state"
          value={query} onChange={e => { reset(); setQuery(e.target.value); setLocation(blank); }}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!busy) search();
            }
          }} />
        <button type="button" className="flex items-center gap-2 rounded-lg bg-sky-800 px-3 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          disabled={busy} onClick={search}><Search size={16}/>Find</button>
      </div>
      <p className="text-xs leading-5 text-slate-400">
        Find sends this address, or the centre name if blank, to Photon. Use public locations only.
      </p>
      <p role="status" className="text-sky-200 empty:hidden">{message}</p>
      {results.length > 1 && <ul className="divide-y divide-slate-800 overflow-hidden rounded-lg border border-slate-700">
        {results.map(({ id, label, lat, lon }) => (
          <li key={id}>
            <button type="button" className="w-full p-3 text-left hover:bg-slate-800 aria-pressed:bg-sky-950 aria-pressed:text-sky-200"
              aria-pressed={location.latitude === lat.toFixed(6) && location.longitude === lon.toFixed(6)}
              onClick={() => select(lat, lon, label)}>{label}</button>
          </li>
        ))}
      </ul>}
      <button type="button" disabled={busy} className="flex items-center gap-2 text-orange-300" onClick={locate}>
        <LocateFixed size={16}/>Use current location
      </button>
      <CentreMap centres={centres} onPick={select}
        lat={location.latitude === "" ? undefined : Number(location.latitude)}
        lon={location.longitude === "" ? undefined : Number(location.longitude)} />
      <p className="text-xs text-slate-300">Tap the map or drag the orange pin to fine-tune the location. Blue pins mark saved centres.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {["latitude","longitude"].map((key,i) => (
          <label key={key}>{i ? "Longitude" : "Latitude"}
            <input name={key} type="number" step="any" required min={i ? -180 : -90} max={i ? 180 : 90}
              className={input} value={location[key]} onChange={e => {
                reset();
                setLocation({ ...location, [key]: e.target.value });
              }} />
          </label>
        ))}
      </div>
    </div>
  );
}


export default function CentreLocation({ centres, save }) {
  const [id, setId] = useState("");
  const centre = centres.find(c => c.id === id) || centres[0];
  if (!centre) return <p>Register a centre first.</p>;
  function submit(e) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    save({ action: "MAP_CENTRE", centre: centre.id,
      latitude: Number(values.get("latitude")), longitude: Number(values.get("longitude")) });
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="block">Edit centre location
        <select className={input} value={centre.id} onChange={e => setId(e.target.value)}>
          {centres.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <Coordinates key={centre.id} centre={centre} centres={centres} />
      <p className="text-slate-400">New allocation previews use your changes. Existing reservations keep their assigned centre.</p>
      <button type="submit" className="rounded-lg bg-orange-400 px-4 py-3 font-semibold text-slate-950">Save centre location</button>
    </form>
  );
}
