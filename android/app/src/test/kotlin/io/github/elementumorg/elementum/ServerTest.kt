package io.github.elementumorg.elementum

import org.junit.Assert.assertEquals
import org.junit.Test

class ServerTest {
    @Test
    fun serverUrls() {
        listOf(
            "192.168.1.10" to "http://192.168.1.10:65220",
            "  nas.local \n" to "http://nas.local:65220",
            "NAS:8080" to "http://nas:8080",
            "nas:80" to "http://nas:80",
            "fe80::1" to "http://[fe80::1]:65220",
            "::1" to "http://[::1]:65220",
            "[fe80::1]" to "http://[fe80::1]:65220",
            "[fe80::1]:8080" to "http://[fe80::1]:8080",
            "http://192.168.1.10:65220/web/#home" to "http://192.168.1.10:65220",
            "HTTP://nas/web/" to "http://nas:65220",
            "https://example.org/web/" to "https://example.org",
            "https://example.org:8443?a=b" to "https://example.org:8443",
            "nas:1" to "http://nas:1",
            "nas:65535" to "http://nas:65535",
            "nas:0" to null,
            "nas:65536" to null,
            "nas:99999999999" to null,
            "nas:" to null,
            "nas:web" to null,
            "ftp://nas" to null,
            "file:///etc/passwd" to null,
            "javascript:alert(1)" to null,
            "user:pass@nas" to null,
            "http://user@nas" to null,
            "" to null,
            "   " to null,
            "http://" to null,
            "http:///web/" to null,
            ":65220" to null,
            "my server" to null,
            "[nas]" to null,
        ).forEach { (input, url) -> assertEquals(input, url, serverUrl(input)) }
    }
}
