import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ToastContainer from './components/ToastContainer';
import DashboardPage from './pages/DashboardPage';
import IdePage from './pages/IdePage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="h-full w-full bg-[#1e1e1e] text-[#cccccc]">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/sandbox/:sandboxId" element={<IdePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastContainer />
      </div>
    </BrowserRouter>
  );
}
