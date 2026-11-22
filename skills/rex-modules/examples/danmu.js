var WidgetMetadata = {
  id: "rex.example.danmu", title: "弹幕三段链示例", version: "1.0.0", requiredVersion: "0.0.1",
  description: "默认使用离线 fixtures；真实测试时填写自己的服务地址",
  globalParams: [{ name: "server", title: "服务地址", type: "input", value: "https://example.com" }],
  modules: [
    { id: "searchDanmu", title: "搜索番剧", type: "danmu", functionName: "findAnime", params: [] },
    { id: "getDetail", title: "加载分集", type: "danmu", functionName: "findEpisodes", params: [] },
    { id: "getComments", title: "加载弹幕", type: "danmu", functionName: "findComments", params: [] }
  ]
};
async function findAnime(params) {
  const response = await Widget.http.get(params.server + "/anime", { params: { keyword: params.seriesName || params.title || "示例" } });
  return { animes: response.data.animes };
}
async function findEpisodes(params) {
  if (!params.animeId) throw new Error("需要上一步 animeId");
  const response = await Widget.http.get(params.server + "/anime/" + encodeURIComponent(params.animeId) + "/episodes");
  return response.data.episodes.map(e => ({ episodeId: e.episodeId, episodeTitle: e.episodeTitle }));
}
async function findComments(params) {
  if (!params.commentId) throw new Error("需要分集 episodeId 作为 commentId");
  const response = await Widget.http.get(params.server + "/comments/" + encodeURIComponent(params.commentId));
  return response.data;
}
