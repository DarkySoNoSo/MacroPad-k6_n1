/*
 * MacroPad JNI USB diagnostics. Read-only, test APK only.
 * Receives a UsbDeviceConnection-owned descriptor; never closes that owner.
 * No USB OUT requests, resets, set-configuration, or driver detachment.
 */
#include <jni.h>
#include <errno.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include <time.h>
#include <sys/ioctl.h>
#include <linux/usbdevice_fs.h>

#define RESULT_SIZE (3 + 18)
#define DEVICE_DESCRIPTOR_LENGTH 18
#define MAX_TIMEOUT_MS 1500

static long elapsed_ms(struct timespec before, struct timespec after) {
    return (long)((after.tv_sec - before.tv_sec) * 1000L
        + (after.tv_nsec - before.tv_nsec) / 1000000L);
}

static jintArray make_result(JNIEnv *env, const jint *items) {
    jintArray result = (*env)->NewIntArray(env, RESULT_SIZE);
    if (result != NULL) {
        (*env)->SetIntArrayRegion(env, result, 0, RESULT_SIZE, items);
    }
    return result;
}

static jintArray read_usb(JNIEnv *env, jint java_fd, jint endpoint,
                         jint timeout_ms, int device_descriptor) {
    jint items[RESULT_SIZE] = {0};
    items[0] = -1;
    if (java_fd < 0) {
        items[1] = EBADF;
        return make_result(env, items);
    }
    if (timeout_ms < 1 || timeout_ms > MAX_TIMEOUT_MS ||
        (!device_descriptor && ((endpoint & 0xff) != 0x83))) {
        items[1] = EINVAL;
        return make_result(env, items);
    }

    /*
     * dup() keeps the original Java UsbDeviceConnection descriptor untouched.
     * Exactly one blocking read syscall; no asynchronous URBs are queued.
     */
    const int fd = dup(java_fd);
    if (fd < 0) {
        items[1] = errno;
        return make_result(env, items);
    }

    uint8_t data[DEVICE_DESCRIPTOR_LENGTH > 64 ? DEVICE_DESCRIPTOR_LENGTH : 64] = {0};
    struct timespec start = {0}, finish = {0};
    clock_gettime(CLOCK_MONOTONIC, &start);
    errno = 0;
    int rc;
    if (device_descriptor) {
        struct usbdevfs_ctrltransfer ctrl;
        memset(&ctrl, 0, sizeof(ctrl));
        ctrl.bRequestType = 0x80; /* standard IN / device */
        ctrl.bRequest = 0x06; /* GET_DESCRIPTOR */
        ctrl.wValue = 0x0100; /* device descriptor */
        ctrl.wIndex = 0;
        ctrl.wLength = DEVICE_DESCRIPTOR_LENGTH;
        ctrl.timeout = (uint32_t)timeout_ms;
        ctrl.data = data;
        rc = ioctl(fd, USBDEVFS_CONTROL, &ctrl);
    } else {
        struct usbdevfs_bulktransfer transfer;
        memset(&transfer, 0, sizeof(transfer));
        transfer.ep = 0x83; /* known interrupt IN endpoint, read-only */
        transfer.len = 64;
        transfer.timeout = (unsigned int)timeout_ms;
        transfer.data = data;
        rc = ioctl(fd, USBDEVFS_BULK, &transfer);
    }
    const int saved_errno = (rc < 0) ? errno : 0;
    clock_gettime(CLOCK_MONOTONIC, &finish);
    close(fd);

    items[0] = rc;
    items[1] = saved_errno;
    items[2] = (jint)elapsed_ms(start, finish);
    if (rc > 0) {
        int count = rc < DEVICE_DESCRIPTOR_LENGTH ? rc : DEVICE_DESCRIPTOR_LENGTH;
        for (int i = 0; i < count; ++i) {
            items[3 + i] = data[i];
        }
    }
    return make_result(env, items);
}

JNIEXPORT jintArray JNICALL
Java_com_riderdeck_macropad_NativeUsbProbe_deviceDescriptor(
    JNIEnv *env, jobject self, jint fd, jint timeout_ms) {
    (void)self;
    return read_usb(env, fd, 0, timeout_ms, 1);
}

JNIEXPORT jintArray JNICALL
Java_com_riderdeck_macropad_NativeUsbProbe_interruptInput(
    JNIEnv *env, jobject self, jint fd, jint timeout_ms) {
    (void)self;
    return read_usb(env, fd, 0x83, timeout_ms, 0);
}
