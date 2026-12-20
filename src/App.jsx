import PickupPass from "./pages/PickupPass";
import { lazy, Suspense, useSyncExternalStore } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router";
import { auth } from "./services/auth";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import SurveyLookup from "./pages/SurveyLookup";
import Login from "./pages/Login";
import LandingPage from "./pages/LandingPage";
import "./portal.css";

const Survey = lazy(() => import("./pages/Survey"));
const Beneficiaries = lazy(() => import("./pages/Beneficiaries"));
const Staff = lazy(() => import("./pages/Staff"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Verification = lazy(() => import("./pages/Verification"));

export default function App() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot);
  const { pathname, hash } = useLocation();
  if (hash.startsWith("#pass=")) return <PickupPass id={hash.slice(6)} />;
  if (pathname === "/") return <LandingPage signedIn={state.status === "ready"} />;
  // Render sign-in in place to retain protected deep links and lookup queries.
  if (state.status !== "ready") return <Login state={state} />;
  const { session } = state;
  return (
    <Suspense fallback={<p role="status" className="min-h-screen bg-slate-950 p-8 text-white">Loading page…</p>}>
      <Routes>
        <Route element={<DashboardLayout session={session} staffMenu={state.staffMenu} />}>
          <Route path="staff" element={<Staff session={session} allowed={state.staffMenu} />} />
          <Route path="dashboard" element={<Dashboard session={session} />} />
          <Route path="analytics" element={<Dashboard session={session} analytics />} />
          <Route path="inventory" element={<Inventory session={session} />} />
          <Route path="survey" element={<Survey session={session} />} />
          <Route path="beneficiaries" element={<Beneficiaries session={session} />} />
          <Route path="lookup" element={<SurveyLookup session={session} />} />
          <Route path="verification" element={<Verification session={session} />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}


