package __APP_ID__;

import android.Manifest;
import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.BridgeActivity;

/** Pide, una sola vez y en orden, los permisos de almacenamiento y de acceso a uso/apps. */
public class MainActivity extends BridgeActivity {
    private SharedPreferences prefs;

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
            } catch (Exception ignorada) { }
        }
    }

    @SuppressWarnings("deprecation")
    private boolean tieneAccesoUso() {
        try {
            AppOpsManager ops = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
            int modo = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(), getPackageName());
            return modo == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }
}
