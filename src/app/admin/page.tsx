'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@/lib/db/types';
import { AdminPanel } from '@/components/admin/AdminPanel';
import { ArrowLeft, Shield } from 'lucide-react';

export default function AdminRoutePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data) => setUser(data.user || null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#090d16] text-zinc-900 dark:text-zinc-100">
      <header className="h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0c101a]/95 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center space-x-3">
          <Link
            href="/"
            className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center space-x-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Workspace</span>
          </Link>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <div className="flex items-center space-x-1.5 text-xs font-semibold">
            <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Admin Console</span>
          </div>
        </div>
        {!user && !loading && (
          <Link
            href="/login"
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
          >
            Admin Sign In
          </Link>
        )}
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-8">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-20 rounded-2xl bg-zinc-200 dark:bg-zinc-800/60" />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-zinc-200 dark:bg-zinc-800/60" />
              ))}
            </div>
          </div>
        ) : (
          <AdminPanel
            currentUser={user}
            onExitAdmin={() => {
              router.push('/');
            }}
          />
        )}
      </main>
    </div>
  );
}
