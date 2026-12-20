#!/bin/bash
# Deneme APK'sını derler: ../../indir/t10f-deneme.apk (debug anahtarıyla imzalı).
set -euo pipefail
cd "$(dirname "$0")"
SDK="$HOME/Library/Android/sdk"; BT="$SDK/build-tools/35.0.0"; JAR="$SDK/platforms/android-34/android.jar"
export JAVA_HOME=/opt/homebrew/opt/openjdk@17; export PATH="$JAVA_HOME/bin:$PATH"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
"$BT/aapt2" link --manifest AndroidManifest.xml -I "$JAR" --min-sdk-version 29 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0 -o "$W/base.apk"
mkdir -p "$W/cls" "$W/dex"
javac -source 8 -target 8 -bootclasspath "$JAR" -Xlint:-options -d "$W/cls" $(find src -name '*.java')
"$BT/d8" --release --min-api 29 --lib "$JAR" --output "$W/dex" $(find "$W/cls" -name '*.class')
(cd "$W/dex" && zip -q -u "$W/base.apk" classes.dex)
"$BT/zipalign" -f 4 "$W/base.apk" "$W/aligned.apk"
"$BT/apksigner" sign --ks "$HOME/.android/debug.keystore" --ks-pass pass:android --key-pass pass:android \
  --out ../../indir/t10f-deneme.apk "$W/aligned.apk"
rm -f ../../indir/t10f-deneme.apk.idsig
"$BT/apksigner" verify ../../indir/t10f-deneme.apk && echo "imza tamam"
