{
  "targets": [
    {
      "target_name": "ndi_sender",
      "sources": [ "src/ndi_sender.cc" ],
      "include_dirs": [
        "<!@(node -p \"require('node-addon-api').include\")"
      ],
      "defines": [ "NAPI_CPP_EXCEPTIONS" ],
      "conditions": [
        ["OS=='win'", {
          "include_dirs": [
            "C:/Program Files/NDI/NDI 6 SDK/Include"
          ],
          "libraries": [
            "C:/Program Files/NDI/NDI 6 SDK/Lib/x64/Processing.NDI.Lib.x64.lib"
          ],
          "msvs_settings": {
            "VCCLCompilerTool": {
              "ExceptionHandling": 1,
              "AdditionalOptions": [ "/std:c++17" ]
            }
          },
          "copies": [
            {
              "destination": "<(PRODUCT_DIR)",
              "files": [
                "C:/Program Files/NDI/NDI 6 SDK/Bin/x64/Processing.NDI.Lib.x64.dll"
              ]
            }
          ]
        }],
        ["OS=='mac'", {
          "include_dirs": [
            "/Library/NDI SDK for Apple/include"
          ],
          "libraries": [
            "-L/Library/NDI SDK for Apple/lib/macOS",
            "-lndi"
          ],
          "xcode_settings": {
            "CLANG_CXX_LANGUAGE_STANDARD": "c++17",
            "GCC_ENABLE_CPP_EXCEPTIONS": "YES",
            "OTHER_LDFLAGS": [
              "-Wl,-rpath,/Library/NDI SDK for Apple/lib/macOS",
              "-Wl,-rpath,@loader_path"
            ]
          },
          "copies": [
            {
              "destination": "<(PRODUCT_DIR)",
              "files": [
                "/Library/NDI SDK for Apple/lib/macOS/libndi.dylib"
              ]
            }
          ]
        }],
        ["OS=='linux'", {
          "include_dirs": [
            "/usr/include",
            "/usr/local/include"
          ],
          "libraries": [
            "-lndi"
          ],
          "cflags_cc": [ "-std=c++17", "-fexceptions" ]
        }]
      ]
    }
  ]
}
