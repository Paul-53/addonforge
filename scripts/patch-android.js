// Se ejecuta tras `npx cap add android`:
//  - escribe www/version.js y versionCode/versionName en android/app/build.gradle (desde version.json)
//  - configura la firma de release y desactiva lint abortivo en build.gradle
//  - añade permisos al AndroidManifest y copia MainActivity (puente nativo)
const fs = require('fs'), path = require('path');
const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const ver = JSON.parse(fs.readFileSync('version.json', 'utf8'));

fs.writeFileSync('www/version.js', `window.AF_VERSION="${ver.versionName}";\n`);

// --- build.gradle ---
const gp = 'android/app/build.gradle';
let g = fs.readFileSync(gp, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${ver.versionCode}`)
     .replace(/versionName\s+"[^"]*"/, `versionName "${ver.versionName}"`);
if (!g.includes('signingConfigs')) {
  const lint = /\blint(Options)?\s*\{/.test(g) ? '' : `    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }\n`;
  g = g.replace(/\n(\s*)buildTypes\s*\{/, (m, sp) => `
    signingConfigs {
        release {
            storeFile file(System.getenv("KS_FILE") ?: "keystore.jks")
            storePassword System.getenv("KS_PASS") ?: "addonforge"
            keyAlias System.getenv("KS_ALIAS") ?: "addonforge"
            keyPassword System.getenv("KEY_PASS") ?: "addonforge"
        }
    }
${lint}    buildTypes {`);
  g = g.replace(/(buildTypes\s*\{\s*release\s*\{)/, '$1\n            signingConfig signingConfigs.release');
}
fs.writeFileSync(gp, g);

// --- AndroidManifest.xml ---
const man = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(man, 'utf8');
if (!x.includes('MANAGE_EXTERNAL_STORAGE')) {
  if (!x.includes('xmlns:tools')) x = x.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  x = x.replace('<application', fs.readFileSync('native/permissions.xml', 'utf8') + '\n    <application');
  x = x.replace('<application', '<application android:requestLegacyExternalStorage="true"');
  fs.writeFileSync(man, x);
}

// --- MainActivity.java ---
const dir = path.join('android/app/src/main/java', ...cfg.appId.split('.'));
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'MainActivity.java'),
  fs.readFileSync('native/MainActivity.java', 'utf8').replace('__APP_ID__', cfg.appId));
console.log(`Android parcheado: ${cfg.appId} v${ver.versionName} (${ver.versionCode})`);
