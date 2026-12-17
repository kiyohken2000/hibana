require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'IrodoriCpu'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = package['license']
  s.author         = 'Hibana'
  s.homepage       = 'https://github.com/kiyohken2000/hibana'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/kiyohken2000/hibana.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # 本体は scripts/build-ios.sh で作る xcframework（C の入口だけを Swift に見せる）
  s.source_files = "**/*.{h,swift}"
  s.public_header_files = "IrodoriBridge.h"
  s.vendored_frameworks = 'IrodoriBridge.xcframework'
  s.libraries = 'c++'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
