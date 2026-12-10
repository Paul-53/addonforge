// Copia JSZip dentro del proyecto (www/lib) para que la app lo cargue en local.
const fs = require('fs');
fs.mkdirSync('www/lib', { recursive: true });
fs.copyFileSync('node_modules/jszip/dist/jszip.min.js', 'www/lib/jszip.min.js');
console.log('JSZip copiado a www/lib/jszip.min.js');
