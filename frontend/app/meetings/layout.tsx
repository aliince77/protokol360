import DashboardShell from "@/components/layout/dashboard-shell";

export default function MeetingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
