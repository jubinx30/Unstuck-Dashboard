import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { RequireAdmin } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';
import AdminLoginScreen from './components/AdminLoginScreen';
import ApplicationsView from './components/ApplicationsView';
import ClientsView from './components/ClientsView';
import CliniciansView from './components/CliniciansView';
import CreateBookingModal from './components/CreateBookingModal';
import OverviewView from './components/OverviewView';
import PayoutsView from './components/PayoutsView';
import SessionsView from './components/SessionsView';
import SettingsView from './components/SettingsView';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import { useAdminCounts, usePlatformSettings } from './hooks/useAdminQueries';
import { useDebounce } from './hooks/useDebounce';

const TAB_META = {
  overview: {
    title: 'Clinical Operations Overview',
    subtitle: 'Real-time booking volume, clinician coverage, and onboarding queues.',
  },
  sessions: {
    title: 'Sessions & Bookings',
    subtitle: 'Manage upcoming appointments, reschedules, completions, and UPI refunds.',
  },
  clinicians: {
    title: 'Clinicians Directory',
    subtitle: 'Verify licences, adjust session fees, and manage open booking slots.',
  },
  applications: {
    title: 'Clinician Applications',
    subtitle: 'Review incoming Unstuck clinician requests and publish verified providers.',
  },
  clients: {
    title: 'Clients & Accounts',
    subtitle: 'View member care preferences, session counts, and account status.',
  },
  payouts: {
    title: 'Payouts & UPI Ledger',
    subtitle: 'Track gross bookings, platform commission, and direct clinician UPI settlements.',
  },
  settings: {
    title: 'Settings & Audit Log',
    subtitle: 'Platform fee configuration, safety banners, and administrative trail.',
  },
};

function DashboardShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const debouncedSearch = useDebounce(globalSearch, 300);

  const countsQuery = useAdminCounts();
  const settingsQuery = usePlatformSettings();

  const activeTab = location.pathname.replace(/^\//, '').split('/')[0] || 'overview';
  const meta = TAB_META[activeTab] || TAB_META.overview;

  const notify = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const badges = {
    upcomingSessions: countsQuery.data?.bookings?.confirmed ?? 0,
    pendingApps: countsQuery.data?.clinicians?.pending ?? 0,
    pendingPayouts: countsQuery.data?.payouts_pending ?? 0,
  };

  const commissionRate =
    settingsQuery.data?.commission_bps != null
      ? Math.round(settingsQuery.data.commission_bps / 100)
      : undefined;

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(path) => navigate(path)}
        badges={badges}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        userEmail={user?.email}
        onSignOut={signOut}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          title={meta.title}
          subtitle={meta.subtitle}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onQuickAction={() => setShowBookingModal(true)}
          commissionRate={commissionRate}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Routes>
            <Route path="/overview" element={<OverviewView />} />
            <Route
              path="/sessions"
              element={<SessionsView search={debouncedSearch} onNotify={notify} />}
            />
            <Route
              path="/clinicians"
              element={<CliniciansView search={debouncedSearch} onNotify={notify} />}
            />
            <Route
              path="/applications"
              element={<ApplicationsView onNotify={notify} />}
            />
            <Route
              path="/clients"
              element={<ClientsView search={debouncedSearch} onNotify={notify} />}
            />
            <Route
              path="/payouts"
              element={<PayoutsView search={debouncedSearch} onNotify={notify} />}
            />
            <Route path="/settings" element={<SettingsView onNotify={notify} />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </main>
      </div>

      <CreateBookingModal
        open={showBookingModal}
        onClose={() => setShowBookingModal(false)}
        onSuccess={(msg) => notify(msg)}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-md shadow-lg font-body text-[13px] font-bold flex items-center gap-2 ${
            toast.tone === 'error'
              ? 'bg-light-error text-light-on-error'
              : toast.tone === 'warning'
                ? 'bg-light-secondary-container text-light-on-secondary-container'
                : 'bg-light-primary text-light-on-primary'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AdminLoginScreen />} />
      <Route
        path="/*"
        element={
          <RequireAdmin>
            <DashboardShell />
          </RequireAdmin>
        }
      />
    </Routes>
  );
}
