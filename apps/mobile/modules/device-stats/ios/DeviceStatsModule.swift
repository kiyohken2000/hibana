import ExpoModulesCore
import UIKit
import os

public class DeviceStatsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceStats")

    OnCreate {
      DispatchQueue.main.async {
        UIDevice.current.isBatteryMonitoringEnabled = true
      }
    }

    Function("getStats") { () -> [String: Any] in
      let device = UIDevice.current
      let state = device.batteryState
      return [
        "appMemoryBytes": appFootprint(),
        "availableMemoryBytes": Double(os_proc_available_memory()),
        "batteryLevel": Double(device.batteryLevel),
        "charging": state == .charging || state == .full,
        "thermalState": thermalName(ProcessInfo.processInfo.thermalState),
      ]
    }
  }

  // Xcode の Memory gauge と同じ値（jetsam もこれで判断する）
  private func appFootprint() -> Double {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let result = withUnsafeMutablePointer(to: &info) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
      }
    }
    return result == KERN_SUCCESS ? Double(info.phys_footprint) : -1
  }

  private func thermalName(_ state: ProcessInfo.ThermalState) -> String {
    switch state {
    case .nominal: return "nominal"
    case .fair: return "fair"
    case .serious: return "serious"
    case .critical: return "critical"
    @unknown default: return "unknown"
    }
  }
}
