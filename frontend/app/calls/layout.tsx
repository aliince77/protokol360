import DashboardShell from "@/components/layout/dashboard-shell";

export default function CallsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
