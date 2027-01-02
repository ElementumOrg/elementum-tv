package io.github.elementumorg.elementum

import android.media.MediaCodecInfo.CodecProfileLevel
import android.media.MediaCodecList
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import androidx.annotation.OptIn
import androidx.lifecycle.Lifecycle
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.DefaultTrackNameProvider
import androidx.media3.ui.PlayerView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

private const val BRIDGE = "ElementumAndroid"
private val KINDS = mapOf("audio" to C.TRACK_TYPE_AUDIO, "text" to C.TRACK_TYPE_TEXT)

/** The short name of an audio codec, for the list of tracks. */
fun codecName(mime: String?): String? = when {
    mime == null -> null
    mime == "audio/mp4a-latm" -> "AAC"
    mime.startsWith("audio/eac3") -> "E-AC3"
    mime == "audio/true-hd" -> "TrueHD"
    mime.startsWith("audio/vnd.dts.hd") -> "DTS-HD"
    mime.startsWith("audio/vnd.dts") -> "DTS"
    mime == "audio/mpeg" -> "MP3"
    mime == "audio/mpeg-L2" -> "MP2"
    mime == "audio/raw" -> "PCM"
    else -> mime.substringAfter('/').uppercase()
}

// The decoders that the app brings for every phone (see build.gradle.kts), and what Media3 itself reads without a decoder
private val OWN_AUDIO = listOf("ac3", "eac3", "dts", "truehd", "pcm")
private val AUDIO = mapOf(
    "audio/mp4a-latm" to "aac", "audio/mpeg" to "mp3", "audio/flac" to "flac", "audio/opus" to "opus", "audio/vorbis" to "vorbis",
)
private val VIDEO = mapOf(
    "video/avc" to "h264", "video/hevc" to "hevc", "video/av01" to "av1", "video/x-vnd.on2.vp9" to "vp9", "video/mp4v-es" to "mpeg4", "video/mpeg2" to "mpeg2",
)
private val PROFILES = mapOf(
    "video/avc" to CodecProfileLevel.AVCProfileHigh10 to "h264_10",
    "video/hevc" to CodecProfileLevel.HEVCProfileMain10 to "hevc_10",
    "video/dolby-vision" to CodecProfileLevel.DolbyVisionProfileDvheStn to "dv5",
)

/** The codecs by Elementum's names, from the decoders of a phone: their MIME types and profiles. */
fun codecNames(decoders: List<Pair<String, Set<Int>>>): Pair<List<String>, List<String>> {
    val mimes = decoders.map { it.first.lowercase() }
    val profiles = PROFILES.filterKeys { (mime, profile) -> decoders.any { it.first.equals(mime, true) && profile in it.second } }
    return Pair(
        VIDEO.filterKeys { it in mimes }.values + profiles.values,
        AUDIO.filterKeys { it in mimes }.values + OWN_AUDIO,
    )
}

/** Plays behind the page, which talks to it with JSON messages (src/player/android.ts). */
@OptIn(UnstableApi::class)
class NativePlayer(private val activity: MainActivity, private val web: WebView, private val view: PlayerView) {
    private var player: ExoPlayer? = null
    private var page: JavaScriptReplyProxy? = null
    private var id = 0
    private var live = false
    private var ready = false // has been, since open
    private var seeking = false

