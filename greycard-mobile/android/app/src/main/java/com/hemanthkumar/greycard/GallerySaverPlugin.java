package com.hemanthkumar.greycard;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Copies a file that the app wrote to its cache into the phone's shared storage, where the Gallery,
 * Photos and Files apps can see it: videos go to Movies/Greycard, pictures to Pictures/Greycard,
 * sound to Music/Greycard and anything else to Download/Greycard.
 *
 * Android 10 and newer need no permission for this. Android 8 and 9 ask for storage access once.
 */
@CapacitorPlugin(
    name = "GallerySaver",
    permissions = { @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "storage") }
)
public class GallerySaverPlugin extends Plugin {

    private static final String ALBUM = "Greycard";

    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermission");
            return;
        }
        copyToGallery(call);
    }

    @PermissionCallback
    private void storagePermission(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            copyToGallery(call);
        } else {
            call.reject("Storage access is needed to save to the gallery. Allow it in Settings, Apps, Greycard, Permissions.", "PERMISSION_DENIED");
        }
    }

    /** Opens a saved item in the phone's gallery or file viewer. */
    @PluginMethod
    public void open(PluginCall call) {
        String uri = call.getString("uri");
        String mime = call.getString("mime", "*/*");
        if (uri == null || !uri.startsWith("content:")) {
            call.reject("Nothing to open");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(Uri.parse(uri), mime);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No app can open this file", e);
        }
    }

    private void copyToGallery(PluginCall call) {
        final String path = call.getString("path");
        final String name = call.getString("name");
        final String mime = call.getString("mime", "application/octet-stream");
        final boolean deleteSource = Boolean.TRUE.equals(call.getBoolean("deleteSource", true));
        if (path == null || name == null || name.trim().isEmpty()) {
            call.reject("path and name are required");
            return;
        }
        final File src = new File(path.startsWith("file:") ? Uri.parse(path).getPath() : path);
        try {
            // Only files from the app's own cache may be copied out.
            String cache = getContext().getCacheDir().getCanonicalPath() + File.separator;
            if (!src.getCanonicalPath().startsWith(cache) || !src.isFile()) {
                call.reject("The file to save was not found");
                return;
            }
        } catch (IOException e) {
            call.reject("The file to save was not found", e);
            return;
        }
        final String dir = folderFor(mime);
        new Thread(() -> {
            try {
                Uri saved = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? saveScoped(src, name.trim(), mime, dir) : saveLegacy(src, name.trim(), mime, dir);
                if (deleteSource) {
                    //noinspection ResultOfMethodCallIgnored
                    src.delete();
                }
                JSObject result = new JSObject();
                result.put("folder", dir + "/" + ALBUM);
                result.put("uri", saved == null ? "" : saved.toString());
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Could not save to the gallery: " + e.getMessage(), e);
            }
        }).start();
    }

    private static String folderFor(String mime) {
        if (mime.startsWith("video/")) return Environment.DIRECTORY_MOVIES;
        if (mime.startsWith("image/")) return Environment.DIRECTORY_PICTURES;
        if (mime.startsWith("audio/")) return Environment.DIRECTORY_MUSIC;
        return Environment.DIRECTORY_DOWNLOADS;
    }

    @RequiresApi(api = Build.VERSION_CODES.Q)
    private Uri saveScoped(File src, String name, String mime, String dir) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        String volume = MediaStore.VOLUME_EXTERNAL_PRIMARY;
        Uri collection;
        if (mime.startsWith("video/")) collection = MediaStore.Video.Media.getContentUri(volume);
        else if (mime.startsWith("image/")) collection = MediaStore.Images.Media.getContentUri(volume);
        else if (mime.startsWith("audio/")) collection = MediaStore.Audio.Media.getContentUri(volume);
        else collection = MediaStore.Downloads.getContentUri(volume);

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, dir + "/" + ALBUM);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri item = resolver.insert(collection, values);
        if (item == null) throw new IOException("the gallery did not accept the file");
        try (InputStream in = new FileInputStream(src); OutputStream out = resolver.openOutputStream(item)) {
            if (out == null) throw new IOException("could not write to the gallery");
            copy(in, out);
        } catch (IOException e) {
            resolver.delete(item, null, null);
            throw e;
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(item, values, null, null);
        return item;
    }

    @SuppressWarnings("deprecation")
    private Uri saveLegacy(File src, String name, String mime, String dir) throws IOException {
        File folder = new File(Environment.getExternalStoragePublicDirectory(dir), ALBUM);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("could not create " + folder.getPath());
        File dst = unique(folder, name);
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
            copy(in, out);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { dst.getAbsolutePath() }, new String[] { mime }, null);
        return null;
    }

    private static File unique(File folder, String name) {
        File f = new File(folder, name);
        if (!f.exists()) return f;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
        for (int i = 1; ; i++) {
            f = new File(folder, base + " (" + i + ")" + ext);
            if (!f.exists()) return f;
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        out.flush();
    }
}
