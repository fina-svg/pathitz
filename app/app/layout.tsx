import "./app.css";
import AppShell from "@/components/app/AppShell";

export const metadata = { title: "PATHITZ — Application" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
