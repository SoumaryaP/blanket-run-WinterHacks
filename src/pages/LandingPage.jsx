import { Link } from "react-router";
import { ArrowRight, ArrowDown, ChartNoAxesCombined, ClipboardList, MapPinned, ScanLine, Plus, Sun, ArrowUp } from "lucide-react";
import Brand from "../components/Brand";

const steps = [
  [ClipboardList, "Survey a household", "Volunteers record family size, living conditions and how many blankets are needed."],
  [MapPinned, "Plan a nearby pickup", "The team reviews requests, matches families to centres and moves stock where it’s needed."],
  [ScanLine, "Verify the handover", "Staff scan the household’s QR pass, check the recipient and record the blankets handed out."]
];
const questions = [
  ["How can I get a blanket?", "Speak to a volunteer at a participating NGO. They can complete a household survey with you. After review, the team will confirm whether blankets are available and where to collect them."],
  ["How do I open my pickup pass?", "Open the full link shared by your distribution team. Save the QR image to your phone and show it at your assigned centre. Keep the link private. You don’t need a staff account."],
  ["What if I don’t have a phone?", "Speak to the volunteer who surveyed your household. The distribution team can help you access your backup pass and confirm your pickup centre."],
  ["Who can see campaign data?", "The dashboard is for signed-in staff. Reviewers can also review household requests and manage reservations. Public visitors cannot browse household records."]
];

export default function LandingPage({ signedIn }) {
  return <div className="br-home" id="home">
    <header className="br-top br-wrap">
      <a href="#home"><Brand /></a>
      <nav aria-label="About Blanket Run">
        <a href="#mission">Our mission</a><a href="#process">How it works</a><a href="#questions">FAQs</a>
      </nav>
      <Link className="br-btn br-dark" to={signedIn ? "/dashboard" : "/login"}>
        {signedIn ? "Dashboard" : "Staff sign in"} <ArrowRight size={17} />
      </Link>
    </header>
    <main>
      <section className="br-wrap br-hero" id="mission">
        <div className="br-copy">
          <div className="br-kicker"><Sun size={20} /> Winter relief 2026</div>
          <h1>Share warmth.<br/><em>Deliver hope.</em></h1>
          <p>Blanket Run helps local volunteers find families facing the cold, organise supplies and get blankets into their hands.</p>
          <div className="br-actions">
            <Link className="br-btn br-hot" to="/dashboard">Open dashboard <ArrowRight size={19}/></Link>
            <a href="#process">How it works <ArrowDown size={17}/></a>
          </div>
        </div>
        <img className="br-art" fetchPriority="high" width="1448" height="1086" src="/winter-handover.webp" alt="A volunteer hands folded blankets to an older woman by the Howrah Bridge."/>
      </section>
      <section id="process" className="br-steps" aria-label="How it works">
        <ol className="br-wrap">
          {steps.map(([Icon,title,body],i) => <li key={title}>
            <Icon size={32} strokeWidth={1.6}/>
            <div><small>STEP 0{i+1}</small><h2>{title}</h2><p>{body}</p></div>
          </li>)}
        </ol>
      </section>
      <section className="br-wrap br-faq" id="questions">
        <div><div className="br-kicker">FAQs</div><h2>Common questions</h2>
          <Link to="/analytics"><ChartNoAxesCombined size={18}/> Staff analytics <ArrowRight size={16}/></Link>
        </div>
        <div>{questions.map(([q,a]) => <details key={q}><summary>{q}<Plus size={19}/></summary><p>{a}</p></details>)}</div>
      </section>
    </main>
    <footer className="br-wrap"><Brand/><a href="#home">Back to top <ArrowUp size={15}/></a></footer>
  </div>;
}
