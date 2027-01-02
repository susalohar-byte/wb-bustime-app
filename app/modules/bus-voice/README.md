# bus-voice

Voice search for Bus Asche, on the phone itself: "মেদিনীপুর থেকে পুরুলিয়া" → the buses for that journey.

- Speech recognition: [tinyasr](https://github.com/dkaraush/tinyasr) (Apache-2.0), Bengali model `bn.tzf`.
  The model and the speech detector (about 38 MB gzipped) are not in the APK: they are downloaded once, on first
  use, from `huggingface.co/TelegramMessenger/TinyASR`, and kept in the app's own files folder.
- `native/busvoice_jni.c` is the JNI bridge; `native/build.sh` links it with tinyasr's static library into
  `android/src/main/jniLibs/<abi>/libbusvoice.so` (arm64-v8a and x86_64 are committed; 32-bit phones get no voice search).
- `android/.../BusVoiceModule.kt` records the microphone (16 kHz mono), feeds tinyasr and sends the text to JS.
- The sentence is turned into a journey in `src/lib/voice-parse.ts`; the screen is `src/app/voice.tsx`.

Audio never leaves the phone.

## Rebuilding the native library

```bash
git clone https://github.com/dkaraush/tinyasr && cd tinyasr
rustup target add aarch64-linux-android x86_64-linux-android
cargo build --release --features c-api --target aarch64-linux-android
cargo build --release --features c-api --target x86_64-linux-android
TINYASR=$PWD ANDROID_NDK=/path/to/ndk /path/to/app/modules/bus-voice/native/build.sh
```

tinyasr builds as a static library, so cargo needs no NDK linker; only `build.sh` uses the NDK.

tinyasr's licence is in `native/LICENSE-tinyasr`.
