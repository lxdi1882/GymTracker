package expo.modules.gymworkoutnotification

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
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
    val action = intent?.data?.authority.orEmpty()
    val data = Arguments.createMap().apply {
      putString("action", action)
      putString("request", WorkoutNotifications.action(this@LogWorkoutSetService, token, action))
      putString("entry", intent?.let { RemoteInput.getResultsFromIntent(it) }
        ?.getCharSequence(WorkoutNotifications.NUMBER_INPUT)?.toString())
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
  const val NUMBER_INPUT = "workout-set-number"
  private const val WORKOUT_ID = 511
  private const val REST_ID = 512
  private const val WORKOUT_CHANNEL = "active-workout"
  private const val REST_CHANNEL = "rest-timer"
  private const val STATE = "state"
  private const val TOKEN = "token"
  private const val ROW_TOKEN = "row-token"
  private const val ALERTED = "alerted"
  private val handler = Handler(Looper.getMainLooper())
  private var deadlineCallback: Runnable? = null

  private fun settings(context: Context) = context.getSharedPreferences("workout-notification", Context.MODE_PRIVATE)

  @Synchronized
  fun state(context: Context): String? = settings(context).getString(STATE, null)

  @Synchronized
  fun action(context: Context, token: String, action: String): String? {
    val settings = settings(context)
    val snapshot = state(context)?.let(::JSONObject) ?: return null
    return when (action) {
      "log" -> if (settings.getString(TOKEN, null) == token) snapshot.optJSONObject("request")?.toString() else null
      "weight-down", "weight-up", "reps-down", "reps-up", "weight-write", "reps-write", "toggle-warmup" -> if (settings.getString(ROW_TOKEN, null) == token) {
        snapshot.optJSONObject("row")?.optJSONObject("target")?.toString()
      } else null
      else -> null
    }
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
    val row = next?.optJSONObject("row")
    val sameTarget = before?.optJSONObject("row")?.optJSONObject("target")?.toString() == row?.optJSONObject("target")?.toString()
    val rowToken = if (row == null) null else if (sameTarget) settings.getString(ROW_TOKEN, null) ?: UUID.randomUUID().toString()
      else UUID.randomUUID().toString()
    if (changed) {
      settings.edit().putString(STATE, raw).putString(TOKEN, token).putString(ROW_TOKEN, rowToken).apply()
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
    if (!next.optBoolean("show")) notifications.cancel(WORKOUT_ID)
    else if (changed || notifications.activeNotifications.none { it.id == WORKOUT_ID }) {
      showWorkout(app, notifications, next, token, rowToken)
    }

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
      showWorkout(context, notifications, current, settings.getString(TOKEN, null).orEmpty(), settings.getString(ROW_TOKEN, null))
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

  private fun showWorkout(context: Context, notifications: NotificationManager, state: JSONObject, token: String, rowToken: String?) {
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
      .setSubText(clockLabel)
      .setContentIntent(open)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setWhen(whenAt)
      .setShowWhen(whenAt > 0)
      .setUsesChronometer(whenAt > 0)
      .setChronometerCountDown(countingDown)
    val label = state.optString("actionLabel")
    val row = state.optJSONObject("row")
    val log = state.optJSONObject("request") != null && token.isNotEmpty()
    val views = RemoteViews(context.packageName, R.layout.notification_workout_set).apply {
      state.optJSONObject("appearance")?.let { applyAppearance(context, this, it) }
      setTextViewText(R.id.workout_set_exercise, state.getString("title"))
      setTextViewText(R.id.workout_clock_label, clockLabel)
      setViewVisibility(R.id.workout_clock_done, if (whenAt > 0) View.GONE else View.VISIBLE)
      setViewVisibility(R.id.workout_clock_value, if (whenAt > 0) View.VISIBLE else View.GONE)
      if (whenAt > 0) {
        val base = SystemClock.elapsedRealtime() + (whenAt - System.currentTimeMillis())
        setChronometerCountDown(R.id.workout_clock_value, countingDown)
        setChronometer(R.id.workout_clock_value, base, null, true)
      }
      val status = row?.optString("status", row.optString("progress")) ?: state.getString("detail")
      setTextViewText(R.id.workout_set_status, status)
      setViewVisibility(R.id.workout_set_status, if (status.isEmpty()) View.GONE else View.VISIBLE)
      setViewVisibility(R.id.workout_set_number, if (row != null) View.VISIBLE else View.GONE)
      setViewVisibility(R.id.workout_set_fields, if (row != null) View.VISIBLE else View.GONE)
      if (row != null && rowToken != null) {
        val setLabel = row.optString("setLabel", "Set")
        val warmup = row.optBoolean("warmup")
        setTextViewText(R.id.workout_set_number, if (warmup) "Warm-up" else setLabel)
        setContentDescription(R.id.workout_set_number,
          if (warmup) "Warm-up, switch to working set" else "$setLabel, mark as warm-up")
        setOnClickPendingIntent(R.id.workout_set_number, setAction(context, "toggle-warmup", rowToken))
        val weight = row.optJSONObject("weight")
        val reps = row.getJSONObject("reps")
        setViewVisibility(R.id.workout_set_weight_group, if (weight != null) View.VISIBLE else View.GONE)
        weight?.let {
          bindField(context, this, it, "weight", rowToken, R.id.workout_set_weight_label, R.id.workout_set_weight_value,
            R.id.workout_set_weight_down, R.id.workout_set_weight_up)
          builder.addAction(numberAction(context, it, "weight", rowToken))
        }
        bindField(context, this, reps, "reps", rowToken, R.id.workout_set_reps_label, R.id.workout_set_reps_value,
          R.id.workout_set_reps_down, R.id.workout_set_reps_up)
        builder.addAction(numberAction(context, reps, "reps", rowToken))
      }
    }
    builder.setStyle(Notification.DecoratedCustomViewStyle()).setCustomBigContentView(views)
    if (log) {
      builder.addAction(Notification.Action.Builder(null, "✓ $label", setAction(context, "log", token)).build())
    } else if (label.isNotEmpty()) {
      builder.addAction(Notification.Action.Builder(null, label, open).build())
    }
    notifications.notify(WORKOUT_ID, builder.build())
  }

  private fun applyAppearance(context: Context, views: RemoteViews, palette: JSONObject) {
    fun color(role: String) = Color.parseColor(palette.getString(role))
    val field = color("surfaceContainer")
    val ink = color("onSurface")
    val detail = color("onSurfaceVariant")
    val clock = color("primaryContainer")
    val clockInk = color("onPrimaryContainer")
    val raised = palette.optBoolean("raised")
    val edge = if (raised) Color.parseColor(palette.optString("outlineVariant", palette.getString("surfaceContainer"))) else field
    val elevation = if (raised) 3 * context.resources.displayMetrics.density else 0f

    setSurface(views, R.id.workout_clock_panel, clock)
    for (id in intArrayOf(R.id.workout_set_weight_group, R.id.workout_set_reps_group)) {
      setSurface(views, id, edge)
      views.setFloat(id, "setElevation", elevation)
    }
    setSurface(views, R.id.workout_set_weight_surface, field)
    setSurface(views, R.id.workout_set_reps_surface, field)
    views.setTextColor(R.id.workout_set_number, setToggleColor(context, palette))
    for (id in intArrayOf(R.id.workout_clock_label, R.id.workout_clock_value, R.id.workout_clock_done)) {
      views.setTextColor(id, clockInk)
    }
    for (id in intArrayOf(R.id.workout_set_weight_label, R.id.workout_set_reps_label)) {
      views.setTextColor(id, detail)
    }
    for (id in intArrayOf(R.id.workout_set_weight_value, R.id.workout_set_weight_down, R.id.workout_set_weight_up,
      R.id.workout_set_reps_value, R.id.workout_set_reps_down, R.id.workout_set_reps_up)) {
      views.setTextColor(id, ink)
    }
  }

  private fun setToggleColor(context: Context, palette: JSONObject): Int {
    val dark = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    // The system supplies the card background. Check the theme accents against a conservative shade tone.
    val shade = if (dark) 0.04 else 0.72
    for (role in listOf("primary", "onPrimary")) {
      val tint = palette.optString(role)
      if (tint.isEmpty()) continue
      val luminance = Color.luminance(Color.parseColor(tint)).toDouble()
      if ((maxOf(luminance, shade) + 0.05) / (minOf(luminance, shade) + 0.05) >= 4.5) {
        return Color.parseColor(tint)
      }
    }
    return context.getColor(R.color.workout_notification_ink)
  }

  private fun setSurface(views: RemoteViews, id: Int, color: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      views.setColorStateList(id, "setBackgroundTintList", ColorStateList.valueOf(color))
    } else {
      views.setInt(id, "setBackgroundColor", color)
    }
  }

  private fun bindField(context: Context, views: RemoteViews, field: JSONObject, name: String, token: String,
    labelId: Int, valueId: Int, decreaseId: Int, increaseId: Int) {
    val label = field.getString("label")
    views.setTextViewText(labelId, label)
    views.setTextViewText(valueId, field.getString("value").ifEmpty { "—" })
    views.setContentDescription(decreaseId, "Decrease $label")
    views.setContentDescription(increaseId, "Increase $label")
    views.setOnClickPendingIntent(decreaseId, setAction(context, "$name-down", token))
    views.setOnClickPendingIntent(increaseId, setAction(context, "$name-up", token))
  }

  private fun numberAction(context: Context, field: JSONObject, name: String, token: String): Notification.Action {
    val label = field.getString("label")
    val value = field.getString("value")
    val input = RemoteInput.Builder(NUMBER_INPUT).setLabel(if (value.isEmpty()) label else "$label · $value").build()
    val editLabel = if (name == "weight" && label != "Pin level") "Edit weight" else "Edit ${label.lowercase()}"
    return Notification.Action.Builder(null, editLabel, setAction(context, "$name-write", token, true))
      .addRemoteInput(input)
      .setAllowGeneratedReplies(false)
      .build()
  }

  private fun setAction(context: Context, action: String, token: String, acceptsInput: Boolean = false): PendingIntent {
    val intent = Intent(context, LogWorkoutSetService::class.java).apply {
      data = Uri.Builder().scheme("gymtracker-action").authority(action).appendPath(token).build()
    }
    val flags = if (!acceptsInput) PendingIntent.FLAG_IMMUTABLE
      else if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
    return PendingIntent.getService(context, 0, intent, flags)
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
