var WidgetMetadata = {
  id: "rex.example.music",
  title: "音乐目录示例",
  version: "1.3.0",
  requiredVersion: "0.0.7",
  contentType: "music",
  modules: [
    { id: "albums", title: "专辑（兼容格式）", type: "video", functionName: "loadAlbums" },
    { id: "musicAlbums", title: "专辑（tracks）", type: "video", functionName: "loadMusicAlbums" },
    { id: "albumLists", title: "专辑列表", type: "video", functionName: "loadAlbumLists" },
    { id: "playlists", title: "歌单", type: "video", functionName: "loadPlaylists" },
    {
      id: "musicGenres", title: "流派", type: "video", functionName: "loadGenres",
      params: [
        { name: "genreId", title: "流派 ID", type: "input" },
        { name: "section", title: "分区", type: "enumeration",
          enumOptions: [
            { title: "专辑", value: "albums" },
            { title: "歌曲", value: "songs" },
            { title: "歌手", value: "artists" }
          ] },
        { name: "page", title: "页码", type: "page" },
        { name: "offset", title: "偏移量", type: "offset" }
      ]
    },
    {
      id: "musicRadios", title: "电台", type: "video", functionName: "loadRadios",
      params: [
        { name: "radioId", title: "电台 ID", type: "input" },
        { name: "section", title: "分区", type: "enumeration",
          enumOptions: [
            { title: "专辑", value: "albums" },
            { title: "歌曲", value: "songs" },
            { title: "歌手", value: "artists" }
          ] },
        { name: "page", title: "页码", type: "page" },
        { name: "offset", title: "偏移量", type: "offset" }
      ]
    },
    {
      id: "musicArtists", title: "歌手", type: "person", functionName: "loadArtists",
      params: [
        { name: "peopleId", title: "歌手 ID", type: "input" },
        {
          name: "section", title: "歌手分区", type: "enumeration",
          enumOptions: [
            { title: "歌曲", value: "songs" },
            { title: "专辑", value: "albums" },
            { title: "资料", value: "profile" },
            { title: "相似歌手", value: "artists" }
          ]
        },
        { name: "page", title: "页码", type: "page" },
        { name: "offset", title: "偏移量", type: "offset" }
      ]
    }
  ],
  search: {
    id: "search", title: "搜索", functionName: "search",
    params: [{
      name: "resultFormat", title: "搜索结构", type: "enumeration",
      enumOptions: [
        { title: "兼容格式", value: "legacy" },
        { title: "音乐结构（含歌手）", value: "music" }
      ]
    }]
  }
};

const covers = "https://assets.rexnow.tv/scripts/datas/rex/demo/images/";
const coastCover = covers + "ocean-stories-poster.jpg";
const harborCover = covers + "still-water-poster.jpg";

const artists = [
  { id: "artist-aurora", type: "person", title: "林晨", description: "独立音乐创作者。" },
  { id: "artist-harbor", type: "person", title: "周岸", description: "键盘手与制作人。" }
];

function credit(artist) {
  return { id: artist.id, title: artist.title, role: "歌手" };
}

const songs = [
  {
    id: "song-01", type: "url", link: "demo:track:01", title: "潮汐",
    posterPath: coastCover, videoUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    subtitle: "林晨、周岸", peoples: artists.map(credit), duration: 112, episode: 1
  },
  {
    id: "song-02", type: "url", link: "demo:track:02", title: "灯塔",
    posterPath: harborCover, videoUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    subtitle: "林晨", peoples: [credit(artists[0])], duration: 128, episode: 2
  }
];

const albums = [
  {
    id: "album-01", type: "url", link: "demo:album:01", title: "海岸线",
    posterPath: coastCover, subtitle: "林晨", peoples: [credit(artists[0])], releaseDate: "2026-01-01"
  }
];

function loadAlbums() {
  return albums;
}

function asMusicAlbum(album) {
  return { ...album, id: album.id + "-tracks", title: "海岸线（tracks）", mediaType: "album", link: album.link + ":music" };
}

function asMusicSong(song) {
  const { episode, ...track } = song;
  return { ...track, mediaType: "song" };
}

function loadMusicAlbums() {
  return albums.map(asMusicAlbum);
}

function loadArtists(params = {}) {
  if (!params.peopleId) return artists;
  if (!artists.some(artist => artist.id === params.peopleId)) return [];
  if (params.section === "artists") {
    return pageOf(artists.filter(artist => artist.id !== params.peopleId), params);
  }
  if (params.section === "profile") {
    return artists.filter(artist => artist.id === params.peopleId);
  }
  const entries = params.section === "albums" ? loadMusicAlbums()
    : params.section === "songs" ? songs.map(asMusicSong) : songs;
  return pageOf(entries.filter(item => item.peoples.some(person => person.id === params.peopleId)), params);
}

const genre = { id: "indie", type: "url", mediaType: "genre", title: "独立音乐", posterPath: coastCover };
const radio = { id: "night-radio", type: "url", mediaType: "radio", title: "夜港电台", posterPath: harborCover };
const playlist = {
  id: "night-shift", type: "url", mediaType: "playlist", link: "demo:playlist:night",
  title: "夜航歌单", posterPath: harborCover
};
const albumList = {
  id: "coast-collection", type: "url", mediaType: "albumList", link: "demo:albums:coast",
  title: "海岸精选专辑", posterPath: coastCover
};

function pageOf(items, params, pageSize = 1) {
  const offset = Math.max(0, Number(params.offset) || ((Number(params.page) || 1) - 1) * pageSize);
  return items.slice(offset, offset + pageSize);
}

function browseMusic(params, tracks, pageSize = 1) {
  const items = params.section === "songs" ? tracks.map(asMusicSong)
    : params.section === "artists" ? artists
    : params.section === "albums" ? loadMusicAlbums() : [];
  return pageOf(items, params, pageSize);
}

function loadGenres(params = {}) {
  if (!params.genreId) return [genre];
  return params.genreId === genre.id ? browseMusic(params, songs) : [];
}

function loadRadios(params = {}) {
  if (!params.radioId) return [radio];
  return params.radioId === radio.id ? browseMusic(params, [songs[1], songs[0]], 2) : [];
}

function loadPlaylists() { return [playlist]; }
function loadAlbumLists() { return [albumList]; }

function search(params = {}) {
  const keyword = String(params.keyword || "").trim();
  if (!keyword) return [];
  const entries = params.resultFormat === "music"
    ? [...artists.map(artist => ({ ...artist, mediaType: "person" })), ...loadMusicAlbums(), ...songs.map(asMusicSong)]
    : [...albums, ...songs];
  return entries.filter(item =>
    [item.title, ...(item.peoples || []).map(person => person.title)]
      .some(title => title.includes(keyword)));
}

function loadDetail(link) {
  const album = albums.find(item => item.link === link);
  if (album) return { ...album, episodeItems: songs };
  const musicAlbum = loadMusicAlbums().find(item => item.link === link);
  if (musicAlbum) {
    return { ...musicAlbum, tracks: songs.map(asMusicSong), relatedItems: [
      { ...albums[0], mediaType: "album", title: "海岸线（兼容格式）" }
    ] };
  }
  if (link === playlist.link) return { ...playlist, tracks: [songs[1], songs[0]].map(asMusicSong) };
  if (link === albumList.link) return { ...albumList, childItems: loadMusicAlbums() };
  return songs.find(item => item.link === link) || [];
}
