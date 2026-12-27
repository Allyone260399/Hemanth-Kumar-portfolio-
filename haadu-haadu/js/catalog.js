/* The bundled music: six records, plus mixes made from them. Artists are invented for this demo. */
window.HAADU = {};
(() => {
  const RELEASES = [
    { id: 'monsoon-room', title: 'Monsoon Room', artist: 'Kaveri Tapes', genre: 'Lo-fi', bg: '#0f4a55', ink: '#ffffff', hi: '#ffc247',
      about: 'Dusty drums, warm keys and a window that won’t quite close.',
      tracks: [['rain-on-the-balcony', 'Rain on the Balcony', 'focus unwind', 76], ['filter-coffee', 'Filter Coffee', 'focus morning', 86], ['last-metro-home', 'Last Metro Home', 'unwind drive', 70]] },
    { id: 'hamsa', title: 'Hamsa', artist: 'Tanpura Machine', genre: 'Raga electronica', bg: '#f5a9b8', ink: '#3a0612', hi: '#b71e0d',
      about: 'Two Carnatic ragas, Hamsadhwani and Kalyani, played by circuits.',
      tracks: [['hamsadhwani-at-dawn', 'Hamsadhwani at Dawn', 'morning unwind', 84], ['kalyani-circuit', 'Kalyani Circuit', 'drive move', 110]] },
    { id: 'night-bus', title: 'Night Bus to Hampi', artist: 'Neon Auto', genre: 'Synthwave', bg: '#1f1b26', ink: '#ffffff', hi: '#ff7a59',
      about: 'Long roads, wide pads and headlights on the boulders.',
      tracks: [['outer-ring-road', 'Outer Ring Road', 'drive move', 104], ['toll-plaza-2am', 'Toll Plaza, 2 a.m.', 'drive unwind', 90]] },
    { id: 'paper-boats', title: 'Paper Boats', artist: 'Small Hours', genre: 'Piano and ambient', bg: '#2454bd', ink: '#ffffff', hi: '#ffc4b2',
      about: 'Felt piano and slow water, for the last hour of the day.',
      tracks: [['paper-boats', 'Paper Boats', 'unwind focus morning', 92], ['slow-tide', 'Slow Tide', 'unwind focus', 60], ['lamp-left-on', 'Lamp Left On', 'unwind focus', 66]] },
    { id: 'dosa-disco', title: 'Dosa Disco', artist: 'The Ghee Section', genre: 'Disco and house', bg: '#b92c0b', ink: '#ffffff', hi: '#ffd98a',
      about: 'Four on the floor, served hot with two chutneys.',
      tracks: [['dosa-disco', 'Dosa Disco', 'move morning', 119], ['ghee-roast', 'Ghee Roast', 'move drive', 123]] },
    { id: 'bazaar', title: '8-Bit Bazaar', artist: 'Pocket Kite', genre: 'Chiptune', bg: '#ffd91a', ink: '#14120a', hi: '#c41d09',
      about: 'A market, a kite and a final boss with very good scissors.',
      tracks: [['bazaar-run', 'Bazaar Run', 'move morning', 148], ['boss-at-the-barber', 'Boss at the Barber', 'move', 166]] },
  ];
  const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'unknown';
  const tracks = new Map();
  for (const r of RELEASES) {
    r.artistId = slug(r.artist); r.art = `art/${r.id}.svg`; r.year = 2026;
    r.ids = r.tracks.map(([id, title, moods, bpm], i) => {
      const [dur, peaks] = window.HAADU_PEAKS[id];
      tracks.set(id, { id, title, artist: r.artist, artistId: r.artistId, release: r.title, releaseId: r.id, genre: r.genre, moods: moods.split(' '), bpm, no: i + 1,
        dur, peaks, src: `audio/${id}.mp3`, art: r.art, photo: `art/${r.id}.jpg`, bg: r.bg, ink: r.ink, hi: r.hi });
      return id;
    });
  }
  const MIXES = [
    { id: 'deep-focus', title: 'Deep focus', about: 'Quiet keys and soft drums to work to.', of: 'paper-boats', bg: '#2454bd', ink: '#fff', ids: ['slow-tide', 'rain-on-the-balcony', 'lamp-left-on', 'filter-coffee', 'paper-boats', 'last-metro-home'] },
    { id: 'first-coffee', title: 'First coffee', about: 'Gentle at first, then properly awake.', of: 'hamsa', bg: '#f5a9b8', ink: '#3a0612', ids: ['hamsadhwani-at-dawn', 'filter-coffee', 'paper-boats', 'dosa-disco', 'bazaar-run'] },
    { id: 'night-drive', title: 'Night drive', about: 'Windows down, high beams off.', of: 'night-bus', bg: '#1f1b26', ink: '#fff', ids: ['outer-ring-road', 'kalyani-circuit', 'toll-plaza-2am', 'ghee-roast', 'last-metro-home'] },
    { id: 'kitchen-party', title: 'Kitchen party', about: 'Fast, bright and slightly ridiculous.', of: 'dosa-disco', bg: '#b92c0b', ink: '#fff', ids: ['dosa-disco', 'ghee-roast', 'bazaar-run', 'kalyani-circuit', 'boss-at-the-barber', 'outer-ring-road'] },
    { id: 'rain-check', title: 'Rain check', about: 'Cancel the plan. Stay in.', of: 'monsoon-room', bg: '#0f4a55', ink: '#fff', ids: ['last-metro-home', 'rain-on-the-balcony', 'toll-plaza-2am', 'lamp-left-on', 'slow-tide'] },
  ];
  const MOODS = [['focus', 'Focus', '#2454bd', '#fff', 'paper-boats'], ['unwind', 'Unwind', '#0f4a55', '#fff', 'monsoon-room'], ['morning', 'Morning', '#f5a9b8', '#3a0612', 'hamsa'],
    ['drive', 'Drive', '#1f1b26', '#fff', 'night-bus'], ['move', 'Move', '#b92c0b', '#fff', 'dosa-disco']].map(([id, title, bg, ink, of]) => ({ id, title, bg, ink, of }));
  const featured = RELEASES[Math.floor(Date.now() / 864e5) % RELEASES.length]; // a different record each day
  Object.assign(HAADU, { featured, RELEASES, MIXES, MOODS, tracks, slug });
})();
