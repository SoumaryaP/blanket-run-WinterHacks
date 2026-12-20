import { useState } from "react";

export default function TransferReport({ data }) {
  const [mode, setMode] = useState("all");
  const moves = data.transfers || [];
  const name = id => data.centres.concat(data.archivedCentres || []).find(c => c.id === id)?.name || id;
  const last = moves.find(m => m.batch !== "manual")?.batch;
  const rows = moves.filter(m => mode === "all" || m.batch === (mode === "latest" ? last : mode))
    .flatMap(m => m.sources.map(s => ({ date:new Date(m.at).toLocaleString("en-IN"),
      kind:m.batch === "manual" ? "Manual" : "Automatic", from:name(s.id), to:name(m.to), qty:s.qty })));
  function download() {
    const lines = [["Date","Type","From","To","Blankets"], ...rows.map(row => Object.values(row))];
    const csv = lines.map(line => line.map(v => '"' + String(v).replaceAll('"','""') + '"').join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    link.download = "blanket-transfers.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Transfer report</h2>
        <div className="flex flex-wrap gap-3 text-sm">
          <select aria-label="Transfer report filter" value={mode} onChange={e => setMode(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2">
            <option value="all">All recent transfers</option>
            <option value="latest">Latest automatic run</option>
            <option value="manual">Manual only</option>
          </select>
          <button type="button" onClick={download} disabled={!rows.length} className="text-orange-300 disabled:opacity-50">Download CSV</button>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-400">Latest 100 transfer records · Inventory changes only. Arrange physical transport separately.</p>
      {rows.length ? <>
        <p className="mt-4 font-semibold text-emerald-300">{rows.reduce((n,r)=>n+r.qty,0)} blankets transferred</p>
        <div className="mt-3 max-h-80 overflow-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="sticky top-0 bg-slate-800"><tr>{["Date","Type","From","To","Blankets"].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.map((r,i)=><tr className="border-b border-slate-800" key={i}>
              {Object.values(r).map((value,j)=><td key={j} className="p-3">{value}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </> : <p className="mt-4 text-sm">No matching transfers recorded yet.</p>}
    </section>
  );
}
