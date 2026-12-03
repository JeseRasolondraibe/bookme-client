import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { isAdminEmail } from "@/lib/admin/server";

export const metadata: Metadata = {
  title: "Book Me Again",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// Tout visiteur qui n'est pas connecté avec un email admin voit une vraie 404.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { data } = await (await createClient()).auth.getUser();
  if (!data.user?.email_confirmed_at || !isAdminEmail(data.user.email)) notFound();
  return children;
}
