#!/bin/bash
set -e
ROOT=/root/workspace/schedule
TOOLS="$ROOT/build/tools"
CLSJAR="$TOOLS/android.jar"
FWJAR="$TOOLS/framework-23.jar"
APP="$ROOT/app"
A="$ROOT/android-app"
cd "$A"
rm -rf classes dex assets res.zip unsigned.apk aligned.apk dist
mkdir -p classes dex dist assets
cp "$APP/index.html" assets/
cp -r "$APP/css" "$APP/js" "$APP/data" assets/
javac -source 8 -target 8 -bootclasspath "$CLSJAR" -d classes src/com/dsh/schedule/MainActivity.java 2>&1 | grep -v 'deprecat' || true
java -cp "$TOOLS/r8.jar" com.android.tools.r8.D8 --lib "$CLSJAR" --min-api 24 --output dex classes/com/dsh/schedule/*.class
cp dex/classes.dex .
aapt2 compile --dir res -o res.zip
aapt2 link -o unsigned.apk -I "$FWJAR" --manifest AndroidManifest.xml -A assets res.zip --min-sdk-version 24 --target-sdk-version 34 --version-code 9 --version-name 1.5.3
zip -q unsigned.apk classes.dex
zipalign -f 4 unsigned.apk aligned.apk
if [ ! -f debug.keystore ]; then
  keytool -genkeypair -keystore debug.keystore -storetype PKCS12 -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" -noprompt
fi
apksigner sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --min-sdk-version 24 --v1-signing-enabled true --v2-signing-enabled true --out "dist/科室排班.apk" aligned.apk
echo "=== verify ==="
aapt dump badging "dist/科室排班.apk" 2>&1 | head -8
apksigner verify --verbose "dist/科室排班.apk" | head -8
echo "=== zip methods ==="
unzip -v "dist/科室排班.apk" | grep -E 'resources.arsc|classes.dex|AndroidManifest|assets/index.html' | head -6
ls -la "dist/科室排班.apk"
echo BUILD_APP_OK
