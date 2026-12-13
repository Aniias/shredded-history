# Keep Capacitor runtime & plugin annotations intact during R8 release minification
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Google Mobile Ads (AdMob) & UMP consent classes
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
-keep class com.getcapacitor.community.admob.** { *; }

# Keep Google Play Billing Library & @capgo/native-purchases classes
-keep class com.android.billingclient.** { *; }
-keep class ee.forgr.nativepurchases.** { *; }
