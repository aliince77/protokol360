"use client";

import type { ReactNode } from "react";
import { CurrentUserProvider } from "./current-user-context";
import Header from "./header";
import Sidebar from "./sidebar";

export default function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <CurrentUserProvider>
      <div className="min-h-screen bg-slate-50">
        <Sidebar />
        <div className="min-h-screen lg:pl-[276px]">
          <Header />
          <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </CurrentUserProvider>
  );
}
