package expo.modules.gymworkoutnotification

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.util.UUID

class WorkoutNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GymWorkoutNotification")

    Function("read") {
      WorkoutNotifications.state(requireNotNull(appContext.reactContext))
    }

    Function("publish") { state: String? ->
      WorkoutNotifications.publish(requireNotNull(appContext.reactContext), state)
    }
  }
}

class LogWorkoutSetService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val token = intent?.data?.lastPathSegment.orEmpty()
    val data = Arguments.createMap().apply {
      putString("request", WorkoutNotifications.action(this@LogWorkoutSetService, token))
    }
    return HeadlessJsTaskConfig("GymTrackerLogWorkoutSet", data, 15_000, true)
  }
}

class RestFinishedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    WorkoutNotifications.finishRest(context, intent.getLongExtra("deadline", 0))
  }
}

private object WorkoutNotifications {
  private const val WORKOUT_ID = 511
  private const val REST_ID = 512
  private const val WORKOUT_CHANNEL = "active-workout"
  private const val REST_CHANNEL = "rest-timer"
  private const val STATE = "state"
  private const val TOKEN = "token"
  private const val ALERTED = "alerted"
  private val handler = Handler(Looper.getMainLooper())
  private var deadlineCallback: Runnable? = null

  private fun settings(context: Context) = context.getSharedPreferences("workout-notification", Context.MODE_PRIVATE)

  @Synchronized
  fun state(context: Context): String? = settings(context).getString(STATE, null)

  @Synchronized
  fun action(context: Context, token: String): String? {
    val settings = settings(context)
    if (settings.getString(TOKEN, null) != token) return null
    return state(context)?.let { JSONObject(it).optJSONObject("request")?.toString() }
  }

