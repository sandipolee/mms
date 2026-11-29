'use client';

import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Receipt,
  BarChart3,
  Settings,
  GraduationCap,
  Menu,
  X,
} from 'lucide-react';
import { api } from './api';
import Dashboard from './components/Dashboard';
import Students from './components/Students';
import Receipts from './components/Receipts';
import Reports from './components/Reports';
import ReceiptPrintModal from './components/ReceiptPrintModal';
import SettingsModal from './components/SettingsModal';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'receipts', label: 'Receipts & Fees', icon: Receipt },
  { id: 'reports', label: 'Reports & Classes', icon: BarChart3 },
];

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [navState, setNavState] = useState({});
  const [settings, setSettings] = useState({});
  const [classes, setClasses] = useState([]);
  const [mobileMenu, setMobileMenu] = useState(false);

  const [printReceipt, setPrintReceipt] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState(null);

  function notify(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }

  async function loadBootData() {
    const [s, c] = await Promise.all([api.getSettings(), api.getClasses()]);
    setSettings(s);
    setClasses(c);
  }

  useEffect(() => {
    loadBootData();
  }, []);

  function navigate(target, state = {}) {
    setPage(target);
    setNavState(state);
    setMobileMenu(false);
  }

  async function handlePrintReceipt(id) {
    try {
      const full = await api.getReceipt(id);
      setPrintReceipt(full);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleCollectFeeForMonth(studentId, month) {
    const student = await api.getStudent(studentId);
    navigate('receipts', {
      tab: 'generate',
      preselectedStudent: student,
      preselectedMonth: month,
    });
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar (Desktop) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900">
              MMS Portal
            </h1>
            <p className="truncate text-[11px] font-medium text-slate-500">
              PG • LKG • UKG • Class 1
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <Settings className="h-4 w-4 text-slate-400" />
            School Settings
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Topbar */}
        <header className="no-print flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-extrabold text-slate-900">MMS Portal</span>
          </div>
          <button
            onClick={() => setMobileMenu(!mobileMenu)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileMenu && (
          <div className="no-print border-b border-slate-200 bg-white p-3 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    page === item.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={() => {
                setMobileMenu(false);
                setSettingsOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600"
            >
              <Settings className="h-4 w-4" />
              School Settings
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {page === 'dashboard' && (
            <Dashboard
              settings={settings}
              onNavigate={navigate}
              onPrintReceipt={handlePrintReceipt}
            />
          )}

          {page === 'students' && (
            <Students
              settings={settings}
              classes={classes}
              initialOpenNew={navState.openNew}
              onClearInitialFlag={() => setNavState({})}
              onCollectFee={(student) =>
                navigate('receipts', { tab: 'generate', preselectedStudent: student })
              }
              onPrintReceipt={handlePrintReceipt}
              notify={notify}
            />
          )}

          {page === 'receipts' && (
            <Receipts
              settings={settings}
              classes={classes}
              initialTab={navState.tab || 'generate'}
              preselectedStudent={navState.preselectedStudent}
              preselectedMonth={navState.preselectedMonth}
              onClearPreselect={() => setNavState({ tab: 'generate' })}
              onPrintReceipt={handlePrintReceipt}
              notify={notify}
            />
          )}

          {page === 'reports' && (
            <Reports
              settings={settings}
              classes={classes}
              initialTab={navState.tab || 'dues'}
              onClassesUpdated={loadBootData}
              onCollectFeeForMonth={handleCollectFeeForMonth}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* Printable Receipt Modal */}
      {printReceipt && (
        <ReceiptPrintModal
          receipt={printReceipt}
          settings={settings}
          onClose={() => setPrintReceipt(null)}
        />
      )}

      {/* School Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSaved={setSettings}
          notify={notify}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`no-print fixed right-5 bottom-5 z-50 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
