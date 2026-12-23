// Makes a client's logo safe to put inside an email.
//
// Logos are stored as uploaded (PNG, JPEG or WebP). Mail apps (Gmail, Outlook...) do not
// handle WebP transparency: the see-through part is painted black. So a WebP is converted
// to PNG, keeping its transparency, and shrunk to what the email needs (shown 56px high,
// so 2x for sharp screens). PNG and JPEG already work and go through untouched.
//
// If the conversion is impossible this returns null: the email then shows the client's
// name as text, which is better than a black box.
const MAX_HEIGHT = 112;
const MAX_WIDTH = 440;

export type EmailLogo = { content: Buffer; contentType: string; filename: string };

export async function toEmailLogo(bytes: Buffer, ext: string | undefined): Promise<EmailLogo | null> {
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  if (type !== "image/webp") return { content: bytes, contentType: type, filename: `logo.${ext === "png" ? "png" : "jpg"}` };
  try {
    const { default: sharp } = await import("sharp");
    const content = await sharp(bytes)
      .resize({ width: MAX_WIDTH, height: MAX_HEIGHT, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return { content, contentType: "image/png", filename: "logo.png" };
  } catch (error) {
    console.error("[internal/reports] logo conversion failed:", error);
    return null;
  }
}
