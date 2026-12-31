package io.github.elementumorg.elementum

import org.junit.Assert.assertEquals
import org.junit.Test

class TextsTest {
    private val ids = listOf("de_de", "en_gb", "es_ar", "es_es", "es_mx", "he_il", "pt_br", "pt_pt")

    @Test
    fun languages() {
        listOf(
            "es-MX" to "es_mx",
            "es-US" to "es_es",
            "es" to "es_es",
            "pt" to "pt_pt",
            "en-US" to "en_gb",
            "de-AT" to "de_de",
            "he-IL" to "he_il",
            "ja-JP" to null,
        ).forEach { (locale, id) -> assertEquals(locale, id, matchLanguage(locale, ids)) }
    }

    @Test
    fun vars() {
        assertEquals("Error (502) {x}", fill("Error ({code}) {x}", mapOf("code" to 502)))
    }
}
