import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin – Book Me Again",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
