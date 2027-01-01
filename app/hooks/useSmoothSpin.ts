import { useEffect, useRef } from "react"

const FULL_TURN = 360
// The original svg had `duration-150`, which also set animation-duration to 150ms:
// 360° / 0.15s = 2400°/s.
const MAX_SPEED = 2400 // deg/s
const ACCELERATION = 4800 // deg/s², reaches full speed in 0.5s
const MAX_DECELERATION = 1600 // deg/s², spins down in ~1.5-1.8s with 5-6 extra turns
const LOW_SPEED = 450 // deg/s, below this the remaining turn is settled locally

type SpinMode = "idle" | "spinning" | "stopping" | "settling"

interface SpinState {
  angle: number
  velocity: number
  mode: SpinMode
  target: number
  deceleration: number
  settleFrom: number
  settleDuration: number
  settleStart: number | null
}

function normalizeAngle(angle: number): number {
  return ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN
}

function beginStopping(state: SpinState) {
  const speed = state.velocity

  // Too slow to glide into the next upright position: settle to the nearest one.
  if (speed <= LOW_SPEED) {
    state.settleFrom = state.angle
    state.target = Math.round(state.angle / FULL_TURN) * FULL_TURN
    state.settleDuration = Math.max(160, Math.min(400, Math.abs(state.target - state.angle) * 4))
    state.settleStart = null
    state.mode = "settling"
    return
  }

  // Constant deceleration from the current speed, landing exactly on an upright
  // position (a multiple of 360°) after at least the natural stopping distance.
  const minDistance = (speed * speed) / (2 * MAX_DECELERATION)
  let distance = FULL_TURN - state.angle
  while (distance < minDistance) distance += FULL_TURN
  state.target = state.angle + distance
  state.deceleration = (speed * speed) / (2 * distance)
  state.mode = "stopping"
}

function advance(state: SpinState, dt: number, now: number) {
  if (state.mode === "spinning") {
    const nextVelocity = Math.min(MAX_SPEED, state.velocity + ACCELERATION * dt)
    state.angle = normalizeAngle(state.angle + ((state.velocity + nextVelocity) / 2) * dt)
    state.velocity = nextVelocity
    return
  }

  if (state.mode === "stopping") {
    const deceleration = state.deceleration
    const timeToStop = state.velocity / deceleration
    if (dt >= timeToStop) {
      state.angle = 0
      state.velocity = 0
      state.mode = "idle"
    } else {
      state.angle += state.velocity * dt - 0.5 * deceleration * dt * dt
      state.velocity -= deceleration * dt
    }
    return
  }

  if (state.mode === "settling") {
    state.settleStart ??= now
    const progress = Math.min(1, (now - state.settleStart) / state.settleDuration)
    const eased = progress * progress * (3 - 2 * progress)
    state.angle = state.settleFrom + (state.target - state.settleFrom) * eased
    if (progress >= 1) {
      state.angle = 0
      state.velocity = 0
      state.mode = "idle"
    }
  }
}

export function useSmoothSpin<T extends HTMLElement>(spinning: boolean) {
  const ref = useRef<T>(null)
  const stateRef = useRef<SpinState>({
    angle: 0,
    velocity: 0,
    mode: "idle",
    target: 0,
    deceleration: 0,
    settleFrom: 0,
    settleDuration: 160,
    settleStart: null,
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const state = stateRef.current

    if (spinning) {
      if (state.mode === "stopping" || state.mode === "settling") {
        state.angle = normalizeAngle(state.angle)
        state.mode = "spinning"
      } else if (state.mode === "idle") {
        state.angle = 0
        state.velocity = 0
        state.mode = "spinning"
      }
    } else if (state.mode === "spinning") {
      beginStopping(state)
    }

    if (state.mode === "idle") {
      el.style.transform = ""
      el.style.willChange = ""
      return
    }
    el.style.willChange = "transform"

    let raf = 0
    let last: number | null = null
    const tick = (now: number) => {
      if (last === null) last = now
      const dt = Math.max(0, (now - last) / 1000)
      last = now

      advance(state, dt, now)
      el.style.transform = `rotate(${state.angle % FULL_TURN}deg)`
      if (state.mode === "idle") el.style.willChange = ""

      if (state.mode !== "idle") {
        raf = requestAnimationFrame(tick)
      }
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [spinning])

  return ref
}
