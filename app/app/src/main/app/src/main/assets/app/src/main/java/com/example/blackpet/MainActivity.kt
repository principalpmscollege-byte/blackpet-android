package com.example.blackpet

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlInput: EditText
    private lateinit var logView: TextView
    private val handler = Handler(Looper.getMainLooper())
    private var autoDoneRunning = false
    private val captureJs by lazy {
        assets.open("bp_capture.js").bufferedReader().use { it.readText() }
    }

    private val autoDoneRunnable = object : Runnable {
        override fun run() {
            if (!autoDoneRunning) return
            webView.evaluateJavascript("JSON.stringify(window.__bpClickDoneOnce())") { res ->
                appendLog("Auto Done: $res")
            }
            handler.postDelayed(this, 1500)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }

        urlInput = EditText(this).apply {
            setText("https://blackpet.net/")
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val goBtn = Button(this).apply { text = "Go" }
        val scanBtn = Button(this).apply { text = "Scan" }
        val autoBtn = Button(this).apply { text = "Auto Done" }
        bar.addView(urlInput); bar.addView(goBtn); bar.addView(scanBtn); bar.addView(autoBtn)

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
            )
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            addJavascriptInterface(Bridge(), "AndroidBridge")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    urlInput.setText(url ?: "")
                    view?.evaluateJavascript(captureJs, null)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    view?.evaluateJavascript(captureJs, null)
                }
            }
        }

        logView = TextView(this).apply {
            minLines = 4
            maxLines = 8
            text = "Ready. Pehle login karein, phir Scan dabayein."
        }

        root.addView(bar)
        root.addView(webView)
        root.addView(logView)
        setContentView(root)

        goBtn.setOnClickListener {
            val raw = urlInput.text.toString().trim()
            val target = if (raw.startsWith("http")) raw else "https://$raw"
            webView.loadUrl(target)
        }
        scanBtn.setOnClickListener {
            webView.evaluateJavascript(
                "(async () => JSON.stringify(await window.__bpScanMatches()))()"
            ) { res -> appendLog("Matches: $res") }
        }
        autoBtn.setOnClickListener {
            autoDoneRunning = !autoDoneRunning
            autoBtn.text = if (autoDoneRunning) "Stop" else "Auto Done"
            if (autoDoneRunning) handler.post(autoDoneRunnable) else handler.removeCallbacks(autoDoneRunnable)
        }

        webView.loadUrl("https://blackpet.net/")
    }

    private fun appendLog(msg: String) {
        runOnUiThread {
            logView.text = (logView.text.toString() + "\n" + msg).takeLast(1200)
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun onServerLog(msg: String) {
            appendLog(msg)
        }
    }

    override fun onDestroy() {
        autoDoneRunning = false
        handler.removeCallbacks(autoDoneRunnable)
        super.onDestroy()
    }
}
