package io.github.elementumorg.elementum

private const val PORT = 65220

/** The origin of the server the user typed, or null when it is not an address. */
fun serverUrl(input: String): String? {
    var rest = input.trim()
    var scheme = "http"
    if ("://" in rest) {
        scheme = rest.substringBefore("://").lowercase()
        if (scheme != "http" && scheme != "https") return null
        rest = rest.substringAfter("://")
    }
    var authority = rest.takeWhile { it !in "/?#" }.lowercase()
    if (Regex("[0-9a-f]*:[0-9a-f]*:[0-9a-f:.]*").matches(authority)) authority = "[$authority]" // bare IPv6
    val match = Regex("""(\[[0-9a-f]*:[0-9a-f:.]*]|[a-z0-9_.-]+)(?::([0-9]+))?""").matchEntire(authority) ?: return null
    val (host, digits) = match.destructured
    if (digits.isEmpty()) return if (scheme == "https") "https://$host" else "http://$host:$PORT"
    val port = digits.toIntOrNull()?.takeIf { it in 1..65535 } ?: return null
    return "$scheme://$host:$port"
}
