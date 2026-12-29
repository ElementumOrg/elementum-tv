/** The years Elementum takes: 2010, 2000-2010, 2010- or -2010; empty for any. */
export const yearOk = (s: string) => /^(\d{4}(\s*-\s*(\d{4})?)?|-\s*\d{4})?$/.test(s.trim());

/** What a torrent's name says it is, to start the search for its movie or show with. */
export function guessItem(name: string): { type: 'movie' | 'show'; title: string } {
  const s = name.replace(/^\s*\[[^\]]*\]/, '').replace(/[._]+/g, ' ');
  const show = /^(.*?\S)[\s([-]+(?:s\d{1,2}\s*e\d|s\d{1,2}\b|\d{1,2}x\d\d|season\b|complete\b)/i.exec(s);
  const m = show || /^(.*?\S)[\s([-]+(?:19|20)\d\d\b/.exec(s);
  return { type: show ? 'show' : 'movie', title: (m ? m[1] : s.replace(/ (mkv|mp4|avi)$/i, '')).replace(/[\s([-]+(19|20)\d\d\)?$/, '').trim() };
}
