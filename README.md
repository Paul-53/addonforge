# AddonForge

App Android (HTML/CSS/JS + Capacitor) para crear add-ons de Minecraft Bedrock.

## Compilar el APK sin PC
1. Crea un repositorio en GitHub y sube todo el contenido de esta carpeta (rama `main`).
2. Cambia `appId` en `capacitor.config.json` por el tuyo (ej. `com.tunombre.addonforge`).
3. Pestaña **Actions → Build APK → Run workflow**.
4. Al terminar, descarga `AddonForge-debug-apk` en **Artifacts**, descomprime e instala el `.apk`.

## Para Google Play
Play exige un **AAB firmado**: crea un keystore, guárdalo como secretos de GitHub y cambia el último
paso del workflow a `./gradlew bundleRelease` con firma. El APK debug solo sirve para pruebas.

## Notas
- JSZip se instala con `npm install` y se copia a `www/lib/` (script `scripts/copy-libs.js`).
- El dictado por voz depende de que el WebView del dispositivo soporte Web Speech API.

## Permisos nativos
`scripts/patch-android.js` (lo ejecuta el workflow) añade los permisos de `native/permissions.xml` al
AndroidManifest y copia `native/MainActivity.java`, que pide almacenamiento y acceso a datos de uso al abrir la app.
Para Google Play, `MANAGE_EXTERNAL_STORAGE` y `QUERY_ALL_PACKAGES` requieren un formulario de declaración.
