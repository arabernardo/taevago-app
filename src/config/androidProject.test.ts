import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import config from '../../capacitor.config'

const read = (path: string) => readFileSync(path, 'utf8')
const appGradle = read('android/app/build.gradle')
const variables = read('android/variables.gradle')
const manifest = read('android/app/src/main/AndroidManifest.xml')
const settings = read('android/capacitor.settings.gradle')
const plugins = read('android/app/capacitor.build.gradle')
const pkg = JSON.parse(read('package.json'))

describe('Generated Android project', () => {
  it('uses Taevago application identity, version and Capacitor 8 SDK levels', () => {
    expect(appGradle).toContain(`namespace = "${config.appId}"`)
    expect(appGradle).toContain(`applicationId "${config.appId}"`)
    expect(appGradle).toContain(`versionName "${pkg.version}"`)
    expect(appGradle).toMatch(/versionCode\s+1\b/)
    expect(variables).toMatch(/minSdkVersion\s*=\s*24\b/)
    expect(variables).toMatch(/compileSdkVersion\s*=\s*36\b/)
    expect(variables).toMatch(/targetSdkVersion\s*=\s*36\b/)
    expect(read('android/app/src/main/res/values/strings.xml')).toContain('>Taevago</string>')
    expect(read('android/gradle/wrapper/gradle-wrapper.properties')).toContain('gradle-8.14.3-all.zip')
  })

  it('syncs native dependencies with project-relative paths and Java 21', () => {
    for (const name of ['android/capacitor', 'app/android', 'app-launcher/android', 'geolocation/android', 'network/android', 'preferences/android']) {
      expect(settings).toContain(`../node_modules/@capacitor/${name}`)
    }
    expect(settings).not.toContain('../../')
    expect(plugins).toContain("implementation project(':capacitor-app')")
    expect(plugins).toContain("implementation project(':capacitor-app-launcher')")
    expect(plugins).toContain("implementation project(':capacitor-geolocation')")
    expect(plugins).toContain("implementation project(':capacitor-network')")
    expect(plugins).toContain("implementation project(':capacitor-preferences')")
    expect(plugins).toContain('JavaVersion.VERSION_21')
  })

  it('retains the internet permission and disables conventional Android app backup', () => {
    expect(manifest).toContain('android.permission.INTERNET')
    expect(manifest).toContain('android:allowBackup="false"')
    expect(manifest).toContain('android.permission.ACCESS_COARSE_LOCATION')
    expect(manifest).toContain('android.permission.ACCESS_FINE_LOCATION')
    expect(manifest).toContain('android.hardware.location.gps" android:required="false"')
    expect(manifest).not.toContain('android.permission.ACCESS_BACKGROUND_LOCATION')
    expect(manifest).not.toContain('android.permission.FOREGROUND_SERVICE_LOCATION')
    expect(read('android/app/src/main/java/ph/taevago/app/MainActivity.java')).toContain('extends BridgeActivity')
  })

  it('uses Capacitor 8 system bars, native resize and the safe light canvas', () => {
    expect(config.plugins?.SystemBars).toEqual({
      insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT', hidden: false,
    })
    expect(manifest).toContain('android:windowSoftInputMode="adjustResize"')
    const activity = read('android/app/src/main/java/ph/taevago/app/MainActivity.java')
    expect(activity).toContain('WindowCompat.enableEdgeToEdge(getWindow())')
    expect(activity).toContain('setAppearanceLightStatusBars(true)')
    expect(activity).toContain('setAppearanceLightNavigationBars(true)')
    expect(appGradle).toContain('androidx.core:core:$androidxCoreVersion')
    expect(read('android/app/src/main/res/values/styles.xml')).toContain('Theme.AppCompat.Light.NoActionBar')
    expect(read('src/theme/variables.css')).toContain('html.native-android ion-app')
    expect(read('src/main.ts')).toContain("classList.toggle('native-android'")
  })

  it('keeps native sources tracked and generated web assets, local SDK paths and signing files ignored', () => {
    expect(read('.gitignore').split(/\r?\n/)).not.toContain('android')
    const ignored = read('android/.gitignore')
    for (const pattern of ['app/src/main/assets/public', 'app/src/main/assets/capacitor.config.json',
      'app/src/main/assets/capacitor.plugins.json', 'local.properties', '*.jks', '*.keystore', 'key.properties']) {
      expect(ignored.split(/\r?\n/)).toContain(pattern)
    }
    expect(pkg.scripts['android:sync']).toBe('npm run build:native && npm run verify:native && cap sync android')
    expect(pkg.scripts['android:open']).toBe('cap open android')
  })
})
