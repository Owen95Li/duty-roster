package com.dsh.schedule;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQ_FILE = 1001;
    private static final int REQ_PERM = 1002;
    private static final int REQ_SAVE = 1003;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String lastSavedUri = "";
    private String pendingSaveJson = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(false);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDefaultTextEncodingName("UTF-8");
        webView.setBackgroundColor(Color.parseColor("#EEF5FF"));
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String acceptType = "application/json";
                    String[] accepts = params.getAcceptTypes();
                    if (accepts != null) {
                        for (int i = 0; i < accepts.length; i++) {
                            String a = accepts[i];
                            if (a != null && a.indexOf("image") >= 0) { acceptType = "image/*"; break; }
                        }
                    }
                    intent.setType(acceptType);
                    startActivityForResult(intent, REQ_FILE);
                    return true;
                } catch (Throwable t) {
                    filePathCallback = null;
                    return false;
                }
            }
        });
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try {
            getWindow().setStatusBarColor(Color.parseColor("#EEF5FF"));
            getWindow().setNavigationBarColor(Color.parseColor("#FFFFFF"));
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        } catch (Throwable t) {
        }
        if (Build.VERSION.SDK_INT < 29) {
            try {
                if (checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[] { android.Manifest.permission.WRITE_EXTERNAL_STORAGE }, REQ_PERM);
                }
            } catch (Throwable t) {
            }
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String saveImage(String dataUrl, String filename) {
            try {
                if (dataUrl == null || dataUrl.length() == 0) {
                    return "图片数据为空";
                }
                int idx = dataUrl.indexOf("base64,");
                String b64 = (idx >= 0) ? dataUrl.substring(idx + 7) : dataUrl;
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                if (filename == null || filename.length() == 0) {
                    filename = "排班表.png";
                }
                if (!filename.toLowerCase(Locale.US).endsWith(".png")) {
                    filename = filename + ".png";
                }
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/科室排班");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    ContentResolver cr = getContentResolver();
                    Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return "保存失败：无法创建相册文件";
                    }
                    OutputStream out = cr.openOutputStream(uri);
                    out.write(bytes);
                    out.close();
                    values.clear();
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(uri, values, null, null);
                    lastSavedUri = uri.toString();
                    return "已保存到相册 · Pictures/科室排班";
                }
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "科室排班");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File f = new File(dir, filename);
                FileOutputStream fos = new FileOutputStream(f);
                fos.write(bytes);
                fos.close();
                try {
                    android.media.MediaScannerConnection.scanFile(MainActivity.this, new String[] { f.getAbsolutePath() }, null, null);
                } catch (Throwable t) {
                }
                lastSavedUri = Uri.fromFile(f).toString();
                return "已保存到相册 · " + f.getAbsolutePath();
            } catch (Throwable t) {
                return "保存失败：" + t.getMessage();
            }
        }

        @JavascriptInterface
        public String getPref(String key) {
            try {
                return getSharedPreferences("schedule_prefs", MODE_PRIVATE).getString(key, "");
            } catch (Throwable t) {
                return "";
            }
        }

        @JavascriptInterface
        public void setPref(String key, String value) {
            try {
                getSharedPreferences("schedule_prefs", MODE_PRIVATE).edit().putString(key, value).apply();
            } catch (Throwable t) {
            }
        }

        @JavascriptInterface
        public void exportJsonFile(String json, String filename) {
            final String content = json;
            final String name = (filename == null || filename.length() == 0) ? "科室排班配置.json" : filename;
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        pendingSaveJson = content;
                        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.setType("application/json");
                        intent.putExtra(Intent.EXTRA_TITLE, name);
                        startActivityForResult(intent, REQ_SAVE);
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "无法打开文件管理", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void setOrientation(String mode) {
            final String m = mode;
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        if ("landscape".equals(m)) {
                            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
                        } else if ("portrait".equals(m)) {
                            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                        }
                    } catch (Throwable t) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void requestGalleryPermission() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 33) {
                            if (checkSelfPermission("android.permission.READ_MEDIA_IMAGES") != PackageManager.PERMISSION_GRANTED) {
                                requestPermissions(new String[] { "android.permission.READ_MEDIA_IMAGES" }, REQ_PERM);
                            }
                        } else if (Build.VERSION.SDK_INT >= 23) {
                            if (checkSelfPermission(android.Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                                requestPermissions(new String[] { android.Manifest.permission.READ_EXTERNAL_STORAGE }, REQ_PERM);
                            }
                        }
                    } catch (Throwable t) { }
                }
            });
        }

        @JavascriptInterface
        public void setFullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        if (on) {
                            getWindow().getDecorView().setSystemUiVisibility(
                                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
                        } else {
                            getWindow().getDecorView().setSystemUiVisibility(
                                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                            try { getWindow().setStatusBarColor(Color.parseColor("#EEF5FF")); } catch (Throwable t) { }
                        }
                    } catch (Throwable t) { }
                }
            });
        }

        @JavascriptInterface
        public void shareJsonFile(final String json, final String filename) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Uri uri = null;
                        String name = (filename == null || filename.length() == 0) ? "科室排班配置.json" : filename;
                        if (Build.VERSION.SDK_INT >= 29) {
                            try {
                                ContentValues values = new ContentValues();
                                values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/科室排班");
                                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                                ContentResolver cr = getContentResolver();
                                uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                                if (uri != null) {
                                    OutputStream os = cr.openOutputStream(uri);
                                    os.write(json.getBytes("UTF-8"));
                                    os.close();
                                    values.clear();
                                    values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                                    cr.update(uri, values, null, null);
                                }
                            } catch (Throwable t) {
                                uri = null;
                            }
                        }
                        Intent send = new Intent(Intent.ACTION_SEND);
                        if (uri != null) {
                            send.setType("application/json");
                            send.putExtra(Intent.EXTRA_STREAM, uri);
                            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        } else {
                            send.setType("text/plain");
                            send.putExtra(Intent.EXTRA_TEXT, json);
                        }
                        send.putExtra(Intent.EXTRA_SUBJECT, "科室排班配置");
                        startActivity(Intent.createChooser(send, "分享配置"));
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "分享失败：" + t.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void shareLast() {
            runOnUiThread(new Runnable() {
                public void run() {
                    doShare();
                }
            });
        }

        @JavascriptInterface
        public void toast(String msg) {
            final String m = msg;
            runOnUiThread(new Runnable() {
                public void run() {
                    Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private void doShare() {
        try {
            if (lastSavedUri == null || lastSavedUri.length() == 0) {
                Toast.makeText(this, "还没有可分享的图片", Toast.LENGTH_SHORT).show();
                return;
            }
            Uri uri = Uri.parse(lastSavedUri);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(send, "分享排班表"));
        } catch (Throwable t) {
            Toast.makeText(this, "分享失败：" + t.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_SAVE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                try {
                    OutputStream os = getContentResolver().openOutputStream(data.getData());
                    os.write(pendingSaveJson.getBytes("UTF-8"));
                    os.close();
                    Toast.makeText(this, "配置已保存", Toast.LENGTH_SHORT).show();
                } catch (Throwable t) {
                    Toast.makeText(this, "保存失败：" + t.getMessage(), Toast.LENGTH_SHORT).show();
                }
            }
            pendingSaveJson = "";
            return;
        }
        if (requestCode == REQ_FILE) {
            if (filePathCallback != null) {
                Uri result = null;
                if (resultCode == RESULT_OK && data != null) {
                    result = data.getData();
                }
                filePathCallback.onReceiveValue(result != null ? new Uri[] { result } : null);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
