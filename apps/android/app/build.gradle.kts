import java.net.URI

plugins {
  alias(libs.plugins.android.application)
}

val siteUrl = providers.gradleProperty("unplugd.siteUrl").get().trimEnd('/')
val rpcUrl = providers.gradleProperty("unplugd.rpcUrl").get()
val programId = providers.gradleProperty("unplugd.programId").get()

android {
  namespace = "app.unplugd"
  compileSdk = 36
  defaultConfig {
    applicationId = "app.unplugd"
    // 29: AppOpsManager.unsafeCheckOpNoThrow, used to check Usage access.
    minSdk = 29
    targetSdk = 36
    versionCode = 1
    versionName = "0.1.0"
    buildConfigField("String", "SITE_URL", "\"$siteUrl\"")
    buildConfigField("String", "RPC_URL", "\"$rpcUrl\"")
    buildConfigField("String", "PROGRAM_ID", "\"$programId\"")
    manifestPlaceholders["siteUrl"] = siteUrl
    manifestPlaceholders["siteHost"] = URI(siteUrl).host
    // The site this app may open full screen; the site's assetlinks.json must list this app back (T21).
    resValue(
      "string",
      "asset_statements",
      """[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"web","site":"$siteUrl"}}]""",
    )
  }

  buildTypes {
    release {
      isMinifyEnabled = false
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  buildFeatures {
    buildConfig = true
    resValues = true
  }
}

kotlin {
  jvmToolchain(17)
}

dependencies {
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidbrowserhelper)
  implementation(libs.androidx.work.runtime.ktx)
  implementation(libs.bouncycastle)

  testImplementation(libs.junit)
  // The real org.json for JVM tests; Android's own is a stub there.
  testImplementation("org.json:json:20240303")
}
