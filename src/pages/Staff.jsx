import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowLeft, BadgeCheck, Check, ChevronRight, Copy, Eye, EyeOff, KeyRound, LockKeyhole,
  RefreshCw, Search, ShieldCheck, UserPlus, Users, X
} from "lucide-react";
import { changeStaff, createStaff, staffPage, temporaryPassword } from "../services/staff";
import "./staff.css";

const roles = [
  { name:"Volunteer", Icon:Users, text:"Submit surveys, look up a household and view stock." },
  { name:"Reviewer", Icon:BadgeCheck, text:"Also review households, manage stock and confirm QR pickups." }
];

function status(user) {
  if (!user.enabled) return "Disabled";
  return { CONFIRMED:"Active", FORCE_CHANGE_PASSWORD:"First sign-in", RESET_REQUIRED:"Reset required" }[user.status] || "Unconfirmed";
}

function Roles({value, onChange, disabled}) {
  return <fieldset disabled={disabled}>
    <legend>Access level</legend>
    {roles.map(({name, Icon, text})=><label key={name} className="team-role">
      <Icon size={21}/><span><b>{name}</b><small>{text}</small></span>
      <input type="radio" name="role" checked={value===name} value={name} onChange={()=>onChange(name)} />
    </label>)}
  </fieldset>;
}

function FirstLogin({result, close}) {
  const [visible,setVisible]=useState(false);
  const [copy,setCopy]=useState("");
  useEffect(()=>{
    const timer=setTimeout(close,120000);
    return ()=>clearTimeout(timer);
  },[close]);
  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(result.password);
      setCopy("Copied. Clear the clipboard after sharing privately.");
    } catch { setCopy("Reveal the password and copy it manually."); }
  }
  return <>
    <div className="team-emblem"><KeyRound size={24}/></div>
    <h2 id="team-title">{result.uncertain ? "Check the new account" : "Staff account created"}</h2>
    <p className="team-identity">{result.username}</p>
    {result.uncertain ? <p className="br-note" role="alert">{result.uncertain} Save the temporary password privately now. Check that creation succeeded before sharing it.</p>
      : result.roleUnconfirmed ? <p className="br-note" role="alert">The account was created. Check its role in the directory and assign Reviewer if needed.</p>
      : <p>Assigned role · {result.role}</p>}
    <label htmlFor="first-pass">Temporary password</label>
    <div className="team-pass">
      <input id="first-pass" type={visible ? "text" : "password"} value={result.password} readOnly autoComplete="off"/>
      <button type="button" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
      <button type="button" aria-label="Copy password" onClick={copyPassword}><Copy size={18}/></button>
    </div>
    <small role="status">{copy}</small>
    <p>Share this privately with the staff member. No invitation was sent. They have seven days to sign in and choose a new password.</p>
    <p className="team-muted">This password disappears when you close this window or after two minutes.</p>
    <button className="br-control br-fill" type="button" onClick={close}><Check size={16}/> Done</button>
  </>;
}

