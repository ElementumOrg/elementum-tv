package io.github.elementumorg.elementum

import org.junit.Assert.assertEquals
import org.junit.Test

class CodecTest {
    @Test
    fun names() {
        val names = mapOf(
            "audio/mp4a-latm" to "AAC",
            "audio/ac3" to "AC3",
            "audio/eac3-joc" to "E-AC3",
            "audio/true-hd" to "TrueHD",
            "audio/vnd.dts" to "DTS",
            "audio/vnd.dts.hd;profile=lbr" to "DTS-HD",
            "audio/mpeg" to "MP3",
            "audio/opus" to "OPUS",
            null to null,
        )
        for ((mime, name) in names) assertEquals(mime, name, codecName(mime))
    }

    @Test
    fun codecsForElementum() {
        val (video, audio) = codecNames(
            listOf(
                "video/avc" to setOf(1, 8), // Baseline, High
                "video/hevc" to setOf(1, 2), // Main, Main 10
                "video/dolby-vision" to setOf(256), // profile 8
                "audio/mp4a-latm" to emptySet(),
                "audio/opus" to emptySet(),
            ),
        )
        assertEquals(listOf("h264", "hevc", "hevc_10"), video)
        assertEquals(listOf("aac", "opus", "ac3", "eac3", "dts", "truehd", "pcm"), audio)
    }
}
