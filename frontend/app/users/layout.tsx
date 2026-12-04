import DashboardShell from "@/components/layout/dashboard-shell";

export default function UsersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
