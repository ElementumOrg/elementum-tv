/** Kodi's label without its formatting: [COLOR red]..[/COLOR], [B], [I]. */
export const plainLabel = (s = '') => s.replace(/\[\/?(COLOR|B|I)( [^\]]+)?\]/gi, '').trim();

/** The torrent address in a link of Elementum's lists (plugin://…/play?uri=… or /download?uri=…), and its query; null for other links. */
export function torrentLink(path: string): { uri: string; query: string } | null {
  const m = /^plugin:\/\/plugin\.video\.elementum\/(?:play|download)\?(.*)$/.exec(path);
  const uri = m && new URLSearchParams(m[1]).get('uri');
  return m && uri ? { uri, query: m[1] } : null;
}
