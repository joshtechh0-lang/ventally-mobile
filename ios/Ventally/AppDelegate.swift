import UIKit
import Expo
import ExpoModulesCore
import React
import React_RCTAppDelegate
import FirebaseCore

// Expo SDK 52 / React Native 0.76: ExpoAppDelegate is the RCTAppDelegate subclass that
// creates the React root view. (The ExpoReactNativeFactory / ReactAppDependencyProvider
// APIs only exist from SDK 53 / RN 0.77.)
@main
class AppDelegate: ExpoAppDelegate, UNUserNotificationCenterDelegate {

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {

    // ✅ Firebase Configuration — must happen before any Firebase usage
    FirebaseApp.configure()

    // ✅ Set notification center delegate for foreground notifications
    UNUserNotificationCenter.current().delegate = self

    // ✅ Register for remote notifications unconditionally on every launch.
    // This must NOT be gated on requestAuthorization's callback — that callback
    // fires with granted=false on devices where permission was already granted
    // in a previous install, which would prevent APNs from issuing a device token.
    // RNFirebase swizzling (messaging_ios_auto_register_for_remote_messages=true
    // in firebase.json) then forwards the APNs token to Firebase automatically.
    DispatchQueue.main.async {
      UIApplication.shared.registerForRemoteNotifications()
    }

    // Request permission (shows dialog on first launch only; silent no-op if already granted)
    UNUserNotificationCenter.current().requestAuthorization(
      options: [.alert, .badge, .sound]
    ) { granted, error in
      print("[APNs] Authorization granted: \(granted), error: \(String(describing: error))")
    }

    // Must match AppRegistry.registerComponent(appName, ...) in index.js (app.json "name").
    self.moduleName = "main"
    self.initialProps = [:]

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  // Linking API
  override func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    let handledByExpo = super.application(app, open: url, options: options)
    let handledByLinking = RCTLinkingManager.application(app, open: url, options: options)
    return handledByExpo || handledByLinking
  }
}
