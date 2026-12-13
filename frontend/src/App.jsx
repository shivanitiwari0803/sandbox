import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import ToastContainer from './components/ToastContainer';
import DashboardPage from './pages/DashboardPage';
import IdePage from './pages/IdePage';

function LoginPagePlaceholder() {
  return (
    <div className="min-h-full bg-[#181818] text-[#cccccc] flex items-center justify-center p-6">
      <div className="max-w-sm w-full rounded-lg bg-[#252526] border border-[#333333] p-6 space-y-4 text-center">
        <h1 className="text-sm font-semibold text-white">
          Authentication Required
        </h1>
        <p className="text-xs text-[#9d9d9d] leading-relaxed">
          Your session is missing or has expired. Sign in with Google to continue to your Sandbox projects.
        </p>
        <div className="flex items-center justify-center gap-2">
          <a
            href="/api/auth/google"
            className="inline-flex items-center justify-center px-4 py-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium"
          >
            Sign in with Google
          </a>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded bg-[#333337] hover:bg-[#3e3e42] text-[#cccccc] text-xs font-medium"
          >
            Back to Projects
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="h-full w-full bg-[#1e1e1e] text-[#cccccc]">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/login" element={<LoginPagePlaceholder />} />
          <Route path="/sandbox/:sandboxId" element={<IdePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </div>
    </BrowserRouter>
  );
}
