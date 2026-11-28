package app.unplugd

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import com.google.androidbrowserhelper.trusted.TwaLauncher
import java.time.LocalDate
import java.time.ZoneId

/**
 * Opens the web app full screen (Trusted Web Activity). The only native
 * screen asks for Usage access, once. The page talks back through deep links:
 *   unplugd://link?wallet=…&signature=…              the wallet signed deviceLinkMessage
 *   unplugd://challenge?address=…&start=…&days=…    a challenge to report
 */
class MainActivity : Activity() {
  private lateinit var store: Store
  private lateinit var usage: UsageSource
  private var launcher: TwaLauncher? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    store = Store(this)
    usage = UsageSource(this)
    handleDeepLink(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    handleDeepLink(intent)
  }

  override fun onResume() {
    super.onResume()
    if (usage.hasAccess()) openWebApp() else showUsageAccessScreen()
  }

  override fun onDestroy() {
    launcher?.destroy()
    super.onDestroy()
  }

  private fun handleDeepLink(intent: Intent?) {
    val uri = intent?.data ?: return
    if (uri.scheme != "unplugd") return
    when (uri.host) {
      "link" -> linkFrom(uri)?.let { store.link = it }
      "challenge" -> challengeFrom(uri)?.let { store.track(it) }
    }
  }

  private fun linkFrom(uri: Uri): Pair<String, String>? {
    val wallet = uri.getQueryParameter("wallet") ?: return null
    val signature = uri.getQueryParameter("signature") ?: return null
    return wallet to signature
  }

  private fun challengeFrom(uri: Uri): TrackedChallenge? {
    val address = uri.getQueryParameter("address") ?: return null
    val start = uri.getQueryParameter("start")?.toLongOrNull() ?: return null
    val days = uri.getQueryParameter("days")?.toIntOrNull()?.takeIf { it in 1..64 } ?: return null
    return TrackedChallenge(address, start, days)
  }

  private fun openWebApp() {
    if (launcher != null) return
    ReportWorker.schedule(this)
    val midnight = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
    Log.i(TAG, "screen time today: ${usage.minutes(midnight, System.currentTimeMillis())} min")

    val path = if (store.link != null) "/home" else "/link-device?device=${store.deviceKey.address}"
    // Chrome verifies the site most reliably and opens it without a URL bar.
    val twa = TwaLauncher(this, CHROME.takeIf { isInstalled(it) })
    launcher = twa
    twa.launch(TrustedWebActivityIntentBuilder(Uri.parse(BuildConfig.SITE_URL + path)), null, null) { finish() }
  }

  private fun showUsageAccessScreen() {
    val pad = (24 * resources.displayMetrics.density).toInt()
    setContentView(
      LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(pad, pad, pad, pad)
        setBackgroundColor(getColor(R.color.canvas))
        addView(
          TextView(context).apply {
            text = getString(R.string.app_name)
            textSize = 36f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
          },
        )
        addView(
          TextView(context).apply {
            text = getString(R.string.usage_access_needed)
            textSize = 17f
            setTextColor(getColor(R.color.ink_soft))
            setPadding(0, pad / 2, 0, pad)
          },
        )
        addView(
          Button(context).apply {
            text = getString(R.string.usage_access_button)
            isAllCaps = false
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.on_accent))
            backgroundTintList = ColorStateList.valueOf(getColor(R.color.lime))
            setOnClickListener { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
          },
        )
      },
    )
  }

  private fun isInstalled(packageName: String) = try {
    packageManager.getPackageInfo(packageName, 0)
    true
  } catch (_: PackageManager.NameNotFoundException) {
    false
  }

  private companion object {
    const val TAG = "unplugd"
    const val CHROME = "com.android.chrome"
  }
}
