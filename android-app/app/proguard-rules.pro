# ProGuard rules for PERDANA WebView bridge
-keepclassmembers class id.go.kpusukabumi.perdana.MainActivity$PerdanaJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
