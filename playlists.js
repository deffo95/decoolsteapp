// Coolste playlists: per vakantie een Spotify-playlist met cover en naam.
// Een nieuwe playlist toevoegen = een regel in PLAYLISTS erbij (cover-adres: rechtsklik op de cover
// in de Spotify-webspeler → "Afbeeldingsadres kopiëren").
// Zet nieuwe playlists onderaan deze lijst; in de app staat de nieuwste bovenaan.

const PLAYLISTS = [
  { id: "2ggDnLu3Yk1QGkUZAugMFF", trip: "Duitsland 2017", flag: "🇩🇪", title: "Die Schönsten Jungen Vol. 1",
    cover: "https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da845c46f0b799a67899e19b9b0a" },
  { id: "31CSVETxQ5wNDKGGgtcl4F", trip: "Engeland 2018", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", title: "De Zwaarste Jongens Vol. 2",
    cover: "https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da84622b52a7bf37026e99f1d6e3" },
  { id: "1hhTZEg4lUxusBUR1foSiu", trip: "Kroatië 2019", flag: "🇭🇷", title: "De Sappigste Jongens Vol. 3",
    cover: "https://image-cdn-fa.spotifycdn.com/image/ab67706c0000da846c90694840e4028f12841da0" },
  { id: "3m5Yu8DlpmbncFDDOrDfF5", trip: "Oostenrijk 2020", flag: "🇦🇹", title: "Eigen Huis en Jongens Vol. 4",
    cover: "https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da849514c0b7f4d5ef0e4305703e" },
  { id: "0HyuY1BoHUWoTnXQVKyCSq", trip: "Nederland 2021", flag: "🇳🇱", title: "The Backyard Boys Vol. 5",
    cover: "https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da84c56d01f18e9e92989328b66e" },
  { id: "69MbBMnScaRiwNzpiReWCJ", trip: "Italië 2022", flag: "🇮🇹", title: "La Lista Più Bella Vol 6.",
    cover: "https://image-cdn-fa.spotifycdn.com/image/ab67706c0000da84555cc86ee6651223544b608f" },
  { id: "062SJI5QPeNzDJiebPvsj0", trip: "Portugal 2024", flag: "🇵🇹", title: "Os caras mais legais Vol. 8",
    cover: "https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da84f1fa5b5266951a8cd33e2973" },
  { id: "7kMW2XFWmEbGyCJdyeNVM5", trip: "Tsjechië 2025", flag: "🇨🇿", title: "Nejvic Cool Pilsnerky Vol. 9",
    cover: "https://image-cdn-fa.spotifycdn.com/image/ab67706c0000da847994b960df9f1dbdc2ebe1ef" },
  { id: "5odzZHw7asvy3KvvnOUWdc", trip: "Duitsland 2026", flag: "🇩🇪", title: "Die Beste Biertrinkers Vol. 10",
    cover: "https://image-cdn-fa.spotifycdn.com/image/ab67706c0000da84250a479ecf50ee2be9bd0d95" }
];

(function setupPlaylists() {
  const list = document.getElementById("playlist-list");
  if (!list) return;
  list.replaceChildren(...[...PLAYLISTS].reverse().map(card)); // nieuwste bovenaan

  function card(playlist) {
    const a = document.createElement("a");
    a.className = "playlist-card";
    a.href = `https://open.spotify.com/playlist/${playlist.id}`;
    a.target = "_blank";
    a.rel = "noopener";

    const cover = document.createElement("div");
    cover.className = "playlist-cover";
    if (playlist.cover) {
      const img = document.createElement("img");
      img.src = playlist.cover;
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
    title.textContent = playlist.title;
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
})();
