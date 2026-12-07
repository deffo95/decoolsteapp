// Naam en cover van Spotify-playlists ophalen via Spotify's openbare oEmbed-dienst (geen inlog nodig).
// GET /playlists?ids=id1,id2,...  →  [{ id, title, cover }]
// Zo blijven naam en cover in de app gelijk aan Spotify, ook als ze daar aangepast worden.

const CACHE_SECONDS = 24 * 60 * 60;
const ID_PATTERN = /^[A-Za-z0-9]{22}$/;
const MAX_IDS = 30;

export async function handlePlaylists(request, env, ctx, cors) {
  const url = new URL(request.url);
  const ids = [...new Set((url.searchParams.get("ids") || "").split(","))]
    .filter(id => ID_PATTERN.test(id))
    .slice(0, MAX_IDS);
  if (!ids.length) {
    return new Response(JSON.stringify({ error: "Geef ?ids=... mee" }), {
      status: 400, headers: { ...cors, "Content-Type": "application/json" }
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/playlists?ids=${ids.join(",")}`);
  const cached = await cache.match(cacheKey);
  if (cached) return withHeaders(cached, cors);

  const playlists = await Promise.all(ids.map(fetchPlaylist));
  const response = new Response(JSON.stringify(playlists), {
    headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` }
  });
  // Alleen cachen als alles gelukt is, anders volgende keer opnieuw proberen
  if (playlists.every(p => p.title)) ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return withHeaders(response, cors);
}

async function fetchPlaylist(id) {
  try {
    const target = encodeURIComponent(`https://open.spotify.com/playlist/${id}`);
    const res = await fetch(`https://open.spotify.com/oembed?url=${target}`);
    if (!res.ok) return { id, title: null, cover: null };
    const data = await res.json();
    return { id, title: data.title || null, cover: data.thumbnail_url || null };
  } catch {
    return { id, title: null, cover: null };
  }
}

function withHeaders(response, extra) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
  return res;
}
