import DashboardShell from "@/components/layout/dashboard-shell";

export default function HelpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
