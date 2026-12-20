import { useState } from "react";
import { auth } from "../services/auth";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { UserCog, LayoutDashboard, ChartNoAxesCombined, ClipboardList, Users, Search, LogOut, Boxes, ScanLine, Menu, X } from "lucide-react";
import Brand from "../components/Brand";

const links = [
  ["dashboard", "Dashboard", LayoutDashboard], ["analytics","Live analytics", ChartNoAxesCombined],
  ["survey","Survey",ClipboardList], ["beneficiaries","Beneficiaries",Users],
  ["inventory","Inventory",Boxes], ["verification","QR Verification",ScanLine], ["lookup","AWS lookup",Search]
];

export default function DashboardLayout({ session, staffMenu }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  function signOut() {
    if (session.hasPendingWrite() && !window.confirm(
      "AWS is still processing a change. If you sign out now, check its status before trying again."
    )) return;
    void auth.signOut();
    navigate("/", { replace: true });
  }
  return <div className="br-shell min-h-screen bg-slate-950 text-white">
    <aside className="br-side">
      <Link to="/" aria-label="Blanket Run home"><Brand/></Link>
      <button className="br-toggle" type="button" aria-controls="staff-nav" aria-expanded={open} onClick={()=>setOpen(!open)}>
        {open ? <X size={17}/> : <Menu size={17}/>} Menu
      </button>
      <nav aria-label="Staff workspace" id="staff-nav" className={open ? "br-expanded" : ""}>
        {links.map(([path,title,Icon]) => <NavLink onClick={()=>setOpen(false)} key={path} to={"/"+path}><Icon size={18}/>{title}</NavLink>)}
        {staffMenu && <NavLink onClick={()=>setOpen(false)} to="/staff"><UserCog size={18}/>Staff management</NavLink>}
      </nav>
      {session.memoryOnly && <p role="status" className="text-sm text-orange-200">Reloading will require sign-in.</p>}
      <button className="br-out" onClick={signOut}><LogOut size={17}/> Sign out</button>
    </aside>
    <main className="min-w-0"><Outlet/></main>
  </div>;
}


