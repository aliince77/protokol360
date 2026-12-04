import DashboardShell from "@/components/layout/dashboard-shell";

export default function ContactsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
