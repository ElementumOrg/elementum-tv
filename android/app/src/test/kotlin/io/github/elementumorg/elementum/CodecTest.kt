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
}
