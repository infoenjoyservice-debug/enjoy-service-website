import type { Config } from "@netlify/functions";
import {
  login,
  logout,
  getUser,
  acceptInvite,
  recoverPassword,
  requestPasswordRecovery,
  verifyRequestOrigin,
  AuthError,
} from "@netlify/identity";

// Accesso al CRM tramite Netlify Identity (registrazione solo su invito).
const reply = (status: number, data: unknown) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

const errorMessage = (e: unknown) => {
  if (e instanceof AuthError) {
    if (e.status === 401 || e.status === 400) return "Email o password non validi.";
    if (e.status === 404) return "Link non valido o scaduto.";
    if (e.status === 422) return "Dati non validi: la password deve avere almeno 8 caratteri.";
    if (e.status === 429) return "Troppi tentativi. Riprova tra qualche minuto.";
  }
  return "Operazione non riuscita. Riprova.";
};

export default async (req: Request) => {
  const action = new URL(req.url).pathname.split("/").pop();

  if (req.method === "GET" && action === "me") {
    const user = await getUser();
    return user ? reply(200, { email: user.email, name: user.name ?? null }) : reply(401, { error: "Non autenticato" });
  }
  if (req.method !== "POST") return reply(405, { error: "Metodo non consentito" });

  try {
    verifyRequestOrigin(req);
  } catch {
    return reply(403, { error: "Origine non consentita" });
  }

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {}

  try {
    switch (action) {
      case "login": {
        const user = await login(str(body.email, 254), str(body.password));
        return reply(200, { email: user.email });
      }
      case "logout":
        await logout();
        return reply(200, { ok: true });
      case "accept-invite": {
        const password = str(body.password);
        if (password.length < 8) return reply(422, { error: "La password deve avere almeno 8 caratteri." });
        const user = await acceptInvite(str(body.token, 2048), password);
        if (user.email) await login(user.email, password);
        return reply(200, { email: user.email });
      }
      case "recover": {
        const password = str(body.password);
        if (password.length < 8) return reply(422, { error: "La password deve avere almeno 8 caratteri." });
        const user = await recoverPassword(str(body.token, 2048), password);
        if (user.email) await login(user.email, password);
        return reply(200, { email: user.email });
      }
      case "request-recovery":
        await requestPasswordRecovery(str(body.email, 254)).catch(() => {});
        // Risposta sempre uguale, per non rivelare quali email sono registrate
        return reply(200, { ok: true });
      default:
        return reply(404, { error: "Azione sconosciuta" });
    }
  } catch (e) {
    return reply(e instanceof AuthError && e.status === 429 ? 429 : 400, { error: errorMessage(e) });
  }
};

export const config: Config = {
  path: ["/api/crm/auth/me", "/api/crm/auth/login", "/api/crm/auth/logout", "/api/crm/auth/accept-invite", "/api/crm/auth/recover", "/api/crm/auth/request-recovery"],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
