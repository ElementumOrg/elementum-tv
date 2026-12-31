import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
}

// Read through providers, so that the configuration cache notices a new version.
val packageJson = providers.fileContents(rootProject.layout.projectDirectory.file("../package.json")).asText.get()
val version = (JsonSlurper().parseText(packageJson) as Map<*, *>)["version"] as String
val (major, minor, patch) = version.split('.', '-').take(3).map { it.toInt() }

// The release is signed only when both are set (see README.md), else it comes out as app-release-unsigned.apk.
val keystore = providers.environmentVariable("ELEMENTUM_KEYSTORE").orNull
val keystorePassword = providers.environmentVariable("ELEMENTUM_KEYSTORE_PASSWORD").orNull

android {
    namespace = "io.github.elementumorg.elementum"
    compileSdk = 37

    defaultConfig {
        applicationId = "io.github.elementumorg.elementum"
        minSdk = 26
        targetSdk = 36
        versionName = version
        versionCode = major * 10000 + minor * 100 + patch
    }

    if (!keystore.isNullOrEmpty() && !keystorePassword.isNullOrEmpty()) {
        buildTypes["release"].signingConfig = signingConfigs.create("release") {
            storeFile = file(keystore)
            storePassword = keystorePassword
            keyAlias = "elementum"
            keyPassword = keystorePassword
        }
    }

    // The Web UI's texts, without the code next to them.
    sourceSets["main"].assets.directories.add("../../src/i18n")
    androidResources {
        ignoreAssetsPatterns.add("*.ts")
    }
}

dependencies {
    implementation("androidx.activity:activity:1.13.1")
    implementation("androidx.media3:media3-exoplayer:1.11.2")
    implementation("androidx.media3:media3-exoplayer-hls:1.11.2")
    implementation("androidx.media3:media3-ui:1.11.2")
    implementation("androidx.webkit:webkit:1.18.0")
    // FFmpeg decoders for AC3, E-AC3, DTS and TrueHD (GPL-3.0). Made for Media3 1.9: play such files again after a Media3 update
    implementation("org.jellyfin.media3:media3-ffmpeg-decoder:1.9.0+1")
    testImplementation("junit:junit:4.13.2")
}
