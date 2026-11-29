package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** T38: the page's session and free challenges' schedules. */
class FreePlayTest {
  private val key = DeviceKey(ByteArray(32) { 7 })

  @Test
  fun `every page gets the session`() {
    assertEquals("/home?tracked=A1&session=tok", webAppPath(null, listOf("A1"), rejected = false, session = "tok"))
    assertEquals("/j/X?tracked=&session=tok", webAppPath(null, emptyList(), rejected = false, page = "/j/X", session = "tok"))
  }

  @Test
  fun `the session token names the device and the time, signed by the device key`() {
    val token = sessionToken(key, 1_800_000_000)
    val (device, issued, signature) = token.split(".")
    assertEquals(key.address, device)
    assertEquals("1800000000", issued)
    assertTrue("base64url without padding", signature.matches(Regex("[A-Za-z0-9_-]{86}")))
    assertEquals("unplugd session v1\ndevice: ${key.address}\nissued: 1800000000", sessionMessage(key.address, 1_800_000_000))
  }

  @Test
  fun `a tapped link cannot bring its own session`() {
    assertEquals(
      "/j/X?a=1&tracked=T&session=mine",
      webAppPath(null, listOf("T"), rejected = false, page = "/j/X?session=theirs&a=1&tracked=Z&today=1:2:3", session = "mine"),
    )
  }

  @Test
  fun `a free challenge's schedule comes from the site`() {
    assertEquals(
      ChallengeSchedule(start = 1_800_000_000, days = 3, settled = false, daySeconds = 600, free = true),
      parseFreeSchedule("""{"start":1800000000,"days":3,"daySeconds":600,"settled":false}"""),
    )
  }

  @Test
  fun `free challenges report before on-chain ones, which wait for the wallet link`() {
    val chain = TrackedChallenge("C") to ChallengeSchedule(start = 0, days = 3)
    val free = TrackedChallenge("F") to ChallengeSchedule(start = 0, days = 3, free = true)
    assertEquals(listOf("F", "C"), reportQueue(listOf(chain, free), linked = true).map { it.first.address })
    assertEquals(listOf("F"), reportQueue(listOf(chain, free), linked = false).map { it.first.address })
  }
}
