package net.votepurchase.hibana.devicestats

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DeviceStatsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("No React context")

  override fun definition() = ModuleDefinition {
    Name("DeviceStats")

    Function("getStats") {
      val memInfo = Debug.MemoryInfo()
      Debug.getMemoryInfo(memInfo)
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val sys = ActivityManager.MemoryInfo()
      am.getMemoryInfo(sys)

      val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
      val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
      val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1

      mapOf(
        "appMemoryBytes" to memInfo.totalPss.toDouble() * 1024.0,
        "availableMemoryBytes" to sys.availMem.toDouble(),
        "batteryLevel" to if (level >= 0 && scale > 0) level.toDouble() / scale else -1.0,
        "charging" to (status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL),
        "thermalState" to thermalName()
      )
    }
  }

  private fun thermalName(): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "unknown"
    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    return when (pm.currentThermalStatus) {
      PowerManager.THERMAL_STATUS_NONE, PowerManager.THERMAL_STATUS_LIGHT -> "nominal"
      PowerManager.THERMAL_STATUS_MODERATE -> "fair"
      PowerManager.THERMAL_STATUS_SEVERE -> "serious"
      else -> "critical"
    }
  }
}
