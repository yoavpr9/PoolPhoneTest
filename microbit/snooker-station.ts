// =====================================================================
//  Snooker station  (micro:bit V2 + DFRobot IO extender)
//
//  Button (DFRobot Gravity Digital Push Button)  -> P1
//  MOSFET Power Controller (DFRobot) signal       -> P2  -> JF-0826B solenoid
//  micro:bit button A also strikes (handy for testing).
//
//  On a press: the solenoid fires LOCALLY at once (short pulse) and
//  "snooker:STRIKE" goes out by radio in the same instant (sent twice),
//  gateway micro:bit -> laptop -> Ably -> the phone hits the cue ball.
//
//  Radio group 77, messages "project:COMMAND" (<= 19 characters).
//  Screen:  sleepy = no phone   happy = phone in place   arrow = strike
// =====================================================================

const PROJECT = "snooker"
const PRESSED = 1          // the button reads 1 while pressed. If it strikes by itself -> change to 0
const PULSE_MS = 70        // solenoid on-time. 40..120. Never above 150 (it heats up)
const COOLDOWN_MS = 1500   // minimum time between two strikes (lets the coil cool + ball settle)
const NEED_PHONE = false   // true = the button only works when a phone is "in place"

const BUTTON_PIN = DigitalPin.P1
const SOLENOID_PIN = DigitalPin.P2

radio.setGroup(77)
radio.setTransmitPower(7)

// solenoid OFF before anything else
pins.digitalWritePin(SOLENOID_PIN, 0)
pins.setPull(BUTTON_PIN, PinPullMode.PullNone)

let phoneHere = false
let lastStrike = -100000
let striking = false
let wasPressed = false

function showState() {
    if (phoneHere) basic.showIcon(IconNames.Happy, 0)
    else basic.showIcon(IconNames.Asleep, 0)
}

function strike() {
    if (striking) return
    if (NEED_PHONE && !phoneHere) return
    const now = input.runningTime()
    if (now - lastStrike < COOLDOWN_MS) return
    striking = true
    lastStrike = now

    // 1) fire the solenoid and tell the phone at the same moment
    pins.digitalWritePin(SOLENOID_PIN, 1)
    radio.sendString(PROJECT + ":STRIKE")
    basic.pause(PULSE_MS)
    pins.digitalWritePin(SOLENOID_PIN, 0)   // always back OFF
    // 2) the copy (radio can drop a message; the laptop ignores duplicates)
    radio.sendString(PROJECT + ":STRIKE")

    basic.showArrow(ArrowNames.North, 0)
    striking = false
    control.inBackground(function () {
        basic.pause(800)
        if (!striking) showState()
    })
}

// physical button on P1: poll fast, act on the moment it goes down
basic.forever(function () {
    const down = pins.digitalReadPin(BUTTON_PIN) == PRESSED
    if (down && !wasPressed) strike()
    wasPressed = down
    basic.pause(5)
})

// micro:bit button A also strikes (handy for testing without the big button)
input.onButtonPressed(Button.A, function () {
    strike()
})

// safety: if the solenoid pin is ever left on, switch it off
loops.everyInterval(500, function () {
    if (!striking) pins.digitalWritePin(SOLENOID_PIN, 0)
})

radio.onReceivedString(function (msg: string) {
    if (msg == PROJECT + ":PLACED") {
        phoneHere = true
        if (!striking) showState()
    } else if (msg == PROJECT + ":LEFT") {
        phoneHere = false
        if (!striking) showState()
    }
})

showState()
