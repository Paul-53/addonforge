// Se ejecuta tras `npx cap add android`:
//  - version.json -> www/version.js y versionCode/versionName en android/app/build.gradle
//  - applicationId/namespace = appId de capacitor.config.json (com.creasalu.ia)
//  - firma de release (keystore) y lint no abortivo en build.gradle
//  - nombre de la app en strings.xml
//  - permisos en AndroidManifest.xml + MainActivity.java con los puentes nativos
//  - google-services.json (si existe en la raíz) para Google Sign-In
const fs = require('fs'), path = require('path');
const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const ver = JSON.parse(fs.readFileSync('version.json', 'utf8'));

fs.writeFileSync('www/version.js', `window.AF_VERSION="${ver.versionName}";\n`);

// --- build.gradle ---
const gp = 'android/app/build.gradle';
let g = fs.readFileSync(gp, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${ver.versionCode}`)
     .replace(/versionName\s+"[^"]*"/, `versionName "${ver.versionName}"`)
     .replace(/applicationId\s+"[^"]*"/, `applicationId "${cfg.appId}"`)
     .replace(/namespace\s+"[^"]*"/, `namespace "${cfg.appId}"`);
if (!g.includes('signingConfigs')) {
  const lint = /\blint(Options)?\s*\{/.test(g) ? '' : `    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }\n`;
  g = g.replace(/\n(\s*)buildTypes\s*\{/, () => `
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

// --- strings.xml (nombre visible de la app) ---
const sp = 'android/app/src/main/res/values/strings.xml';
if (fs.existsSync(sp)) {
  let st = fs.readFileSync(sp, 'utf8');
  for (const k of ['app_name', 'title_activity_main'])
    st = st.replace(new RegExp(`(<string name="${k}">)[^<]*(</string>)`), (m, a, b) => a + cfg.appName + b);
  fs.writeFileSync(sp, st);
}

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

// --- google-services.json (opcional) ---
if (fs.existsSync('google-services.json')) { fs.copyFileSync('google-services.json', 'android/app/google-services.json'); console.log('google-services.json copiado'); }
console.log(`Android parcheado: ${cfg.appName} (${cfg.appId}) v${ver.versionName} (${ver.versionCode})`);
