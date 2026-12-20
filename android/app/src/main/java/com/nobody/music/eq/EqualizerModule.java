package com.nobody.music.eq;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.media.audiofx.Equalizer;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.guichaguri.trackplayer.service.MusicBinder;
import com.guichaguri.trackplayer.service.MusicService;

import java.lang.reflect.Field;
import java.lang.reflect.Method;

public class EqualizerModule extends ReactContextBaseJavaModule implements ServiceConnection {

  private static final String TAG = "NBEQ";

  private final Handler mainHandler = new Handler(Looper.getMainLooper());

  private MusicBinder binder;
  private boolean connecting = false;

  private Equalizer effect;
  private int effectSession = 0;

  private boolean wantEnabled = false;
  private float[] wantGains = new float[0];

  private String lastError = null;
  private boolean attached = false;
  private float[] nativeBands = new float[0];
  private short[] levelRange = new short[]{ -1500, 1500 };

  public EqualizerModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "NBMusicEqualizer";
  }

  @Override
  public void onCatalystInstanceDestroy() {
    cleanup();
    super.onCatalystInstanceDestroy();
  }

  private void cleanup() {
    mainHandler.post(() -> {
      releaseEffect();
      binder = null;
      connecting = false;
      attached = false;
      try {
        ReactApplicationContext ctx = getReactApplicationContext();
        if (ctx != null) ctx.unbindService(this);
      } catch (Throwable ignored) {}
    });
  }

  private static float[] toFloats(ReadableArray array) {
    if (array == null) return new float[0];
    int size = array.size();
    float[] out = new float[size];
    for (int i = 0; i < size; i++) {
      double v = array.getDouble(i);
      out[i] = (float) v;
    }
    return out;
  }

  private boolean isMusicServiceRunning() {
    try {
      ReactApplicationContext ctx = getReactApplicationContext();
      ActivityManager manager = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
      if (manager == null) return true;
      for (ActivityManager.RunningServiceInfo info : manager.getRunningServices(Integer.MAX_VALUE)) {
        if (MusicService.class.getName().equals(info.service.getClassName())) return true;
      }
    } catch (Throwable t) {
      return true;
    }
    return false;
  }

  private void ensureBound() {
    if (binder != null || connecting) return;
    if (!isMusicServiceRunning()) {
      lastError = "播放器未启动，播放任意歌曲后自动挂载";
      return;
    }
    try {
      ReactApplicationContext ctx = getReactApplicationContext();
      Intent intent = new Intent(ctx, MusicService.class);
      intent.setAction("com.guichaguri.trackplayer.connect");
      connecting = ctx.bindService(intent, this, Context.BIND_AUTO_CREATE);
      if (!connecting) {
        lastError = "bindService 返回 false";
      }
    } catch (Throwable t) {
      connecting = false;
      lastError = "绑定播放服务失败: " + t.getMessage();
      Log.w(TAG, "bind failed", t);
    }
  }

  @Override
  public void onServiceConnected(ComponentName name, IBinder service) {
    try {
      binder = (MusicBinder) service;
      connecting = false;
      mainHandler.post(() -> {
        try {
          applyInternal();
        } catch (Throwable t) {
          lastError = t.getMessage();
          Log.w(TAG, "apply after connected failed", t);
        }
      });
    } catch (Throwable t) {
      connecting = false;
      lastError = "服务连接类型异常: " + t.getMessage();
      Log.w(TAG, "service connected cast failed", t);
    }
  }

  @Override
  public void onServiceDisconnected(ComponentName name) {
    binder = null;
    connecting = false;
    attached = false;
  }

  private Object currentPlayer() {
    if (binder == null) return null;
    Object playback;
    try {
      Field managerField = MusicBinder.class.getDeclaredField("manager");
      managerField.setAccessible(true);
      Object manager = managerField.get(binder);
      if (manager == null) return null;
      Method getPlayback = manager.getClass().getMethod("getPlayback");
      playback = getPlayback.invoke(manager);
    } catch (Throwable t) {
      lastError = "读取播放器失败: " + t.getMessage();
      return null;
    }
    if (playback == null) return null;
    Class<?> clazz = playback.getClass();
    while (clazz != null) {
      try {
        Field playerField = clazz.getDeclaredField("player");
        playerField.setAccessible(true);
        return playerField.get(playback);
      } catch (NoSuchFieldException e) {
        clazz = clazz.getSuperclass();
      } catch (Throwable t) {
        lastError = "读取播放器实例失败: " + t.getMessage();
        return null;
      }
    }
    lastError = "未找到播放器实例字段";
    return null;
  }

  private int currentSessionId() {
    Object player = currentPlayer();
    if (player == null) {
      lastError = "播放器尚未创建";
      return 0;
    }
    try {
      Method method = player.getClass().getMethod("getAudioSessionId");
      method.setAccessible(true);
      Object value = method.invoke(player);
      if (value instanceof Integer) return (Integer) value;
      lastError = "音频会话 ID 类型异常";
      return 0;
    } catch (Throwable t) {
      lastError = "获取音频会话失败: " + t.getMessage();
      return 0;
    }
  }

  private void releaseEffect() {
    if (effect != null) {
      try { effect.setEnabled(false); } catch (Throwable ignored) {}
      try { effect.release(); } catch (Throwable ignored) {}
      effect = null;
    }
    attached = false;
    effectSession = 0;
  }

  private void prepareEffect(int sessionId) {
    if (sessionId <= 0) {
      lastError = "音频会话未就绪";
      return;
    }
    if (effect != null && sessionId == effectSession) return;
    releaseEffect();
    try {
      Equalizer eq = new Equalizer(0, sessionId);
      eq.setEnabled(false);
      effect = eq;
      effectSession = sessionId;
      syncSpec();
    } catch (Throwable t) {
      lastError = "创建均衡器失败: " + t.getMessage();
      Log.w(TAG, "create equalizer failed", t);
    }
  }

  private void syncSpec() {
    if (effect == null) return;
    try {
      short bands = effect.getNumberOfBands();
      nativeBands = new float[bands];
      for (short i = 0; i < bands; i++) {
        nativeBands[i] = effect.getCenterFreq(i) / 1000f;
      }
      levelRange = effect.getBandLevelRange();
    } catch (Throwable t) {
      lastError = "读取均衡器参数失败: " + t.getMessage();
    }
  }

  private float gainAt(float freq, float[] gains) {
    int size = gains.length;
    if (size == 0) return 0f;
    if (size == 1) return gains[0];
    double minLog = Math.log10(31d);
    double maxLog = Math.log10(16000d);
    double safeFreq = Math.max(freq, 1f);
    double pos = (Math.log10(safeFreq) - minLog) / (maxLog - minLog) * (size - 1);
    if (pos < 0d) pos = 0d;
    if (pos > size - 1d) pos = size - 1d;
    int low = (int) Math.floor(pos);
    int high = Math.min(low + 1, size - 1);
    double fraction = pos - low;
    return (float) (gains[low] * (1d - fraction) + gains[high] * fraction);
  }

  private void applyBands() {
    if (effect == null) return;
    try {
      short bands = effect.getNumberOfBands();
      for (short i = 0; i < bands; i++) {
        float freq = nativeBands.length > i ? nativeBands[i] : 1000f;
        float gainDb = gainAt(freq, wantGains);
        int level = Math.round(gainDb * 100f);
        if (level > levelRange[1]) level = levelRange[1];
        if (level < levelRange[0]) level = levelRange[0];
        effect.setBandLevel(i, (short) level);
      }
    } catch (Throwable t) {
      lastError = "写入均衡参数失败: " + t.getMessage();
    }
  }

  private void applyInternal() {
    ensureBound();
    int sessionId = currentSessionId();
    if (sessionId <= 0) {
      attached = false;
      return;
    }
    prepareEffect(sessionId);
    if (effect == null) return;
    applyBands();
    try {
      effect.setEnabled(wantEnabled);
      attached = wantEnabled;
      lastError = null;
    } catch (Throwable t) {
      attached = false;
      lastError = "启用均衡器失败: " + t.getMessage();
    }
  }

  private WritableMap statusMap() {
    WritableMap map = Arguments.createMap();
    map.putBoolean("supported", effect != null);
    map.putBoolean("attached", attached);
    map.putBoolean("enabled", effect != null && wantEnabled);
    map.putInt("sessionId", effectSession);
    map.putString("error", lastError);
    WritableArray bands = Arguments.createArray();
    for (float freq : nativeBands) bands.pushDouble(freq);
    map.putArray("nativeBands", bands);
    map.putInt("minLevel", levelRange[0]);
    map.putInt("maxLevel", levelRange[1]);
    WritableArray gains = Arguments.createArray();
    for (float gain : wantGains) gains.pushDouble(gain);
    map.putArray("gains", gains);
    return map;
  }

  @ReactMethod
  public void apply(boolean enabled, ReadableArray gains, Promise promise) {
    wantEnabled = enabled;
    float[] parsed = toFloats(gains);
    if (parsed.length > 0) wantGains = parsed;
    mainHandler.post(() -> {
      try {
        applyInternal();
        promise.resolve(statusMap());
      } catch (Throwable t) {
        lastError = t.getMessage();
        Log.w(TAG, "apply failed", t);
        promise.resolve(statusMap());
      }
    });
  }

  @ReactMethod
  public void setEnabled(boolean enabled, Promise promise) {
    wantEnabled = enabled;
    mainHandler.post(() -> {
      try {
        applyInternal();
      } catch (Throwable t) {
        lastError = t.getMessage();
      }
      promise.resolve(statusMap());
    });
  }

  @ReactMethod
  public void getStatus(Promise promise) {
    mainHandler.post(() -> {
      try {
        ensureBound();
        if (binder != null) applyInternal();
      } catch (Throwable t) {
        lastError = t.getMessage();
      }
      promise.resolve(statusMap());
    });
  }

  @ReactMethod
  public void release(Promise promise) {
    mainHandler.post(() -> {
      releaseEffect();
      wantEnabled = false;
      promise.resolve(statusMap());
    });
  }
}
