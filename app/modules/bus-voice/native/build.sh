#!/bin/bash
# Rebuilds android/src/main/jniLibs/<abi>/libbusvoice.so from tinyasr's static library.
#   TINYASR=/path/to/tinyasr  ANDROID_NDK=/path/to/ndk  ./build.sh
# tinyasr first:  cargo build --release --features c-api --target aarch64-linux-android   (and x86_64-linux-android)
set -e
cd "$(dirname "$0")"
BIN="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
for pair in "arm64-v8a aarch64-linux-android" "x86_64 x86_64-linux-android"; do
  set -- $pair
  out="../android/src/main/jniLibs/$1"
  mkdir -p "$out"
  "$BIN/$2""24-clang" -shared -fPIC -O2 -Wall -o "$out/libbusvoice.so" busvoice_jni.c \
    -Wl,--whole-archive -Wl,--no-whole-archive "$TINYASR/target/$2/release/libtinyasr.a" \
    -Wl,--gc-sections -Wl,--exclude-libs,ALL -Wl,-z,max-page-size=16384 -llog -lm -ldl
  "$BIN/llvm-strip" --strip-unneeded "$out/libbusvoice.so"
  ls -la "$out/libbusvoice.so"
done
