package com.riderdeck.macropad

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * MacroPad embedded app. The USB and file JavaScript bridges are restricted
 * to the bundled appassets origin; external page navigations are blocked.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var bridge: UsbHidBridge
    private var importCallback: ValueCallback<Array<Uri>>? = null
    private var pendingExport: String? = null
    private val requestImport = 7701
    private val requestExport = 7702

    inner class FilesBridge {
        @JavascriptInterface
        fun saveJson(json: String, requestedName: String) {
            runOnUiThread {
                if (json.length > 3_000_000 || !json.trimStart().startsWith("{")) {
                    notifyExport(false, "Ungültige oder zu grosse JSON-Sicherung")
                    return@runOnUiThread
                }
                if (pendingExport != null) {
                    notifyExport(false, "Ein Speicherdialog ist bereits geöffnet")
                    return@runOnUiThread
                }
                pendingExport = json
                val name = requestedName.replace(Regex("[^A-Za-z0-9_.-]"), "_")
                    .take(90).ifBlank { "macropad-config.json" }
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, name)
                }
                try {
                    startActivityForResult(intent, requestExport)
                } catch (error: Exception) {
                    pendingExport = null
                    notifyExport(false, "Dateidialog nicht verfügbar: " + error.javaClass.simpleName)
                }
            }
        }
    }

    private fun notifyExport(success: Boolean, message: String) {
        val escaped = JSONObject.quote(message)
        val js = "window.dispatchEvent(new CustomEvent('macropad-backup-saved'," +
            "{detail:{success:$success,message:$escaped}}))"
        webView.evaluateJavascript(js, null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        bridge = UsbHidBridge(this)
        bridge.register()
        // Read-only startup probe: capture the unfiltered Android UsbManager view.
        bridge.devices()

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
            )
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            // Needed for content:// URIs selected through the Android document picker.
            settings.allowContentAccess = true
            addJavascriptInterface(bridge, "AndroidHid")
            addJavascriptInterface(FilesBridge(), "AppFiles")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView, request: WebResourceRequest
                ): WebResourceResponse? = loader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(
                    view: WebView, request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    return !(uri.scheme == "https" &&
                        uri.host == "appassets.androidplatform.net" &&
                        uri.path?.startsWith("/assets/") == true)
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    fileChooserParams: FileChooserParams
                ): Boolean {
                    importCallback?.onReceiveValue(null)
                    importCallback = filePathCallback
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "application/json"
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    try {
                        startActivityForResult(intent, requestImport)
                    } catch (_: Exception) {
                        importCallback?.onReceiveValue(null)
                        importCallback = null
                    }
                    return true
                }
            }
        }
        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    @Deprecated("Android activity result callback used for Storage Access Framework")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == requestImport) {
            val uri = if (resultCode == RESULT_OK) data?.data else null
            importCallback?.onReceiveValue(uri?.let { arrayOf(it) })
            importCallback = null
        } else if (requestCode == requestExport) {
            val json = pendingExport
            pendingExport = null
            if (resultCode != RESULT_OK || data?.data == null || json == null) {
                notifyExport(false, "Speichern abgebrochen")
            } else {
                try {
                    contentResolver.openOutputStream(data.data!!, "w")?.use { stream ->
                        stream.write(json.toByteArray(Charsets.UTF_8))
                    } ?: error("Ausgabedatei konnte nicht geöffnet werden")
                    notifyExport(true, "JSON-Sicherung gespeichert")
                } catch (e: Exception) {
                    notifyExport(false, "Speichern fehlgeschlagen: " + e.javaClass.simpleName)
                }
            }
        }
    }

    override fun onDestroy() {
        importCallback?.onReceiveValue(null)
        importCallback = null
        pendingExport = null
        bridge.unregister()
        webView.destroy()
        super.onDestroy()
    }

    @Deprecated("Preserve WebView back navigation for embedded configurator")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }
}
