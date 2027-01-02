# Installing Elementum on a Samsung or LG TV, or on Android

Jump to [Samsung (Tizen)](#samsung-tizen), [LG (webOS)](#lg-webos) or [Android](#android).

## Samsung (Tizen)

> The Apps2Samsung path (Option A) was verified on a real TV on 2026-11-09. The Tizen CLI path (Option B) is
> unverified: report anything that differs and it will be fixed here.

Requirements:

- A Samsung TV with Tizen 4.0 or newer (2018+ models), in Developer Mode (below).
- Elementum newer than 0.1.125, serving the `/api` JSON API on a machine in the same network (default port 65220). Update the daemon and TV app together.
- Kodi is optional: without it Elementum uses its built-in search, which you set up from the TV in
  Settings → Built-in search settings.
  Tracker authorization (Trakt, Simkl, MDBList, ...) uses JSON device login and works without Kodi.

If Elementum has a login, the app asks for it. Set it in Kodi under Elementum settings → Addon Startup →
Authorization → "Remote host login/password" (addon settings `remote_login`/`remote_password`, passed to the
daemon as `-localLogin`/`-localPassword`). Without Kodi, pass those flags yourself. The app stores that
password in plain text on the TV.

There are two ways to install:

- **Option A, Apps2Samsung (recommended):** a desktop/phone app that signs and installs the `.wgt` for you.
- **Option B, Tizen CLI:** Samsung's own command-line tools; more steps, nothing third-party.

Both install the same `Elementum-<version>.wgt` from
[GitHub Releases](https://github.com/ElementumOrg/elementum-tv/releases/latest). The TV only accepts it
after it is signed with a certificate made for that TV, which both options do. An app installed one way must
be deleted on the TV before installing it the other way (the certificates differ).

### Option A: Apps2Samsung (recommended)

1. **Developer Mode on the TV:** open **Apps**, type `12345` on the remote (no number keys: press **123** and
   type it on screen) → switch **Developer mode** to **On** → **Host PC IP** = the IP of the computer that will
   run Apps2Samsung → OK → restart the TV. If it doesn't connect later, unplug the TV for 15 seconds.
   ([Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ#-how-to-enable-developer-mode-on-your-tv))
2. **Install Apps2Samsung** on that computer from its
   [latest release](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest) (Windows: also
   `winget install Apps2Samsung.Apps2Samsung`).
3. **Install:** open Apps2Samsung, pick the TV, then pick **Elementum** from the catalog and press **Install**.
   The catalog gets a new release within a few hours; to have it sooner, download `Elementum-<version>.wgt` from our
   [latest release](https://github.com/ElementumOrg/elementum-tv/releases/latest) and pick that file instead.
   The first time, it asks you to sign in to your Samsung account to create the signing certificate (needed on
   Tizen 7+); it reuses it afterwards. Keep the TV connected to the internet during the install.
4. Start **Elementum** from the TV's app list, enter your Elementum IP address (for example `192.168.1.10`)
   and port (default `65220`) and, if set, the login.

To update, install the newer release the same way, or let the TV do it (below). To uninstall, use Apps2Samsung's
installed-apps list, or on the TV: Apps → Elementum → hold Enter → Delete.

#### Automatic updates

[TV-Store](https://github.com/Apps2Samsung/TV-Store), the Apps2Samsung catalog as an app on the TV, can update
Elementum without a computer (not yet tried with Elementum on a real TV). Set it up once:

1. Install **TV-Store** from the catalog in Apps2Samsung (3.0 or newer), like Elementum.
2. In Apps2Samsung, pick the TV, open **TV-Store** and press **Arm TV-Store**. This copies your signing certificates
   to the TV.
3. On the TV, change Developer Mode's **Host PC IP** to `127.0.0.1` and restart the TV. Apps2Samsung 3.2 or newer can
   still connect, through TV-Store: its setting **Connect from Apps2Samsung** turns itself on. Any device in your
   network can then install apps on the TV; limit that under **Devices that may connect**, or turn the setting off.
4. In TV-Store's Settings, turn on **Update apps automatically**. Updates are then installed while TV-Store is open.
5. Optional: turn on **Update while TV-Store is closed (experiment)** to also update when the TV starts. Not every TV
   model supports this; the line under the switch says whether yours does.

### Option B: Tizen CLI

1. **Developer Mode on the TV:** as in Option A step 1, with **Host PC IP** = your PC's IP.
   [Samsung guide](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html#Connecting-the-TV-and-SDK)
2. **Install Tizen Studio.** The CLI-only installer is enough, from
   [developer.samsung.com](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html).
   It does **not** include the Certificate Manager, so add it and the Samsung Certificate Extension:
   ```sh
   ~/tizen-studio/package-manager/package-manager-cli.bin install --accept-license Certificate-Manager,cert-add-on
   ```
   (on Windows, `C:\tizen-studio\package-manager\package-manager-cli.exe`, unverified). Add `~/tizen-studio/tools`
   and `~/tizen-studio/tools/ide/bin` to your `PATH` (on Windows, `C:\tizen-studio\tools` and
   `C:\tizen-studio\tools\ide\bin`).
3. **Connect:** find the TV's IP (Settings → General → Network → Network Status → IP Settings), then
   ```sh
   sdb connect <TV_IP>
   sdb devices            # shows the device name, e.g. UE55NU7400 or <TV_IP>:26101
   ```
4. **Create a Samsung certificate:** open Certificate Manager (`~/tizen-studio/tools/certificate-manager/`,
   unverified path) → **+** → **Samsung** → **TV** → create a profile (any name, e.g. `MyTV`) → create an
   author certificate → sign in with your Samsung account → for the distributor certificate keep **Public**
   privilege and make sure the connected TV's **DUID** is in the list (it is filled in automatically while `sdb`
   is connected) → finish.
   [Samsung guide](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)
5. **Download** `Elementum-<version>.wgt` from the
   [latest release](https://github.com/ElementumOrg/elementum-tv/releases/latest) into the current folder.
6. **Re-sign it** with your profile. Use absolute paths: the `tizen` launcher changes directory.
   ```sh
   tizen package -t wgt -s MyTV -o "$PWD/resigned" -- "$PWD/Elementum-<version>.wgt"
   ```
7. **Install:**
   ```sh
   tizen install -n "$PWD/resigned/Elementum-<version>.wgt" -t <device>
   ```
   **Elementum** now appears in the TV's app list.

To update, repeat steps 5–7. To uninstall, delete it from the TV's app list, or run
`tizen uninstall -p ElmntmTV01 -t <device>` (unverified: if that fails, try the app id `ElmntmTV01.Elementum`).

**Emulator:** install the TV extension and emulator (`package-manager-cli.bin install --accept-license
TV-SAMSUNG-Public,TV-SAMSUNG-Public-Emulator`), then start a TV emulator from Emulator Manager. It appears in
`sdb devices` and you can `tizen install` to it the same way. The emulator should accept the default Tizen
certificate, so the downloaded `.wgt` may install without step 6 (unverified).

### Troubleshooting (pending verification on a real TV)

**Apps2Samsung**

- *The app tile shows a plain letter ("E") instead of the Elementum icon:* the TV keeps the tile it created at the
  first install when you install a new version over an existing one. Uninstall Elementum on the TV (Apps →
  Elementum → Delete), restart the TV, then install again. Verified on a real TV; your server settings need to be
  entered again afterwards.
- *The TV is not found or "not ready":* Apps2Samsung says what is missing (Developer Mode off, Host PC IP pointing
  at another computer, restart needed). Fix that on the TV and restart it; unplugging it for 15 seconds helps when
  a normal restart doesn't.
- *Certificate rejected (`[118, -12]`):* the TV needs internet access during the install and a correct date and
  time (Settings → General → System Manager → Time). If both are fine, create a new certificate in Apps2Samsung.
- *"Signed with a different certificate":* an Elementum installed another way (Option B) is still on the TV.
  Delete it on the TV, then install again.
- *"Needs a newer Tizen":* the TV is older than Tizen 4.0, which Elementum does not support.

**Tizen CLI**

- *`sdb connect` fails or the device is "offline":* PC and TV must be in the same subnet; Host PC IP on the
  TV must be your PC's current IP; restart the TV after changing it; try `sdb kill-server` and connect
  again. Firewalls must allow TCP 26101.
- *Install fails with a certificate / signature error:* the `.wgt` was not re-signed, or the profile's
  distributor certificate does not include this TV's DUID. Recreate the certificate while the TV is
  connected (step 4) and re-sign. If Elementum signed with a different certificate is installed, delete it first.
- *`tizen` not found:* the `tools/ide/bin` folder is not on your `PATH`.

**Both**

- *"Waiting for Elementum at IP:port…" does not go away:* check that Elementum is running, that the address
  is the machine's LAN IP (not `127.0.0.1`), that port 65220 is open in its firewall, and that
  `http://<IP>:65220/api/system/info` opens in a browser on another device (JSON, or a JSON 401 error when
  a login is set, both mean it is reachable).
- *The app asks for a login again:* the user name or password does not match Elementum's settings.

## LG (webOS)

> **Experimental.** Nobody has tested this app on a real LG TV yet: the maintainers have no LG hardware. It may
> not work, or work only partly. Please report what you see (GitHub issue, "LG webOS" template).

Requirements:

- An LG TV with webOS 4.0 or newer (2018+ models).
- The same Elementum server as for Samsung (see above), reachable from the TV.
- Elementum newer than 0.1.125 converts what the TV does not play, for example DTS sound, and switches the tracks inside of
  the film. With an older one, track switching depends on what the TV exposes, and DTS has no sound on many models.

Both options below install the same `Elementum-<version>.ipk` from
[GitHub Releases](https://github.com/ElementumOrg/elementum-tv/releases/latest).

### Option A: webOS Dev Manager

1. **Developer Mode on the TV:** install the **Developer Mode** app from the LG Content Store (called Apps on
   newer TVs), sign in with an LG developer account (free, from
   [webostv.developer.lge.com](https://webostv.developer.lge.com)), turn on **Dev Mode Status** (the TV restarts),
   then open the app again and turn on **Key Server**. Keep the app open: it shows the TV's IP address and the
   passphrase you need in the next step.
2. Install [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) on your computer and add the TV
   (its IP address is shown in the Developer Mode app). Follow the key-server steps Dev Manager shows.
3. Download `Elementum-<version>.ipk` and install it from Dev Manager, then start **Elementum** from the TV.

**The session expires.** Developer Mode stays active only for a limited time; extend it in the Developer Mode app
from time to time. Extending needs the TV online; an expired session cannot be extended, and the app is removed
with it (reinstall, then enter the server again; your settings are likely lost with it).

### Option B: `ares-*` command line

```sh
npm install -g @webos-tools/cli
ares-setup-device                          # add the TV: a name, its IP, port 9922, user "prisoner"
ares-novacom --device <name> --getkey      # fetches the key (Key Server on); enter the passphrase shown on the TV
ares-install --device <name> Elementum-<version>.ipk
ares-launch --device <name> io.github.elementumorg.elementum
```

The same session expiry applies.

### Option C: rooted TV with Homebrew Channel

A TV rooted with [Homebrew Channel](https://www.webosbrew.org/) has no session expiry. Install the `.ipk`
with Dev Manager (it also manages rooted TVs; turn on SSH in Homebrew Channel's settings) or with
`ares-install`. Rooting is **at your own risk**; follow the instructions on
[webosbrew.org](https://www.webosbrew.org/) for your model.

### First start, update, uninstall

- First start: the same Setup as on Samsung. Enter the Elementum IP address, port (default `65220`) and, if set,
  the login.
- Update: install the newer `.ipk` over the old one. Settings are kept, because the app id stays the same.
- Uninstall: remove it from the TV's app list, in Dev Manager's app list, or with
  `ares-install --device <name> --remove io.github.elementumorg.elementum`.

Troubleshooting: the **Both** list in [Troubleshooting](#troubleshooting-pending-verification-on-a-real-tv) also
applies to LG.

## Android

For phones and tablets, not for Android TV. Tried on emulators only, not yet on a real phone.

Requirements:

- Android 8.0 or newer, with an up-to-date "Android System WebView" (105 or newer, Google Play updates it). In an
  older one the menu lies over the video.
- Elementum newer than 0.1.125, on another machine in the same network: the app does not contain it. With an older
  Elementum the app opens, but the page's own player plays (no AC3, and for many files no choice of audio and
  subtitles), and Settings has no "Change server".

Install:

1. On the phone, download `Elementum-<version>.apk` from
   [GitHub Releases](https://github.com/ElementumOrg/elementum-tv/releases/latest) and open it. Android asks once to
   allow installing apps from your browser or file manager.
2. Start **Elementum**, enter your Elementum IP address (for example `192.168.1.10`; add `:port` if it is not
   `65220`) and, if set, the login.

To update, install the newer `.apk` over the old one. To change the server, use Settings → Change server. To
uninstall, remove it like any other app.

Sound: AC3, E-AC3, DTS and TrueHD play on every phone, the app contains decoders for them.