function AccountDialog({session,user,onClose}) {
  const dialog=useRef(null);
  const lock=useRef(false);
  const [name,setName]=useState("");
  const [role,setRole]=useState(user?.role || "Volunteer");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [result,setResult]=useState(null);
  const [confirm,setConfirm]=useState("");
  const closeButton=useRef(null);

  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{ if (result || confirm) closeButton.current?.focus(); },[result,confirm]);

  async function save(e) {
    e.preventDefault();
    if (lock.current) return;
    if (user && !confirm) { setConfirm("role"); return; }
    const username=name.trim().toLowerCase();
    setMessage("");
    if (!user && !globalThis.crypto?.getRandomValues) {
      setMessage("Use a secure browser to generate a password."); return;
    }
    const password=user ? null : temporaryPassword();
    lock.current=true;
    setBusy(true);
    try {
      if (!user) {
        const account=await createStaff(session,username,role,password);
        setResult({ ...account, role, password });
      } else {
        await changeStaff(session,user,confirm,confirm==="role" ? role : undefined);
        onClose(true,confirm==="role" ? user.username+" is now a "+role+". Ask them to sign out and back in." :
          user.username+(confirm==="disable"?" has been disabled.":" has been enabled."));
      }
    } catch (error) {
      if (!user && (!error.status || error.status>=500)) {
        setResult({username,password,uncertain:error.message});
      } else if (error.status===403 || (user && (error.status===409 || !error.status || error.status>=500))) {
        onClose(true,error.message);
      } else setMessage(error.message);
    } finally {
      setBusy(false);
      lock.current=false;
    }
  }

  const prompt=confirm==="disable" ? "Disable account" : confirm==="enable" ? "Enable account" : "Confirm role change";
  return <dialog className="team-dialog" aria-labelledby="team-title" ref={dialog}
    onCancel={e=>{ e.preventDefault(); if (!lock.current) onClose(Boolean(result)); }}>
    <button type="button" ref={closeButton} className="team-close" aria-label="Close" disabled={busy} onClick={()=>onClose(Boolean(result))}><X size={20}/></button>
    {result ? <FirstLogin result={result} close={onCloseAfterCreate}/> :
    <form onSubmit={save}>
      <div className="team-emblem">{user ? <ShieldCheck size={23}/> : <UserPlus size={23}/>}</div>
      <h2 id="team-title">{confirm ? prompt : user ? "Manage staff member" : "Add staff member"}</h2>
      {user ? <p className="team-identity">{user.username}</p> :
      <>
        <label htmlFor="staff-name">Username</label>
        <input id="staff-name" type="text" required pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,47}" minLength={3} maxLength={48}
          autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={busy}
          value={name} placeholder="e.g. volunteer01" onChange={e=>setName(e.target.value)}/>
        <small>3–48 characters. Start with a letter or number. Dots, hyphens and underscores are allowed. Saved in lowercase.</small>
      </>}
      {confirm ? <>
        <p>{confirm==="role" ? "Change access from "+user.role+" to "+role+"?" :
          confirm==="disable" ? "Block new sign-ins for this account? This keeps the account and its past work." :
          "Restore sign-in with the "+user.role+" role?"}</p>
        {confirm==="role" && <p>{roles.find(r=>r.name===role).text}</p>}
        {confirm==="disable" && <p>Previously issued tokens may still allow basic requests until they expire.</p>}
      </> : <>
        {user && !user.enabled ? <p>Current role · {user.role}. Enable this account before changing its role.</p>
          : <Roles value={role} onChange={setRole} disabled={busy}/>}
        {!user && <p className="team-muted">You’ll receive a temporary password to share privately. The staff member sets their own password on first sign-in.</p>}
      </>}
      {message && <p role="alert" className="br-note">{message}</p>}
      <div className="team-actions">
        <button type="button" className="br-control" disabled={busy} onClick={()=>confirm ? setConfirm("") : onClose(false)}>{confirm?"Back":"Cancel"}</button>
        {(!user || user.enabled || confirm) && <button type="submit" className={"br-control br-fill"+(confirm==="disable"?" team-danger":"")}
          disabled={busy || (user && !confirm && user.role===role)}>
          {busy ? "Saving…" : confirm ? prompt : user ? "Review change" : "Create account"}
        </button>}
      </div>
      {user && !confirm && <button type="button" disabled={busy} className="team-switch" onClick={()=>{setMessage("");setConfirm(user.enabled?"disable":"enable");}}>
        {user.enabled?"Disable account":"Enable account"}
      </button>}
    </form>}
  </dialog>;
  function onCloseAfterCreate() {
    onClose(true,result.uncertain ? "Check the account before retrying." :
      result.username+" created. New accounts may take a moment to appear.");
  }
}

