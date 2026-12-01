import { createClient } from "@/lib/supabase-browser";
// Client unique (même session que l'EspaceShell).
let c: ReturnType<typeof createClient> | null = null;
export const sb = () => (c ??= createClient());
