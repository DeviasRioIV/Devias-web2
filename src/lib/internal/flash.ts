// Turns the one-shot result of an action (the ?ok= / ?error= the page was
// redirected with) into toasts. Each page keeps its own message tables; this only
// decides how they look, so every screen feels the same.
import type { ToastMessage } from "../../components/Internal/Toaster.astro";

/** `ok` / `error` are the already-translated messages (undefined when there is none). */
export function flashToasts(ok?: string, error?: string): ToastMessage[] | undefined {
  const toasts: ToastMessage[] = [];
  if (ok) toasts.push({ category: "success", title: ok });
  if (error) toasts.push({ category: "error", title: "No se pudo completar", description: error });
  return toasts.length > 0 ? toasts : undefined;
}
