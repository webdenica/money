package com.moneyvault.app;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

public class CardNotificationListenerService extends NotificationListenerService {
    private static final String TAG = "MoneyVaultCardSync";
    public static final String PREFS_NAME = "moneyvault_card_sync";
    public static final String KEY_ENABLED = "enabled";
    public static final String KEY_API_BASE_URL = "api_base_url";
    public static final String KEY_APP_KEY = "app_key";
    public static final String KEY_ALLOW_ANY_LAST4 = "allow_any_last4";
    public static final String KEY_PENDING_QUEUE = "pending_queue";
    public static final String KEY_LAST_SYNC_AT = "last_sync_at";
    public static final String KEY_LAST_ERROR = "last_error";

    private static final int MAX_QUEUE_SIZE = 100;
    private static final Pattern CARD_LAST4_MARKER =
        Pattern.compile("(?:•{2,4}|\\*{2,4}|\\.{2,4}|x{2,4})\\s*\\d{4}\\b", Pattern.CASE_INSENSITIVE);

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final Object QUEUE_LOCK = new Object();

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.isOngoing()) {
            return;
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ENABLED, false)) {
            return;
        }

        String pkg = sbn.getPackageName() != null ? sbn.getPackageName() : "";
        if (pkg.isEmpty() || pkg.equals(getPackageName())) {
            return;
        }

        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) {
            return;
        }

        Bundle extras = notification.extras;
        String title = charSeqToString(extras.getCharSequence(Notification.EXTRA_TITLE));
        String bigText = charSeqToString(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        String text = !bigText.isEmpty()
            ? bigText
            : charSeqToString(extras.getCharSequence(Notification.EXTRA_TEXT));

        String combined = (title + " " + text).trim();
        if (combined.isEmpty()) {
            return;
        }

        boolean allowAnyLast4 = prefs.getBoolean(KEY_ALLOW_ANY_LAST4, true);
        if (!shouldProcessPackage(pkg, combined, allowAnyLast4)) {
            return;
        }

        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();
        String isoTime = formatIsoUtc(postTime);
        String eventId = pkg + ":" + sbn.getId() + ":" + (postTime / 1000L);

        try {
            JSONObject item = new JSONObject();
            item.put("source_package", pkg);
            item.put("title", title);
            item.put("body", text);
            item.put("notified_at", isoTime);
            item.put("event_id", eventId);

            enqueueEvent(getApplicationContext(), item);
            flushPendingQueueAsync(getApplicationContext());
        } catch (Exception e) {
            Log.e(TAG, "Failed to enqueue notification", e);
        }
    }

    private static boolean shouldProcessPackage(String pkg, String combinedText, boolean allowAnyLast4) {
        String lowerPkg = pkg.toLowerCase(Locale.ROOT);
        if (lowerPkg.equals("com.google.android.apps.walletnfcrel")
            || lowerPkg.equals("com.google.android.apps.nbu.paisa.user")
            || lowerPkg.contains("redotpay")
            || lowerPkg.contains("google.android.apps.wallet")) {
            return true;
        }
        return allowAnyLast4 && CARD_LAST4_MARKER.matcher(combinedText).find();
    }

    private static String charSeqToString(CharSequence cs) {
        return cs == null ? "" : cs.toString().trim();
    }

    private static String formatIsoUtc(long epochMs) {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date(epochMs));
    }

    public static boolean hasNotificationAccess(Context context) {
        String flat = Settings.Secure.getString(
            context.getContentResolver(),
            "enabled_notification_listeners"
        );
        if (TextUtils.isEmpty(flat)) {
            return false;
        }
        ComponentName cn = new ComponentName(context, CardNotificationListenerService.class);
        String targetFull = cn.flattenToString();
        String targetShort = cn.flattenToShortString();
        for (String name : flat.split(":")) {
            if (name.equals(targetFull) || name.equals(targetShort)) {
                return true;
            }
        }
        return false;
    }

    public static int getQueuedCount(Context context) {
        synchronized (QUEUE_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING_QUEUE, "[]");
            try {
                return new JSONArray(raw).length();
            } catch (Exception e) {
                return 0;
            }
        }
    }

    private static void enqueueEvent(Context context, JSONObject event) {
        synchronized (QUEUE_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            JSONArray queue;
            try {
                queue = new JSONArray(prefs.getString(KEY_PENDING_QUEUE, "[]"));
            } catch (Exception e) {
                queue = new JSONArray();
            }
            queue.put(event);
            while (queue.length() > MAX_QUEUE_SIZE) {
                queue.remove(0);
            }
            prefs.edit().putString(KEY_PENDING_QUEUE, queue.toString()).apply();
        }
    }

    public static void flushPendingQueueAsync(Context context) {
        Context appCtx = context.getApplicationContext();
        EXECUTOR.execute(() -> flushPendingQueueBlocking(appCtx));
    }

    public static void flushPendingQueueBlocking(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String apiBaseUrl = prefs.getString(KEY_API_BASE_URL, "https://money.savevid.my/api/v1");
        String appKey = prefs.getString(KEY_APP_KEY, "");

        if (apiBaseUrl == null || apiBaseUrl.trim().isEmpty()) {
            return;
        }
        String endpoint = apiBaseUrl.replaceAll("/+$", "") + "/automation/notification-ingest";

        while (true) {
            JSONObject nextItem;
            synchronized (QUEUE_LOCK) {
                JSONArray queue;
                try {
                    queue = new JSONArray(prefs.getString(KEY_PENDING_QUEUE, "[]"));
                } catch (Exception e) {
                    prefs.edit().putString(KEY_PENDING_QUEUE, "[]").apply();
                    return;
                }
                if (queue.length() == 0) {
                    return;
                }
                nextItem = queue.optJSONObject(0);
                if (nextItem == null) {
                    queue.remove(0);
                    prefs.edit().putString(KEY_PENDING_QUEUE, queue.toString()).apply();
                    continue;
                }
            }

            HttpURLConnection conn = null;
            try {
                URL url = new URL(endpoint);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(12000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                if (appKey != null && !appKey.trim().isEmpty()) {
                    conn.setRequestProperty("X-App-Key", appKey.trim());
                }

                byte[] payloadBytes = nextItem.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payloadBytes);
                }

                int code = conn.getResponseCode();
                if (code >= 200 && code < 300) {
                    synchronized (QUEUE_LOCK) {
                        JSONArray queue = new JSONArray(prefs.getString(KEY_PENDING_QUEUE, "[]"));
                        if (queue.length() > 0) {
                            queue.remove(0);
                        }
                        prefs.edit()
                            .putString(KEY_PENDING_QUEUE, queue.toString())
                            .putString(KEY_LAST_SYNC_AT, formatIsoUtc(System.currentTimeMillis()))
                            .putString(KEY_LAST_ERROR, "")
                            .apply();
                    }
                } else if (code >= 400 && code < 500 && code != 401 && code != 429) {
                    // Drop malformed client payload to avoid blocking the queue forever
                    synchronized (QUEUE_LOCK) {
                        JSONArray queue = new JSONArray(prefs.getString(KEY_PENDING_QUEUE, "[]"));
                        if (queue.length() > 0) {
                            queue.remove(0);
                        }
                        prefs.edit()
                            .putString(KEY_PENDING_QUEUE, queue.toString())
                            .putString(KEY_LAST_ERROR, "HTTP " + code)
                            .apply();
                    }
                } else {
                    prefs.edit().putString(KEY_LAST_ERROR, "HTTP " + code).apply();
                    return;
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed to deliver queued notification, will retry later", e);
                prefs.edit().putString(KEY_LAST_ERROR, e.getMessage() != null ? e.getMessage() : "Network error").apply();
                return;
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }
    }
}
