#!/bin/bash
# 在模拟手机上装安装包，点进一局，截图并查崩溃。bash test/android.sh 安装包 截图目录
set -euo pipefail
apk=$1; out=$2; id=io.github.xiaoyuedev.chaodengye; mkdir -p "$out"
export ANDROID_AVD_HOME=$HOME/.android/avd; mkdir -p "$ANDROID_AVD_HOME"
sdk=$ANDROID_HOME; bin=$sdk/cmdline-tools/latest/bin; img='system-images;android-35;google_apis;x86_64'
(yes 2>/dev/null || true) | "$bin/sdkmanager" --install platform-tools emulator "$img" > /dev/null
"$sdk/emulator/emulator" -accel-check || true
echo no | "$bin/avdmanager" create avd -f -n cdy -k "$img" -d pixel_6
"$sdk/emulator/emulator" -avd cdy -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 > "$out/emulator.log" 2>&1 & emu=$!
adb() { "$sdk/platform-tools/adb" "$@"; }
trap 'c=$?; [ $c = 0 ] || tail -40 "$out/emulator.log"; adb emu kill || true; wait $emu || true; exit $c' EXIT
for _ in $(seq 200); do kill -0 $emu 2>/dev/null || { echo 模拟手机没启动; exit 1; }; [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 2; done
[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] || { echo 模拟手机开机超时; exit 1; }
adb install "$apk"; adb logcat -c; adb shell am start -W -n $id/.MainActivity
shot() { adb exec-out screencap -p > "$out/$1.png"; }
# 按文字找按钮再点：网页里的字会出现在系统的无障碍信息里
tap() { local xy; for _ in $(seq 30); do adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1 || true; adb exec-out cat /sdcard/u.xml > "$out/ui.xml" || true
  xy=$(python3 - "$out/ui.xml" "$1" <<'P'
import re, sys
s = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
for n in re.findall(r'<node [^>]*>', s):
    t = re.search(r' text="([^"]*)"', n).group(1) or re.search(r' content-desc="([^"]*)"', n).group(1)
    b = list(map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups()))
    if re.search(sys.argv[2], t) and b[2] > b[0] and b[3] > b[1]: print((b[0] + b[2]) // 2, (b[1] + b[3]) // 2); break
P
); [ -n "$xy" ] && { adb shell input tap $xy; echo "点了 $1（$xy）"; return; }; sleep 3; done; echo "没找到按钮：$1"; shot missing; return 1; }
sleep 15; shot home
tap '^开始一局$'; sleep 4; shot role
tap '^去选角色$'; sleep 4; shot pick
tap '^就选这位$'; sleep 12; shot game
# 手机上“托管”收在“更多”里，所以认“离开”和“更多”；对局一直在动，读一次可能读不到，多试几次
in=; for _ in $(seq 12); do adb shell rm -f /sdcard/u.xml; adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1 || true; adb exec-out cat /sdcard/u.xml > "$out/ui.xml" || true
  grep -q '离开' "$out/ui.xml" && grep -q '更多' "$out/ui.xml" && { in=1; break; }; sleep 3; done
echo "画面上的字：$(grep -oE ' (text|content-desc)="[^"]+"' "$out/ui.xml" | cut -d'"' -f2 | head -60 | tr '\n' ' ')"
shot game2; [ -n "$in" ] || { echo 没进到对局; exit 1; }
# 只认本游戏的崩溃；读画面用的系统工具自己也偶尔会崩，不算
adb logcat -d > "$out/logcat.txt"
if grep -E "AndroidRuntime: Process: $id|Process $id .*died" "$out/logcat.txt"; then echo 崩溃了; exit 1; fi
if grep -E '(Capacitor/Console|chromium).*(Uncaught|Error:)' "$out/logcat.txt"; then echo 网页报错; exit 1; fi
[ -n "$(adb shell pidof $id)" ] || { echo 没在运行; exit 1; }
echo 通过
