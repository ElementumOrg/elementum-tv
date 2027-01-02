package io.github.elementumorg.elementum

import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Bundle
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.MarginLayoutParams
import android.view.inputmethod.EditorInfo
import android.webkit.HttpAuthHandler
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebViewDatabase
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.GetContent
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.updateLayoutParams

class MainActivity : ComponentActivity() {
    private lateinit var texts: Texts
    private lateinit var web: WebView
    private lateinit var connect: View
    private lateinit var address: EditText
    private lateinit var error: TextView
    private lateinit var player: NativePlayer

    private val prefs by lazy { getPreferences(MODE_PRIVATE) }
    private var loaded = false // there is a page to go back to
    private var failedUrl: String? = null
    private var clearHistory = false
    private var playerScreen = false
    private var asking = false // a login
    private var chosen: ValueCallback<Array<Uri>>? = null
    private val picker = registerForActivityResult(GetContent()) { uri ->
        chosen?.onReceiveValue(uri?.let { arrayOf(it) })
        chosen = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val bars = SystemBarStyle.dark(Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        texts = Texts(assets, resources.configuration.locales[0])
        web = findViewById(R.id.web)
        connect = findViewById(R.id.connect)
        address = findViewById(R.id.address)
        error = findViewById(R.id.error)
        player = NativePlayer(this, web, findViewById(R.id.video))

        findViewById<TextView>(R.id.title).text = texts.t("setup.title")
        findViewById<TextView>(R.id.label).text = texts.t("setup.ip")
        address.hint = "192.168.1.10"
        address.setOnEditorActionListener { _, action, event ->
            val enter = action == EditorInfo.IME_ACTION_GO || event?.action == KeyEvent.ACTION_DOWN
            if (enter) submit()
            enter
        }
        findViewById<Button>(R.id.button).apply {
            text = texts.t("common.continue")
            setOnClickListener { submit() }
        }

        // The page and the connect screen keep clear of the bars and the keyboard, the video does not have to.
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { _, insets ->
            val i = insets.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime())
            for (view in listOf(web, connect)) {
                val m = if (view == web && playerScreen) Insets.NONE else i // the controls lie over the whole video
                view.updateLayoutParams<MarginLayoutParams> { setMargins(m.left, m.top, m.right, m.bottom) }
            }
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val connecting = connect.visibility == View.VISIBLE
                if (connecting && loaded) {
                    showPage()
                } else if (!connecting && web.canGoBack()) {
                    web.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        })

        setUpWebView()
        val server = prefs.getString("server", null)
        if (server == null) changeServer() else load(server)
    }

    override fun onStop() {
        player.pause()
        super.onStop()
    }

    override fun onDestroy() {
        player.close()
        (web.parent as ViewGroup).removeView(web)
        web.destroy()
        super.onDestroy()
    }

    fun changeServer(message: String = "") {
        address.setText(prefs.getString("server", ""))
        error.text = message
        web.visibility = View.INVISIBLE
        connect.visibility = View.VISIBLE
        paintBars(false)
    }

    /** The page's theme, kept for the next start: the page says it only once it is loaded. */
    fun theme(light: Boolean) {
        prefs.edit().putBoolean("light", light).apply()
        if (connect.visibility != View.VISIBLE) paintBars(light)
    }

    /** What is around the page, and under it until it is painted. The connect screen is always dark. */
    private fun paintBars(light: Boolean) {
        window.setBackgroundDrawableResource(if (light) R.color.background_light else R.color.background)
        WindowCompat.getInsetsController(window, web).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    /** The page's player screen opened or closed. */
    fun fullScreen(on: Boolean) {
        playerScreen = on
        requestedOrientation =
            if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        WindowCompat.getInsetsController(window, web).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            if (on) hide(Type.systemBars()) else show(Type.systemBars())
        }
        ViewCompat.requestApplyInsets(web)
    }

    private fun showPage() {
        WindowCompat.getInsetsController(window, address).hide(Type.ime())
        connect.visibility = View.GONE
        web.visibility = View.VISIBLE
        paintBars(prefs.getBoolean("light", false))
        web.requestFocus()
    }

