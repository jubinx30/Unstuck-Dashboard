const NAV_ITEMS = [
  { id: 'overview', path: '/overview', label: 'Overview', icon: 'dashboard' },
  { id: 'sessions', path: '/sessions', label: 'Sessions', icon: 'calendar_today', badgeKey: 'upcomingSessions' },
  { id: 'clinicians', path: '/clinicians', label: 'Clinicians', icon: 'psychology' },
  { id: 'applications', path: '/applications', label: 'Applications', icon: 'verified_user', badgeKey: 'pendingApps' },
  { id: 'clients', path: '/clients', label: 'Clients', icon: 'group' },
  { id: 'payouts', path: '/payouts', label: 'Payouts & UPI', icon: 'payments', badgeKey: 'pendingPayouts' },
  { id: 'settings', path: '/settings', label: 'Settings & Logs', icon: 'tune' },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  badges,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  userEmail,
  onSignOut,
}) {
  const initials = userEmail ? userEmail.slice(0, 2).toUpperCase() : 'AD';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-light-on-surface/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-light-surface-container-lowest border-r border-light-outline-variant/40 transition-all duration-200 shrink-0 ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-[252px]'
        } ${mobileOpen ? 'translate-x-0 w-[252px]' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-light-outline-variant/35 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                spa
              </span>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="font-headline text-[22px] leading-none text-light-on-surface block">
                  Unstuck
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-primary font-semibold">
                  Admin Console
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex w-8 h-8 rounded-md items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">
              {collapsed ? 'chevron_right' : 'chevron_left'}
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden w-8 h-8 rounded-md inline-flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container-low"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const badgeCount = item.badgeKey ? Number(badges?.[item.badgeKey] || 0) : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.path);
                  onCloseMobile();
                }}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex items-center gap-3 px-3 py-2.5 rounded-md text-left transition-colors relative ${
                  isActive
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[20px] shrink-0"
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {!collapsed && (
                  <span className="font-body text-[14px] font-medium flex-1 truncate">{item.label}</span>
                )}
                {!collapsed && badgeCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-light-on-primary/20 text-light-on-primary'
                        : 'bg-light-surface-container text-light-primary'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
                {collapsed && badgeCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Operator Card */}
        <div className="p-3 border-t border-light-outline-variant/35 shrink-0 flex flex-col gap-2">
          <div
            className={`flex items-center gap-2.5 p-2 rounded-md bg-light-surface-container-low ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-body text-[13px] font-bold text-light-on-surface truncate">Admin</p>
                <p className="font-mono text-[11px] text-light-outline truncate" title={userEmail || ''}>
                  {userEmail || 'Signed in'}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title={collapsed ? 'Sign out' : undefined}
            className={`flex items-center gap-2 px-3 py-2 rounded-md font-body text-[13px] font-semibold text-light-on-surface-variant hover:bg-light-error-container/50 hover:text-light-on-error-container transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
