Pod::Spec.new do |s|
  s.name = 'DeskVoiceTranscription'
  s.version = '1.0.0'
  s.summary = 'Local recording conversion for Desk dictation.'
  s.author = 'UpWare'
  s.homepage = 'https://upware.desk.invalid'
  s.platform = :ios, '18.0'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.frameworks = 'AudioToolbox'
end
