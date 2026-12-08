"use client";

import type { ReactNode } from "react";
import { CurrentUserProvider } from "./current-user-context";
import Footer from "./footer";
import Header from "./header";
import Sidebar from "./sidebar";
import StatusBar from "./status-bar";
import { StatusBarProvider } from "./status-context";

export default function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <CurrentUserProvider>
      <StatusBarProvider>
        <div className="min-h-screen bg-[var(--shell-bg)] transition-colors duration-200">
          <Sidebar />
          <div className="flex min-h-screen flex-col lg:pl-[276px]">
            <Header />
            <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
              {children}
            </main>
            <StatusBar />
            <Footer />
          </div>
        </div>
      </StatusBarProvider>
    </CurrentUserProvider>
  );
}
