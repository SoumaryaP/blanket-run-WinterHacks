import TransferReport from "../components/TransferReport";
import CentreMap from "../components/CentreMap";
import CentreLocation, { Coordinates } from "../components/CentreLocation";
import { rankedCentres, pointFor } from "../utils/geography";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  ArrowRightLeft,
  Boxes,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCw,
  QrCode,
} from "lucide-react";



import AllocationPanel from "../components/AllocationPanel";

import { listCloudSurveys } from "../services/cloudSurvey";

import {
  activityFor,
  inventoryRequest,
  useInventory,
} from "../services/inventory";

// --------------------------------------------------
// Reusable styles
// --------------------------------------------------

const card =
  "rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6";

const input =
  "mt-2 block w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:outline-orange-400";

const primary =
  "rounded-lg bg-orange-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-50";

const secondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50";

// --------------------------------------------------
// Inventory actions
// --------------------------------------------------

const actions = [
  ["DONATE", "Donation", Plus],
  ["TRANSFER", "Transfer", ArrowRightLeft],
  ["RESERVE", "Reserve", PackageCheck],
  ["REGISTER", "Add centre", MapPin],
  ["MAP_CENTRE", "Centre location", MapPin],
];

const messages = {
  SEND_PASS: "Pass request processed",
  REGISTER: "Centre registered",
  REMOVE_CENTRE: "Centre removed",
  RESTORE_CENTRE: "Centre restored",
  MAP_CENTRE: "Centre location saved",
  DONATE: "Donation recorded",
  TRANSFER: "Transfer recorded",
  RESERVE: "Blankets reserved",
  RELEASE: "Reservation released",
};

// --------------------------------------------------
// Stock overview
// --------------------------------------------------

function CentreAction({ centre, save, disabled }) {
  const [confirming, setConfirming] = useState(false);
  const restore = centre.archived;
  const action = restore ? "RESTORE_CENTRE" : "REMOVE_CENTRE";
  const label = restore ? "Restore" : "Remove";
  if (!confirming) return (
    <button type="button" disabled={disabled} aria-label={label + " " + centre.name}
      className={"mt-2 text-xs font-semibold hover:underline disabled:opacity-50 " +
        (restore ? "text-sky-300" : "text-rose-300")} onClick={() => setConfirming(true)}>{label}</button>
  );
  const blocked = !restore && (centre.available > 0 || centre.reserved > 0);
  return (
    <div className="mt-2 w-52 whitespace-normal rounded-lg bg-slate-800 p-3 text-xs leading-5 text-slate-200">
      {blocked ? <p role="status">
        {centre.reserved > 0 && "Complete or release active reservations first. "}
        {centre.available > 0 && "Transfer available blankets to another centre. "}
        Both counts must reach zero.
      </p> : <p>{restore ? "Restore " : "Remove "}{centre.name}{restore
        ? " to the active list?" : " from the map and future allocations? History will be kept."}</p>}
      <div className="mt-2 flex gap-3">
        {!blocked && <button type="button" className="font-semibold text-orange-300" disabled={disabled}
          onClick={() => save({ action, centre: centre.id })}>Confirm {label.toLowerCase()}</button>}
        <button type="button" onClick={() => setConfirming(false)}>{blocked ? "Close" : "Cancel"}</button>
      </div>
    </div>
  );
}

