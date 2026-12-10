// Se ejecuta después de `npx cap add android`: añade permisos al AndroidManifest y copia MainActivity.
const fs = require('fs'), path = require('path');
const appId = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).appId;

const man = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(man, 'utf8');
if (!x.includes('MANAGE_EXTERNAL_STORAGE')) {
  if (!x.includes('xmlns:tools')) x = x.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  x = x.replace('<application', fs.readFileSync('native/permissions.xml', 'utf8') + '\n    <application');
  x = x.replace('<application', '<application android:requestLegacyExternalStorage="true"');
  fs.writeFileSync(man, x);
}

const dir = path.join('android/app/src/main/java', ...appId.split('.'));
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'MainActivity.java'),
  fs.readFileSync('native/MainActivity.java', 'utf8').replace('__APP_ID__', appId));
console.log('Android parcheado:', appId);
