package app.unplugd

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.Base64

/** App-private state: the device key, the wallet link and the challenges to report. */
class Store(context: Context) {
  private val prefs = context.getSharedPreferences("unplugd", Context.MODE_PRIVATE)

  val deviceKey: DeviceKey
    get() {
      prefs.getString(SEED, null)?.let { return DeviceKey(Base64.getDecoder().decode(it)) }
      val key = DeviceKey.generate()
      prefs.edit().putString(SEED, Base64.getEncoder().encodeToString(key.seed)).apply()
      return key
    }

  /** The wallet that linked this phone, and its signature of `deviceLinkMessage`. */
  var link: Pair<String, String>?
    get() {
      val wallet = prefs.getString(WALLET, null) ?: return null
      val signature = prefs.getString(LINK_SIGNATURE, null) ?: return null
      return wallet to signature
    }
    set(value) {
      prefs.edit().putString(WALLET, value?.first).putString(LINK_SIGNATURE, value?.second).apply()
    }

  var challenges: List<TrackedChallenge>
    get() {
      val array = JSONArray(prefs.getString(CHALLENGES, "[]"))
      return (0 until array.length()).map { i ->
        val o = array.getJSONObject(i)
        val reported = o.getJSONArray("reported")
        TrackedChallenge(
          address = o.getString("address"),
          reported = (0 until reported.length()).map { reported.getInt(it) }.toSet(),
        )
      }
    }
    set(value) {
      val array = JSONArray()
      value.forEach { c ->
        array.put(
          JSONObject()
            .put("address", c.address)
            .put("reported", JSONArray(c.reported.sorted())),
        )
      }
      prefs.edit().putString(CHALLENGES, array.toString()).apply()
    }

  /** Starts reporting a challenge; a challenge already tracked keeps its reported days. */
  fun track(address: String) {
    if (challenges.none { it.address == address }) challenges = challenges + TrackedChallenge(address)
  }

  /** Stops reporting a challenge that is settled or past its last reportable day. */
  fun untrack(address: String) {
    challenges = challenges.filter { it.address != address }
  }

  fun markReported(address: String, day: Int) {
    challenges = challenges.map { if (it.address == address) it.copy(reported = it.reported + day) else it }
  }

  /** Unix millis before which the oracle asked us not to send (`Retry-After`). */
  var retryAt: Long
    get() = prefs.getLong(RETRY_AT, 0)
    set(value) = prefs.edit().putLong(RETRY_AT, value).apply()

  private companion object {
    const val SEED = "device_seed"
    const val WALLET = "wallet"
    const val LINK_SIGNATURE = "link_signature"
    const val CHALLENGES = "challenges"
    const val RETRY_AT = "retry_at"
  }
}
