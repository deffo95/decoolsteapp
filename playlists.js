// Coolste playlists: per vakantie een Spotify-playlist met cover en naam.
// Naam en cover komen live uit Spotify (via de push-worker), zodat aanpassingen in Spotify
// vanzelf in de app verschijnen. Een nieuwe playlist toevoegen = een regel in PLAYLISTS erbij.

const PLAYLISTS = [
  { id: "2ggDnLu3Yk1QGkUZAugMFF", trip: "Duitsland 2017", flag: "🇩🇪", title: "Die Schönsten Jungen Vol. 1" },
  { id: "31CSVETxQ5wNDKGGgtcl4F", trip: "Engeland 2018", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", title: "De Zwaarste Jongens Vol. 2" },
  { id: "1hhTZEg4lUxusBUR1foSiu", trip: "Kroatië 2019", flag: "🇭🇷", title: "De Sappigste Jongens Vol. 3" },
  { id: "3m5Yu8DlpmbncFDDOrDfF5", trip: "Oostenrijk 2020", flag: "🇦🇹", title: "Eigen Huis en Jongens Vol. 4" },
  { id: "0HyuY1BoHUWoTnXQVKyCSq", trip: "Nederland 2021", flag: "🇳🇱", title: "The Backyard Boys Vol. 5" }
];

const PLAYLIST_API = "https://coolsteapp-push.kthnmj5r86.workers.dev/playlists";
const PLAYLIST_CACHE_KEY = "playlist-info";

(function setupPlaylists() {
  const list = document.getElementById("playlist-list");
  if (!list) return;

  // Eerst tonen wat we al weten (laatst opgehaalde gegevens of de standaardnamen), daarna bijwerken
  render(readCache());

  fetch(`${PLAYLIST_API}?ids=${PLAYLISTS.map(p => p.id).join(",")}`)
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then(items => {
      const info = Object.fromEntries(items.filter(i => i.title).map(i => [i.id, { title: i.title, cover: i.cover }]));
      try { localStorage.setItem(PLAYLIST_CACHE_KEY, JSON.stringify(info)); } catch {}
      render(info);
    })
    .catch(() => {}); // offline: standaardgegevens blijven staan

  function render(info) {
    list.replaceChildren(...PLAYLISTS.map(p => card(p, info[p.id] || {})));
  }

  function card(playlist, info) {
    const a = document.createElement("a");
    a.className = "playlist-card";
    a.href = `https://open.spotify.com/playlist/${playlist.id}`;
    a.target = "_blank";
    a.rel = "noopener";

    const cover = document.createElement("div");
    cover.className = "playlist-cover";
    if (info.cover) {
      const img = document.createElement("img");
      img.src = info.cover;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => img.remove(); // geen afbeelding → nette kleurvlak met vlag
      cover.append(img);
    }
    const flag = document.createElement("span");
    flag.className = "playlist-cover-flag";
    flag.textContent = playlist.flag;
    cover.append(flag);

    const text = document.createElement("div");
    text.className = "playlist-text";
    const title = document.createElement("div");
    title.className = "playlist-title";
    title.textContent = info.title || playlist.title;
    const trip = document.createElement("div");
    trip.className = "playlist-trip";
    trip.textContent = `${playlist.flag} ${playlist.trip}`;
    const open = document.createElement("div");
    open.className = "playlist-open";
    open.textContent = "Open in Spotify ↗";
    text.append(title, trip, open);

    a.append(cover, text);
    return a;
  }

  function readCache() {
    try { return JSON.parse(localStorage.getItem(PLAYLIST_CACHE_KEY)) || {}; }
    catch { return {}; }
  }
})();
