# ONNX Runtime の iOS 版をローカルの pod として使う。
# 本来の onnxruntime-c pod は download.onnxruntime.ai から取るが、2026-12 時点でそのドメインの証明書が壊れていて取れない。
# 同じものが Microsoft の NuGet パッケージ（Microsoft.ML.OnnxRuntime）に入っているので、そこから取り出して置く。
# 取り出し: node scripts/fetch-onnxruntime-ios.js（postinstall で走る）
Pod::Spec.new do |spec|
  spec.name                = 'onnxruntime-c'
  spec.version             = '1.24.3'
  spec.summary             = 'ONNX Runtime C/C++ (from the Microsoft.ML.OnnxRuntime NuGet package)'
  spec.homepage            = 'https://github.com/microsoft/onnxruntime'
  spec.license             = { :type => 'MIT' }
  spec.authors             = { 'ONNX Runtime' => 'onnxruntime@microsoft.com' }
  spec.source              = { :http => 'https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/1.24.3/microsoft.ml.onnxruntime.1.24.3.nupkg' }
  spec.platforms           = { :ios => '15.1' }
  spec.vendored_frameworks = 'onnxruntime.xcframework'
  spec.static_framework    = true
  spec.weak_framework      = ['CoreML']
  spec.source_files        = 'Headers/*.h'
  spec.library             = 'c++'
end
