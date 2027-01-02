# elementum-tv

A Samsung (Tizen) and LG (webOS) TV app, an Android phone and tablet app, and Elementum's Web UI: a front-end for
[Elementum](https://github.com/elgatito/elementum) on your LAN. Browse movies and shows, search, pick a torrent
stream and play it on the TV. The TV app talks to Elementum directly,
and Elementum searches the torrent sites itself (its built-in search), so Kodi is optional.

| | |
|---|---|
| ![Home](docs/screenshots/01-home.jpg) | ![Movies with badges](docs/screenshots/02-movies.jpg) |
| ![Show details](docs/screenshots/03-details.jpg) | ![Season episodes](docs/screenshots/04-episodes.jpg) |
| ![Stream list](docs/screenshots/05-streams.jpg) | ![Starting playback](docs/screenshots/06-buffering.jpg) |
| ![Player](docs/screenshots/07-player.jpg) | ![Audio and subtitle tracks](docs/screenshots/08-tracks.jpg) |
| ![Torrents](docs/screenshots/09-torrents.jpg) | ![Person page](docs/screenshots/10-person.jpg) |

## Requirements

- **Elementum 0.1.126 or newer.** The app warns about an older one, and can't connect to those before 0.1.120, which
  have no `/api` JSON API. It must run on a machine reachable
  from the TV on the LAN (default port 65220), as the Kodi add-on, on a server or in
  [Docker](https://github.com/ElementumOrg/elementum-docker). Update the daemon and TV app together.
- **Kodi is optional.** Without it Elementum searches with its built-in search, set up from the TV
  (Settings → Built-in search settings). With Kodi, Elementum's "Search torrents with" setting decides between
  the built-in search and Kodi provider add-ons such as Burst.
  Tracker authorization (Trakt, Simkl, MDBList, ...) uses JSON device login and works without Kodi.
- A Samsung TV with **Tizen 4.0 or newer** (2018+ models), in **Developer Mode** for sideloading
  (see INSTALL.md).
- Or an LG TV with **webOS 4.0 or newer** (2018+ models), in Developer Mode or rooted with Homebrew Channel
  (see INSTALL.md). **Experimental: not yet tested on a real TV.**
- Or an Android phone or tablet, see [Android app](#android-app).

## Install

See [INSTALL.md](INSTALL.md). The recommended way is **Apps2Samsung**, which signs and installs the `.wgt` from
[GitHub Releases](https://github.com/ElementumOrg/elementum-tv/releases/latest) for you
(notes in [docs/apps2samsung.md](docs/apps2samsung.md)). The Tizen CLI works too.
On LG, install `Elementum-<version>.ipk` from the same release (see [INSTALL.md](INSTALL.md#lg-webos)).
On Android, install `Elementum-<version>.apk` (see [INSTALL.md](INSTALL.md#android)).

## Features

- Home rows (Next up, trending, watchlist) and a Library screen.
- Browse movies and shows (popular, trending, IMDb Top 250, random and more), search, advanced search (title, years,
  genres, countries, languages, cast), details, seasons and episodes, with a focus on the first unwatched episode.
- Posters carry badges (library, collection, watchlist, watched) and progress bars; watched state is
  shown for movies, episodes and seasons.
- Context menu (long-press OK, ⋮ or right click in a browser): add to or remove from the library, watchlist and
  collection, mark watched or unwatched.
- Trakt and other tracker lists (movies and shows), shown under the tracker's name, and Trakt's calendars.
- TV channels from IPTV playlists (M3U by address, path or upload): groups, sorting by number or name, quick switching,
  a list of channels over the playing one (hold OK), and a TV guide (XMLTV) with now, next and the days ahead.
- Torrents screen: progress, speed, peers, ratios and totals, sorting, pause, resume and remove (one, selected or
  all), the choice of files, checking the data again, and assigning a torrent to a movie or episode.
- Elementum's own settings, as Kodi shows them, and uploading its log or Kodi's for reporting issues.
- In a browser also: list or poster view, play in a chosen Kodi, add torrents by link or file, search torrents by any
  text, the piece map, the torrents history, and cleaning up or playing leftover files in the download folder.
- Actor pages with their movies and shows.
- Stream list with quality, codec, audio, size, seeds and provider badges.
- Player built on Samsung's AVPlay: seek (±10 s, FF/RW ±60 s), resume, and audio and subtitle switching without
  pausing (Green cycles audio, Yellow cycles subtitles). On LG it uses the TV's own HTML5 player; seek and resume
  are the same, switching a track loads the film again at the same place (see below).
- Films the device cannot play are converted by Elementum while they play (newer than 0.1.125), for example DTS sound.
  Separate audio and subtitle files of a torrent can be chosen like the tracks inside of the film.
- LG Magic Remote pointer: click presses, hover focuses buttons, the sidebar and fields; the player controls are
  clickable.
- Elementum's own notifications, progress, questions and input prompts appear on the TV.
- Settings for the server (address, port, login), the language, and a dark or light theme, which
  can follow the system in a browser and on Android.
- Built-in search settings: public and private providers (with the logins of private trackers), filters and other
  search options, and the cookie sync with GitHub sign-in by code and the choice of its Gist.
- 22 languages, following the TV or chosen in Settings, for all apps of the same Elementum. All but English are machine-drafted
  (see [docs/translations.md](docs/translations.md)).

## LG webOS: known limitations and untested areas

LG support is **experimental**. The maintainers have no LG TV, so nothing has been tested on real hardware.

- Tracks inside of the film are switched by Elementum, which sends the TV a new stream. With Elementum 0.1.125 or older it
  depends on what the TV exposes and may be missing.
- Elementum converts DTS sound, which many 2020-2022 LG models do not play. Which other formats a model plays is taken from
  LG's documentation.
- In Developer Mode the session expires and the TV then removes sideloaded apps unless you renew it.
- Please report what works and what doesn't: open a GitHub issue with the "LG webOS" template.

## Android app

A phone and tablet app: it shows Elementum's Web UI and plays video with a native player. It does not contain
Elementum, which runs on another machine as above. It is not made for Android TV (no launcher entry, not tried with
a remote). **It was tried on emulators with Android 13 and 16 only, not yet on a real phone.**

- Android 8.0 or newer.
- An up-to-date "Android System WebView", 105 or newer (Google Play updates it). In an older one the menu lies over the
  video.
- Elementum newer than 0.1.125, because the page's side of the player comes with Elementum's Web UI. With an older one
  the app opens, but the page's own player plays (no AC3, and for many files no choice of audio and subtitles), and
  Settings has no "Change server".
- AC3, E-AC3, DTS and TrueHD sound plays on every phone: the app contains FFmpeg decoders for them, built by the Jellyfin
  project ([source](https://github.com/jellyfin/jellyfin-androidx-media), GPL-3.0).

## Security notes

- Elementum's API (`/api`) allows requests from **any origin** (CORS `*`), and its login is **off by
  default**, so any device on your LAN, and any web page you open, can use it. Set a login: in Kodi, Elementum settings →
  Addon Startup → Authorization → "Remote host login/password" (the addon settings `remote_login` /
  `remote_password`, which the addon passes to the daemon as `-localLogin` / `-localPassword`). Then enter
  them in the TV app. Without Kodi (settings-file mode) pass those flags yourself; `settings.json` does not
  carry the login.
- The login does not cover `/files/`, Elementum's file server used by Kodi.
- The app stores the Elementum **password in plain text** on the TV, the Android app in its private storage.
- Logins of private trackers entered in Built-in search settings are sent to Elementum and stored there
  (`providers/settings.json` in its profile), not on the TV. Elementum never sends passwords or passkeys back.
- Stream links are HMAC-signed and expire, so the player needs no credentials, but do not share them.
- Notifications forwarded to the TV can contain **file paths and error text** from the Elementum host, and
  stream entries can contain host paths or provider URLs with passkeys.
- Run Elementum only on a network you trust; do not expose its port to the internet.

## Development

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci              # install pinned dependencies
npm run dev         # dev server; open the printed URL in Chrome (layout is fixed at 1920x1080)
npm run build       # production build into dist/ (index.html, config.xml, icon.png, assets/)
npm run dev:web     # dev server of the Web UI, against $ELEMENTUM_URL (default http://127.0.0.1:65220)
npm run build:web   # Web UI build into dist-web/
npm run typecheck   # tsc --noEmit
npm test            # vitest (builds dist/ and dist-web/ first; includes the i18n completeness and build tests)
npm run api:sync    # copy api/json/openapi.yaml from Elementum and regenerate src/api/schema.d.ts
```

`api:sync` resolves `$ELEMENTUM_REF` to a commit and reads `api/json/openapi.yaml` with `git show` from
`$ELEMENTUM_REPO` (defaults: `../elementum`, ref `api`). Commit the daemon's spec move first, then sync
from that commit, for example:

```sh
ELEMENTUM_REPO=/path/to/elementum ELEMENTUM_REF='<committed-spec-ref>' npm run api:sync
```

Commit `api/openapi.yaml`, `src/api/schema.d.ts`, `src/api/min-version.ts` and `api/SPEC_REF` together after
syncing; do not edit them by hand. `min-version.ts` is the oldest Elementum with this API: the app warns when it connects to an older one.
Releases require the latest Elementum release instead, see below.
The unversioned API migration is pinned to daemon commit `f667ef3`.

**Android app:** in `android/`, with JDK 21 and the Android SDK (platform 37.0, build-tools 36.0.0, `ANDROID_HOME`
set). The APK is written below `android/app/build/outputs/apk/`.

```sh
cd android
./gradlew testDebugUnitTest lintDebug assembleDebug
# a signed release; without the two variables the APK is unsigned
ELEMENTUM_KEYSTORE=/path/to/elementum.p12 ELEMENTUM_KEYSTORE_PASSWORD=... ./gradlew assembleRelease
```

**Against a dev daemon:** build and run Elementum from the `api` branch, open the dev server URL in Chrome and
enter the daemon's IP and port (for example `127.0.0.1` and `65220`) on the setup screen. The API's CORS
headers allow the browser to call it directly. Without a TV, playback uses an HTML5 player instead of AVPlay.

**Web UI:** the same app built with `--mode web` (`__WEB__` in the code). Elementum serves it at `/web/`; it calls the API
under `/webui` on its own address, has no server setup and uses the browser's focus and history. It is built into
Elementum's binary: `make bundle` in [elementum](https://github.com/elgatito/elementum) builds it from this checkout, and
release builds from `main` on GitHub.

Elementum refuses `/api/settings` and `/api/iptv` to web pages that are not TV apps, so with `npm run dev` those
screens need a TV user agent or `npm run dev:web`.

### Project structure

```
src/api/       typed API client (schema.d.ts is generated)
src/uiClient.ts  long-poll client for Elementum's UI host (dialogs, toasts, questions)
src/screens/   Home, lists, search, details, seasons, streams, buffering, Torrents, person, settings
src/player/    player (AVPlay and HTML5 behind one interface), OSD, track panel
src/nav/       D-pad focus (spatial navigation), long press, screen stack, key codes
src/ui/        shared components and Elementum UI-host dialogs/toasts
src/i18n/      one JSON per language; en.json is the source
src/web/       what only the Web UI has: history, styles, Kodi, adding torrents
web/           Web UI favicon
public/        config.xml, icon
scripts/       api:sync, sync-languages, version, release-min-version
test/          vitest tests
android/       the Android app
docs/          notes, install helpers, screenshots, translations
```

## How releases are built

`.github/workflows/build.yml` runs typecheck and tests, then packages `dist/` into `Elementum-<version>.wgt`
with the Tizen Studio CLI. It also packages the `.ipk` and builds the Android APK. Every run uploads the `wgt` and
`dist` artifacts. Pushing a tag also creates a GitHub Release with the `.wgt`, `.ipk` and signed `.apk` attached, and
the changes of the version from `CHANGELOG.md` as its description:

```bash
git tag v0.5.0 && git push origin v0.5.0
```

Nothing needs to be changed before: the build takes the version from the tag, writes it to all files that have it and
dates the "Unreleased" part of `CHANGELOG.md` (`scripts/version.mjs`), and commits that to `main` after the release.

A release requires the latest published Elementum (`scripts/release-min-version.sh`). When the app uses an API that is
not in it yet, the build fails: release Elementum first, then re-run the workflow.

Optional repository secrets `TIZEN_AUTHOR_P12_BASE64` (`base64 -w0 author.p12`) and `TIZEN_AUTHOR_PASSWORD` give
release builds a stable Tizen author certificate. They are used on pushes only; pull requests and runs without
them sign with a throwaway certificate. Installers re-sign the package for the TV anyway.

The Android APK is signed with the secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 elementum.p12`) and
`ANDROID_KEYSTORE_PASSWORD`, on pushes only. A release needs them: without them the build of a tag fails, and other
runs upload a debug build as the artifact `apk-debug`. Make the key once, outside the repository:

```sh
keytool -genkeypair -keystore elementum.p12 -storetype PKCS12 -alias elementum -keyalg RSA -keysize 4096 -validity 10000
```

Keep the file and its password: Android updates an app only when the key stays the same.

## Translations

All languages except English are machine-drafted and need native-speaker review. Contributions are welcome:
see [docs/translations.md](docs/translations.md).

## Changelog and license

See [CHANGELOG.md](CHANGELOG.md). Licensed under the [GNU General Public License v3.0](LICENSE); versions up to 0.6.0
are under the MIT license.
