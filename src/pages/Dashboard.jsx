import { useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight, ArrowRightLeft, Boxes, CalendarDays, ChartNoAxesCombined,
  ChevronRight, CircleCheck, Clock3, Download, HandHeart, Layers, MapPin, PackageOpen,
  Plus, RefreshCw, ScanLine, Warehouse
} from "lucide-react";
import { activityFor } from "../services/inventory";
import { useCampaign } from "../services/useCampaign";
import { totals, percent, number, recentDays, centreCsv } from "../utils/analytics";

const metrics = [
  ["received", "Net received", Boxes, "ink"],
  ["distributed", "Distributed", HandHeart, "teal"],
  ["reserved", "Reserved", Layers, "gold"],
  ["available", "Available", PackageOpen, "blue"]
];
const time = new Intl.DateTimeFormat("en-IN", { timeZone:"Asia/Kolkata", hour:"numeric", minute:"2-digit", second:"2-digit" });

function Stock({ total }) {
  const done = percent(total.distributed, total.received);
  const first = total.received ? total.distributed * 100 / total.received : 0;
  const second = total.received ? first + total.reserved * 100 / total.received : 0;
  return <section className="br-panel">
    <h2>Blanket status</h2><p>Share of net stock</p>
    <div className="br-ring-row">
      <div className="br-ring" style={{background:total.received ?
        "conic-gradient(var(--teal) " + first + "%,var(--gold) 0 " + second + "%,var(--blue) 0)" : "#e6edec"}}>
        <div><b>{total.received ? done+"%" : "—"}</b><span>Distributed</span></div>
      </div>
      <dl>{metrics.slice(1).map(([field,label,,color]) =>
        <div key={field}><dt><i className={color}/>{label}</dt><dd>{number(total[field])}</dd></div>)}</dl>
    </div>
    <Link className="br-panel-link" to="/inventory">Manage inventory <ArrowRight size={16}/></Link>
  </section>;
}

function Centres({centres, drill}) {
  const largest = Math.max(1,...centres.map(c=>c.received));
  return <section className="br-panel">
    <h2>Stock by centre</h2><p>Blankets after transfers</p>
    <div className="br-key">{metrics.slice(1).map(([field,label,,color]) =>
      <span key={field}><i className={color}/>{label}</span>)}</div>
    <div className="br-bars">
      {!centres.length && <Link className="br-panel-link" to="/inventory">Register a centre <ArrowRight size={15}/></Link>}
      {centres.map(c=><button key={c.id} onClick={()=>drill(c.id)} aria-label={"Filter by "+c.name+", "+c.distributed+" distributed, "+c.reserved+" reserved, "+c.available+" available"}>
        <span>{c.name}<b>{number(c.received)}</b></span>
        <span className="br-track">{metrics.slice(1).map(([field,label,,color]) =>
          <span key={field} title={label+": "+number(c[field])} className={color} style={{width:c[field]*100/largest+"%"}}/>)}</span>
      </button>)}
    </div>
  </section>;
}

function Activity({data,selected}) {
  const list = activityFor(data).filter((_,i) => !selected || [data.events[i].centre,data.events[i].destination].includes(selected));
  return <section className="br-panel">
    <div className="br-between"><h2>Recent activity</h2><Clock3 size={18}/></div>
    <p>From the latest 15 campaign events · IST</p>
    <ul className="br-history">
      {list.length === 0 && <li>No matching events yet.</li>}
      {list.map(e=><li key={e.id}><CircleCheck size={17}/><span><b>{e.event}</b>{e.centre}</span><time>{e.time}</time></li>)}
    </ul>
  </section>;
}

