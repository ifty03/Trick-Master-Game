Pod::Spec.new do |s|
  s.name           = 'NearbyLink'
  s.version        = '1.0.0'
  s.summary        = 'Talks to phones on the same Wi-Fi or hotspot'
  s.description    = 'Lines of text between phones on the same local network, with no internet'
  s.license        = 'UNLICENSED'
  s.author         = 'Trick Master'
  s.homepage       = 'https://trickmaster.invalid'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,swift}"
end
