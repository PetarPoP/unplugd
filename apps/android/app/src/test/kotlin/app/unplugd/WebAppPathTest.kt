package app.unplugd

import org.junit.Assert.assertEquals
import org.junit.Test

class WebAppPathTest {
  private val device = "9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ"

  @Test
  fun `an unlinked phone opens the link page with its device`() {
    assertEquals("/link-device?device=$device&tracked=", webAppPath(device, emptyList(), rejected = false))
    assertEquals("/link-device?device=$device&rejected=1&tracked=", webAppPath(device, emptyList(), rejected = true))
  }

  @Test
  fun `a linked phone opens home with what it tracks`() {
    assertEquals("/home?tracked=A1,B2", webAppPath(null, listOf("A1", "B2"), rejected = false))
  }
}
