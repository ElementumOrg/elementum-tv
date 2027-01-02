# Changelog

## Unreleased

- In a browser, the left and right arrow keys always seek in the player. Once the controls had been hidden, they moved between the buttons instead.

## 0.7.0 - 2027-01-02

- Android app for phones and tablets (Android 8.0 or newer): Elementum's Web UI with a native video player, and the choice of audio and subtitles. AC3, E-AC3, DTS and TrueHD sound plays on every phone. It needs Elementum newer than 0.1.125.
- In a browser without fullscreen, as on iPhone, the player no longer shows the fullscreen button.
- Films the device cannot play are converted by Elementum while they play: DTS sound on Samsung and LG TVs and in browsers, 10-bit H.264, HEVC in browsers without it, HDR and Dolby Vision. In browsers and on Android AV1 and VP9 keep their picture, only the sound is converted. It needs Elementum newer than 0.1.125.
- Separate audio and subtitle files of a torrent are in the lists of audio and subtitles. In browsers and on LG TVs the audio tracks inside of the film can be chosen too.
- A light theme, chosen in Settings → Theme, or Automatic: as in the system of the computer or phone (a TV stays dark then). Like the language, it is kept by Elementum and used by all apps connected to it. The player is always dark. It needs Elementum newer than 0.1.125.
- The license is now GPL-3.0 instead of MIT.
- Needs Elementum 0.1.126 or newer.

## 0.6.0 - 2026-12-31

- Settings → Upload the log: choose Elementum's own log or, with a Kodi connected, Kodi's. On the TV too, where the link is shown on the screen. Elementum's own log needs Elementum 0.1.125 or newer.
- TV channels: the title and the buttons stay on the screen while the list scrolls, and long lists stay fast.
- TV channels: Channel up and down on the remote (Page Up and Page Down in a browser) turn pages of the list. On the TV, ▶ goes to the scrollbar, where ▲▼ turn pages too.
- TV channels opens where you left it, also after a restart: the playlist, the group, the sorting and the last channel.
- While a channel plays, Back closes its information first, and the channel only when the information is hidden.
- While a channel plays, Channel up is the previous channel of the list and Channel down the next one, like ▲▼.
- TV: dialogs are in the middle of the screen again, long ones were cut off on the right.
- Needs Elementum 0.1.124 or newer.

## 0.5.0 - 2026-12-29

- Elementum's questions about playback now show here, on the device that plays: use a torrent it already has, continue from where you stopped, and keep downloading or delete the files after stopping.
- Adding a movie or show that was removed from the library asks first, and the first search offers to import the settings of the Burst add-on, as in Kodi.
- The language chosen in Settings is kept by Elementum and used by all apps connected to it: the Web UI in every browser and at every address, and the TVs.
- Back on a yes/no question means No, as in Kodi.
- TV: the list of channels scrolls with the remote again.
- TV: buttons in the channel player, reached with ◀▶: previous, pause, stop, next, list, audio and subtitles, guide.
- The list of channels over the picture shows the programme on its own line, so a long channel name no longer hides it.
- Settings: choose the tracker (Trakt, Simkl, MDBList, Scrob) next to linking its account.
- Elementum settings are easier to read: what each category holds, a panel for every section, switches for on and off.
- In a browser: Settings → Storage shows the disk and the files left in the download folder by torrents that are gone, and deletes the chosen ones.
- Advanced search, opened from Search: by title, years, genres, countries, languages and cast, sorted by popularity, rating, votes, year or title.
- Movies and TV Shows: the lists Most Voted, Random and, for movies, IMDb Top 250.
- Trakt's calendars, in the tracker's movies and shows: yours, once Trakt is linked, and those of everyone.
- Torrents: check a torrent's data again, and assign a torrent to a movie, a season or an episode.
- In a browser: Torrents → Torrents history lists the torrents added before, to download or play them in Kodi again.
- In a browser: Settings → Storage plays the leftover video and audio files the browser can play, and downloads the others.
- In a browser: Settings → Support has the documentation, where to report an issue, and a button that uploads the log and gives a link to it.
- Needs Elementum 0.1.124 or newer.

## 0.4.0 - 2026-12-24

- The app is now also Elementum's Web UI, built into its binary in place of the old one.
- Settings → Elementum settings: all of Elementum's own settings, on the TV too.
- Torrents: totals, sorting, pause and resume all, actions on several torrents, ratios and seed time, and the choice of files.
- The context menu adds to and removes from the watchlist and the collection.
- TV channels from IPTV playlists (M3U), with groups, sorting, and switching to the next and previous channel.
- TV guide (XMLTV) for the channels: what is on, what is next and the days ahead. It opens from the player too, in a browser.
- Hold OK while a channel plays to choose another one from a list over the picture.
- A channel is opened once, and closed on pause in a browser, as IPTV providers limit parallel streams.
- The library can be filtered by genre, country, language and watched status, and sorted.
- Torrents show the movie or episode they were added for.
- Settings → What's new: the changes of the app and of Elementum.
- Needs Elementum 0.1.123 or newer, and says so when it finds an older one.

## 0.3.0 - 2026-11-18

- LG webOS support (experimental, untested on hardware; the maintainers have no LG TV, so reports are welcome):
  - `Elementum-<version>.ipk` is attached to GitHub Releases next to the `.wgt`; install notes in INSTALL.md.
  - The player uses the TV's HTML5 player; audio and subtitle switching depends on the TV and is unverified.
  - Magic Remote pointer: click presses, hover focuses buttons, the sidebar and fields.
  - The app is built for Chromium 53 (webOS 4.x); the same build is used for the Samsung `.wgt`.
- Settings → Built-in search settings: Elementum's own torrent search, set up from the TV. Switch public and
  private providers on and off, enter the logins of private trackers, change filters, sizes and the other search
  options, and connect the cookie sync to GitHub with a code, then choose its Gist.
- Without Kodi, stream search now works through Elementum's built-in search; the message shown when no search is
  available says what to change.
- Needs Elementum 0.1.120 or newer (until then, built from its `master` branch).

## 0.2.2 - 2026-11-09

First public release candidate.

- Browse movies and shows, search, details, seasons and episodes.
- Library, collection, watchlist and watched badges, progress bars, a long-press context menu for library and
  watched actions.
- Trakt and tracker lists, Torrents screen, actor pages.
- Stream list with quality badges; buffering dialog on a rotating backdrop.
- AVPlay player with item info, seek, resume, and audio and subtitle switching without pausing.
- Elementum notifications, progress, questions and input prompts shown on the TV.
- 22 languages (machine-drafted, review wanted).
- App icon fixes (RGBA icon, `base_screen_resolution`); after upgrading from an older install, uninstall and
  reinstall to refresh the launcher tile (see INSTALL.md).
