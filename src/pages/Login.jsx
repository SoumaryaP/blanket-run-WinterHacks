import { Link } from "react-router";
import Brand from "../components/Brand";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import { auth, configured } from "../services/auth";

const field = "block w-full rounded-xl border border-slate-700 bg-slate-950/60 py-3 pl-11 pr-12 text-base text-white outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-400/20";
const action = "flex w-full items-center justify-center gap-2 rounded-xl bg-orange-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-orange-300 disabled:opacity-60";

function StaffForm({ message }) {
  const [challenge, setChallenge] = useState(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const notice = error ?? message;

  async function login(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = values.get("password");
    if (challenge && password !== values.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    setVisible(false);
    setError("");
    form.reset();
    try {
      const next = await auth.signIn(values.get("username")?.trim(), password, challenge);
      if (next) setChallenge(next);
    } catch (err) {
      if (err.name === "NotAuthorizedException") {
        setChallenge(null);
        setError(challenge ? "The temporary session ended. Sign in again." : "Check your username and password and try again.");
      } else {
        setError(["TypeError", "TimeoutError", "AbortError"].includes(err.name)
          ? "Could not reach Cognito. Check your connection and retry." : err.message);
      }
      if (!challenge) form.elements.username.value = values.get("username");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form key={challenge ? "new" : "login"} onSubmit={login}>
      <h1 className="text-3xl font-bold tracking-tight">{challenge ? "Set a new password" : "Staff sign-in"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        {challenge ? "Use at least 12 characters with uppercase and lowercase letters, a number and a symbol."
          : "Use your NGO account to access Blanket Run."}
      </p>
      <fieldset disabled={busy} className="mt-7 space-y-5">
        {!challenge && <div>
          <label htmlFor="username" className="text-sm font-medium">Username</label>
          <div className="relative mt-2">
            <UserRound aria-hidden="true" size={18} className="absolute left-4 top-4 text-slate-400" />
            <input className={field} name="username" id="username" autoComplete="username"
              autoCapitalize="none" spellCheck={false} pattern=".*\S.*" required />
          </div>
        </div>}
        <div>
          <label htmlFor="password" className="text-sm font-medium">{challenge ? "New password" : "Password"}</label>
          <div className="relative mt-2">
            <LockKeyhole aria-hidden="true" size={18} className="absolute left-4 top-4 text-slate-400" />
            <input className={field} name="password" id="password" type={visible ? "text" : "password"}
              required minLength={challenge ? 12 : undefined} autoComplete={challenge ? "new-password" : "current-password"} />
            <button type="button" aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0 px-4 text-slate-400 hover:text-white">
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>
        {challenge && <label className="block text-sm font-medium">Confirm new password
          <input name="confirm" type={visible ? "text" : "password"} className={field.replace("pl-11", "pl-4") + " mt-2"} required autoComplete="new-password" />
        </label>}
        {notice && <p role="alert" className="text-sm leading-5 text-orange-200">{notice}</p>}
        <button type="submit" className={action}>
          {busy ? "Signing in…" : challenge ? "Save and sign in" : "Sign in"}
          {busy ? <LoaderCircle size={18} className="animate-spin" /> : <ArrowRight size={18} />}
        </button>
        {challenge && <button type="button" className="w-full text-sm text-orange-300"
          onClick={() => { setChallenge(null); setVisible(false); setError(""); }}>Start over</button>}
      </fieldset>
    </form>
  );
}

export default function Login({ state }) {
  return (
    <main className="br-signin grid min-h-dvh place-items-center bg-slate-950 px-5 py-10 text-slate-100">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-3 text-2xl font-bold tracking-tight">
          <Link to="/" aria-label="Back to Blanket Run home"><Brand /></Link>
        </div>
        <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-xl">
          <div aria-hidden="true" className="h-3 bg-orange-400" style={{
            backgroundImage: "repeating-linear-gradient(45deg,#7c2d1255 0 8px,transparent 8px 16px),repeating-linear-gradient(-45deg,#fff5 0 8px,transparent 8px 16px)",
          }} />
          <div className="p-6 sm:p-9">
            {!configured ? <p role="alert">Check frontend/.env.local and restart Vite.</p>
              : state.status === "restoring" ? <p role="status" className="flex items-center gap-3">
                <LoaderCircle size={20} className="animate-spin text-orange-400" /> Restoring your session…
              </p>
              : state.status === "offline" ? <div className="space-y-4">
                <p role="alert">Could not restore your session. Check your connection and try again.</p>
                <button className={action} onClick={auth.restore}>Retry</button>
                <button className="w-full text-sm text-orange-300" onClick={auth.signOut}>Sign out</button>
              </div> : <StaffForm message={state.message} />}
          </div>
        </section>
        <p className="mt-6 text-center text-sm text-slate-400"><Link className="hover:underline" to="/">← Back to home</Link></p>
      </div>
    </main>
  );
}

