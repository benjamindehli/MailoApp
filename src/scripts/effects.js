import { getStoredSettings, saveStoredSettings } from "./storage.js";

// Sounds (generated with the Web Audio API, no sound files needed), confetti and vibration.
// Each can be turned off in Innstillinger.

// effect is "sound", "confetti" or "vibration"
export function isEffectEnabled(effect) {
    const enabled = getStoredSettings()[effect];
    if (effect === "confetti" && enabled === null) {
        // Default to no confetti if the device asks for reduced motion
        return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    }
    return enabled;
}

export function setEffectEnabled(effect, enabled) {
    saveStoredSettings({ [effect]: enabled });
}

/* Sound */

const NOTE = {
    C4: 261.63,
    E4: 329.63,
    C5: 523.25,
    E5: 659.25,
    G5: 783.99,
    C6: 1046.5,
    E6: 1318.51,
    G6: 1567.98,
    C7: 2093.0
};

let audioContext = null;

function getAudioContext() {
    if (!audioContext) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
            return null;
        }
        audioContext = new AudioContextClass();
    }
    if (audioContext.state === "suspended") {
        audioContext.resume();
    }
    return audioContext;
}

// notes: list of [frequency, start offset in seconds, duration in seconds]
function playNotes(notes, { type = "triangle", volume = 0.12 } = {}) {
    if (!isEffectEnabled("sound")) {
        return;
    }
    const context = getAudioContext();
    if (!context) {
        return;
    }
    const now = context.currentTime;
    notes.forEach(([frequency, offset, duration]) => {
        const start = now + offset;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.05);
    });
}

export function playCorrectSound() {
    playNotes([
        [NOTE.C5, 0, 0.15],
        [NOTE.E5, 0.08, 0.15],
        [NOTE.G5, 0.16, 0.3]
    ]);
}

export function playNewInCollectionSound() {
    playNotes(
        [
            [NOTE.C6, 0.32, 0.15],
            [NOTE.E6, 0.4, 0.3]
        ],
        { type: "sine", volume: 0.08 }
    );
}

// A logo caught in both games: the collection sound, one step higher
export function playMasteredSound() {
    playNotes(
        [
            [NOTE.C6, 0.32, 0.12],
            [NOTE.E6, 0.4, 0.12],
            [NOTE.G6, 0.48, 0.35]
        ],
        { type: "sine", volume: 0.08 }
    );
}

export function playWrongSound() {
    playNotes(
        [
            [NOTE.E4, 0, 0.2],
            [NOTE.C4, 0.16, 0.35]
        ],
        { type: "sine", volume: 0.1 }
    );
}

// An achievement: a quick run up like a bell, ending in a high chord that rings for a while.
// Starts after the correct answer sound, like the collection sounds.
function playAchievementSound() {
    playNotes(
        [
            [NOTE.G5, 0.35, 0.3],
            [NOTE.C6, 0.43, 0.3],
            [NOTE.E6, 0.51, 0.3],
            [NOTE.G6, 0.59, 0.4],
            [NOTE.C7, 0.7, 1.2],
            [NOTE.E6, 0.7, 1.2],
            [NOTE.G6, 0.7, 1.2]
        ],
        // Lower than the other sounds, since three notes ring at the same time at the end
        { type: "sine", volume: 0.06 }
    );
}

function playFanfareSound() {
    playNotes([
        [NOTE.C5, 0, 0.15],
        [NOTE.E5, 0.12, 0.15],
        [NOTE.G5, 0.24, 0.15],
        [NOTE.C6, 0.36, 0.6]
    ]);
}

/* Confetti */

const CONFETTI_COLORS = ["#f4c702", "#fdd663", "#bf2218", "#ff5a6e", "#0fe172", "#81c995", "#246da3", "#8ab4f8"];
const CONFETTI_GRAVITY = 0.25;
const CONFETTI_DRAG = 0.985;
// Sharp enough for small moving pieces. Phones with 3x screens would otherwise draw over twice as many pixels.
const CONFETTI_MAX_PIXEL_RATIO = 2;

let confettiCanvas = null;
let confettiParticles = [];
let confettiAnimationId = null;

function getConfettiCanvas() {
    if (!confettiCanvas) {
        confettiCanvas = document.createElement("canvas");
        confettiCanvas.classList.add("confetti-canvas");
        confettiCanvas.setAttribute("aria-hidden", "true");
        confettiCanvas.setAttribute("popover", "manual");
        document.body.appendChild(confettiCanvas);
    }
    return confettiCanvas;
}

// The canvas is a popover, which puts it in the browser's top layer, where it can be shown above an open
// dialog. Showing it again moves it above anything opened since, like the "Ferdig!" dialog. It is hidden again
// when the confetti is gone, so the browser does not have to draw an empty layer over everything.
function bringConfettiCanvasToFront() {
    const canvas = getConfettiCanvas();
    if (!canvas.showPopover) {
        // Older browsers without popovers: the canvas is shown with the z-index in the CSS
        return;
    }
    if (canvas.matches(":popover-open")) {
        // Already in front, unless a dialog has been opened since
        if (!document.querySelector("dialog:modal")) {
            return;
        }
        canvas.hidePopover();
    }
    canvas.showPopover();
}

function hideConfettiCanvas() {
    if (confettiCanvas?.hidePopover && confettiCanvas.matches(":popover-open")) {
        confettiCanvas.hidePopover();
    }
}