  @Synchronized
  fun publish(context: Context, raw: String?) {
    val app = context.applicationContext
    val settings = settings(app)
    val notifications = app.getSystemService(NotificationManager::class.java)
    val before = state(app)?.let(::JSONObject)
    val next = raw?.let(::JSONObject)
    val oldDeadline = before?.optLong("deadline") ?: 0
    val deadline = next?.optLong("deadline") ?: 0
    val sameSession = before?.optLong("session") == next?.optLong("session")
    val changed = state(app) != raw
    val token = if (changed) UUID.randomUUID().toString() else settings.getString(TOKEN, null).orEmpty()
    if (changed) {
      settings.edit().putString(STATE, raw).putString(TOKEN, token).apply()
    }

    val alarms = app.getSystemService(AlarmManager::class.java)
    if (changed && (!sameSession || deadline != oldDeadline)) {
      deadlineCallback?.let { handler.removeCallbacks(it) }
      deadlineCallback = null
      alarms.cancel(restAlarm(app, 0))
    }
    if (next == null || !next.optBoolean("sound") || !sameSession ||
      before?.optLong("lastSetAt") != next.optLong("lastSetAt")) {
      notifications.cancel(REST_ID)
    }
    if (next == null || !notifications.areNotificationsEnabled()) {
      notifications.cancel(WORKOUT_ID)
      return
    }

    registerChannels(notifications)
    if (next.optBoolean("show")) showWorkout(app, notifications, next, token)
    else notifications.cancel(WORKOUT_ID)

    if (deadline > System.currentTimeMillis() && (next.optBoolean("sound") || next.optBoolean("show"))) {
      // Keep the OS wake-up as a fallback if this process is suspended or reclaimed.
      if (!sameSession || deadline != oldDeadline || deadlineCallback == null) {
        val callback = Runnable { finishRest(app, deadline) }
        deadlineCallback = callback
        handler.postDelayed(callback, (deadline - System.currentTimeMillis()).coerceAtLeast(0))
        val alarm = restAlarm(app, deadline)
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
          try {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm)
            return
          } catch (_: SecurityException) {
            // The system can revoke exact alarm access between the check and scheduling.
          }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm)
      }
    }
  }

  @Synchronized
  fun finishRest(context: Context, expectedDeadline: Long) {
    val current = state(context)?.let(::JSONObject) ?: return
    if (expectedDeadline <= 0 || current.optLong("deadline") != expectedDeadline ||
      expectedDeadline > System.currentTimeMillis()) return

    val settings = settings(context)
    val id = "${current.optLong("session")}:$expectedDeadline"
    if (settings.getString(ALERTED, null) == id) return
    settings.edit().putString(ALERTED, id).apply()
    deadlineCallback?.let { handler.removeCallbacks(it) }
    deadlineCallback = null
    context.getSystemService(AlarmManager::class.java).cancel(restAlarm(context, 0))

    val notifications = context.getSystemService(NotificationManager::class.java)
    if (!notifications.areNotificationsEnabled()) return
    registerChannels(notifications)
    if (current.optBoolean("show")) {
      showWorkout(context, notifications, current, settings.getString(TOKEN, null).orEmpty())
    }
    if (current.optBoolean("sound")) {
      val url = current.getString("openUrl")
      val alert = notification(context, REST_CHANNEL)
        .setSmallIcon(R.drawable.ic_workout_status)
        .setContentTitle("Rest done")
        .setContentText(current.getString("title"))
        .setContentIntent(openWorkout(context, url, REST_ID))
        .setAutoCancel(true)
      if (Build.VERSION.SDK_INT >= 26) alert.setTimeoutAfter(30_000)
      notifications.notify(REST_ID, alert.build())
    }
  }

  private fun registerChannels(notifications: NotificationManager) {
    if (Build.VERSION.SDK_INT < 26) return
    val workout = NotificationChannel(WORKOUT_CHANNEL, "Active workout", NotificationManager.IMPORTANCE_LOW)
    val rest = NotificationChannel(REST_CHANNEL, "Rest timer", NotificationManager.IMPORTANCE_DEFAULT).apply {
      setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()
      )
      enableVibration(true)
    }
    notifications.createNotificationChannels(listOf(workout, rest))
  }

  @Suppress("DEPRECATION")
  private fun notification(context: Context, channel: String): Notification.Builder {
    if (Build.VERSION.SDK_INT >= 26) return Notification.Builder(context, channel)
    return Notification.Builder(context).apply {
      if (channel == REST_CHANNEL) setDefaults(Notification.DEFAULT_SOUND or Notification.DEFAULT_VIBRATE)
      else setPriority(Notification.PRIORITY_LOW)
    }
  }

  private fun showWorkout(context: Context, notifications: NotificationManager, state: JSONObject, token: String) {
    val deadline = state.optLong("deadline")
    val lastSetAt = state.optLong("lastSetAt")
    val countingDown = deadline > System.currentTimeMillis()
    val whenAt = when {
      countingDown -> deadline
      deadline > 0 -> 0L
      lastSetAt > 0 -> lastSetAt
      else -> state.getLong("session")
    }
    val clockLabel = when {
      countingDown -> "Rest left"
      deadline > 0 -> "Rest done"
      lastSetAt > 0 -> "Since last set"
      else -> "Session time"
    }
    val open = openWorkout(context, state.getString("openUrl"), WORKOUT_ID)
    val builder = notification(context, WORKOUT_CHANNEL)
      .setSmallIcon(R.drawable.ic_workout_status)
      .setContentTitle(state.getString("title"))
      .setContentText(state.getString("detail"))
      .setStyle(Notification.BigTextStyle().bigText(state.getString("detail")))
      .setSubText(clockLabel)
      .setContentIntent(open)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setWhen(whenAt)
      .setShowWhen(whenAt > 0)
      .setUsesChronometer(whenAt > 0)
      .setChronometerCountDown(countingDown)
    val request = state.optJSONObject("request")
    val label = state.optString("actionLabel")
    if (request != null && token.isNotEmpty()) {
      val logIntent = Intent(context, LogWorkoutSetService::class.java).apply {
        data = Uri.Builder().scheme("gymtracker-action").authority("log").appendPath(token).build()
      }
      val log = PendingIntent.getService(context, 0, logIntent, PendingIntent.FLAG_IMMUTABLE)
      builder.addAction(Notification.Action.Builder(null, label, log).build())
    } else if (label.isNotEmpty()) {
      builder.addAction(Notification.Action.Builder(null, label, open).build())
    }
    notifications.notify(WORKOUT_ID, builder.build())
  }

  private fun openWorkout(context: Context, url: String, id: Int): PendingIntent {
    val intent = requireNotNull(context.packageManager.getLaunchIntentForPackage(context.packageName)).apply {
      action = Intent.ACTION_VIEW
      data = Uri.parse(url)
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun restAlarm(context: Context, deadline: Long): PendingIntent {
    val intent = Intent(context, RestFinishedReceiver::class.java).putExtra("deadline", deadline)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}
