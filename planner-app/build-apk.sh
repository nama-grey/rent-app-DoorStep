#!/usr/bin/env bash
# Builds a signed APK of the planner without Gradle.
# Needs: JDK 17+, and an Android SDK with platforms;android-34 and build-tools;34.0.0.
#   ANDROID_SDK=/path/to/sdk ./build-apk.sh
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_SDK:?set ANDROID_SDK to your Android SDK folder}"
BT="$SDK/build-tools/34.0.0"
JAR="$SDK/platforms/android-34/android.jar"
A=android
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/res" "$OUT/gen" "$OUT/classes" "$OUT/dex" dist

"$BT/aapt2" compile --dir "$A/res" -o "$OUT/res/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest "$A/AndroidManifest.xml" -A "$A/assets" \
  --java "$OUT/gen" -o "$OUT/unsigned.apk" "$OUT/res/res.zip"

javac -source 8 -target 8 -nowarn -Xlint:-options -classpath "$JAR" -d "$OUT/classes" \
  $(find "$A/src" "$OUT/gen" -name '*.java')
"$BT/d8" --min-api 24 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j ../unsigned.apk classes.dex)

"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

KS="${KEYSTORE:-planner-release.jks}"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass "${KS_PASS:-planner2027}" -keypass "${KS_PASS:-planner2027}" \
    -alias planner -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=2027 Planner" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:${KS_PASS:-planner2027}" --ks-key-alias planner \
  --out dist/2027-planner.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose dist/2027-planner.apk | head -4
echo "Built $(pwd)/dist/2027-planner.apk"
