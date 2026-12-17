import { lazy, Suspense } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { RequireRole } from "./auth/AuthContext";
import { AdminLayout, PublicLayout } from "./components/Layouts";
import { Spinner } from "./components/ui";
import ApplyPage from "./pages/ApplyPage";
import LoginPage from "./pages/LoginPage";
import StatusPage from "./pages/StatusPage";

// Staff pages are loaded on demand so candidates don't download the dashboard code.
const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const ApplicationsPage = lazy(() => import("./pages/ApplicationsPage"));
const ApplicationDetailPage = lazy(() => import("./pages/ApplicationDetailPage"));
const CertificatesPage = lazy(() => import("./pages/CertificatesPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));
const AuditPage = lazy(() => import("./pages/AuditPage"));

function NotFound() {
  return (
    <div className="p-10 text-center">
      <h1 className="text-2xl font-bold">This page doesn't exist</h1>
      <Link to="/" className="mt-3 inline-block font-semibold text-pine-700 underline-offset-4 hover:underline">Go to the application form</Link>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<div className="p-10 text-pine-700"><Spinner /></div>}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<ApplyPage />} />
        <Route path="/status" element={<StatusPage />} />
      </Route>
      <Route path="/hr/login" element={<LoginPage />} />
      <Route
        path="/hr"
        element={
          <RequireRole roles={["hr", "admin"]}>
            <AdminLayout />
          </RequireRole>
        }
      >
        <Route index element={<OverviewPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="applications/:id" element={<ApplicationDetailPage />} />
        <Route path="certificates" element={<CertificatesPage />} />
        <Route path="users" element={<RequireRole roles={["admin"]}><UsersPage /></RequireRole>} />
        <Route path="audit" element={<RequireRole roles={["admin"]}><AuditPage /></RequireRole>} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
