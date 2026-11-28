const fs = require('fs');
const path = require('path');

const files = [
  'node_modules/expo-modules-core/android/build.gradle',
  'node_modules/expo-asset/android/build.gradle',
  'node_modules/expo-constants/android/build.gradle',
  'node_modules/expo-file-system/android/build.gradle',
  'node_modules/expo-font/android/build.gradle',
  'node_modules/expo-keep-awake/android/build.gradle',
];

for (const file of files) {
  if (!fs.existsSync(file)) { console.log('SKIP:', file); continue; }
  let content = fs.readFileSync(file, 'utf8');
  const original = content;
  content = content.replace(/^apply plugin: 'expo-module-gradle-plugin'\r?\n/m, '');
  content = content.replace(/^[ \t]*id ['"]expo-module-gradle-plugin['"]\r?\n/m, '');
  content = content.replace(/^plugins \{\s*\}\r?\n/m, '');
  content = content.replace(/^expoModule \{[^}]*\}\r?\n/ms, '');
  if (content !== original) {
    fs.writeFileSync(file, content);
    console.log('Patched:', file);
  } else {
    console.log('No change:', file);
  }
}

// Fix expo-modules-core buildscript: kotlinVersion in buildscript scope resolves to 1.9.25
// (from react-native-gradle-plugin classpath), not root project's 2.1.0. Hardcode to 2.1.0.
const emcBuildGradle = 'node_modules/expo-modules-core/android/build.gradle';
if (fs.existsSync(emcBuildGradle)) {
  let emc = fs.readFileSync(emcBuildGradle, 'utf8');
  const emcOriginal = emc;
  emc = emc.replace(
    /ext\.KOTLIN_MAJOR_VERSION = kotlinVersion\.split\("\\\\."\.\[0\]\.toInteger\(\)/,
    'ext.KOTLIN_MAJOR_VERSION = 2 // hardcoded: buildscript scope lacks root ext.kotlinVersion'
  );
  emc = emc.replace(
    /classpath\("org\.jetbrains\.kotlin\.plugin\.compose:org\.jetbrains\.kotlin\.plugin\.compose\.gradle\.plugin:\$\{kotlinVersion\}"\)/,
    'classpath("org.jetbrains.kotlin.plugin.compose:org.jetbrains.kotlin.plugin.compose.gradle.plugin:2.1.0")'
  );
  if (emc !== emcOriginal) {
    fs.writeFileSync(emcBuildGradle, emc);
    console.log('Patched: expo-modules-core buildscript (compose plugin version)');
  } else {
    console.log('No change: expo-modules-core buildscript (already patched or pattern changed)');
  }
}

try {
  const { execSync } = require('child_process');
  const scriptPath = path.join(__dirname, 'patch-expo-headers.py');
  if (fs.existsSync(scriptPath)) {
    const out = execSync('python3 ' + scriptPath, { encoding: 'utf8' });
    console.log(out.trim());
  }
} catch (e) {
  console.error('Python header patch failed:', e.message);
}