    private fun submit() {
        val server = serverUrl(address.text.toString())
        if (server == null) {
            error.text = texts.t("error.bad_url")
            return
        }
        prefs.edit().putString("server", server).apply()
        load(server)
    }

    private fun load(server: String) {
        loaded = false
        failedUrl = null
        clearHistory = true
        showPage()
        player.attach(server)
        web.loadUrl("$server/web/")
    }

    private fun failed(url: String, message: String) {
        if (url == failedUrl) return // keep the first, more exact message
        loaded = false
        failedUrl = url
        changeServer(message)
    }

    private fun openElsewhere(uri: Uri) {
        val url = uri.normalizeScheme()
        if (url.scheme != "http" && url.scheme != "https") return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
        }
    }

    private fun isServer(uri: Uri): Boolean {
        val page = Uri.parse(web.url ?: return false)
        return uri.scheme == page.scheme && uri.encodedAuthority == page.encodedAuthority
    }

    private fun setUpWebView() {
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.settings.apply {
            @Suppress("SetJavaScriptEnabled") // the user's own server
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
        }
        web.setDownloadListener { url, _, _, _, _ -> openElsewhere(Uri.parse(url)) }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame || isServer(request.url)) return false
                if (!loaded && request.isRedirect) return false // a reverse proxy moving the server to https
                openElsewhere(request.url)
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                player.close()
                fullScreen(false)
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (url == failedUrl) return
                loaded = true
                if (clearHistory) view.clearHistory()
                clearHistory = false
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, e: WebResourceError) {
                if (request.isForMainFrame) failed(request.url.toString(), texts.t("error.network"))
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (!request.isForMainFrame) return
                val code = response.statusCode
                val message = if (code == 401) texts.t("error.unauthorized") else texts.t("error.api", mapOf("code" to code))
                failed(request.url.toString(), message)
            }

            // A bad certificate does not reach onReceivedError.
            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, e: SslError) {
                handler.cancel()
                if (e.url == view.url) failed(e.url, texts.t("error.network"))
            }

            override fun onReceivedHttpAuthRequest(view: WebView, handler: HttpAuthHandler, host: String, realm: String) {
                val db = WebViewDatabase.getInstance(this@MainActivity)
                // False once the server has rejected the saved login.
                val saved = if (handler.useHttpAuthUsernamePassword()) db.getHttpAuthUsernamePassword(host, realm) else null
                if (saved != null) handler.proceed(saved[0], saved[1]) else askLogin(handler, host, realm)
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams,
            ): Boolean {
                chosen?.onReceiveValue(null)
                chosen = callback
                try {
                    picker.launch("*/*")
                } catch (_: ActivityNotFoundException) {
                    chosen = null
                    return false
                }
                return true
            }
        }
    }

    private fun askLogin(handler: HttpAuthHandler, host: String, realm: String) {
        // After a change of the password every request of the page asks: one dialog is enough.
        if (asking) return handler.cancel()
        asking = true
        val user = EditText(this).apply {
            hint = texts.t("setup.user")
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            setAutofillHints(View.AUTOFILL_HINT_USERNAME)
        }
        val password = EditText(this).apply {
            hint = texts.t("setup.password")
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setAutofillHints(View.AUTOFILL_HINT_PASSWORD)
        }
        val fields = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val side = (20 * resources.displayMetrics.density).toInt()
            setPadding(side, side, side, 0)
            addView(user)
            addView(password)
        }
        AlertDialog.Builder(this)
            .setView(fields)
            .setPositiveButton(texts.t("common.ok")) { _, _ ->
                val name = user.text.toString()
                val secret = password.text.toString()
                WebViewDatabase.getInstance(this).setHttpAuthUsernamePassword(host, realm, name, secret)
                handler.proceed(name, secret)
            }
            .setNegativeButton(texts.t("common.cancel")) { _, _ -> handler.cancel() }
            .setOnCancelListener { handler.cancel() }
            .setOnDismissListener { asking = false }
            .show()
    }
}
