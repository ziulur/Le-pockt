package com.legames.lepocket;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.widget.Toast;
import java.io.OutputStream;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingFile; // arquivo esperando o usuário escolher onde salvar

    // ponte para a página: salvar arquivos (save .sav, print de ajuda, estado) — o WebView não baixa blob sozinho
    public class Ponte {
        @JavascriptInterface
        public void salvar(final String nome, final String base64, final String tipo) {
            runOnUiThread(() -> {
                try {
                    pendingFile = Base64.decode(base64, Base64.DEFAULT);
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(tipo == null || tipo.isEmpty() ? "application/octet-stream" : tipo);
                    i.putExtra(Intent.EXTRA_TITLE, nome);
                    startActivityForResult(i, 2);
                } catch (Exception e) {
                    pendingFile = null;
                    Toast.makeText(MainActivity.this, "Não consegui salvar: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF16141C);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Abrir jogo"), 1);
                } catch (Exception e) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Ponte(), "LEPocketAndroid");
        if (state == null) web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
        else web.restoreState(state);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 2) {
            byte[] f = pendingFile; pendingFile = null;
            if (result != RESULT_OK || data == null || data.getData() == null || f == null) return;
            try (OutputStream o = getContentResolver().openOutputStream(data.getData())) {
                o.write(f);
                Toast.makeText(this, "Arquivo salvo ✓", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Não consegui salvar: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
            return;
        }
        if (request != 1 || fileCallback == null) return;
        Uri[] uris = (result == RESULT_OK && data != null && data.getData() != null) ? new Uri[]{data.getData()} : null;
        fileCallback.onReceiveValue(uris);
        fileCallback = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }
}
