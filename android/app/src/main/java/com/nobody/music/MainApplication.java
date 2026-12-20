package com.nobody.music;

import android.content.Context;

import com.facebook.react.PackageList;
import com.facebook.react.flipper.ReactNativeFlipper;
import com.reactnativenavigation.NavigationApplication;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.ReactPackage;
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint;
import com.reactnativenavigation.react.NavigationReactNativeHost;
import java.util.List;

import com.nobody.music.cache.CachePackage;
import com.nobody.music.crypto.CryptoPackage;
import com.nobody.music.eq.EqualizerPackage;
import com.nobody.music.lyric.LyricPackage;
import com.nobody.music.userApi.UserApiPackage;
import com.nobody.music.utils.UtilsPackage;

public class MainApplication extends NavigationApplication {

  private final ReactNativeHost mReactNativeHost =
      new NavigationReactNativeHost(this) {
        @Override
        public boolean getUseDeveloperSupport() {
          return BuildConfig.DEBUG;
        }

        @Override
        protected List<ReactPackage> getPackages() {
          @SuppressWarnings("UnnecessaryLocalVariable")
          List<ReactPackage> packages = new PackageList(this).getPackages();
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // packages.add(new MyReactNativePackage());
          packages.add(new CachePackage());
          packages.add(new LyricPackage());
          packages.add(new UtilsPackage());
          packages.add(new CryptoPackage());
          packages.add(new UserApiPackage());
          packages.add(new EqualizerPackage());
          return packages;
        }

        @Override
        protected String getJSMainModuleName() {
          return "index";
        }

        @Override
        protected boolean isNewArchEnabled() {
          return BuildConfig.IS_NEW_ARCHITECTURE_ENABLED;
        }

        @Override
        protected Boolean isHermesEnabled() {
          return BuildConfig.IS_HERMES_ENABLED;
        }
      };

  @Override
  public ReactNativeHost getReactNativeHost() {
    return mReactNativeHost;
  }

  @Override
  protected void attachBaseContext(Context base) {
    try {
      BootLog.initDir(base);
      BootLog.w("attachBaseContext: enter");
    } catch (Throwable ignored) {}
    super.attachBaseContext(base);
    try {
      BootLog.w("attachBaseContext: done");
    } catch (Throwable ignored) {}
  }

  @Override
  public void onCreate() {
    try {
      BootLog.installCrashHandler();
      BootLog.w("onCreate: enter");
    } catch (Throwable ignored) {}
    super.onCreate();
    try {
      BootLog.w("onCreate: after super, newArch=" + BuildConfig.IS_NEW_ARCHITECTURE_ENABLED + ", hermes=" + BuildConfig.IS_HERMES_ENABLED);
    } catch (Throwable ignored) {}
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      // If you opted-in for the New Architecture, we load the native entry point for this app.
      DefaultNewArchitectureEntryPoint.load();
    }
    if (BuildConfig.DEBUG) {
      ReactNativeFlipper.initializeFlipper(this, getReactNativeHost().getReactInstanceManager());
    }
    try {
      BootLog.w("onCreate: done");
    } catch (Throwable ignored) {}
  }
}
