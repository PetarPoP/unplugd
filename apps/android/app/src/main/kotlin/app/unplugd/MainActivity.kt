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
import android.util.Log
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
 *   unplugd://today?from=<unix seconds>    reopens Home with the screen time since then (display only)
 * A link to the site itself (an invite...) opens that page in the app (App Links).
 */
class MainActivity : Activity() {
  private lateinit var store: Store
  private lateinit var usage: UsageSource
  private var launcher: TwaLauncher? = null
  /** A valid link to another wallet, waiting for the player to confirm it. */
  private var pendingLink: Pair<String, String>? = null
  /** The last `unplugd://link` did not check out; the page says so and offers to sign again. */
  private var linkRejected = false
  /** Screen time the page asked for with `unplugd://today`, passed on the next page load. */
  private var today: TodayMinutes? = null
  /** The site page a tapped link points at, opened instead of the usual page on the next load. */
  private var page: String? = null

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
    if (uri.scheme == "https" && uri.host == Uri.parse(BuildConfig.SITE_URL).host) {
      page = (uri.encodedPath?.takeIf { it.isNotEmpty() } ?: "/") + (uri.encodedQuery?.let { "?$it" } ?: "")
      // A running activity keeps its page; drop the launcher so onResume opens this one.
      launcher?.destroy()
      launcher = null
      return
    }
    if (uri.scheme != "unplugd") return
    when (uri.host) {
      "link" -> {
        val link = linkFrom(uri)
        Log.i(TAG, if (link != null) "link from ${shortAddress(link.first)} accepted" else "link rejected: bad or missing signature")
        if (link != null) acceptLink(link) else linkRejected = true
        // If this activity was still running, its page would stay on "Link this
        // phone" with no word on the result; drop the launcher so onResume reopens it.
        launcher?.destroy()
        launcher = null
      }
      "challenge" -> uri.getQueryParameter("address")?.takeIf { Base58.decodeAddress(it) != null }?.let {
        store.track(it)
        LiveWorker.startNow(this)
      }
      "today" -> todayFrom(uri)?.let { minutes ->
        today = minutes
        // Usually a fresh activity gets the link (the last one finished after
        // launching the page). If this one is still running, drop its launcher
        // so onResume opens the page again, with the minutes.
        launcher?.destroy()
        launcher = null
      }
    }
  }

  /**
   * Screen time since `from`, the start of the challenge's current day (the
   * page knows it). Home only shows it; the oracle never sees this number.
   * Minutes are null when Android has no events from before `from`; the page
   * still gets an answer, so it does not ask again right away.
   */
  private fun todayFrom(uri: Uri): TodayMinutes? {
    val now = System.currentTimeMillis()
    val from = uri.getQueryParameter("from")?.toLongOrNull()?.takeIf { isTodayStart(it * 1000, now) } ?: return null
    return TodayMinutes(from, usage.minutes(from * 1000, now), now / 1000)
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
    LiveWorker.startNow(this)
    val path = webAppPath(
      // The phone is the player (T38): no wallet link needed to play. The link
      // page only comes back to say a link attempt did not check out.
      device = store.deviceKey.address.takeIf { linkRejected },
      tracked = store.challenges.map { it.address },
      rejected = linkRejected,
      today = today,
      page = page,
      session = sessionToken(store.deviceKey, System.currentTimeMillis() / 1000),
    )
    linkRejected = false
    today = null
    page = null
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

/** Whole minutes of screen time from `from` until `at` (both Unix seconds); null when Android cannot tell. */
data class TodayMinutes(val from: Long, val minutes: Int?, val at: Long)

/** A day start the page may ask about: not in the future, and at most one real day back. */
fun isTodayStart(fromMillis: Long, nowMillis: Long): Boolean = fromMillis in (nowMillis - DAY_MILLIS)..nowMillis

/**
 * The page the app opens: `/link-device?device=…` until the phone is linked
 * (with `rejected=1` after a link that did not check out), else `/home`.
 * Every page gets `tracked=<addresses>`, the challenges the app reports, so
 * the page sends a deep link for any it is missing (apps/web/src/lib/androidApp.ts).
 * Home also gets `today=<from>:<minutes>:<at>` after the page asked for it
 * (minutes empty when Android cannot tell).
 * A `page` from a tapped site link (path and query) wins, so an invite opens
 * even before the phone is linked; the link page comes on the next launch.
 */
fun webAppPath(
  device: String?,
  tracked: List<String>,
  rejected: Boolean,
  today: TodayMinutes? = null,
  page: String? = null,
  session: String? = null,
): String {
  // The page's login (T38); base58 and base64url need no URL encoding.
  val login = session?.let { "&session=$it" } ?: ""
  if (page != null) {
    // A tapped link must not bring its own session (someone else's login) or app state.
    val clean = withoutParams(page, setOf("session", "tracked", "today"))
    return clean + (if ('?' in clean) "&" else "?") + "tracked=${tracked.joinToString(",")}" + login
  }
  val query = buildList {
    if (device != null) add("device=$device")
    if (device != null && rejected) add("rejected=1")
    // Base58 addresses need no URL encoding.
    add("tracked=${tracked.joinToString(",")}")
    if (device == null && today != null) add("today=${today.from}:${today.minutes ?: ""}:${today.at}")
  }.joinToString("&")
  return (if (device != null) "/link-device" else "/home") + "?" + query + login
}

/** `path?query` without the given query parameters. */
fun withoutParams(page: String, names: Set<String>): String {
  val path = page.substringBefore('?')
  val kept = page.substringAfter('?', "").split('&').filter { it.isNotEmpty() && it.substringBefore('=') !in names }
  return if (kept.isEmpty()) path else path + "?" + kept.joinToString("&")
}
