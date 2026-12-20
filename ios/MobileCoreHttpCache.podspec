Pod::Spec.new do |s|
  s.name           = 'MobileCoreHttpCache'
  s.version        = '1.8.0'
  s.summary        = 'Clears the shared NSURLCache for @buddynext/mobile-core sign-out and site switch.'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'Wbcom Designs'
  s.homepage       = 'https://github.com/buddynext/mobile-core'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: 'https://github.com/buddynext/mobile-core.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
