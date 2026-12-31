package io.github.elementumorg.elementum

import android.content.res.AssetManager
import org.json.JSONObject
import java.util.Locale

/** The Web UI's texts in the phone's language, as `t` of src/i18n/index.ts. */
class Texts(private val assets: AssetManager, locale: Locale) {
    private val en = load("en")
    private val current: JSONObject

    init {
        val ids = assets.list("").orEmpty().filter { it.endsWith(".json") }
            .map { it.removeSuffix(".json") }.map { if (it == "en") "en_gb" else it }
        val id = matchLanguage(locale.toLanguageTag(), ids.sorted())
        current = if (id == null || id == "en_gb") en else load(id)
    }

    private fun load(name: String) = JSONObject(assets.open("$name.json").bufferedReader().use { it.readText() })

    fun t(key: String, vars: Map<String, Any> = emptyMap()): String =
        fill(current.optString(key).ifEmpty { en.optString(key) }.ifEmpty { key }, vars)
}

/** Exact, then `de_de`, then any `de_*`. */
fun matchLanguage(locale: String, ids: List<String>): String? {
    val parts = locale.lowercase().split('_', '-')
    val lang = parts[0]
    return listOf("${lang}_${parts.getOrNull(1)}", "${lang}_$lang").firstOrNull { it in ids }
        ?: ids.firstOrNull { it.substringBefore('_') == lang }
}

fun fill(text: String, vars: Map<String, Any>): String =
    Regex("""\{([a-zA-Z0-9_]+)\}""").replace(text) { vars[it.groupValues[1]]?.toString() ?: it.value }
