import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { HeartHandshake } from "lucide-react";

export default function PickupPass({ id }) {
  const canvas = useRef(null);
  const valid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
  function download() {
    const link = document.createElement("a");
    link.download = "Blanket-Run-pass.png";
    link.href = canvas.current.toDataURL("image/png");
    link.click();
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-950 p-5 text-center text-white">
      <section className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6">
        <p className="flex items-center justify-center gap-2 font-semibold text-orange-300"><HeartHandshake /> Blanket Run</p>
        <h1 className="my-5 text-2xl font-bold">Blanket pickup pass</h1>
        {valid ? <>
          <QRCodeCanvas ref={canvas} value={"BR1:" + id} size={800} marginSize={4} level="H"
            className="mx-auto rounded-xl" style={{width:"100%",height:"auto"}} />
          <p className="my-5 text-sm text-slate-300">Show this pass to the volunteer at your centre. Keep the QR private. The volunteer will check the reservation.</p>
          <button type="button" className="w-full rounded-xl bg-orange-400 p-3 font-semibold text-slate-950" onClick={download}>Save QR image</button>
        </> : <p role="alert">This pass link is incomplete. Contact the distribution team.</p>}
      </section>
    </main>
  );
}
