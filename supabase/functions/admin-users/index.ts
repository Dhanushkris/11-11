// 11:11 Academy ERP · user management for the Super Admin (Supabase Edge Function)
// Does its own authentication: the caller must be logged in and have role super_admin.
// New logins and resets get their own random password, returned once and never stored here.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ROLES = ["super_admin", "admin", "academy_head"];
const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// 12 random characters, like k7mx-p2rd-9hwt. 32 symbols, without the look-alikes l, o, 0 and 1.
function randomPassword() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % 32]).join("");
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function sb(path: string, opts: { method?: string; body?: unknown; token?: string; prefer?: string } = {}) {
  const r = await fetch(URL_ + path, {
    method: opts.method || "GET",
    headers: {
      apikey: opts.token ? ANON : SERVICE,
      Authorization: "Bearer " + (opts.token || SERVICE),
      "Content-Type": "application/json",
      Prefer: opts.prefer || "return=representation",
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await r.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const msg = (data && (data.msg || data.message || data.error_description || data.error)) || ("HTTP " + r.status);
    const e: any = new Error(msg); e.status = r.status; throw e;
  }
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Not logged in" }, 401);
    let me: any;
    try { me = await sb("/auth/v1/user", { token }); } catch { return json({ error: "Please log in again" }, 401); }
    const prof = await sb(`/rest/v1/profiles?id=eq.${me.id}&select=role`);
    if (!prof?.[0] || prof[0].role !== "super_admin") return json({ error: "Only the Super Admin can manage users" }, 403);

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === "list") {
      const rows = await sb("/rest/v1/profiles?select=id,email,name,role,must_change,created_at&order=created_at");
      return json({ users: rows.filter((u: any) => u.role !== "none") });
    }

    if (action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const name = String(body.name || "").trim() || email.split("@")[0];
      const role = body.role;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
      if (!ROLES.includes(role)) return json({ error: "Pick a role" }, 400);
      const password = randomPassword();
      const u = await sb("/auth/v1/admin/users", { method: "POST", body: {
        email, password, email_confirm: true, user_metadata: { name }, app_metadata: { role },
      } });
      await sb(`/rest/v1/profiles?on_conflict=id`, { method: "POST", prefer: "resolution=merge-duplicates,return=representation",
        body: { id: u.id, email, name, role, must_change: true } });
      // defaultPassword repeats the same value for app versions that still read the old field name.
      return json({ ok: true, id: u.id, password, defaultPassword: password });
    }

    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Missing user id" }, 400);

    if (action === "resetPassword") {
      const chosen = body.password ? String(body.password) : "";
      const pw = chosen || randomPassword();
      if (pw.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);
      await sb(`/auth/v1/admin/users/${id}`, { method: "PUT", body: { password: pw } });
      await sb(`/rest/v1/profiles?id=eq.${id}`, { method: "PATCH", body: { must_change: true } });
      return json({ ok: true, password: chosen ? undefined : pw });
    }

    if (action === "setRole") {
      if (!ROLES.includes(body.role)) return json({ error: "Pick a role" }, 400);
      if (id === me.id && body.role !== "super_admin") return json({ error: "You can't remove your own Super Admin role" }, 400);
      await sb(`/auth/v1/admin/users/${id}`, { method: "PUT", body: { app_metadata: { role: body.role } } });
      await sb(`/rest/v1/profiles?id=eq.${id}`, { method: "PATCH", body: { role: body.role } });
      return json({ ok: true });
    }

    if (action === "rename") {
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Enter a name" }, 400);
      await sb(`/rest/v1/profiles?id=eq.${id}`, { method: "PATCH", body: { name } });
      return json({ ok: true });
    }

    if (action === "delete") {
      if (id === me.id) return json({ error: "You can't remove your own login" }, 400);
      await sb(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Server error" }, e?.status && e.status < 500 ? e.status : 500);
  }
});
