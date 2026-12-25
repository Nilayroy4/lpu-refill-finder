package in.lpu.refill;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final int LOCATION_REQUEST = 41;
    private static final int SURFACE = Color.rgb(16, 19, 29);
    private static final int INK = Color.rgb(226, 232, 250);
    private static final int ACCENT = Color.rgb(147, 157, 255);
    private static final String[] NAV_ROUTES = {"home", "explore", "about"};
    private static final int[] NAV_LABELS = {R.string.nav_home, R.string.nav_map, R.string.nav_about};
    private static final int[] NAV_ICONS = {R.drawable.ic_home, R.drawable.ic_map, R.drawable.ic_info};

    private final LinearLayout[] navItems = new LinearLayout[NAV_ROUTES.length];
    private final ImageView[] navIcons = new ImageView[NAV_ROUTES.length];
    private final TextView[] navLabels = new TextView[NAV_ROUTES.length];
    private WebView webView;
    private ProgressBar loading;
    private LinearLayout errorPanel;
    private TextView errorMessage;
    private Button retry;
    private Uri server;
    private String permissionOrigin;
    private GeolocationPermissions.Callback locationCallback;
    private boolean pageReady;
    private boolean pageFailed;

    @Override
    public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        server = readServer();
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(SURFACE);
        applyInsets(root);

        FrameLayout content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        webView = new WebView(this);
        webView.setBackgroundColor(SURFACE);
        webView.setVisibility(View.INVISIBLE);
        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        addLoadingViews(content);
        addNavigation(root);
        setContentView(root);
        configureWebView();
        if (server == null) {
            showError(R.string.config_error, false);
        } else if (savedState == null || webView.restoreState(savedState) == null) {
            openHome();
        }
    }

    private Uri readServer() {
        Uri url = Uri.parse(BuildConfig.REFILL_URL);
        if (!url.isHierarchical() || url.getHost() == null || url.getUserInfo() != null ||
                url.getQuery() != null || url.getFragment() != null) return null;
        String path = url.getPath();
        if (path != null && !path.isEmpty() && !path.equals("/")) return null;
        if ("https".equals(url.getScheme())) return url;
        boolean loopback = "127.0.0.1".equals(url.getHost()) || "localhost".equals(url.getHost());
        return BuildConfig.DEBUG && "http".equals(url.getScheme()) && loopback ? url : null;
    }

    private void applyInsets(View root) {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
    }

    private void addLoadingViews(FrameLayout frame) {
        loading = new ProgressBar(this);
        loading.setContentDescription(getText(R.string.loading));
        FrameLayout.LayoutParams centered = new FrameLayout.LayoutParams(dp(32), dp(32), Gravity.CENTER);
        frame.addView(loading, centered);

        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(dp(28), dp(20), dp(28), dp(20));
        errorPanel.setBackgroundColor(SURFACE);
        errorMessage = new TextView(this);
        errorMessage.setTextColor(INK);
        errorMessage.setTextSize(16);
        errorMessage.setGravity(Gravity.CENTER);
        errorPanel.addView(errorMessage, new LinearLayout.LayoutParams(-1, -2));
        retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> openHome());
        LinearLayout.LayoutParams retryLayout = new LinearLayout.LayoutParams(-2, -2);
        retryLayout.topMargin = dp(12);
        errorPanel.addView(retry, retryLayout);
        errorPanel.setVisibility(View.GONE);
        frame.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
    }

    private void addNavigation(LinearLayout root) {
        View divider = new View(this);
        divider.setBackgroundColor(Color.rgb(50, 57, 78));
        root.addView(divider, new LinearLayout.LayoutParams(-1, dp(1)));
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER);
        root.addView(bar, new LinearLayout.LayoutParams(-1, dp(60)));

        for (int index = 0; index < navItems.length; index++) {
            final String route = NAV_ROUTES[index];
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setContentDescription(getText(NAV_LABELS[index]));
            item.setFocusable(true);
            item.setOnClickListener(view -> navigate(route));
            item.setAccessibilityDelegate(new View.AccessibilityDelegate() {
                @Override
                public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
                    super.onInitializeAccessibilityNodeInfo(host, info);
                    info.setClassName(Button.class.getName());
                }
            });

            ImageView icon = new ImageView(this);
            icon.setImageResource(NAV_ICONS[index]);
            icon.setScaleType(ImageView.ScaleType.CENTER);
            icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            item.addView(icon, new LinearLayout.LayoutParams(dp(44), dp(24)));
            TextView label = new TextView(this);
            label.setText(NAV_LABELS[index]);
            label.setTextSize(12);
            label.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            item.addView(label, new LinearLayout.LayoutParams(-2, -2));
            bar.addView(item, new LinearLayout.LayoutParams(0, -1, 1));
            navItems[index] = item;
            navIcons[index] = icon;
            navLabels[index] = label;
        }
        navItems[2].setVisibility(View.GONE);
        selectNavigation("home");
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView view, String title) {
                boolean signedIn = "LPU Refill · Student".equals(title) || "LPU Refill · Caretaker".equals(title);
                navItems[2].setVisibility(signedIn ? View.VISIBLE : View.GONE);
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                requestLocation(origin, callback);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return true;
                Uri uri = request.getUrl();
                return !isCompanionPage(uri);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (pageFailed || pageReady || !isCompanionPage(Uri.parse(url))) return;
                view.evaluateJavascript("Boolean(document.querySelector('html.android-native .android-map-area'))", ready -> {
                    if (isFinishing() || pageFailed) return;
                    if (!"true".equals(ready)) {
                        showError(R.string.version_error, true);
                        return;
                    }
                    pageReady = true;
                    view.setVisibility(View.VISIBLE);
                    loading.setVisibility(View.GONE);
                    errorPanel.setVisibility(View.GONE);
                    selectNavigation(Uri.parse(view.getUrl()).getFragment());
                });
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                Uri uri = Uri.parse(url);
                if (isCompanionPage(uri)) selectNavigation(uri.getFragment());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showError(R.string.load_error, true);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame()) showError(R.string.load_error, true);
            }
        });
    }

    private boolean isServerOrigin(Uri uri) {
        return server != null && uri.isHierarchical() && uri.getUserInfo() == null &&
            server.getScheme().equals(uri.getScheme()) && server.getHost().equalsIgnoreCase(uri.getHost()) &&
            effectivePort(server) == effectivePort(uri);
    }

    private int effectivePort(Uri uri) {
        return uri.getPort() != -1 ? uri.getPort() : "https".equals(uri.getScheme()) ? 443 : 80;
    }

    private boolean isCompanionPage(Uri uri) {
        if (!isServerOrigin(uri) || !"/".equals(uri.getPath())) return false;
        String route = uri.getFragment();
        return "android".equals(uri.getQueryParameter("app")) && "1".equals(uri.getQueryParameter("native")) &&
            (route == null || route.isEmpty() || route.equals("home") || route.equals("explore") ||
                route.equals("about") || route.equals("caretaker") || route.equals("feedback") ||
                route.equals("dashboard") || route.equals("profile") || route.equals("requests"));
    }

    private void requestLocation(String origin, GeolocationPermissions.Callback callback) {
        if (!isServerOrigin(Uri.parse(origin)) || locationCallback != null) {
            callback.invoke(origin, false, false);
            return;
        }
        if (hasLocationPermission()) {
            callback.invoke(origin, true, false);
            return;
        }
        permissionOrigin = origin;
        locationCallback = callback;
        requestPermissions(new String[] {Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_REQUEST);
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != LOCATION_REQUEST || locationCallback == null) return;
        locationCallback.invoke(permissionOrigin, hasLocationPermission(), false);
        locationCallback = null;
        permissionOrigin = null;
    }

    private void openHome() {
        pageReady = false;
        pageFailed = false;
        navItems[2].setVisibility(View.GONE);
        errorPanel.setVisibility(View.GONE);
        loading.setVisibility(View.VISIBLE);
        webView.setVisibility(View.INVISIBLE);
        Uri page = server.buildUpon().path("/").appendQueryParameter("app", "android")
            .appendQueryParameter("native", "1").fragment("home").build();
        webView.loadUrl(page.toString());
    }

    private void navigate(String route) {
        if (!pageReady) return;
        String hash = JSONObject.quote("#" + route);
        webView.evaluateJavascript("if (location.hash === " + hash +
            ") { dispatchEvent(new HashChangeEvent('hashchange')); } else { location.hash = " + hash + "; }", null);
    }

    private void selectNavigation(String route) {
        String current = route == null || route.isEmpty() ? "home" :
            route.equals("about") || route.equals("home") ? route : "explore";
        for (int index = 0; index < navItems.length; index++) {
            boolean selected = NAV_ROUTES[index].equals(current);
            navItems[index].setSelected(selected);
            navIcons[index].setColorFilter(selected ? ACCENT : INK);
            navLabels[index].setTextColor(selected ? ACCENT : INK);
            GradientDrawable chip = new GradientDrawable();
            chip.setColor(selected ? Color.rgb(44, 50, 90) : Color.TRANSPARENT);
            chip.setCornerRadius(dp(14));
            navIcons[index].setBackground(chip);
        }
    }

    private void showError(int message, boolean retryAvailable) {
        pageReady = false;
        pageFailed = true;
        errorMessage.setText(message);
        webView.setVisibility(View.INVISIBLE);
        retry.setVisibility(retryAvailable ? View.VISIBLE : View.GONE);
        loading.setVisibility(View.GONE);
        errorPanel.setVisibility(View.VISIBLE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (pageReady) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (!pageReady) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
            "(() => {" +
            "const modal = document.querySelector('dialog[open]'); if (modal) { modal.close(); return true; }" +
            "if (!document.getElementById('account-menu').hidden) { document.getElementById('account-button').click(); return true; }" +
            "if (document.body.classList.contains('locations-open')) { document.getElementById('close-locations').click(); return true; }" +
            "if (!document.getElementById('map-hint').hidden) { document.querySelector('#map-hint button')?.click(); return true; }" +
            "const close = document.querySelector('#map-popup:not([hidden]) .popup-title button'); if (close) { close.click(); return true; }" +
            "return false;" +
            "})()",
            handled -> {
                if ("true".equals(handled) || isFinishing()) return;
                if (webView.canGoBack()) webView.goBack();
                else finish();
            });
    }

    @Override
    protected void onDestroy() {
        if (locationCallback != null) {
            locationCallback.invoke(permissionOrigin, false, false);
            locationCallback = null;
        }
        webView.destroy();
        super.onDestroy();
    }
}
