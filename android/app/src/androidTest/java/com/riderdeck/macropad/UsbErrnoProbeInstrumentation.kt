package com.riderdeck.macropad

import android.app.Activity
import android.app.Instrumentation
import android.content.Context
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbManager
import android.os.Bundle
import android.util.Log

/**
 * Read-only Linux errno probe. Only part of androidTest, never the app APK.
 * No USB output, configuration, reset, firmware, profile, or macro writes.
 */
object NativeUsbProbe {
    init { System.loadLibrary("native_usb_probe") }

    // Each result: ioctl return, errno (0 on success), elapsed ms, first 18 bytes.
    external fun deviceDescriptor(fd: Int, timeoutMs: Int): IntArray
    external fun interruptInput(fd: Int, timeoutMs: Int): IntArray
}

class UsbErrnoProbeInstrumentation : Instrumentation() {
    private val tag = "MP_USB_ERRNO"

    private fun format(result: IntArray): String {
        if (result.size != 21) return "invalid_result_length=" + result.size
        val bytes = if (result[0] > 0)
            result.drop(3).take(minOf(result[0], 18))
                .joinToString("") { "%02x".format(it and 255) }
        else ""
        return "rc=" + result[0] + " errno=" + result[1] +
            " elapsedMs=" + result[2] + " data=" + bytes
    }

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val result = Bundle()
        var state = "not_run"
        var connection: UsbDeviceConnection? = null
        try {
            val sanity = NativeUsbProbe.deviceDescriptor(-1, 250)
            Log.i(tag, "jni_bad_fd_selftest " + format(sanity))
            check(sanity.size == 21 && sanity[0] == -1 && sanity[1] == 9) {
                "Native JNI/control errno self-test failed"
            }
            val inputSanity = NativeUsbProbe.interruptInput(-1, 100)
            Log.i(tag, "jni_interrupt_bad_fd_selftest " + format(inputSanity))
            check(inputSanity.size == 21 && inputSanity[0] == -1 && inputSanity[1] == 9) {
                "Native JNI/interrupt errno self-test failed"
            }
            val manager = targetContext.getSystemService(Context.USB_SERVICE) as UsbManager
            val device = manager.deviceList.values.firstOrNull {
                it.vendorId == 0x36ae && it.productId == 0x246f
            }
            if (device == null) {
                Log.i(tag, "device=36ae:246f absent; hardware test deferred")
                state = "device_absent"
            } else if (!manager.hasPermission(device)) {
                Log.i(tag, "device=36ae:246f permission=false; no USB transaction")
                state = "permission_missing"
            } else {
                connection = manager.openDevice(device)
                if (connection == null) {
                    Log.i(tag, "device=36ae:246f openDevice=null")
                    state = "open_failed"
                } else {
                    Log.i(tag, "device=36ae:246f permission=true fdValid=" +
                        (connection.fileDescriptor >= 0))
                    Log.i(tag, "native_control_before_claim " +
                        format(NativeUsbProbe.deviceDescriptor(connection.fileDescriptor, 750)))

                    // Only the vendor HID interface: never steal keyboard interfaces.
                    val iface = (0 until device.interfaceCount)
                        .map { device.getInterface(it) }
                        .firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_HID
                            && it.interfaceSubclass == 0
                            && (0 until it.endpointCount).any { e ->
                                it.getEndpoint(e).address == 0x83
                                && it.getEndpoint(e).direction == UsbConstants.USB_DIR_IN
                            } }
                    if (iface == null) {
                        Log.i(tag, "vendor_input_interface=absent")
                        state = "interface_absent"
                    } else {
                        val driverPath = java.io.File("/sys/bus/usb/devices/1-1:1.2/driver")
                        Log.i(tag, "driverBeforeClaim=" + driverPath.exists())
                        val normalClaim = connection.claimInterface(iface, false)
                        val claimed = normalClaim || connection.claimInterface(iface, true)
                        Log.i(tag, "interface=" + iface.id + " normalClaim=" + normalClaim +
                            " claimed=" + claimed + " driverAfterClaim=" + driverPath.exists())
                        if (!claimed) {
                            state = "claim_failed"
                        } else {
                            try {
                                Log.i(tag, "native_control_after_claim " +
                                    format(NativeUsbProbe.deviceDescriptor(connection.fileDescriptor, 750)))
                                Log.i(tag, "native_interrupt_in_83 " +
                                    format(NativeUsbProbe.interruptInput(connection.fileDescriptor, 300)))
                                val inEp = (0 until iface.endpointCount).map { iface.getEndpoint(it) }
                                    .firstOrNull { it.address == 0x83 }
                                val outEp = (0 until iface.endpointCount).map { iface.getEndpoint(it) }
                                    .firstOrNull { it.address == 0x03 }
                                if (inEp != null && outEp != null) {
                                    val packet = ByteArray(64)
                                    packet[0] = 6
                                    packet[1] = 5
                                    val sent = connection.bulkTransfer(outEp, packet, 64, 1000)
                                    Log.i(tag, "readConfigOut=" + sent)
                                    if (sent == 64) {
                                        val answer = ByteArray(64)
                                        val received = connection.bulkTransfer(inEp, answer, 64, 1000)
                                        val data = if (received > 0) answer.take(received)
                                            .joinToString("") { "%02x".format(it.toInt() and 255) }
                                            else ""
                                        Log.i(tag, "readConfigIn=" + received + " data=" + data)
                                    }
                                } else Log.i(tag, "readConfig=missingEndpoints")
                                state = "measurements_complete"
                            } finally {
                                connection.releaseInterface(iface)
                            }
                        }
                    }
                }
            }
        } catch (e: Throwable) {
            Log.e(tag, "probe_failed", e)
            result.putString("error", e.javaClass.simpleName + ": " + e.message)
            state = "exception"
        } finally {
            try { connection?.close() } catch (_: Throwable) {}
        }
        result.putString("state", state)
        finish(if (state == "measurements_complete") Activity.RESULT_OK
            else Activity.RESULT_CANCELED, result)
    }
}