function Stock({ data, save, disabled }) {
  const { centres, archivedCentres = [], canEdit } = data;
  const supported = Array.isArray(data.archivedCentres);
  const mapped = centres.filter(pointFor).length;
  const sum = (field) =>
    centres.concat(archivedCentres).reduce(
      (total, centre) => total + centre[field],
      0
    );

  const statistics = [
    ["donated", "Received", "text-white"],
    ["available", "Available", "text-emerald-400"],
    ["reserved", "Reserved", "text-sky-400"],
    ["distributed", "Distributed", "text-orange-400"],
  ];

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          Blankets by centre
        </h2>

        <span className="text-sm text-slate-400">
          {centres.length}{" "}
          {centres.length === 1 ? "centre" : "centres"}
        </span>
      </div>

      {/* Inventory statistics */}

      <div className="my-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {statistics.map(([key, label, color]) => (
          <div
            key={key}
            className="rounded-xl border border-slate-700/50 bg-slate-800/60 p-4"
          >
            <p className="text-sm text-slate-400">
              {label}
            </p>

            <p
              className={
                "mt-2 text-3xl font-bold tabular-nums sm:text-4xl " +
                color
              }
            >
              {sum(key)}
            </p>
          </div>
        ))}
      </div>

      {/* Centre inventory table */}

      {centres.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="py-3 text-left">
                  Centre
                </th>

                {[
                  "Donated",
                  "In",
                  "Out",
                  "Available",
                  "Reserved",
                  "Distributed",
                ].map((label) => (
                  <th key={label} className="pl-5">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {centres.map((centre) => (
                <tr
                  key={centre.id}
                  className="border-t border-slate-800"
                >
                  <th className="min-w-32 py-4 text-left font-medium">
                    {centre.name}

                    <span className="mt-1 block text-xs text-slate-400">
                      {centre.type === "Both"
                        ? "Collection + Distribution"
                        : centre.type}
                      {pointFor(centre) ? " · Mapped" : " · Location needed"}
                    </span>
                    {canEdit && supported && <CentreAction centre={centre} save={save} disabled={disabled} />}
                  </th>

                  <td>{centre.donated}</td>

                  <td>{centre.incoming}</td>

                  <td>{centre.outgoing}</td>

                  <td className="font-semibold text-emerald-400">
                    {centre.available}
                  </td>

                  <td className="text-sky-400">
                    {centre.reserved}
                  </td>

                  <td className="text-orange-400">
                    {centre.distributed}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-4 text-xs text-slate-400">
            In and Out represent transfers between centres.
            Received counts donations only once.
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-400">
          No centres registered yet. Register your first
          collection or distribution centre.
        </p>
      )}
      {canEdit && !supported && <p className="mt-3 text-sm text-amber-200">
        Update the inventory backend to Step 32 to enable centre removal.
      </p>}
      {archivedCentres.length > 0 && (
        <details className="mt-4 rounded-xl border border-slate-700 p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Removed centres ({archivedCentres.length})</summary>
          <p className="mt-2 text-xs text-slate-400">Campaign totals include donations and handovers at these centres.</p>
          {archivedCentres.map(site => (
            <div key={site.id} className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
              <span>{site.name} · {site.donated} donated · {site.distributed} distributed</span>
              {canEdit && <CentreAction centre={site} save={save} disabled={disabled} />}
            </div>
          ))}
        </details>
      )}
      {mapped > 0 && <div className="mt-6">
        <h3 className="mb-3 font-semibold">Centre map · {mapped} of {centres.length} mapped</h3>
        <CentreMap centres={centres} />
      </div>}
    </section>
  );
}

// --------------------------------------------------
// QR passes open on the recipient device.
const delivery = {
  PREVIEW: "Preview · SMS off", LEGACY: "Manual pass", NO_MOBILE: "Manual pass · no SMS contact",
  FAILED: "SMS failed", SENDING: "SMS submission pending · check SNS before retrying",
  PENDING: "SMS pending", ACCEPTED: "SMS accepted by AWS", UNKNOWN: "SMS status unknown · check SNS",
};

function PassDelivery({ household, enabled, save }) {
  const status = household.smsState || "LEGACY";
  const retry = enabled && ["PENDING","FAILED","PREVIEW"].includes(status);
  return <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
    <span className="text-slate-300">{delivery[status]}</span>
    {retry && <button className={secondary} type="button"
      onClick={() => save({action:"SEND_PASS", code:household.code, reservation:household.reservation})}>Send SMS</button>}
    {status !== "ACCEPTED" && <a className="text-orange-300 underline" target="_blank" rel="noopener noreferrer"
      href={"https://blanket-run-pickup-pass.amplify.app/#pass=" + encodeURIComponent(household.reservation)}>Open backup pass</a>}
  </div>;
}

function ReservationsForm({
  session,
  households,
  centres,
  save,
}) {
  const [rows, setRows] = useState(null);

  const [error, setError] = useState("");

  const [code, setCode] = useState("");

  const [location, setLocation] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    listCloudSurveys(session, controller.signal)
      .then((all) => {
        if (controller.signal.aborted) return;

        // Exclude already assigned households.
        const assigned = new Set(
          households.map((household) => household.code)
        );

        const eligible = all
          .filter(
            (row) =>
              row.status === "APPROVED" &&
              row.requested > 0 &&
              !assigned.has(row.code)
          )
          .sort(
            (a, b) =>
              b.score - a.score ||
              a.createdAt.localeCompare(b.createdAt) ||
              a.code.localeCompare(b.code)
          );

        setRows(eligible);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      });

    return () => controller.abort();
  }, [session, households]);

  if (error) {
    return (
      <p role="alert" className="text-rose-400">
        {error}
      </p>
    );
  }

  if (!rows) {
    return (
      <p className="text-slate-400">
        Loading approved households…
      </p>
    );
  }

  if (rows.length === 0) {
    return (
      <p className="text-slate-400">
        No approved households are awaiting reservations.{" "}
        <Link
          to="/beneficiaries"
          className="text-orange-400 hover:underline"
        >
          Review beneficiaries →
        </Link>
      </p>
    );
  }

  const row =
    rows.find((item) => item.code === code) ||
    rows[0];

  const choices = centres.filter(
    (centre) => centre.type !== "Collection"
  );

  const ranked = rankedCentres(row, choices);
  const selected = choices.find(centre => centre.id === location) ||
    ranked.find(centre => centre.available >= row.requested) || ranked[0] || choices[0];

  const enough =
    selected?.available >= row.requested;

  function handleReservation(event) {
    event.preventDefault();

    if (!enough) return;

    save({
      action: "RESERVE",
      centre: selected.id,
      code: row.code,
      qty: row.requested,
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={handleReservation}
    >
      <label className="block">
        Approved household

        <select
          className={input}
          name="code"
          value={row.code}
          onChange={(event) => {
            setCode(event.target.value);
            setLocation("");
          }}
        >
          {rows.map((item) => (
            <option
              key={item.code}
              value={item.code}
            >
              {item.code}{item.recipientUsername && " · @" + item.recipientUsername} · {item.centre} · Score{" "}
              {item.score} · {item.requested} requested
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-xs text-slate-400">
            Priority score
          </p>

          <p className="mt-1 text-2xl font-bold text-orange-400">
            {row.score}/100
          </p>
        </div>

        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-xs text-slate-400">
            Blankets requested
          </p>

          <p className="mt-1 text-2xl font-bold text-white">
            {row.requested}
          </p>
        </div>
      </div>

      <label className="block">
        Distribution centre

        <select
          className={input}
          name="centre"
          value={selected?.id || ""}
          onChange={(event) =>
            setLocation(event.target.value)
          }
        >
          {choices.map((centre) => (
            <option
              key={centre.id}
              value={centre.id}
            >
              {centre.name} · {centre.available} available
            </option>
          ))}
        </select>
      </label>

      {!enough && (
        <p className="text-sm text-amber-300">
          Choose a distribution centre with at least{" "}
          {row.requested} blankets available.
        </p>
      )}

      <button
        type="submit"
        className={primary}
        disabled={!enough}
      >
        Reserve {row.requested} for {row.code}
      </button>
    </form>
  );
}

// --------------------------------------------------
// Donation and transfer form
// --------------------------------------------------

function Movement({ action, centres, save }) {
  const transfer = action === "TRANSFER";

  const choices = centres.filter(
    (centre) =>
      transfer || centre.type !== "Distribution"
  );

  const [from, setFrom] = useState(
    choices[0]?.id || ""
  );

  const centre = choices.find(
    (item) => item.id === from
  );

  if (!centre) {
    return (
      <p className="text-slate-400">
        Add a collection centre to receive donations.
      </p>
    );
  }

  if (transfer && centres.length < 2) {
    return (
      <p className="text-slate-400">
        Add a second centre to transfer blankets.
      </p>
    );
  }

  function handleMovement(event) {
    event.preventDefault();

    const values = new FormData(event.currentTarget);

    const quantity = Number(values.get("qty"));

    const payload = {
      action,
      centre: from,
      qty: quantity,
    };

    if (transfer) {
      payload.destination =
        values.get("destination");
    }

    save(payload);
  }

  return (
    <form
      className="space-y-4"
      onSubmit={handleMovement}
    >
      <label className="block">
        {transfer ? "From" : "Receiving centre"}

        <select
          className={input}
          name="centre"
          value={from}
          onChange={(event) =>
            setFrom(event.target.value)
          }
        >
          {choices.map((item) => (
            <option
              key={item.id}
              value={item.id}
            >
              {item.name} · {item.available} available
            </option>
          ))}
        </select>
      </label>

      {transfer && (
        <label className="block">
          Destination centre

          <select
            className={input}
            name="destination"
            key={from}
            required
          >
            {centres
              .filter((item) => item.id !== from)
              .map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.name}
                </option>
              ))}
          </select>
        </label>
      )}

      <label className="block">
        Number of blankets

        <input
          name="qty"
          className={input}
          type="number"
          min="1"
          max={
            transfer
              ? Math.min(100000, centre.available)
              : 100000
          }
          step="1"
          placeholder="e.g. 40"
          required
        />
      </label>

      {transfer && (
        <p className="text-sm text-slate-400">
          Record a transfer only after the destination
          confirms receipt.
        </p>
      )}

      <button
        type="submit"
        className={primary}
        disabled={transfer && !centre.available}
      >
        {transfer
          ? "Record transfer"
          : "Record donation"}
      </button>
    </form>
  );
}

// --------------------------------------------------
// Inventory editor
// --------------------------------------------------

function Editor({ data, session, save }) {
  const [action, setAction] = useState(
    data.centres.length ? "DONATE" : "REGISTER"
  );

  function registerCentre(event) {
    event.preventDefault();

    const values = new FormData(event.currentTarget);

    save({
      action: "REGISTER",
      name: values.get("name").trim(),
      latitude: Number(values.get("latitude")),
      longitude: Number(values.get("longitude")),
      type: values.get("type"),
    });
  }

  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">
        Update inventory
      </h2>

      {/* Action tabs */}

      <div className="my-5 flex flex-wrap gap-2">
        {actions.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={action === key}
            onClick={() => setAction(key)}
            className={
              secondary +
              " aria-pressed:border-orange-400 aria-pressed:bg-orange-400/10 aria-pressed:text-orange-300"
            }
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Centre registration */}

      {action === "REGISTER" ? (
        <form
          className="space-y-4"
          onSubmit={registerCentre}
        >
          <label className="block">
            Centre name

            <input
              className={input}
              name="name"
              required
              minLength={2}
              maxLength={60}
              placeholder="e.g. Howrah"
            />
          </label>

          <label className="block">
            Centre type

            <select
              className={input}
              name="type"
            >
              <option value="Both">
                Collection + Distribution
              </option>

              <option value="Collection">
                Collection only
              </option>

              <option value="Distribution">
                Distribution only
              </option>
            </select>
          </label>

          <Coordinates centres={data.centres} />

          <button
            type="submit"
            className={primary}
          >
            Register centre
          </button>
        </form>
      ) : action === "MAP_CENTRE" ? (
        data.routingVersion === 2 && data.pickupMode === "QR" ? <CentreLocation centres={data.centres} save={save} />
          : <p>Deploy Step 29 to save centre coordinates.</p>
      ) : action === "RESERVE" ? (
        <ReservationsForm
          session={session}
          households={data.households}
          centres={data.centres}
          save={save}
        />
      ) : (
        <Movement
          key={action}
          action={action}
          centres={data.centres}
          save={save}
        />
      )}
    </section>
  );
}

// --------------------------------------------------
// Active reservations
// --------------------------------------------------

function Holds({ data, save }) {
  const active = data.households.filter(
    (household) =>
      household.status === "RESERVED"
  );

  function release(household, name) {
    if (!window.confirm("Return " + household.qty + " blankets from " + household.code + " to " + name + "?")) return;
    save({
      action: "RELEASE",
      code: household.code,
      centre: household.centre,
      qty: household.qty,
      reservation: household.reservation,
    });
  }

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Active reservations
        </h2>

        <span className="rounded-full bg-orange-400/10 px-3 py-1 text-sm font-semibold text-orange-400">
          {active.length}
        </span>
      </div>

      {active.length === 0 && (
        <p className="mt-4 text-sm text-slate-400">
          Reserve blankets for an approved household
          to see it here.
        </p>
      )}

      <ul className="divide-y divide-slate-800">
        {active.map((household) => {
          const centre = data.centres.find(
            (item) =>
              item.id === household.centre
          );

          const centreName =
            centre?.name || household.centre;

          return (
            <li
              key={household.code}
              className="py-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">

                {/* Household information */}

                <div>
                  <h3 className="text-base font-bold text-white">
                    {household.code}
                  </h3>

                  <p className="mt-1 font-medium text-orange-400">
                    {household.qty} blankets reserved
                  </p>

                  <p className="mt-2 flex items-center gap-1 text-sm text-slate-400">
                    <MapPin size={15} />
                    {centreName}
                  </p>
                </div>

                {/* Reservation actions */}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondary}
                    onClick={() =>
                      release(household, centreName)
                    }
                  >
                    Release
                  </button>
                  <Link to="/verification" className={primary + " inline-flex items-center gap-2"}>
                    <QrCode size={17} /> Verify and distribute
                  </Link>
                </div>
              </div>

              <PassDelivery household={household} enabled={data.smsEnabled} save={save} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// --------------------------------------------------
// Recent inventory activity
// --------------------------------------------------

function RecentActivity({ data }) {
  const activity = activityFor(data);

  return (
    <section className={card + " self-start"}>
      <h2 className="text-lg font-semibold">
        Recent activity
      </h2>

      {activity.length === 0 && (
        <p className="mt-3 text-sm text-slate-400">
          Stock changes will appear here.
        </p>
      )}

      <ul className="mt-3 divide-y divide-slate-800">
        {activity.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-2 w-2 shrink-0 rounded-full bg-orange-400" />

              <div>
                <p className="font-medium text-white">
                  {item.event}
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  {item.centre}
                </p>
              </div>
            </div>

            <time className="text-xs text-slate-400">
              {item.time} IST
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}

// --------------------------------------------------
// Main Inventory page
// --------------------------------------------------

export default function Inventory({ session }) {
  const { data, error, refresh } =
    useInventory(session);

  const [busy, setBusy] = useState(false);

  const [allocationBusy, setAllocationBusy] =
    useState(false);

  const [notice, setNotice] = useState("");

  const [problem, setProblem] = useState("");

  const [retry, setRetry] = useState(null);

  const lock = useRef(false);

  const working = busy || allocationBusy;

  // ------------------------------------------------
  // Save inventory changes to AWS
  // ------------------------------------------------

  async function save(change) {
    if (lock.current || allocationBusy || data.routingVersion !== 2 || data.pickupMode !== "QR") return;
    if (data.smsEnabled && !change.requestId && ["RESERVE","SEND_PASS"].includes(change.action) &&
        !window.confirm("Continue? A paid SMS will be requested if this household opted in.")) return;

    const request = change.requestId
      ? change
      : {
          ...change,
          requestId: crypto.randomUUID(),
        };

    lock.current = true;

    setBusy(true);
    setNotice("");
    setProblem("");

    try {
      const result = await inventoryRequest(
        session,
        request
      );

      setRetry(null);

      if (result.smsState) {
        setNotice((messages[request.action] || "Updated") + " · " + (delivery[result.smsState] || "Check SMS status"));
      } else if (result.replay) {
        setNotice(
          "This transaction was already recorded in AWS. Do not repeat the physical transaction."
        );
      } else {
        setNotice(
          messages[request.action] + " in AWS."
        );
      }

      refresh();
    } catch (err) {
      setProblem(err.message);

      // Retain the same request ID if the network
      // failed before receiving confirmation.

      if (!err.declined) {
        setRetry(request);
      } else {
        setRetry(null);
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  // ------------------------------------------------
  // Automatic allocation callback
  // ------------------------------------------------

  function handleAllocationFinish(message, failed) {
    if (failed) {
      setProblem(message);
      setNotice("");
    } else {
      setNotice(message);
      setProblem("");
    }

    refresh();
  }

  // ------------------------------------------------
  // Refresh inventory
  // ------------------------------------------------

  function reset() {
    setProblem("");
    setNotice("");
    setRetry(null);

    refresh();
  }

  // ------------------------------------------------
  // Page layout
  // ------------------------------------------------

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 lg:p-10">

      {/* Header */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-orange-400">
            Winter relief 2026 · AWS
          </p>

          <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
            <Boxes className="text-orange-400" />
            Inventory
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Manage donations, stock, allocations and
            household reservations.
          </p>
        </div>

        <button
          type="button"
          className={secondary}
          disabled={working}
          onClick={reset}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>

      {/* Success notification */}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-800 bg-emerald-950/50 p-4 text-emerald-300"
        >
          {notice}
        </div>
      )}

      {/* Error notification */}

      {(problem || error) && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-rose-800 bg-rose-950/50 p-4 text-rose-300"
        >
          <p>{problem || error}</p>

          {retry && (
            <>
              <p className="text-sm">
                The transaction could not be
                confirmed. Retry the same request
                or refresh and check recent activity
                before submitting it again.
              </p>

              <button
                type="button"
                className={secondary}
                disabled={working}
                onClick={() => save(retry)}
              >
                Retry same request
              </button>
            </>
          )}
        </div>
      )}

      {/* Loading indicators */}

      {busy && (
        <p
          role="status"
          className="text-orange-400"
        >
          Saving inventory to AWS…
        </p>
      )}

      {allocationBusy && (
        <p
          role="status"
          className="text-orange-400"
        >
          Processing automatic allocation…
        </p>
      )}

      {!data && !error && (
        <div className={card}>
          <p className="text-slate-400">
            Loading inventory from AWS…
          </p>
        </div>
      )}

      {data && (
        <>
          {/* Stock overview */}

          <Stock data={data} save={save} disabled={working || !!retry} />
          {data.canEdit && <p className="text-sm text-orange-200">
            {data.routingVersion !== 2 || data.pickupMode !== "QR" ? "Deploy Step 29 before editing inventory or allocating stock." :
              data.smsEnabled ? "Live SMS · Reservations send paid pickup links to consenting recipients." :
              "SMS preview · No texts will be sent. Open a backup pass under Active reservations."}
          </p>}

          {/* Permission status */}

          {!data.canEdit && (
            <div className="rounded-xl border border-amber-800 bg-amber-950/40 p-4 text-amber-300">
              View-only access. A member of the
              Reviewers group can update stock.
            </div>
          )}

          {/* Automatic priority allocation */}

          {data.canEdit && (
            <fieldset
              disabled={working || !!retry || data.routingVersion !== 2 || data.pickupMode !== "QR"}
              className="min-w-0"
            >
              <AllocationPanel
                session={session}
                setBusy={setAllocationBusy}
                onFinish={handleAllocationFinish}
              />
            </fieldset>
          )}

          {data.canEdit && <TransferReport data={data} />}
          {/* Inventory controls and activity */}

          <div
            className={
              "grid gap-6 " +
              (data.canEdit
                ? "xl:grid-cols-[1.3fr_1fr]"
                : "")
            }
          >
            {data.canEdit && (
              <fieldset
                disabled={working || !!retry || data.routingVersion !== 2 || data.pickupMode !== "QR"}
                className="min-w-0 space-y-6 text-sm disabled:opacity-60"
              >
                <Editor
                  data={data}
                  session={session}
                  save={save}
                />

                <Holds
                  data={data}
                  save={save}
                />
              </fieldset>
            )}

            <RecentActivity data={data} />
          </div>
        </>
      )}
    </div>
  );
}