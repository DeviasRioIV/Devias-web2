// Builds the data behind the email preview / test mail in the panel: the
// renewals that need attention RIGHT NOW (ignoring what was already sent), or a
// few made-up ones when there is nothing to show yet, so the design can always be seen.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Renewal } from "../renewals";
import type { DigestInput, DigestItem } from "./emailTemplate";
import { toDigestItem } from "./plan";

/** Today's date in Argentina as YYYY-MM-DD (the server runs in UTC). */
const todayArgentina = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function sampleItems(): DigestItem[] {
  const today = todayArgentina();
  const base = { id: "00000000-0000-0000-0000-000000000000", clientName: "Cliente de ejemplo", currency: "USD" };
  return [
    { ...base, name: "midominio.com.ar", categoryLabel: "Dominio", provider: "NIC Argentina", dueOn: addDays(today, -3), daysRemaining: -3, state: "overdue", cost: 1500, currency: "ARS", renewalUrl: "https://nic.ar" },
    { ...base, name: "Hosting principal", categoryLabel: "Hosting", provider: "Hostinger", dueOn: addDays(today, 7), daysRemaining: 7, state: "due_soon", cost: 84, renewalUrl: "https://example.com/renovar" },
    { ...base, name: "Certificado SSL", categoryLabel: "Certificado SSL", clientName: null, provider: "Sectigo", dueOn: addDays(today, 15), daysRemaining: 15, state: "due_soon", cost: null, renewalUrl: null },
  ];
}

export async function buildPreviewDigest(
  supabase: SupabaseClient,
  opts: { recipientName: string | null; isMember: boolean; baseUrl: string; test: boolean },
): Promise<{ input: DigestInput; usedSample: boolean }> {
  const { data } = await supabase
    .from("renewals_overview")
    .select("*")
    .in("alert_state", ["overdue", "due_soon"])
    .order("due_on")
    .limit(8)
    .returns<Renewal[]>();
  const real = (data ?? []).map(toDigestItem);
  return {
    usedSample: real.length === 0,
    input: {
      recipientName: opts.recipientName,
      isMember: opts.isMember,
      fallback: false,
      test: opts.test,
      baseUrl: opts.baseUrl,
      items: real.length > 0 ? real : sampleItems(),
    },
  };
}
