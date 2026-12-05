import DashboardShell from "@/components/layout/dashboard-shell";

export default function InstitutionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
