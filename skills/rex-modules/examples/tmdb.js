var WidgetMetadata = {
  id: "rex.example.tmdb", title: "TMDB 发现", version: "1.0.0", requiredVersion: "0.0.6",
  description: "列表、独立详情与关键词搜索示例", continuousPlay: false,
  i18n: { en: { "TMDB 发现": "TMDB Discover", "热门电影": "Popular movies", "语言": "Language" } },
  globalParams: [{ name: "language", title: "语言", type: "language" }],
  modules: [{ id: "popular", title: "热门电影", functionName: "loadPopular", cacheDuration: 3600,
    params: [{ name: "page", title: "页码", type: "page" },
      { name: "detailMode", title: "详情模式", type: "enumeration", enumOptions: [
        { title: "App 内置 TMDB 详情", value: "native" }, { title: "脚本 loadDetail", value: "script" }
      ] }] }],
  search: { id: "search", title: "搜索", functionName: "search", params: [
    { name: "keyword", title: "关键词", type: "input", value: "示例" },
    { name: "page", title: "页码", type: "page" }
  ] }
};
function mapMovie(m, custom) {
  var item = { id: m.id, type: custom ? "url" : "tmdb", mediaType: "movie", title: m.title,
    description: m.overview, posterPath: m.poster_path, backdropPath: m.backdrop_path,
    releaseDate: m.release_date, rating: m.vote_average };
  if (custom) {
    item.id = "movie:" + m.id;
    item.link = "tmdb:movie:" + m.id;
    if (item.posterPath) item.posterPath = "https://image.tmdb.org/t/p/w500" + item.posterPath;
    if (item.backdropPath) item.backdropPath = "https://image.tmdb.org/t/p/original" + item.backdropPath;
  }
  return item;
}
async function loadPopular(params) {
  const body = await Widget.tmdb.get("movie/popular", { params: { page: params.page, language: params.language } });
  if (!Array.isArray(body.results)) throw new Error("TMDB results 缺失");
  return body.results.map(m => mapMovie(m, params.detailMode === "script"));
}
async function search(params) {
  const body = await Widget.tmdb.get("search/movie", { params: { query: params.keyword, page: params.page, language: params.language } });
  if (!Array.isArray(body.results)) throw new Error("TMDB results 缺失");
  return body.results.map(m => mapMovie(m, false));
}
async function loadDetail(link) {
  const match = /^tmdb:movie:(\d+)$/.exec(link);
  if (!match) throw new Error("无法识别详情 link");
  const m = await Widget.tmdb.get("movie/" + match[1], { params: { append_to_response: "images,recommendations" } });
  const item = mapMovie(m, true);
  item.backdropPaths = (m.images?.backdrops || []).map(x => "https://image.tmdb.org/t/p/original" + x.file_path);
  item.relatedItems = (m.recommendations?.results || []).map(x => mapMovie(x, true));
  item.genreItems = (m.genres || []).map(g => ({ id: String(g.id), title: g.name }));
  return item;
}
