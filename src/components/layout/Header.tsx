'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ResearchProject, User, UserNotification } from '@/lib/db/types';
import {
  FolderGit2,
  Sparkles,
  Plus,
  Power,
  Moon,
  Sun,
  Menu,
  X,
  Search,
  ChevronDown,
  User as UserIcon,
  LogOut,
  Settings,
  LogIn,
  Bell,
  Shield,
  CheckCheck,
} from 'lucide-react';

interface HeaderProps {
  currentProject: ResearchProject | null;
  projects: ResearchProject[];
  onSelectProject: (id: string) => void;
  onOpenNewProjectModal: () => void;
  user?: User | null;
  aiAssistanceEnabled?: boolean;
  onToggleAiAssistance?: () => void;
  onOpenChat?: () => void;
  onOpenSearch?: () => void;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  onOpenUserPanel?: () => void;
  onOpenPreferences?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenAuthModal?: () => void;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentProject,
  projects,
  onSelectProject,
  onOpenNewProjectModal,
  user,
  aiAssistanceEnabled = true,
  onToggleAiAssistance,
  onOpenChat,
  onOpenSearch,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
  onOpenUserPanel,
  onOpenPreferences,
  onOpenAdminPanel,
  onOpenAuthModal,
  onLogout,
}) => {
  const [isDark, setIsDark] = useState<boolean>(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState<boolean>(false);
  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsDark(document.documentElement.classList.contains('dark'));
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    fetch('/api/user/notifications', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      })
      .catch(() => {});
  }, [user]);

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/user/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(0);
      }
    } catch {}
  };

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('rp_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('rp_theme', 'light');
    }
  };

  return (
    <header className="h-16 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#0c101a]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between sticky top-0 z-40 transition-colors">
      {/* Left: Mobile trigger, Brand & Project Selector */}
      <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden transition-colors"
            aria-label="Toggle navigation"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}

        <Link href="/landing" className="flex items-center space-x-2.5 shrink-0 group">
          <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center text-white dark:text-zinc-950 shadow-xs ring-1 ring-zinc-900/10 dark:ring-zinc-100/20">
            <span className="font-mono text-xs font-bold tracking-tight">RI</span>
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight leading-none">
                Research Intelligence
              </span>
              <span className="text-[10px] font-mono uppercase bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-1.5 py-0.2 rounded border border-blue-200/60 dark:border-blue-800/60 font-semibold">
                OS
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono mt-0.5 leading-none">
              Academic Inquiry & Evidence SaaS
            </p>
          </div>
        </Link>

        <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 hidden md:block" />

        {/* Project Selector */}
        <div className="hidden md:flex items-center space-x-2">
          <div className="relative flex items-center">
            <FolderGit2 className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-2.5 pointer-events-none" />
            <select
              value={currentProject?.id || ''}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="Active research project"
              className="text-xs font-medium bg-zinc-100/90 dark:bg-zinc-900/90 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 border border-zinc-200/90 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg pl-8 pr-7 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 max-w-[220px] lg:max-w-[290px] truncate transition-all appearance-none cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} {p.isDemo ? '(Demo)' : ''}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute right-2 pointer-events-none" />
          </div>

          <button
            onClick={onOpenNewProjectModal}
            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 transition-colors cursor-pointer"
            title="Create New Research Project"
            aria-label="Create New Research Project"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: Search, Admin Shortcut, AI Toggle, Notifications, Theme & Profile */}
      <div className="flex items-center space-x-1.5 sm:space-x-2.5 shrink-0">
        {onOpenSearch && (
          <button
            onClick={onOpenSearch}
            className="hidden xl:flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            title="Search Academic Literature"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search papers...</span>
          </button>
        )}

        {/* Admin Console Shortcut (Only for ADMIN role) */}
        {user?.role === 'ADMIN' && onOpenAdminPanel && (
          <button
            onClick={onOpenAdminPanel}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-950 transition-colors cursor-pointer"
            title="Open Platform Administration Console"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Admin</span>
          </button>
        )}

        {onToggleAiAssistance && (
          <button
            onClick={onToggleAiAssistance}
            title={
              aiAssistanceEnabled
                ? 'AI Assistance Active: Click to pause AI Copilot'
                : 'AI Assistance Paused: Click to enable AI Copilot'
            }
            aria-label={`AI Assistance is ${aiAssistanceEnabled ? 'On' : 'Off'}`}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-mono rounded-lg border transition-all cursor-pointer ${
              aiAssistanceEnabled
                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-800/60'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <Power className={`w-3.5 h-3.5 ${aiAssistanceEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'}`} />
            <span className="font-semibold text-[11px]">AI: {aiAssistanceEnabled ? 'ON' : 'OFF'}</span>
          </button>
        )}

        {onOpenChat && (
          <button
            onClick={onOpenChat}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 text-xs font-semibold rounded-lg shadow-xs transition-all cursor-pointer"
            title="Launch Research AI Copilot"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 dark:text-amber-500" />
            <span className="hidden sm:inline">Research AI</span>
          </button>
        )}

        {/* Notifications Bell (Real DB-backed user notifications) */}
        {user && (
          <div className="relative">
            <button
              onClick={() => {
                setIsNotifOpen((prev) => !prev);
                setIsUserMenuOpen(false);
              }}
              className="relative p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#0f1422] rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xl py-2 z-50 text-xs">
                <div className="px-3.5 py-2 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center space-x-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3 h-3" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-center text-zinc-500">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-3.5 py-2.5 ${!n.read ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''}`}
                      >
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{n.title}</p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">{n.message}</p>
                        <p className="text-[10px] font-mono text-zinc-400 mt-1">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Theme Switcher */}
        <button
          onClick={toggleTheme}
          className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Profile Menu / Sign In */}
        <div className="relative">
          {user ? (
            <div className="relative">
              <button
                onClick={() => {
                  setIsUserMenuOpen(!isUserMenuOpen);
                  setIsNotifOpen(false);
                }}
                className="flex items-center space-x-2 pl-2 pr-2.5 py-1 rounded-lg border border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-900/80 transition-all cursor-pointer"
                aria-label="Researcher profile menu"
                aria-expanded={isUserMenuOpen}
              >
                <div className="w-6 h-6 rounded-md bg-blue-600 flex items-center justify-center text-white text-[11px] font-bold font-mono">
                  {user.name
                    ? user.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .substring(0, 2)
                        .toUpperCase()
                    : 'U'}
                </div>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 max-w-[100px] truncate hidden sm:inline">
                  {user.name.split(' ')[0]}
                </span>
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </button>

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-[#0f1422] rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xl py-2 z-50 text-xs">
                  <div className="px-3.5 py-2 border-b border-zinc-100 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{user.name}</p>
                      <span
                        className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded font-semibold ${
                          user.role === 'ADMIN'
                            ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {user.role || 'USER'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5">{user.institution || user.email}</p>
                  </div>

                  <div className="py-1">
                    {onOpenUserPanel && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenUserPanel();
                        }}
                        className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center space-x-2.5 cursor-pointer"
                      >
                        <UserIcon className="w-4 h-4 text-blue-500" />
                        <span>Researcher Workspace</span>
                      </button>
                    )}

                    {onOpenPreferences && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenPreferences();
                        }}
                        className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center space-x-2.5 cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-zinc-400" />
                        <span>Profile & Settings</span>
                      </button>
                    )}

                    {user.role === 'ADMIN' && onOpenAdminPanel && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenAdminPanel();
                        }}
                        className="w-full px-3.5 py-2 text-left text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center space-x-2.5 font-medium cursor-pointer"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Admin Console</span>
                      </button>
                    )}
                  </div>

                  <div className="border-t border-zinc-100 dark:border-zinc-800/80 pt-1">
                    {onLogout && (
                      <button
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center space-x-2.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={onOpenAuthModal}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
