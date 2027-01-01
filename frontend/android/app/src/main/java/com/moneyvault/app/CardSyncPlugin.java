package com.moneyvault.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "CardSync")
public class CardSyncPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatus(getContext()));
    }

    @PluginMethod
    public void setConfig(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(
            CardNotificationListenerService.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        SharedPreferences.Editor editor = prefs.edit();

        if (call.hasOption("enabled")) {
            editor.putBoolean(
                CardNotificationListenerService.KEY_ENABLED,
                Boolean.TRUE.equals(call.getBoolean("enabled", false))
            );
        }
        if (call.hasOption("apiBaseUrl")) {
            String apiUrl = call.getString("apiBaseUrl", "");
            if (apiUrl != null && !apiUrl.trim().isEmpty()) {
                editor.putString(CardNotificationListenerService.KEY_API_BASE_URL, apiUrl.trim());
            }
        }
        if (call.hasOption("appKey")) {
            String appKey = call.getString("appKey", "");
            editor.putString(CardNotificationListenerService.KEY_APP_KEY, appKey != null ? appKey.trim() : "");
        }
        if (call.hasOption("allowAnyAppWithCardLast4")) {
            editor.putBoolean(
                CardNotificationListenerService.KEY_ALLOW_ANY_LAST4,
                Boolean.TRUE.equals(call.getBoolean("allowAnyAppWithCardLast4", true))
            );
        }
        editor.apply();

        if (prefs.getBoolean(CardNotificationListenerService.KEY_ENABLED, false)) {
            CardNotificationListenerService.flushPendingQueueAsync(ctx);
        }

        call.resolve(buildStatus(ctx));
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openAppInfoSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void flushQueue(PluginCall call) {
        Context ctx = getContext();
        new Thread(() -> {
            CardNotificationListenerService.flushPendingQueueBlocking(ctx);
            call.resolve(buildStatus(ctx));
        }).start();
    }

    private static JSObject buildStatus(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(
            CardNotificationListenerService.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        JSObject obj = new JSObject();
        obj.put("enabled", prefs.getBoolean(CardNotificationListenerService.KEY_ENABLED, false));
        obj.put("hasNotificationAccess", CardNotificationListenerService.hasNotificationAccess(ctx));
        obj.put("queuedCount", CardNotificationListenerService.getQueuedCount(ctx));
        obj.put("apiBaseUrl", prefs.getString(CardNotificationListenerService.KEY_API_BASE_URL, "https://money.savevid.my/api/v1"));
        obj.put("lastSyncAt", prefs.getString(CardNotificationListenerService.KEY_LAST_SYNC_AT, ""));
        obj.put("lastError", prefs.getString(CardNotificationListenerService.KEY_LAST_ERROR, ""));
        obj.put("allowAnyAppWithCardLast4", prefs.getBoolean(CardNotificationListenerService.KEY_ALLOW_ANY_LAST4, true));
        return obj;
    }
}