function Surveys({data, at}) {
  const [days,setDays] = useState(7);
  const s = data.surveys;
  if (!data.canEdit) return <div className="br-note">Survey analytics require reviewer access. Centre and inventory totals are available below.</div>;
  if (!s) return <div role="alert" className="br-note">Survey analytics unavailable. {data.surveyError}</div>;
  const bars = recentDays(s.daily, days, at);
  const max = Math.max(1,...bars.map(x=>x.count));
  const count = bars.reduce((sum,x)=>sum+x.count,0);
  const gap = Math.max(0, s.needed - totals(data.centres).available);
  return <>
    <dl className="br-metrics">
      {[[s.total,"Households surveyed"],[s.pending,"Pending review"],[s.approved,"Approved"],[data.served,"Households served"]].map(([value,label])=>
        <div key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>)}
    </dl>
    <div className="br-pair br-wide">
      <section className="br-panel">
        <div className="br-between"><h2>Survey activity</h2>
          <select aria-label="Survey period" value={days} onChange={e=>setDays(Number(e.target.value))}>
            {[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}
          </select>
        </div>
        <p>{number(count)} surveys submitted · IST</p>
        <div className="br-days">
          {bars.map(({day,label,count},i)=><div key={day} tabIndex={0} aria-label={label + ": " + count + " surveys"}>
            <div style={{height:count*100/max+"%"}}>{days === 7 && <b>{number(count)}</b>}<span>{label} · {count}</span></div>
            <small>{i % (days===7 ? 1 : days===14 ? 3 : 6)===0 ? label : ""}</small>
          </div>)}
        </div>
      </section>
      <section className="br-panel br-needs"><h2>Awaiting allocation</h2><p>Approved households without a reservation</p>
        <strong>{number(s.waiting)} <span>households</span></strong>
        <dl><div><dt>Blankets needed</dt><dd>{number(s.needed)}</dd></div>
        <div><dt>Campaign stock shortfall</dt><dd>{number(gap)}</dd></div></dl>
        <Link className="br-panel-link" to="/inventory">Plan allocation <ArrowRight size={16}/></Link>
      </section>
    </div>
  </>;
}

function Report({centres}) {
  const [sort, setSort] = useState("name");
  const rows = [...centres].sort((a,b)=>sort==="name" ? a.name.localeCompare(b.name) : b[sort]-a[sort]);
  function download() {
    const url=URL.createObjectURL(new Blob([centreCsv(rows)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;
    a.download="blanket-run-centres.csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="br-panel">
    <div className="br-between"><h2>Centre report</h2>
      <div className="br-tools">
        <select aria-label="Sort centres" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="name">Centre A–Z</option>
          {metrics.map(([key,label])=><option key={key} value={key}>{label} ↓</option>)}
        </select>
        <button className="br-control" onClick={download} disabled={!rows.length}><Download size={16}/> Export CSV</button>
      </div>
    </div>
    <div className="br-table"><table>
      <thead><tr>{["Centre","Net received","Distributed","Reserved","Available","Incoming","Outgoing"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(c=><tr key={c.id}><th>{c.name}</th>
        {["received","distributed","reserved","available","incoming","outgoing"].map(f=><td key={f}>{number(c[f])}</td>)}</tr>)}</tbody>
    </table></div>
    {!rows.length && <p>No centres registered.</p>}
  </section>;
}

export default function Dashboard({ session, analytics=false }) {
  const [filter,setFilter]=useState("");
  const { data, error, at, refresh, updating } = useCampaign(session,analytics);
  const selected = data?.centres.some(c=>c.id===filter) ? filter : "";
  const centres = data?.centres.filter(c=>!selected || c.id===selected) ?? [];
  const total = totals(centres);
  return <div className="br-board">
    <div className="br-inner">
      <header className="br-between">
        <div><div className="br-kicker"><CalendarDays size={15}/> Winter relief 2026</div>
          <h1>{analytics ? "Live analytics" : "Dashboard"}</h1>
        </div>
        <div className="br-tools">
          <button className="br-control" onClick={refresh} disabled={updating} title="Refresh data"><RefreshCw size={16} className={updating ? "animate-spin" : ""}/>Refresh</button>
          <Link className="br-control br-fill" to={analytics ? "/dashboard" : "/survey"}>{analytics ? <Warehouse size={17}/> : <Plus size={17}/>}{analytics ? "Dashboard" : "New survey"}</Link>
        </div>
      </header>
      <div className="br-sync" role="status"><i className={error || data?.surveyError || !data ? "gold" : "teal"}/>
        {error ? "Refresh failed" : updating ? "Updating" : data?.surveyError ? "Inventory only" : data ? "Live" : "Loading"}
        {at && " · Updated "+time.format(at)+" IST"} · Refreshes every 30s
      </div>
      {error && <p role="alert" className="br-note">{error} {data && "Showing the last successful update."}</p>}
      {data && <>
        {analytics && <Surveys data={data} at={at}/>}
        <div className="br-between">
          <h2>{analytics ? "Centre breakdown" : "Blanket inventory"}</h2>
          <label className="br-filter"><MapPin size={16}/><select aria-label="Filter by centre" value={selected} onChange={e=>setFilter(e.target.value)}>
            <option value="">All centres</option>{data.centres.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        </div>
        {!analytics && <dl className="br-metrics">
          {metrics.map(([key,label,Icon,color])=><div key={key}><dt><span className={color}><Icon size={18}/></span>{label}</dt><dd>{number(total[key])}</dd></div>)}
        </dl>}
        <div className="br-pair">
          <Stock total={total}/><Centres centres={centres} drill={id=>setFilter(selected===id?"":id)}/>
        </div>
        {analytics ? <Report centres={centres}/> : <div className="br-pair br-wide">
          <Activity data={data} selected={selected}/>
          <section className="br-panel br-shortcuts"><h2>Quick actions</h2>
            {[[ChartNoAxesCombined,"View live analytics","analytics"],[ScanLine,"Verify a pickup","verification"],[ArrowRightLeft,"Manage transfers","inventory"]].map(([Icon,title,path])=>
              <Link to={"/"+path} key={path}><Icon size={18}/>{title}<ChevronRight size={16}/></Link>)}
          </section>
        </div>}
      </>}
    </div>
  </div>;
}

