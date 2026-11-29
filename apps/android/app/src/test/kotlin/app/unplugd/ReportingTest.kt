package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class ReportingTest {
  private val start = 1_700_000_000L
  private val schedule = ChallengeSchedule(start, days = 14)
  private fun at(days: Double) = start * 1000 + (days * DAY_MILLIS).toLong()

  @Test
  fun `day windows follow the challenge start, like the program`() {
    assertEquals(start * 1000 until start * 1000 + DAY_MILLIS, dayWindowMillis(schedule, 0))
    assertEquals(at(3.0), dayWindowMillis(schedule, 3).first)
  }

  @Test
  fun `only finished days are reported`() {
    assertEquals(emptyList<Int>(), daysToReport(schedule, emptySet(), at(0.9)))
    assertEquals(listOf(0), daysToReport(schedule, emptySet(), at(1.0)))
    assertEquals(listOf(0, 1, 2), daysToReport(schedule, emptySet(), at(3.5)))
  }

  @Test
  fun `reported days and days older than the event history are skipped`() {
    assertEquals(listOf(2), daysToReport(schedule, setOf(0, 1), at(3.5)))
    // At day 10, days 0-3 ended more than 6 days ago.
    assertEquals((4..9).toList(), daysToReport(schedule, emptySet(), at(10.5)))
  }

  @Test
  fun `nothing after the last day`() {
    assertEquals((10..13).toList(), daysToReport(schedule, emptySet(), at(16.0)))
  }

  /** A Challenge account written field by field in the order of programs/unplugd/idl/unplugd.json. */
  private fun challengeAccount(days: Short, start: Long, state: Byte, daySeconds: Int = 86_400): ByteArray =
    ByteBuffer.allocate(118).order(ByteOrder.LITTLE_ENDIAN).apply {
      put(byteArrayOf(119, -6, -95, 121, 119, 81, 22, -48)) // discriminator (IDL `accounts`)
      put(ByteArray(32)) // pool
      putLong(7) // challenge_id
      put(0) // mode: Sot
      putShort(180) // daily_limit_min
      putLong(50_000_000) // stake
      putShort(days)
      putLong(start)
      put(ByteArray(32)) // oracle
      put(state) // state: Active = 0, Settled = 1
      putShort(1) // participants
      putLong(50_000_000) // total_staked
      put(255.toByte()) // bump
      put(254.toByte()) // vault_bump
      putInt(daySeconds)
    }.array()

  @Test
  fun `reads start, days, state and day length from a Challenge account`() {
    assertEquals(ChallengeSchedule(start, 14), parseChallengeSchedule(challengeAccount(14, start, 0)))
    assertEquals(ChallengeSchedule(start, 14, settled = true), parseChallengeSchedule(challengeAccount(14, start, 1)))
    assertEquals(ChallengeSchedule(start, 3, daySeconds = 300), parseChallengeSchedule(challengeAccount(3, start, 0, 300)))
  }

  @Test
  fun `short days have short windows`() {
    val short = ChallengeSchedule(start, days = 3, daySeconds = 300)
    assertEquals(start * 1000 + 300_000 until start * 1000 + 600_000, dayWindowMillis(short, 1))
    assertEquals(listOf(0, 1), daysToReport(short, emptySet(), start * 1000 + 650_000))
    assertEquals(start * 1000 + 900_000, nextDayEnd(short, start * 1000 + 650_000))
    assertNull(nextDayEnd(short, start * 1000 + 900_000))
  }

  @Test
  fun `a challenge is over once settled or once every day is too old`() {
    assertFalse(isOver(schedule, at(16.0)))
    assertTrue(isOver(schedule.copy(settled = true), at(3.0)))
    assertTrue(isOver(schedule, at(14.0 + 6.0)))
  }

  @Test
  fun `other accounts are not read as a challenge`() {
    assertNull(parseChallengeSchedule(ByteArray(120)))
    assertNull(parseChallengeSchedule(ByteArray(10)))
  }

  @Test
  fun `responses map to the oracle contract`() {
    assertEquals(ReportOutcome.Sent, reportOutcome(200, null))
    assertEquals(ReportOutcome.Rejected, reportOutcome(400, null, """{"error":"invalid-body"}"""))
    assertEquals(ReportOutcome.Rejected, reportOutcome(401, null, """{"error":"bad-report-signature"}"""))
    assertEquals(ReportOutcome.LinkInvalid, reportOutcome(401, null, """{"error":"bad-link-signature"}"""))
    assertEquals(ReportOutcome.RetryLater(3600), reportOutcome(503, "3600"))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(503, null))
    assertEquals(ReportOutcome.RetryLater(900), reportOutcome(null, null))
  }
}
