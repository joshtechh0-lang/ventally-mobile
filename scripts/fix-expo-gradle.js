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

// Fix expo-modules-core: remove the kotlin compose plugin entirely.
// The compose plugin (applied when KOTLIN_MAJOR_VERSION >= 2) tries to resolve
// kotlin-compose-compiler-plugin-embeddable at 1.9.25 (from rn-gradle-plugin classpath),
// which doesn't exist on Maven. We don't use Jetpack Compose, so remove it.
const emcBuildGradle = 'node_modules/expo-modules-core/android/build.gradle';
if (fs.existsSync(emcBuildGradle)) {
  let emc = fs.readFileSync(emcBuildGradle, 'utf8');
  const emcOriginal = emc;
  // Remove the entire buildscript block that loads the compose plugin
  emc = emc.replace(/^buildscript \{[\s\S]*?^\}\n/m, '');
  // Remove the apply plugin line for compose
  emc = emc.replace(/^if \(KOTLIN_MAJOR_VERSION >= 2\) \{\n  apply plugin: 'org\.jetbrains\.kotlin\.plugin\.compose'\n\}\n/m, '');
  // Also remove the KOTLIN_MAJOR_VERSION references that are now undefined
  emc = emc.replace(/^  if \(KOTLIN_MAJOR_VERSION < 2\) \{[\s\S]*?^  \}\n/m, '');
  // Remove compose: true from buildFeatures - we don't use Jetpack Compose
  emc = emc.replace(/^\s*compose true\r?\n/m, '');
  // Remove composeOptions block
  emc = emc.replace(/^\s*composeOptions \{[\s\S]*?^\s*\}\n/m, '');
  // Remove compose foundation dependency
  emc = emc.replace(/^\s*implementation 'androidx\.compose\.foundation:foundation-android:[^']*'\r?\n/m, '');
  if (emc !== emcOriginal) {
    fs.writeFileSync(emcBuildGradle, emc);
    console.log('Patched: expo-modules-core (removed compose plugin to avoid version conflict)');
  } else {
    console.log('No change: expo-modules-core (already patched or pattern changed)');
  }
}

// Stub out Compose source files in expo-modules-core that fail to compile
// without the Compose dependency (which we removed to avoid version conflicts).
// Stubs define the class signatures so ModuleDefinitionBuilder.kt can compile.
const composeStubs = {
  'node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/views/ComposeProps.kt':
`package expo.modules.kotlin.views
// Stub: Compose removed to avoid kotlin-compose-compiler-plugin-embeddable version conflict
abstract class ComposeProps
`,
  'node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/views/ExpoComposeView.kt':
`package expo.modules.kotlin.views
import android.content.Context
import expo.modules.kotlin.AppContext
// Stub: Compose removed to avoid kotlin-compose-compiler-plugin-embeddable version conflict
abstract class ExpoComposeView<T : ComposeProps>(
  context: Context,
  appContext: AppContext
) : ExpoView(context, appContext) {
  open val props: T? = null
  override val shouldUseAndroidLayout = true
}
`,
  'node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/views/ComposeViewProp.kt':
`package expo.modules.kotlin.views
import android.view.View
import com.facebook.react.bridge.Dynamic
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.types.AnyType
import kotlin.reflect.KProperty1
// Stub: Compose removed to avoid kotlin-compose-compiler-plugin-embeddable version conflict
class ComposeViewProp(
  name: String,
  anyType: AnyType,
  val property: KProperty1<*, *>
) : AnyViewProp(name, anyType) {
  override fun set(prop: Dynamic, onView: View, appContext: AppContext?) { }
  override val isNullable: Boolean = anyType.kType.isMarkedNullable
}
`,
};
for (const [filePath, stub] of Object.entries(composeStubs)) {
  if (fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, stub);
    console.log('Stubbed:', filePath);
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
