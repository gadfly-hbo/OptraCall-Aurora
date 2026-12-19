import Foundation
import Virtualization
final class Monitor: NSObject, VZVirtualMachineDelegate {
    func guestDidStop(_ vm: VZVirtualMachine) { exit(0) }
    func virtualMachine(_ vm: VZVirtualMachine, didStopWithError error: Error) { exit(3) }
}
guard CommandLine.arguments.count == 2, VZVirtualMachine.isSupported else { exit(4) }
let config = VZVirtualMachineConfiguration()
config.cpuCount = 2
config.memorySize = UInt64(4) << 30
let kernel = VZLinuxBootLoader(kernelURL:URL(fileURLWithPath:"Image"))
kernel.initialRamdiskURL = URL(fileURLWithPath:"root.gz")
kernel.commandLine = "console=hvc0 quiet panic=-1 rdinit=/init"
config.bootLoader = kernel
let serial = VZVirtioConsoleDeviceSerialPortConfiguration()
serial.attachment = VZFileHandleSerialPortAttachment(fileHandleForReading: FileHandle.standardInput,fileHandleForWriting:FileHandle.standardOutput)
config.serialPorts = [serial]
config.entropyDevices = [VZVirtioEntropyDeviceConfiguration()]
config.storageDevices = [VZVirtioBlockDeviceConfiguration(attachment:try VZDiskImageStorageDeviceAttachment(url:URL(fileURLWithPath:CommandLine.arguments[1]),readOnly:false))]
try config.validate()
let vm = VZVirtualMachine(configuration:config), monitor = Monitor()
vm.delegate = monitor
vm.start { if case .failure(let err) = $0 { print(err.localizedDescription);exit(2) } }
let owner = getppid()
let timer = DispatchSource.makeTimerSource(queue: .main)
timer.schedule(deadline: .now(), repeating: .seconds(1))
timer.setEventHandler {
    if owner <= 1 || getppid() != owner { exit(5) }
}
timer.resume()
dispatchMain()
