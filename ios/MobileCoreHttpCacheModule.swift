import ExpoModulesCore

// React Native's networking stores responses in the shared URLCache. Sign-out and a site
// switch empty it so no response of the last member or site is left on disk.
public class MobileCoreHttpCacheModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MobileCoreHttpCache")

    AsyncFunction("clear") { () -> Bool in
      URLCache.shared.removeAllCachedResponses()
      return true
    }
  }
}
