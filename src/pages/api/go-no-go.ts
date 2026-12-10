// Go/No-Go landing form endpoint.
//
// Same flow as /api/contact (validate with Zod -> insert into Supabase
// `contacts` -> fire the webhook and the notification email), with two differences:
//   - the `signals` column is set HERE, never taken from the browser: every row
//     coming from this form carries GO_NO_GO_SIGNAL, so the team can tell where
//     the lead came from.
//   - the phone is optional and free-text (one field, country code included), while
//     `contacts.phone_country` / `contacts.phone` are NOT NULL. We store '' in
//     `phone_country` and the typed text in `phone`, so no schema change is needed.
import type { APIRoute } from "astro";
import { z } from "zod";
import { sendContactEmail } from "../../lib/contactEmail";
import { sendContactWebhook } from "../../lib/contactWebhook";
import { getSupabaseClient } from "../../lib/supabase";

export const prerender = false;

/** Marker stored in `contacts.signals` for leads coming from the /go-no-go form. */
const GO_NO_GO_SIGNAL = "go-no-go";

const goNoGoSchema = z.object({
  name: z.string().trim().min(1).max(200),
  company: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^[0-9\s()+.-]*$/)
    .default(""),
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const POST: APIRoute = async ({ request }) => {
  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return json({ ok: false, error: "unsupported_media_type" }, 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const result = goNoGoSchema.safeParse(body);
  if (!result.success) {
    return json({ ok: false, error: "validation", issues: result.error.flatten() }, 422);
  }

  const data = result.data;
  const signals = [GO_NO_GO_SIGNAL];
  const createdAt = new Date().toISOString();
  const webhookCreatedAt = createdAt.replace("T", " ").replace("Z", "+00");
  const contactId = crypto.randomUUID();

  try {
    const { error } = await getSupabaseClient()
      .from("contacts")
      .insert({
        id: contactId,
        created_at: createdAt,
        name: data.name,
        email: data.email,
        phone_country: "",
        phone: data.phone,
        company: data.company,
        signals,
      });

    if (error) {
      console.error("[go-no-go] insert failed:", error);
      return json({ ok: false, error: "storage" }, 500);
    }

    const outboundPayload = {
      id: contactId,
      created_at: webhookCreatedAt,
      name: data.name,
      email: data.email,
      phone: data.phone,
      company: data.company,
      signals,
    };

    const [webhookResult, emailResult] = await Promise.allSettled([
      sendContactWebhook(outboundPayload),
      sendContactEmail(outboundPayload),
    ]);

    if (webhookResult.status === "rejected") {
      console.error("[go-no-go] webhook failed:", webhookResult.reason);
    }

    if (emailResult.status === "rejected") {
      console.error("[go-no-go] email failed:", emailResult.reason);
    }
  } catch (error) {
    console.error("[go-no-go] unexpected error:", error);
    return json({ ok: false, error: "server" }, 500);
  }

  return json({ ok: true });
};
