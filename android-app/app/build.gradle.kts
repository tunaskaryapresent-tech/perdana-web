plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "id.go.kpusukabumi.perdana"
    compileSdk = 34

    defaultConfig {
        applicationId = "id.go.kpusukabumi.perdana"
        minSdk = 24
        targetSdk = 34
        versionCode = 2
        versionName = "2.1.0"
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("PERDANA_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("PERDANA_KEYSTORE_PASS") ?: "perdana2026"
                keyAlias = System.getenv("PERDANA_KEY_ALIAS") ?: "perdana"
                keyPassword = System.getenv("PERDANA_KEY_PASS") ?: "perdana2026"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            val ksPath = System.getenv("PERDANA_KEYSTORE_PATH")
            signingConfig = if (!ksPath.isNullOrBlank()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