function Directory({session}) {
  const [revision,setRevision]=useState(0);
  const [page,setPage]=useState({users:[]});
  const [query,setQuery]=useState("");
  const [role,setRole]=useState("");
  const [editor,setEditor]=useState(null);
  const [notice,setNotice]=useState("");
  const [cursor,setCursor]=useState("");
  const loading=page.revision!==revision || page.cursor!==cursor;
  useEffect(()=>{
    const controller=new AbortController();
    staffPage(session,cursor,controller.signal).then(data=>{
      if (controller.signal.aborted) return;
      setPage(prev=>{
        const merged = new Map((cursor?prev.users:[]).map(u=>[u.id,u]));
        for (const u of data.users) merged.set(u.id,u);
        return {...data,users:[...merged.values()],revision,cursor};
      });
    }).catch(error=>{
      if (!controller.signal.aborted) setPage({users:[],error:error.message,revision,cursor});
    });
    return ()=>controller.abort();
  },[cursor,revision,session]);
  function refresh(text="") {
    setNotice(text);
    setCursor("");
    setRevision(v=>v+1);
  }
  function close(reload, text) {
    setEditor(null);
    if (reload) refresh(text);
  }
  const visible=page.users.filter(u=>u.username.toLowerCase().includes(query.trim().toLowerCase())
      && (!role || (role==="Admin" ? u.admin : u.role===role)))
    .sort((a,b)=>a.username.localeCompare(b.username));
  return <div className="br-board team"><div className="br-inner">
    <header className="br-between">
      <div><div className="br-kicker"><ShieldCheck size={16}/> Administration</div><h1>Staff management</h1></div>
      <div className="br-tools">
        <button className="br-control" disabled={loading} onClick={()=>refresh()}><RefreshCw size={16} className={loading?"animate-spin":""}/>Refresh</button>
        <button className="br-control br-fill" disabled={loading || !!page.error} onClick={()=>setEditor({})}><UserPlus size={17}/>Add staff</button>
      </div>
    </header>
    {notice && <p role="status" className="team-notice">{notice}</p>}
    {page.error && <p role="alert" className="br-note">{page.error}</p>}
    <section className="br-panel team-panel">
      <div className="br-between">
        <h2>Team directory</h2>
        <div className="br-tools">
          <label className="team-search"><Search size={17}/><input type="search" aria-label="Search loaded accounts" placeholder="Search loaded accounts" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <select aria-label="Filter by access" value={role} onChange={e=>setRole(e.target.value)}>
            <option value="">All roles</option><option>Volunteer</option><option>Reviewer</option><option value="Admin">Staff admin</option>
          </select>
        </div>
      </div>
      <div className="team-head" aria-hidden="true"><span>Username</span><span>Access</span><span>Status</span><span/></div>
      <ul>{visible.map(u=><li className="team-row" key={u.id}>
        <div className="team-name"><span>{u.username.slice(0,2).toUpperCase()}</span><b>{u.username}{u.id===page.actor?" (you)":""}</b></div>
        <div className="team-badges">{u.admin && <span>Staff admin</span>}<span>{u.role}</span></div>
        <div className="team-status"><i className={!u.enabled?"ink":status(u)==="Active"?"teal":"gold"}/>{status(u)}</div>
        {u.admin || u.id===page.actor ? <span className="team-locked"><LockKeyhole size={14}/>Protected</span> :
          <button className="br-control" aria-label={"Manage "+u.username} disabled={loading} onClick={()=>setEditor({user:u})}>Manage <ChevronRight size={15}/></button>}
      </li>)}</ul>
      {loading && <p role="status">Loading staff…</p>}
      {!loading && !page.error && !visible.length && <p>No matching staff in the loaded accounts.</p>}
      {!page.error && <div className="br-between team-foot"><span>{visible.length} shown · {page.users.length} loaded</span>
        {page.next && <button className="br-control" disabled={loading} onClick={()=>setCursor(page.next)}>Load more</button>}
      </div>}
    </section>
    <p className="team-info"><LockKeyhole size={16}/> Staff administrators are protected. Only the AWS account operator can grant administrator access in Cognito.</p>
    {editor && <AccountDialog session={session} user={editor.user} onClose={close}/>}
  </div></div>;
}

export default function Staff({session, allowed}) {
  return allowed ? <Directory session={session}/> : <div className="br-board"><div className="br-inner">
    <h1>Staff management</h1><p>Staff administrator access is required. If you were just added, sign out and back in.</p>
    <Link className="br-panel-link" to="/dashboard"><ArrowLeft size={16}/>Return to dashboard</Link>
  </div></div>;
}
