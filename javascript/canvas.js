import { HandLandmarker } from
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs";

const handLandmarker = await HandLandmarker.createFromOptions({
    baseOptions: { modelAssetPath: "hand_landmarker.task", delegate: "GPU" },
    runningMode: "VIDEO",
});

const canvas = document.getElementById("myCanvas");
const ctx = canvas.getContext("2d");
const video = document.getElementById("webcam");

let smoothX = 0;
let smoothY = 0;
let lastX = null;
let lastY = null;
let colorIndex = 0;
let colorMode = false;
let activeColor = "#FFFFFF";
let rainbowMode = false;
let activeBrush = null;
let activeSize = 4;
let history = [];

const rainbow = ["#FF4D4D", "#FF9F43", "#FFD166", "#5CFF8A", "#4D9CFF", "#7C5CFF"];

navigator.mediaDevices.getUserMedia({ video: true })
.then(function (stream)
{
    video.srcObject = stream;
    video.addEventListener("loadeddata", function ()
    {
        detect();
    });
});

function saveHistory()
{
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (history.length > 20)
    {
        history.shift();
    }
}

function undo()
{
    if (history.length > 0)
    {
        ctx.putImageData(history.pop(), 0, 0);
    }
}

function clearAll()
{
    saveHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function isFingerUp(landmarks, tipIndex, jointIndex)
{
    return landmarks[tipIndex].y < landmarks[jointIndex].y;
}

function drawStroke()
{
    const color = rainbowMode ? rainbow[colorIndex % rainbow.length] : activeColor;
    const wobble = activeBrush === "pencil" ? 1.5 : 0;
    const j1 = (Math.random() * 2 - 1) * wobble;
    const j2 = (Math.random() * 2 - 1) * wobble;
    const j3 = (Math.random() * 2 - 1) * wobble;
    const j4 = (Math.random() * 2 - 1) * wobble;

    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    if (activeBrush === "spray")
    {
        const r = activeSize * 3;
        for (let i = 0; i < 8; i++)
        {
            const px = smoothX + (Math.random() * 2 - 1) * r;
            const py = smoothY + (Math.random() * 2 - 1) * r;
            ctx.fillRect(px, py, 2, 2);
        }
    }
    else if (activeBrush === "dotted")
    {
        ctx.beginPath();
        ctx.arc(smoothX, smoothY, Math.max(1, activeSize), 0, Math.PI * 2);
        ctx.fill();
    }
    else
    {
        if (activeBrush === "eraser")
        {
            ctx.globalCompositeOperation = "destination-out";
            ctx.lineWidth = activeSize * 3;
        }
        else if (activeBrush === "glow")
        {
            ctx.shadowBlur = 15;
            ctx.shadowColor = color;
            ctx.globalAlpha = 0.5;
            ctx.lineWidth = activeSize * 2;
        }
        else if (activeBrush === "highlighter")
        {
            ctx.globalAlpha = 0.4;
            ctx.lineWidth = activeSize * 2;
        }
        else if (activeBrush === "paint")
        {
            ctx.lineWidth = activeSize + 4;
        }
        else if (activeBrush === "pencil")
        {
            ctx.lineWidth = Math.max(1, activeSize - 1);
        }
        else
        {
            ctx.lineWidth = activeSize;
        }

        ctx.beginPath();
        ctx.moveTo(lastX + j1, lastY + j2);
        ctx.lineTo(smoothX + j3, smoothY + j4);
        ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
    colorIndex = colorIndex + 1;
}

function detect()
{
    requestAnimationFrame(detect);

    const results = handLandmarker.detectForVideo(video, performance.now());

    if (results.landmarks.length > 0)
    {
        const landmarks = results.landmarks[0];
        const tip = landmarks[8];
        const indexUp = isFingerUp(landmarks, 8, 6);
        const middleUp = isFingerUp(landmarks, 12, 10);
        const ringUp = isFingerUp(landmarks, 16, 14);
        const pinkyUp = isFingerUp(landmarks, 20, 18);
        const openPalm = indexUp && middleUp && ringUp && pinkyUp;
        const drawing = indexUp && !middleUp && !ringUp && !pinkyUp;
        const threeUp = indexUp && middleUp && ringUp && !pinkyUp;

        const palmX = (1 - landmarks[9].x) * 640;
        const palmY = landmarks[9].y * 480;
        if (openPalm)
        {
            ctx.clearRect(palmX - 40, palmY - 40, 80, 80);
        }

        if (threeUp)
        {
            colorMode = true;
        }

        const x = (1 - tip.x) * 640;
        const y = tip.y * 480;

        if (lastX === null)
        {
            smoothX = x;
            smoothY = y;
        }

        smoothX = 0.7 * smoothX + 0.3 * x;
        smoothY = 0.7 * smoothY + 0.3 * y;

        if (drawing && lastX === null)
        {
            saveHistory();
        }

        if (drawing && lastX !== null)
        {
            const dx = smoothX - lastX;
            const dy = smoothY - lastY;
            const jump = Math.sqrt(dx * dx + dy * dy);

            if (jump < 80 && activeBrush !== null)
            {
                drawStroke();
            }
        }

        if (drawing)
        {
            lastX = smoothX;
            lastY = smoothY;
        }
        else
        {
            lastX = null;
            lastY = null;
        }
    }
    else
    {
        lastX = null;
        lastY = null;
    }
}

document.querySelectorAll(".swatch[data-hex]").forEach(function (swatch)
{
    swatch.addEventListener("click", function ()
    {
        if (swatch.dataset.hex === "rainbow")
        {
            rainbowMode = true;
        }
        else
        {
            rainbowMode = false;
            activeColor = swatch.dataset.hex;
        }
    });
});

document.querySelectorAll(".brush[data-brush]").forEach(function (brush)
{
    brush.addEventListener("click", function ()
    {
        activeBrush = brush.dataset.brush;
    });
});

document.querySelectorAll(".size[data-size]").forEach(function (size)
{
    size.addEventListener("click", function ()
    {
        if (size.dataset.size === "thin")
        {
            activeSize = 2;
        }
        else if (size.dataset.size === "medium")
        {
            activeSize = 4;
        }
        else
        {
            activeSize = 8;
        }
    });
});

document.querySelectorAll(".brush[data-action]").forEach(function (button)
{
    button.addEventListener("click", function ()
    {
        if (button.dataset.action === "undo")
        {
            undo();
        }
        else if (button.dataset.action === "clear")
        {
            clearAll();
        }
    });
});