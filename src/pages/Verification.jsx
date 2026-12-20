import { useEffect, useRef, useState } from "react";
import QrScanner from "qr-scanner";

import {
  ScanLine,
  Camera,
  Upload,
  CheckCircle,
  XCircle,
  MapPin,
  ShieldCheck,
} from "lucide-react";


import {
  verifyQRCode,
  distributeBlankets,
} from "../services/verification";

export default function Verification({ session }) {
  const videoRef = useRef(null);
  const scannerRef = useRef(null);

  const requestIdRef = useRef(null);
  const lockRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);

  const [beneficiary, setBeneficiary] =
    useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [recipientChecked, setRecipientChecked] = useState(false);
  const [uncertain, setUncertain] = useState(false);

  // Release the camera when leaving the page.
  useEffect(() => {
    return () => {
      scannerRef.current?.destroy();
      scannerRef.current = null;
    };
  }, []);

  function stopScanner() {
    scannerRef.current?.destroy();
    scannerRef.current = null;
    setScanning(false);
  }

  async function handleQRCode(data) {
    if (lockRef.current) return;

    lockRef.current = true;

    stopScanner();

    setLoading(true);
    setError("");
    setSuccess("");
    setBeneficiary(null);
    setRecipientChecked(false);
    setUncertain(false);

    try {
      const result = await verifyQRCode(
        data,
        session
      );

      requestIdRef.current = crypto.randomUUID();

      setBeneficiary(result);
    } catch (err) {
      setError(err.message);
    } finally {
      lockRef.current = false;
      setLoading(false);
    }
  }

  async function startScanner() {
    if (scannerRef.current || lockRef.current) {
      return;
    }

    setError("");
    setSuccess("");
    setScanning(true);

    try {
      const scanner = new QrScanner(
        videoRef.current,

        (result) => {
          if (scannerRef.current === scanner) {
            handleQRCode(result.data);
          }
        },

        {
          preferredCamera: "environment",
          returnDetailedScanResult: true,
          highlightScanRegion: true,
          highlightCodeOutline: true,
        }
      );

      scannerRef.current = scanner;

      await scanner.start();
    } catch {
      stopScanner();

      setError(
        "Unable to access camera. Check camera permissions or upload a QR image."
      );
    }
  }

  async function uploadQRCode(event) {
    const file = event.target.files?.[0];

    if (!file || lockRef.current) return;

    event.target.value = "";

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const result = await QrScanner.scanImage(
        file,
        {
          returnDetailedScanResult: true,
        }
      );

      await handleQRCode(result.data);
    } catch {
      setError(
        "Could not detect a QR code in this image."
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirmDistribution() {
    if (
      !beneficiary ||
      !recipientChecked ||
      lockRef.current
    ) {
      return;
    }

    lockRef.current = true;

    setLoading(true);
    setError("");

    try {
      const result = await distributeBlankets(
        beneficiary,
        session,
        requestIdRef.current,
        recipientChecked
      );

      if (result.replay) {
        setSuccess(
          "This transaction was already recorded. Do not issue blankets a second time."
        );
      } else {
        setSuccess(
          `${beneficiary.quantity} blankets recorded for ${beneficiary.code}.`
        );
      }

      setBeneficiary(null);
      setRecipientChecked(false);
      setUncertain(false);
    } catch (err) {
      if (err.declined) {
        setError(
          "Distribution declined. Do not hand out blankets. " +
          err.message
        );

        setBeneficiary(null);
        setRecipientChecked(false);
        setUncertain(false);
      } else {
        setUncertain(true);

        setError(
          "Could not confirm the transaction. Do not issue blankets again. Retry the same request."
        );
      }
    } finally {
      lockRef.current = false;
      setLoading(false);
    }
  }

  function resetScanner() {
    stopScanner();

    setBeneficiary(null);
    setRecipientChecked(false);
    setSuccess("");
    setError("");
    setUncertain(false);

    requestIdRef.current = null;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 lg:p-10">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-orange-400">
            Winter Relief 2026
          </p>

          <h1 className="flex items-center gap-3 text-3xl font-bold">
            <ScanLine className="text-orange-400" />
            QR Verification
          </h1>

          <p className="mt-2 text-slate-400">
            Verify beneficiaries before distributing
            blankets.
          </p>
        </div>
      </div>

      {/* Scanner */}

      {!beneficiary && !success && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

          <h2 className="mb-5 text-xl font-semibold">
            Scan beneficiary QR
          </h2>

          <div
            className={
              scanning
                ? "mx-auto mb-5 max-w-md overflow-hidden rounded-xl"
                : "hidden"
            }
          >
            <video
              ref={videoRef}
              className="w-full"
              muted
              playsInline
            />
          </div>

          {!scanning ? (
            <div className="flex flex-wrap gap-4">

              <button
                disabled={loading}
                onClick={startScanner}
                className="flex items-center gap-2 rounded-lg bg-orange-400 px-5 py-3 font-semibold text-slate-950 hover:bg-orange-300 disabled:opacity-50"
              >
                <Camera size={20} />
                Start camera
              </button>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 px-5 py-3 hover:bg-slate-800">
                <Upload size={20} />
                Upload QR image

                <input
                  type="file"
                  accept="image/*"
                  disabled={loading}
                  onChange={uploadQRCode}
                  className="hidden"
                />
              </label>

            </div>
          ) : (
            <button
              onClick={stopScanner}
              className="rounded-lg bg-rose-500 px-5 py-3 font-semibold"
            >
              Stop camera
            </button>
          )}
        </section>
      )}

      {/* Loading */}

      {loading && (
        <p className="text-orange-300">
          Processing request…
        </p>
      )}

      {/* Error message */}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-rose-800 bg-rose-950/50 p-5 text-rose-300"
        >
          <XCircle className="shrink-0" />

          {error}
        </div>
      )}

      {/* Success message */}

      {success && (
        <section className="rounded-2xl border border-emerald-800 bg-emerald-950/40 p-6">

          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle size={30} />

            <h2 className="text-xl font-bold">
              Distribution recorded
            </h2>
          </div>

          <p className="mt-4 text-emerald-200">
            {success}
          </p>

          <button
            onClick={resetScanner}
            className="mt-5 rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-slate-950"
          >
            Scan next beneficiary
          </button>
        </section>
      )}

      {/* Beneficiary details */}

      {beneficiary && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

          <div className="flex items-center gap-3 text-emerald-400">
            <ShieldCheck size={28} />

            <h2 className="text-xl font-bold">
              {uncertain
                ? "Confirmation pending"
                : "Valid reservation"}
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">

            <Detail
              label="Household ID"
              value={beneficiary.code}
            />

            <Detail label="Recipient username" value={beneficiary.recipientUsername
              ? "@" + beneficiary.recipientUsername : "Use household record"} />

            <Detail
              label="Blankets required"
              value={beneficiary.requested}
            />

            <Detail
              label="Blankets reserved"
              value={beneficiary.quantity}
            />

          </div>

          <div className="mt-5 flex items-center gap-3 rounded-xl bg-slate-800 p-4">
            <MapPin className="text-orange-400" />

            <div>
              <p className="text-sm text-slate-400">
                Assigned distribution centre
              </p>

              <p className="text-lg font-semibold">
                {beneficiary.centreName}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-700 p-5 text-sm">
            <label className="flex items-start gap-3">
              <input name="recipientChecked" type="checkbox" disabled={loading || uncertain}
                checked={recipientChecked} onChange={event => setRecipientChecked(event.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-orange-400" />
              I checked the recipient in person and confirmed the pickup centre is {beneficiary.centreName}.
            </label>
            <p className="mt-3 text-slate-400">Wait for AWS confirmation before handing out blankets.</p>
          </div>

          <div className="mt-6 flex flex-wrap gap-4">

            <button
              onClick={confirmDistribution}
              disabled={!recipientChecked || loading}
              className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {uncertain
                ? "Retry same request"
                : `Confirm ${beneficiary.quantity} blankets`}
            </button>

            <button
              onClick={resetScanner}
              disabled={loading || uncertain}
              className="rounded-lg border border-slate-700 px-6 py-3 hover:bg-slate-800 disabled:opacity-40"
            >
              Cancel
            </button>

          </div>
        </section>
      )}
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-800 p-4">
      <p className="text-sm text-slate-400">
        {label}
      </p>

      <p className="mt-2 text-2xl font-bold">
        {value}
      </p>
    </div>
  );
}