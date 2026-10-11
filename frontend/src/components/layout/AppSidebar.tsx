import React from 'react';
import {
  GraduationCap,
  Sparkles,
  MessageSquare,
  Calculator,
  ShieldCheck,
  BookOpen,
  Database,
  User,
  Settings,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  X
} from 'lucide-react';

export type NavItemId =
  | 'ai-assistant'
  | 'chat-history'
  | 'attendance'
  | 'eligibility'
  | 'academic-info'
  | 'knowledge-base'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'help';

interface AppSidebarProps {
  currentTab: NavItemId;
  onSelectTab: (tab: NavItemId) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
  unreadCount?: number;
  userRole?: 'student' | 'teacher';
  onToggleRole?: () => void;
}

interface NavItem {
  id: NavItemId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeCount?: number;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  currentTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  onSignOut,
  unreadCount = 3,
  userRole = 'student',
  onToggleRole,
}) => {
  const [showProfileMenu, setShowProfileMenu] = React.useState(false);
  const isTeacher = userRole === 'teacher';

  const mainNav: NavItem[] = [
    { id: 'ai-assistant', label: 'AI Assistant', icon: Sparkles, badge: 'RAG' },
    { id: 'chat-history', label: 'Chat History', icon: MessageSquare },
  ];

  const academicNav: NavItem[] = isTeacher
    ? [
        { id: 'academic-info', label: 'Academic Information', icon: BookOpen },
        { id: 'knowledge-base', label: 'Knowledge Base', icon: Database, badge: '124 Docs' },
      ]
    : [
        { id: 'attendance', label: 'Attendance Calculator', icon: Calculator },
        { id: 'eligibility', label: 'Eligibility Checker', icon: ShieldCheck },
        { id: 'academic-info', label: 'Academic Information', icon: BookOpen },
      ];

  const accountNav: NavItem[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (id: NavItemId) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const renderNavGroup = (title: string, items: NavItem[]) => (
    <div className="space-y-1 mb-5">
      {!isCollapsed && (
        <h4 className="px-3 text-[11px] font-semibold tracking-wider uppercase text-slate-400/90 mb-2">
          {title}
        </h4>
      )}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#2563EB] text-white shadow-xs font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                } ${isCollapsed ? 'justify-center px-2 py-2.5' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
                  }`}
                />
                {!isCollapsed && (
                  <span className="flex-1 text-left truncate">{item.label}</span>
                )}
                {!isCollapsed && item.badge && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">
                    {item.badge}
                  </span>
                )}
                {!isCollapsed && item.badgeCount !== undefined && item.badgeCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-600 text-white font-mono">
                    {item.badgeCount}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between select-none">
      {/* Top Header / Branding */}
      <div>
        <div
          className={`flex items-center justify-between p-4 pb-5 border-b border-slate-800/80 ${
            isCollapsed ? 'flex-col gap-3 px-2' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-blue-500 flex items-center justify-center text-white shadow-md shadow-blue-600/20 border border-blue-400/30 shrink-0">
              <GraduationCap className="w-6 h-6 stroke-[2.2]" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base tracking-tight text-white font-sans truncate">
                    CampusAssist
                  </span>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30 shrink-0">
                    MIT-WPU
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                  MIT-WPU Student Service Desk
                </p>
              </div>
            )}
          </div>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex text-slate-400 hover:text-white p-1.5 rounded-md hover:bg-slate-800 cursor-pointer transition-colors"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation list */}
        <div className="py-4 px-3 overflow-y-auto max-h-[calc(100vh-170px)]">
          {renderNavGroup('Main', mainNav)}
          {renderNavGroup('Academic', academicNav)}
          {renderNavGroup('Account', accountNav)}
        </div>
      </div>

      {/* Bottom Profile Card */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-900/60 relative">
        <div
          onClick={() => setShowProfileMenu(!showProfileMenu)}
          className={`flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer ${
            isCollapsed ? 'justify-center p-1.5' : ''
          }`}
          role="button"
          tabIndex={0}
        >
          {/* User Avatar */}
          <div className="relative shrink-0">
            <div className={`w-9 h-9 rounded-full ${isTeacher ? 'bg-gradient-to-tr from-purple-600 to-indigo-600' : 'bg-gradient-to-tr from-blue-600 to-indigo-600'} text-white font-bold text-xs flex items-center justify-center border border-blue-400/40 shadow-xs`}>
              {isTeacher ? 'FC' : 'AS'}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[#0F172A]" />
          </div>

          {!isCollapsed && (
            <div className="flex-1 min-w-0 text-left">
              <p className="text-xs font-semibold text-white truncate">
                {isTeacher ? 'Prof. Aarav Sharma' : 'Aarav Sharma'}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${isTeacher ? 'bg-purple-900/60 text-purple-300' : 'bg-blue-900/60 text-blue-300'} font-mono`}>
                  {isTeacher ? 'Faculty' : 'Student'}
                </span>
                <span className="text-[10px] text-slate-500 font-mono">· School of CS</span>
              </div>
            </div>
          )}

          {!isCollapsed && (
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                showProfileMenu ? 'rotate-180 text-white' : ''
              }`}
            />
          )}
        </div>

        {/* Profile Dropdown Menu */}
        {showProfileMenu && (
          <div
            className={`absolute bottom-full mb-2 bg-[#1E293B] border border-slate-700/80 rounded-xl shadow-xl p-1.5 z-50 text-xs ${
              isCollapsed ? 'left-2 w-52' : 'left-3 right-3'
            }`}
          >
            <div className="px-3 py-2 border-b border-slate-700 text-slate-300">
              <p className="font-semibold text-white">
                {isTeacher ? 'Prof. Aarav Sharma' : 'Aarav Sharma'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                {isTeacher ? 'faculty.cs@mitwpu.edu.in' : '1032210884@mitwpu.edu.in'}
              </p>
            </div>

            {onToggleRole && (
              <div className="p-1 border-b border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    onToggleRole();
                    setShowProfileMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 transition-colors font-semibold text-[11px] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
                    <span>Switch to {isTeacher ? 'Student Mode' : 'Teacher Mode'}</span>
                  </span>
                  <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-blue-500/30">
                    Role
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                handleNavClick('profile');
                setShowProfileMenu(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/60 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>View Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleNavClick('settings');
                setShowProfileMenu(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/60 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <div className="my-1 border-t border-slate-700" />
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(false);
                onSignOut();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/40 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out to Auth</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800 transition-all duration-300 ease-in-out shrink-0 z-30 ${
          isCollapsed ? 'w-[72px]' : 'w-64 xl:w-70'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Backdrop & Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 w-72 bg-[#0F172A] text-slate-200 z-50 transform transition-transform duration-300 ease-in-out lg:hidden ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </div>
    </>
  );
};