    private val handler = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            sendTime()
            handler.postDelayed(this, 500)
        }
    }

    /** Gives the bridge to the pages of this origin, those loaded from now on. */
    fun attach(server: String) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.removeWebMessageListener(web, BRIDGE)
        try {
            WebViewCompat.addWebMessageListener(web, BRIDGE, setOf(server)) { _, message, _, isMainFrame, reply ->
                if (isMainFrame && message.type == WebMessageCompat.TYPE_STRING) receive(message.data.orEmpty(), reply)
            }
        } catch (_: IllegalArgumentException) {
            // An address that WebView takes for no origin: the page plays with <video>.
        }
    }

    fun pause() {
        player?.pause()
    }

    fun close() {
        handler.removeCallbacks(tick)
        view.player = null
        view.visibility = View.GONE
        player?.release()
        player = null
    }

    private fun receive(json: String, reply: JavaScriptReplyProxy) {
        try {
            val m = JSONObject(json)
            when (m.getString("cmd")) {
                "screen" -> activity.fullScreen(m.getBoolean("on"))
                "open" -> {
                    val url = m.getString("url")
                    val scheme = Uri.parse(url).scheme?.lowercase()
                    if (scheme != "http" && scheme != "https") return
                    page = reply
                    open(m.getInt("id"), url, m.getDouble("start"), m.getBoolean("live"))
                }
                "play" -> play()
                "pause" -> pause()
                "close" -> close()
                "seek" -> seek(m.getDouble("s"))
                "track" -> choose(m.getString("kind"), m.getInt("index"))
                "server" -> activity.changeServer()
                "theme" -> activity.theme(m.getBoolean("light"))
                "codecs" -> {
                    val (video, audio) = codecNames(decoders())
                    @Suppress("RequiresFeature")
                    reply.postMessage(JSONObject().put("ev", "codecs").put("video", JSONArray(video)).put("audio", JSONArray(audio)).toString())
                }
            }
        } catch (_: JSONException) {
        }
    }

    private fun decoders() = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { !it.isEncoder }.flatMap { codec ->
        codec.supportedTypes.map { type ->
            type to codec.getCapabilitiesForType(type).profileLevels.map { it.profile }.toSet()
        }
    }

    private fun open(id: Int, url: String, start: Double, live: Boolean) {
        close()
        this.id = id
        this.live = live
        ready = false
        seeking = false
        val http = DefaultHttpDataSource.Factory().setReadTimeoutMs(60_000) // a torrent can stall
        val renderers = DefaultRenderersFactory(activity)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
            .setEnableDecoderFallback(true)
        val movie = AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build()
        val p = ExoPlayer.Builder(activity, renderers)
            .setMediaSourceFactory(DefaultMediaSourceFactory(http))
            .setAudioAttributes(movie, true)
            .setHandleAudioBecomingNoisy(true)
            .build()
        player = p
        // The page's timers run in the background too, and nothing may start to play there.
        val visible = activity.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
        p.playWhenReady = visible
        p.addListener(listener(p))
        // A live stream's own start is its live edge, not 0.
        if (start > 0 && !live) p.setMediaItem(MediaItem.fromUri(url), (start * 1000).toLong())
        else p.setMediaItem(MediaItem.fromUri(url))
        view.player = p
        view.keepScreenOn = visible
        view.visibility = View.VISIBLE
        if (visible || !live) p.prepare() else sendState()
        tick.run()
    }

    private fun play() {
        val p = player ?: return
        p.play()
        if (p.playbackState == Player.STATE_IDLE) { // a paused live stream was stopped
            if (live) p.seekToDefaultPosition()
            p.prepare()
        }
    }

    private fun seek(s: Double) {
        val p = player ?: return
        seeking = true
        p.seekTo((s * 1000).toLong())
    }

    private fun listener(p: ExoPlayer) = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            when (playbackState) {
                Player.STATE_BUFFERING -> send("buffering") { put("percent", 0) }
                Player.STATE_READY -> {
                    // The page reads the tracks again only on what follows.
                    sendTracks()
                    sendTime()
                    if (!ready) sendState()
                    ready = true
                    send("buffering") { put("percent", 100) }
                    if (seeking) send("seeked")
                    seeking = false
                }
                Player.STATE_ENDED -> send("ended")
            }
        }

        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            view.keepScreenOn = playWhenReady
            // IPTV providers count open streams.
            if (live && !playWhenReady) p.stop()
            if (ready || (live && !playWhenReady)) sendState()
        }

        override fun onTracksChanged(tracks: Tracks) = sendTracks()

        override fun onPlayerError(error: PlaybackException) {
            val item = p.currentMediaItem?.localConfiguration
            // The address of a live stream often does not tell that it is HLS.
            if (live && item != null && item.mimeType == null &&
                error.errorCode == PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED &&
                item.uri.path?.endsWith(".m3u8", ignoreCase = true) != true
            ) {
                p.setMediaItem(MediaItem.Builder().setUri(item.uri).setMimeType(MimeTypes.APPLICATION_M3U8).build())
                p.prepare()
            } else {
                send("error") { put("message", error.errorCodeName) }
            }
        }
    }

    private fun send(event: String, fill: JSONObject.() -> Unit = {}) {
        // Only set by a message of the bridge, so the feature is there.
        @Suppress("RequiresFeature")
        page?.postMessage(JSONObject().put("id", id).put("ev", event).apply(fill).toString())
    }

    private fun sendState() {
        val p = player ?: return
        send("state") { put("playing", p.playWhenReady) }
    }

    private fun sendTime() {
        val p = player ?: return
        send("time") {
            put("position", p.currentPosition / 1000.0)
            put("duration", if (p.duration == C.TIME_UNSET) 0.0 else p.duration / 1000.0)
        }
    }

    /** The tracks of a kind over all groups: the page knows them by their place in this list. */
    private fun tracks(type: Int): List<Pair<Tracks.Group, Int>> =
        player?.currentTracks?.groups.orEmpty().filter { it.type == type }.flatMap { g -> (0 until g.length).map { g to it } }

    private fun sendTracks() {
        val names = DefaultTrackNameProvider(activity.resources)
        send("tracks") {
            for ((kind, type) in KINDS) {
                val list = tracks(type).mapIndexed { index, (group, i) ->
                    val format = group.getTrackFormat(i)
                    var label = names.getTrackName(format)
                    val codec = if (type == C.TRACK_TYPE_AUDIO) codecName(format.sampleMimeType) else null
                    if (codec != null) label += " · $codec"
                    if (!group.isTrackSupported(i, true)) label += " ✕"
                    JSONObject().put("index", index).put("label", label).put("current", group.isTrackSelected(i))
                }
                put(kind, JSONArray(list))
            }
        }
    }

    private fun choose(kind: String, index: Int) {
        val p = player ?: return
        val type = KINDS[kind] ?: return
        val params = p.trackSelectionParameters.buildUpon()
        if (index == -1 && type == C.TRACK_TYPE_TEXT) {
            params.setTrackTypeDisabled(type, true)
        } else {
            val track = tracks(type).getOrNull(index)
            // The page has marked it already: tell it what really plays.
            if (track == null || !track.first.isTrackSupported(track.second, true)) return sendTracks()
            params.setTrackTypeDisabled(type, false)
                .setOverrideForType(TrackSelectionOverride(track.first.mediaTrackGroup, track.second))
        }
        p.trackSelectionParameters = params.build()
    }
}
