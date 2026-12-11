package __APP_ID__;

import android.Manifest;
import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Process;
import android.provider.AlarmClock;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.BridgeActivity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Creasalu IA: pide permisos al abrir y expone a JavaScript dos puentes nativos:
 * window.AndroidBridge (alarmas, abrir .mcaddon) y window.AndroidStorage (carpetas y archivos reales).
 */
public class MainActivity extends BridgeActivity {
    private SharedPreferences prefs;
    private ActivityResultLauncher<Uri> selectorCarpeta;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        selectorCarpeta = registerForActivityResult(new ActivityResultContracts.OpenDocumentTree(), uri -> {
            if (uri != null) importarArbol(uri);
        });
        getBridge().getWebView().addJavascriptInterface(new Puente(), "AndroidBridge");
        getBridge().getWebView().addJavascriptInterface(new Almacen(), "AndroidStorage");
    }

    /* ===================== Puente: alarmas y abrir archivos ===================== */
    public class Puente {
        @JavascriptInterface
        public String crearAlarma(int hora, int minuto, String mensaje) {
            try {
                Intent i = new Intent(AlarmClock.ACTION_SET_ALARM)
                        .putExtra(AlarmClock.EXTRA_HOUR, hora)
                        .putExtra(AlarmClock.EXTRA_MINUTES, minuto)
                        .putExtra(AlarmClock.EXTRA_MESSAGE, mensaje)
                        .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
                startActivity(i);
                return "ok";
            } catch (Exception e) {
                return "error: " + e.getMessage();
            }
        }

        @JavascriptInterface
        public String abrirArchivo(String ruta) {
            try {
                File f = new File(ruta);
                if (!f.exists()) return "el archivo no existe";
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                Intent ver = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/octet-stream")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(ver, "Abrir con Minecraft"));
                return "ok";
            } catch (Exception e) {
                return "error: " + e.getMessage();
            }
        }
    }

    /* ===================== Almacén: carpetas y archivos reales ===================== */
    public class Almacen {
        private final File raiz = Environment.getExternalStorageDirectory();
        private static final String SIN_PERMISO = "Falta el permiso «Acceso a todos los archivos». Actívalo en Ajustes > Apps > Creasalu IA > Permisos > Archivos.";

        private boolean permiso() {
            if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
                    && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
        }

        private String error(String msg) {
            try {
                return new JSONObject().put("error", msg).toString();
            } catch (Exception e) {
                return "{\"error\":\"error\"}";
            }
        }

        /** Solo rutas dentro del almacenamiento compartido y con extensiones de texto de add-ons. */
        private File seguro(String ruta) throws Exception {
            File f = new File(ruta).getCanonicalFile();
            String base = raiz.getCanonicalPath();
            if (!f.getPath().startsWith(base + "/")) throw new SecurityException("Ruta fuera del almacenamiento compartido.");
            if (!f.getName().toLowerCase(Locale.ROOT).matches(".*\\.(json|js|ts|lang|mcfunction|txt|md)"))
                throw new SecurityException("Tipo de archivo no permitido (usa .json, .js, .ts, .lang, .mcfunction, .txt o .md).");
            return f;
        }

        private String norm(String s) {
            return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                    .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9.]", "");
        }

        private boolean coincide(String nombre, String[] tokens) {
            String n = norm(nombre);
            for (String t : tokens) if (!n.contains(t)) return false;
            return tokens.length > 0;
        }

        @JavascriptInterface
        public String buscarCarpeta(String nombre) {
            try {
                if (!permiso()) return error(SIN_PERMISO);
                String[] partes = nombre.trim().split("\\s+");
                int n = 0;
                String[] tokens = new String[partes.length];
                for (String p : partes) {
                    String t = norm(p);
                    if (!t.isEmpty()) tokens[n++] = t;
                }
                tokens = Arrays.copyOf(tokens, n);
                File[] raices = {
                        new File(raiz, "Download"), new File(raiz, "Documents"),
                        new File(raiz, "games/com.mojang/development_behavior_packs"),
                        new File(raiz, "games/com.mojang/development_resource_packs"), raiz};
                JSONArray res = new JSONArray();
                Set<String> visitados = new HashSet<>();
                long limite = System.currentTimeMillis() + 6000;
                for (File r : raices) buscar(r, 0, tokens, visitados, res, limite);
                JSONObject out = new JSONObject().put("resultados", res);
                if (res.length() == 0)
                    out.put("aviso", "No encontré carpetas con ese nombre en Download, Documents ni en el almacenamiento interno (3 niveles).");
                return out.toString();
            } catch (Exception e) {
                return error("Error al buscar: " + e.getMessage());
            }
        }

        private void buscar(File dir, int nivel, String[] tokens, Set<String> visitados, JSONArray res, long limite) throws Exception {
            if (nivel >= 3 || res.length() >= 8 || visitados.size() > 6000 || System.currentTimeMillis() > limite) return;
            File[] hijos = dir.listFiles();
            if (hijos == null) return;
            for (File f : hijos) {
                if (!f.isDirectory()) continue;
                String n = f.getName();
                if (n.startsWith(".") || n.equals("Android")) continue;
                String canon = f.getCanonicalPath();
                if (!visitados.add(canon)) continue;
                if (coincide(n, tokens)) {
                    JSONArray archivos = new JSONArray();
                    listar(f, "", 0, archivos);
                    res.put(new JSONObject().put("ruta", canon).put("archivos", archivos));
                    if (res.length() >= 8) return;
                }
                buscar(f, nivel + 1, tokens, visitados, res, limite);
            }
        }

        private void listar(File dir, String rel, int prof, JSONArray ar) {
            File[] hijos = dir.listFiles();
            if (hijos == null || prof > 4) return;
            Arrays.sort(hijos);
            for (File f : hijos) {
                if (ar.length() >= 300) return;
                if (f.getName().startsWith(".")) continue;
                String r = rel.isEmpty() ? f.getName() : rel + "/" + f.getName();
                if (f.isDirectory()) listar(f, r, prof + 1, ar);
                else ar.put(r);
            }
        }

        @JavascriptInterface
        public String leerArchivoReal(String ruta) {
            try {
                if (!permiso()) return error(SIN_PERMISO);
                File f = seguro(ruta);
                if (!f.isFile()) return error("No existe o no es un archivo: " + ruta);
                if (f.length() > 200000) return error("El archivo es demasiado grande (máx. 200 KB).");
                return new JSONObject().put("ok", true).put("contenido", new String(leer(f), StandardCharsets.UTF_8)).toString();
            } catch (Exception e) {
                return error(e.getMessage());
            }
        }

        @JavascriptInterface
        public String guardarArchivoReal(String ruta, String contenido) {
            try {
                if (!permiso()) return error(SIN_PERMISO);
                File f = seguro(ruta);
                File dir = f.getParentFile();
                if (dir != null && !dir.exists() && !dir.mkdirs()) return error("No pude crear la carpeta.");
                boolean existia = f.exists();
                if (existia) copiar(f, new File(f.getPath() + ".bak"));
                escribir(f, contenido.getBytes(StandardCharsets.UTF_8));
                return new JSONObject().put("ok", true).put("nuevo", !existia).put("ruta", f.getPath()).toString();
            } catch (Exception e) {
                return error(e.getMessage());
            }
        }

        @JavascriptInterface
        public String restaurarBackup(String ruta, boolean nuevo) {
            try {
                if (!permiso()) return error(SIN_PERMISO);
                File f = seguro(ruta);
                if (nuevo) {
                    if (f.exists() && !f.delete()) return error("No pude borrar el archivo nuevo.");
                } else {
                    File bak = new File(f.getPath() + ".bak");
                    if (!bak.exists()) return error("No encontré la copia .bak de ese archivo.");
                    copiar(bak, f);
                    bak.delete();
                }
                return new JSONObject().put("ok", true).toString();
            } catch (Exception e) {
                return error(e.getMessage());
            }
        }

        @JavascriptInterface
        public void elegirCarpeta() {
            runOnUiThread(() -> selectorCarpeta.launch(null));
        }
    }

    /* ===================== utilidades de archivos ===================== */
    private static byte[] leer(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            return leerFlujo(in);
        }
    }

    private static byte[] leerFlujo(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static void escribir(File f, byte[] datos) throws Exception {
        try (OutputStream out = new FileOutputStream(f)) {
            out.write(datos);
        }
    }

    private static void copiar(File origen, File destino) throws Exception {
        escribir(destino, leer(origen));
    }

    /* ===================== Importar carpeta (selector nativo SAF) ===================== */
    private void importarArbol(final Uri arbol) {
        new Thread(() -> {
            try {
                JSONObject archivos = new JSONObject();
                long[] total = {0};
                String raizId = DocumentsContract.getTreeDocumentId(arbol);
                recorrer(arbol, raizId, "", 0, archivos, total);
                String nombre = raizId.substring(Math.max(raizId.lastIndexOf('/'), raizId.lastIndexOf(':')) + 1);
                if (nombre.isEmpty()) nombre = "Carpeta importada";
                final String js = "window.__importado(" + JSONObject.quote(nombre) + "," + archivos.toString() + ")";
                runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(js, null));
            } catch (Exception e) {
                final String js = "window.__importado('Error', {})";
                runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(js, null));
            }
        }).start();
    }

    private void recorrer(Uri arbol, String docId, String rel, int prof, JSONObject out, long[] total) throws Exception {
        if (prof > 5 || total[0] > 2500000) return;
        Uri hijos = DocumentsContract.buildChildDocumentsUriUsingTree(arbol, docId);
        String[] cols = {DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE};
        try (Cursor c = getContentResolver().query(hijos, cols, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0), nom = c.getString(1), mime = c.getString(2);
                long tam = c.isNull(3) ? 0 : c.getLong(3);
                String ruta = rel.isEmpty() ? nom : rel + "/" + nom;
                String minus = nom.toLowerCase(Locale.ROOT);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    recorrer(arbol, id, ruta, prof + 1, out, total);
                } else if (minus.matches(".*\\.(json|js|ts|lang|mcfunction|txt|md)") && tam <= 300000) {
                    out.put(ruta, new String(leerUri(arbol, id), StandardCharsets.UTF_8));
                    total[0] += tam;
                } else if (minus.endsWith(".png") && tam <= 150000) {
                    out.put(ruta, "data:image/png;base64," + Base64.encodeToString(leerUri(arbol, id), Base64.NO_WRAP));
                    total[0] += tam;
                }
            }
        }
    }

    private byte[] leerUri(Uri arbol, String docId) throws Exception {
        try (InputStream in = getContentResolver().openInputStream(DocumentsContract.buildDocumentUriUsingTree(arbol, docId))) {
            return leerFlujo(in);
        }
    }

    /* ===================== Permisos al abrir (una sola vez cada uno) ===================== */
    @Override
    public void onResume() {
        super.onResume();
        if (prefs == null) prefs = getSharedPreferences("permisos", MODE_PRIVATE);
        pedirSiguiente();
    }

    private boolean primeraVez(String clave) {
        if (prefs.getBoolean(clave, false)) return false;
        prefs.edit().putBoolean(clave, true).apply();
        return true;
    }

    private void pedirSiguiente() {
        // 1) Permisos de archivos con diálogo (Android 13+: media; antes: almacenamiento clásico)
        if (primeraVez("dialogo")) {
            if (Build.VERSION.SDK_INT >= 33) {
                requestPermissions(new String[]{
                        Manifest.permission.READ_MEDIA_IMAGES,
                        Manifest.permission.READ_MEDIA_VIDEO,
                        Manifest.permission.READ_MEDIA_AUDIO}, 1);
            } else if (Build.VERSION.SDK_INT >= 23) {
                requestPermissions(new String[]{
                        Manifest.permission.READ_EXTERNAL_STORAGE,
                        Manifest.permission.WRITE_EXTERNAL_STORAGE}, 1);
            }
            return;
        }
        // 2) Acceso a todos los archivos (Android 11+): pantalla de Ajustes
        if (Build.VERSION.SDK_INT >= 30 && !Environment.isExternalStorageManager() && primeraVez("todos")) {
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
            }
            return;
        }
        // 3) Acceso a datos de uso (revisar apps): pantalla de Ajustes
        if (!tieneAccesoUso() && primeraVez("uso")) {
            try {
                startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
            } catch (Exception ignorada) {
            }
        }
    }

    @SuppressWarnings("deprecation")
    private boolean tieneAccesoUso() {
        try {
            AppOpsManager ops = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
            int modo = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName());
            return modo == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }
}
