import type { Metadata } from "next";
import EspaceShell from "@/components/espace/EspaceShell";

export const metadata: Metadata = {
  title: "Mon espace – Book Me Again",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <EspaceShell>{children}</EspaceShell>;
}
