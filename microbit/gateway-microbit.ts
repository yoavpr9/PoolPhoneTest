// =====================================================================
//  Gateway micro:bit  (plugged into the laptop by USB)
//
//  radio (group 77)  "project:COMMAND"  ->  USB line   -> laptop gateway page -> Ably -> phones
//  laptop USB line   "project:COMMAND"  ->  radio x2   -> station micro:bits
//
//  Every USB line is followed by a line of spaces: the micro:bit's USB chip holds
//  short messages back until it has a full 64-byte packet, the spaces push it out now.
//
//  Screen: check mark = running
//    top-right dot     blinks every 2 s (heartbeat)
//    bottom-right dot  blinks = laptop sent something
//    bottom-left dot   blinks = radio message passed to the laptop
// =====================================================================

const GROUP = 77
const PAD = "                                                              " // 62 spaces
const DUP_MS = 600   // project micro:bits send every message twice; drop the copy

radio.setGroup(GROUP)
radio.setTransmitPower(7)
serial.redirectToUSB()
serial.setBaudRate(BaudRate.BaudRate115200)

let lastMsg = ""
let lastMsgAt = 0

function sendLine(s: string) {
    serial.writeString(s + "\r\n" + PAD + "\r\n")
}

function blink(x: number, y: number) {
    led.plot(x, y)
    control.inBackground(function () {
        basic.pause(120)
        led.unplot(x, y)
    })
}

function isValid(s: string): boolean {
    // project: 1-10 of a-z 0-9 -   command: 1-8 of A-Z 0-9 _
    const i = s.indexOf(":")
    if (i < 1 || i > 10) return false
    const cmdLen = s.length - i - 1
    if (cmdLen < 1 || cmdLen > 8) return false
    for (let k = 0; k < s.length; k++) {
        const c = s.charCodeAt(k)
        if (k < i) {
            if (!((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c == 45)) return false
        } else if (k > i) {
            if (!((c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c == 95)) return false
        }
    }
    return true
}

function clean(s: string): string {
    let a = 0
    let b = s.length
    while (a < b && s.charCodeAt(a) <= 32) a++
    while (b > a && s.charCodeAt(b - 1) <= 32) b--
    return s.substr(a, b - a)
}

// radio -> laptop
radio.onReceivedString(function (msg: string) {
    msg = clean(msg)
    if (!isValid(msg)) return
    const now = input.runningTime()
    if (msg == lastMsg && now - lastMsgAt < DUP_MS) return
    lastMsg = msg
    lastMsgAt = now
    sendLine(msg)
    blink(0, 4)
})

// laptop -> radio
serial.onDataReceived(serial.delimiters(Delimiters.NewLine), function () {
    const line = clean(serial.readUntil(serial.delimiters(Delimiters.NewLine)))
    if (line.length == 0) return
    if (line == "gateway:PING") {
        sendLine("gateway:READY")
        blink(4, 4)
        return
    }
    if (!isValid(line)) return
    radio.sendString(line)
    blink(4, 4)
    basic.pause(20)
    radio.sendString(line)
})

basic.showIcon(IconNames.Yes)
led.unplot(4, 0)
sendLine("gateway:READY")

// heartbeat: tells the laptop the USB link is alive
loops.everyInterval(2000, function () {
    sendLine("gateway:ALIVE")
    blink(4, 0)
})