// The size of the screen, read when confetti is launched and when the window changes size, and not on every
// frame, where reading it could make the browser lay out the page again
let confettiArea = null;

function measureConfettiArea() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, CONFETTI_MAX_PIXEL_RATIO);
    confettiArea = { width: window.innerWidth, height: window.innerHeight, pixelRatio };
    const canvas = getConfettiCanvas();
    const canvasWidth = Math.round(confettiArea.width * pixelRatio);
    const canvasHeight = Math.round(confettiArea.height * pixelRatio);
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
    }
}

window.addEventListener("resize", () => {
    if (confettiArea) {
        measureConfettiArea();
    }
});

// direction: angle in radians, -PI/2 is straight up
function launchConfetti(x, y, count, { power = 10, spread = Math.PI / 2, direction = -Math.PI / 2 } = {}) {
    if (!isEffectEnabled("confetti")) {
        return;
    }
    for (let i = 0; i < count; i++) {
        const angle = direction + (Math.random() - 0.5) * spread;
        const speed = power * (0.5 + Math.random() * 0.7);
        confettiParticles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 0.4,
            width: 6 + Math.random() * 6,
            height: 4 + Math.random() * 4,
            color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
            life: 1
        });
    }
    if (!confettiArea) {
        measureConfettiArea();
    }
    bringConfettiCanvasToFront();
    if (!confettiAnimationId) {
        confettiAnimationId = requestAnimationFrame(animateConfetti);
    }
}

function animateConfetti() {
    const { width, height, pixelRatio } = confettiArea;
    const context = getConfettiCanvas().getContext("2d");
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    confettiParticles = confettiParticles.filter((particle) => {
        particle.vx *= CONFETTI_DRAG;
        particle.vy = particle.vy * CONFETTI_DRAG + CONFETTI_GRAVITY;
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.rotation += particle.rotationSpeed;
        particle.life -= 0.006;

        // Moved to the piece and turned in one step, which is quicker than save, translate, rotate and restore
        const cos = Math.cos(particle.rotation) * pixelRatio;
        const sin = Math.sin(particle.rotation) * pixelRatio;
        context.setTransform(cos, sin, -sin, cos, particle.x * pixelRatio, particle.y * pixelRatio);
        context.globalAlpha = Math.max(0, Math.min(1, particle.life * 2));
        context.fillStyle = particle.color;
        // Squash the width over time so the pieces look like they are tumbling
        const squash = Math.cos(particle.rotation * 2);
        const pieceWidth = particle.width * squash;
        context.fillRect(-pieceWidth / 2, -particle.height / 2, pieceWidth, particle.height);

        return particle.life > 0 && particle.y < height + 20;
    });
    context.globalAlpha = 1;

    if (confettiParticles.length > 0) {
        confettiAnimationId = requestAnimationFrame(animateConfetti);
    } else {
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, context.canvas.width, context.canvas.height);
        confettiAnimationId = null;
        hideConfettiCanvas();
    }
}

// The last burst of a celebration comes a little later, see confettiCelebration
let laterBurstTimeoutId = null;

export function clearConfetti() {
    clearTimeout(laterBurstTimeoutId);
    confettiParticles = [];
    if (confettiAnimationId) {
        cancelAnimationFrame(confettiAnimationId);
        confettiAnimationId = null;
    }
    if (confettiCanvas) {
        const context = confettiCanvas.getContext("2d");
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        hideConfettiCanvas();
    }
}

// rect: where the element is, from getBoundingClientRect. Read before changing the page, so reading it does not
// make the browser lay out the page again before it can show the change.
export function confettiFromRect(rect, count = 25) {
    launchConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, count, { power: 8 });
}

export function confettiFromElement(element, count = 25) {
    confettiFromRect(element.getBoundingClientRect(), count);
}

function confettiCelebration() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    launchConfetti(0, height, 70, { power: 18, spread: Math.PI / 3, direction: -Math.PI / 2 + 0.4 });
    launchConfetti(width, height, 70, { power: 18, spread: Math.PI / 3, direction: -Math.PI / 2 - 0.4 });
    clearTimeout(laterBurstTimeoutId);
    laterBurstTimeoutId = setTimeout(() => {
        launchConfetti(width / 2, height * 0.4, 60, { power: 12, spread: Math.PI * 1.5 });
    }, 250);
}

export function celebrate() {
    playFanfareSound();
    confettiCelebration();
    vibrate(VIBRATION.celebrate);
}

export function celebrateAchievement() {
    playAchievementSound();
    confettiCelebration();
    vibrate(VIBRATION.celebrate);
}

/* Vibration */

// Patterns in milliseconds: vibrate, pause, vibrate, ... A tick for a right answer, two firm buzzes for a wrong
// one, and a little drum roll for a celebration.
export const VIBRATION = {
    correct: 15,
    wrong: [60, 70, 60],
    celebrate: [25, 60, 25, 60, 90]
};

// Phones that can vibrate from a web page: Android, but not iPhone or iPad. Desktop browsers can have the
// function without anything to vibrate, so a touch screen is required too.
export function canVibrate() {
    return typeof navigator?.vibrate === "function" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);
}

export function vibrate(pattern) {
    if (canVibrate() && isEffectEnabled("vibration")) {
        navigator.vibrate(pattern);
    }
}
