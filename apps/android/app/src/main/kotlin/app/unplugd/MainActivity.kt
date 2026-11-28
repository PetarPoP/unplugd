package app.unplugd

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import com.google.androidbrowserhelper.trusted.TwaLauncher

/**
 * Opens the web app full screen (Trusted Web Activity). The only native
 * screen asks for Usage access, once. The page talks back through deep links,
 * which any page can open, so neither is trusted as is:
 *   unplugd://link?wallet=…&signature=…   kept only if the signature checks out
 *   unplugd://challenge?address=…         its schedule is read from the chain
 */
class MainActivity : Activity() {
  private lateinit var store: Store
  private lateinit var usage: UsageSource
  private var launcher: TwaLauncher? = null
  /** A valid link to another wallet, waiting for the player to confirm it. */
  private var pendingLink: Pair<String, String>? = null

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
    when {
      pendingLink != null -> Unit // the confirmation dialog is open
      usage.hasAccess() -> openWebApp()
      else -> showUsageAccessScreen()
    }
  }

  override fun onDestroy() {
    launcher?.destroy()
    super.onDestroy()
  }

  private fun handleDeepLink(intent: Intent?) {
    val uri = intent?.data ?: return
    if (uri.scheme != "unplugd") return
    when (uri.host) {
      "link" -> linkFrom(uri)?.let(::acceptLink)
      "challenge" -> uri.getQueryParameter("address")?.takeIf { Base58.decodeAddress(it) != null }?.let(store::track)
    }
  }

  /** The link if the wallet really signed this phone's device key; anything else is ignored. */
  private fun linkFrom(uri: Uri): Pair<String, String>? {
    val wallet = uri.getQueryParameter("wallet") ?: return null
    val signature = uri.getQueryParameter("signature") ?: return null
    return (wallet to signature).takeIf { DeviceKey.isLinkSignedBy(wallet, store.deviceKey.address, signature) }
  }

  private fun acceptLink(link: Pair<String, String>) {
    val current = store.link?.first
    if (current == null || current == link.first) {
      store.link = link
      return
    }
    pendingLink = link
    AlertDialog.Builder(this)
      .setTitle(R.string.relink_title)
      .setMessage(getString(R.string.relink_body, shortAddress(current), shortAddress(link.first)))
      .setPositiveButton(R.string.relink_confirm) { _, _ -> store.link = link }
      .setNegativeButton(R.string.relink_cancel, null)
      .setOnDismissListener {
        pendingLink = null
        if (usage.hasAccess()) openWebApp()
      }
      .show()
  }

  private fun shortAddress(address: String) = "${address.take(4)}…${address.takeLast(4)}"

  private fun openWebApp() {
    if (launcher != null) return
    ReportWorker.schedule(this)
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
    const val CHROME = "com.android.chrome"
  }
}
