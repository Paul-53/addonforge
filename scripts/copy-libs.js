// Copia las librerías (JSZip y Firebase compat) dentro del proyecto (www/lib) para cargarlas en local.
const fs = require('fs');
fs.mkdirSync('www/lib', { recursive: true });
const libs = [
  ['node_modules/jszip/dist/jszip.min.js', 'jszip.min.js'],
  ['node_modules/firebase/firebase-app-compat.js', 'firebase-app-compat.js'],
  ['node_modules/firebase/firebase-auth-compat.js', 'firebase-auth-compat.js'],
  ['node_modules/firebase/firebase-firestore-compat.js', 'firebase-firestore-compat.js']
];
for (const [src, dst] of libs) {
  if (fs.existsSync(src)) { fs.copyFileSync(src, 'www/lib/' + dst); console.log('copiado', dst); }
  else console.warn('AVISO: no se encontró', src, '(la app funcionará en modo local sin Firebase)');
}
