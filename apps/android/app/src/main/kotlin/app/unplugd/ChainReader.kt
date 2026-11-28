package app.unplugd

import android.util.Log
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64

/**
 * Reads a challenge's schedule from its on-chain account, so a deep link only
 * names the challenge and cannot fake when it starts or how long it runs.
 */
object ChainReader {
  /** The schedule, or null if the account is missing, not ours, or the RPC failed. */
  fun challengeSchedule(address: String): ChallengeSchedule? {
    // `address` passed Base58.decodeAddress when it was stored, so it is safe in the JSON.
    val request = """{"jsonrpc":"2.0","id":1,"method":"getAccountInfo","params":["$address",{"encoding":"base64"}]}"""
    val connection = URL(BuildConfig.RPC_URL).openConnection() as HttpURLConnection
    return try {
      connection.requestMethod = "POST"
      connection.doOutput = true
      connection.connectTimeout = 15_000
      connection.readTimeout = 30_000
      connection.setRequestProperty("content-type", "application/json")
      connection.outputStream.use { it.write(request.toByteArray()) }
      val account = JSONObject(connection.inputStream.bufferedReader().readText())
        .getJSONObject("result")
        .optJSONObject("value") ?: return null
      if (account.getString("owner") != BuildConfig.PROGRAM_ID) return null
      parseChallengeSchedule(Base64.getDecoder().decode(account.getJSONArray("data").getString(0)))
    } catch (e: IOException) {
      Log.w("unplugd", "reading challenge $address failed", e)
      null
    } catch (e: JSONException) {
      Log.w("unplugd", "unexpected RPC answer for challenge $address", e)
      null
    } finally {
      connection.disconnect()
    }
  }
}
