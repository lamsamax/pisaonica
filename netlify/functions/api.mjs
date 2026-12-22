// Pisaonica API: posts, blog settings, images and likes, stored in Netlify Blobs.
// Writing requires the ADMIN_PASSWORD environment variable (set it in Netlify > Project configuration > Environment variables).
import { getStore } from "@netlify/blobs";
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN_DAYS = 30;

const store = () => getStore({ name: "pisaonica", consistency: "strong" });
const secret = () => process.env.ADMIN_PASSWORD || "";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

// ---- auth: stateless signed token "expiry.signature" ----
const sign = (exp) => createHmac("sha256", secret()).update("admin:" + exp).digest("base64url");
const makeToken = () => {
  const exp = Date.now() + TOKEN_DAYS * 864e5;
  return `${exp}.${sign(exp)}`;
};
function isAdmin(req) {
  if (!secret()) return false;
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  return a.length === b.length && timingSafeEqual(a, b);
}
function samePassword(given, real) {
  const h = (s) => createHmac("sha256", "pisaonica").update(String(s)).digest();
  return timingSafeEqual(h(given), h(real));
}

// ---- validation ----
const str = (v, max) => String(v ?? "").slice(0, max);
const iso = (v) => (typeof v === "string" && !isNaN(Date.parse(v)) ? v : null);
function cleanPost(b, id, prev) {
  const now = new Date().toISOString();
  const status = b.status === "pub" ? "pub" : "draft";
  return {
    id,
    title: str(b.title, 160),
    place: str(b.place, 60),
    body: str(b.body, 200000),
    tags: Array.isArray(b.tags) ? [...new Set(b.tags.map((t) => str(t, 30).trim().toLowerCase()).filter(Boolean))].slice(0, 8) : [],
    cover: typeof b.cover === "string" && ID.test(b.cover) ? b.cover : null,
    status,
    order: Number.isFinite(b.order) ? b.order : prev?.order ?? null,
    createdAt: prev?.createdAt || iso(b.createdAt) || now,
    updatedAt: now,
    publishedAt: status === "pub" ? prev?.publishedAt || iso(b.publishedAt) || now : prev?.publishedAt || null,
  };
}

async function allPosts(s) {
  const [{ blobs: postBlobs }, { blobs: likeBlobs }] = await Promise.all([
    s.list({ prefix: "posts/" }),
    s.list({ prefix: "likes/" }),
  ]);
  const [posts, likes] = await Promise.all([
    Promise.all(postBlobs.map((b) => s.get(b.key, { type: "json" }))),
    Promise.all(likeBlobs.map(async (b) => [b.key.slice(6), (await s.get(b.key, { type: "json" }))?.count || 0])),
  ]);
  const likeMap = new Map(likes);
  return posts.filter(Boolean).map((p) => ({ ...p, likes: likeMap.get(p.id) || 0 }));
}

export default async (req) => {
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const m = req.method;
  const s = store();

  try {
    // Images: GET /img/:id
    if (parts[0] === "img") {
      const id = parts[1];
      if (m !== "GET" || !ID.test(id || "")) return new Response("Not found", { status: 404 });
      const r = await s.getWithMetadata("img/" + id, { type: "arrayBuffer" });
      if (!r) return new Response("Not found", { status: 404 });
      return new Response(r.data, {
        headers: {
          "content-type": r.metadata?.contentType || "application/octet-stream",
          "cache-control": "public, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
        },
      });
    }

    if (parts[0] !== "api") return json({ error: "not_found" }, 404);
    const [, res, id] = parts;
    const admin = isAdmin(req);

    if (res === "login" && m === "POST") {
      if (!secret()) return json({ error: "no_password_set" }, 503);
      const body = await req.json().catch(() => ({}));
      if (typeof body.password !== "string" || !samePassword(body.password, secret())) {
        await new Promise((r) => setTimeout(r, 700));
        return json({ error: "wrong_password" }, 401);
      }
      return json({ token: makeToken() });
    }

    if (res === "session") return json({ admin });

    if (res === "meta") {
      if (m === "GET") return json((await s.get("meta", { type: "json" })) || {});
      if (m === "PUT") {
        if (!admin) return json({ error: "unauthorized" }, 401);
        const b = await req.json().catch(() => ({}));
        const meta = { name: str(b.name, 60).trim(), tagline: str(b.tagline, 140).trim() };
        await s.setJSON("meta", meta);
        return json(meta);
      }
    }

    if (res === "posts") {
      if (m === "GET" && !id) {
        const posts = await allPosts(s);
        return json(admin ? posts : posts.filter((p) => p.status === "pub"));
      }
      if (!ID.test(id || "")) return json({ error: "bad_id" }, 400);
      if (!admin) return json({ error: "unauthorized" }, 401);
      if (m === "PUT") {
        const b = await req.json().catch(() => null);
        if (!b) return json({ error: "bad_body" }, 400);
        const prev = await s.get("posts/" + id, { type: "json" });
        const post = cleanPost(b, id, prev);
        await s.setJSON("posts/" + id, post);
        const likes = (await s.get("likes/" + id, { type: "json" }))?.count || 0;
        return json({ ...post, likes });
      }
      if (m === "DELETE") {
        await Promise.all([s.delete("posts/" + id), s.delete("likes/" + id)]);
        return json({ ok: true });
      }
    }

    // POST /api/order {ids: [...]}: sets the display order of published posts
    if (res === "order" && m === "POST") {
      if (!admin) return json({ error: "unauthorized" }, 401);
      const b = await req.json().catch(() => ({}));
      const ids = Array.isArray(b.ids) ? b.ids.filter((x) => ID.test(String(x))).slice(0, 1000) : [];
      await Promise.all(ids.map(async (pid, i) => {
        const p = await s.get("posts/" + pid, { type: "json" });
        if (p && p.order !== i) await s.setJSON("posts/" + pid, { ...p, order: i });
      }));
      return json({ ok: true });
    }

    // POST /api/likes/:id {delta: 1 | -1}: open to everyone, published posts only
    if (res === "likes" && m === "POST") {
      if (!ID.test(id || "")) return json({ error: "bad_id" }, 400);
      const p = await s.get("posts/" + id, { type: "json" });
      if (!p || p.status !== "pub") return json({ error: "not_found" }, 404);
      const b = await req.json().catch(() => ({}));
      const delta = b.delta === -1 ? -1 : 1;
      const cur = (await s.get("likes/" + id, { type: "json" }))?.count || 0;
      const count = Math.max(0, cur + delta);
      await s.setJSON("likes/" + id, { count });
      return json({ count });
    }

    // POST /api/images (raw image body): returns {id}; served at /img/:id
    if (res === "images" && m === "POST") {
      if (!admin) return json({ error: "unauthorized" }, 401);
      const type = (req.headers.get("content-type") || "").split(";")[0].trim();
      if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) return json({ error: "bad_type" }, 415);
      const buf = await req.arrayBuffer();
      if (!buf.byteLength) return json({ error: "empty" }, 400);
      if (buf.byteLength > 5.5e6) return json({ error: "too_large" }, 413);
      const iid = randomBytes(12).toString("base64url");
      await s.set("img/" + iid, buf, { metadata: { contentType: type } });
      return json({ id: iid });
    }

    return json({ error: "not_found" }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
};

export const config = { path: ["/api/*", "/img/*"] };
