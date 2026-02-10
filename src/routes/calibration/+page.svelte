<script lang="ts">
    import { browser } from "$app/environment";
    import { onMount, onDestroy } from "svelte";
    import { faceDetector } from "$lib/tensorflow/faceLandmarks";
    import {
        calibrationManager,
        type Angles,
    } from "$lib/calibration/CalibrationManager";
    import {
        FaceGeometry,
        LandmarkSmoother,
        type Point3D,
    } from "$lib/math/FaceGeometry";
    import { gameEngine, CELL_SIZE, MAP_SIZE } from "$lib/game/GameEngine";

    let video: HTMLVideoElement;
    let canvas: HTMLCanvasElement;
    let starCanvas: HTMLCanvasElement;
    let stream: MediaStream;
    let isModelLoaded = false;
    let loadingStatus = "Initializing...";
    let animationFrameId: number;
    let isRespawning = false;

    // Head-Tracking State
    let isCalibrated = true;
    let currentAngles = { pitch: 0, yaw: 0, roll: 0 };
    let offsetAngles = { pitch: 0, yaw: 0, roll: 0 };
    let controls = {
        forward: 0,
        backward: 0,
        side: 0,
        jump: false,
        crouch: false,
        pitch: 0,
        roll: 0,
    };
    let isJustRecorded = false;

    // Phase 38: Performance state
    let frameCounter = 0;
    let winWidth = 800; // Default for SSR
    let winHeight = 600;

    // Smoother (Alpha 0.2)
    const landmarkSmoother = new LandmarkSmoother(0.2);

    // Game State
    let gameState = {
        pos: { x: 0, y: 0 },
        vel: { x: 0, y: 0 },
        angle: 0,
        collisionActive: false,
        lightOffset: { x: 0, y: 0 },
        sentinel: { pos: { x: 0, y: 0 }, mode: "patrol" as "patrol" },
        map: [] as number[][],
        goal: { x: 0, y: 0 },
        stage: 1,
        isCaught: false,
        isWin: false,
        isGameOver: false,
        particles: [] as any[],
        shakeIntensity: 0,
        scene: "TITLE" as "TITLE" | "PLAYING",
    };

    // Phase 39: Title Glow Logic
    $: titleDist = Math.sqrt(
        Math.pow(gameState.lightOffset.x, 2) +
            Math.pow(gameState.lightOffset.y, 2),
    );
    $: titleGlow = Math.max(0, 1 - titleDist / 400);

    $: if (gameState.isGameOver) {
        setTimeout(() => {
            if (gameState.isGameOver) {
                isRespawning = true;
                setTimeout(() => {
                    gameEngine.reset();
                    setTimeout(() => {
                        isRespawning = false;
                    }, 500);
                }, 1500);
            }
        }, 3000);
    }

    gameEngine.subscribe((state) => {
        gameState = state;
    });

    calibrationManager.subscribe((state) => {
        isCalibrated = state.isCalibrated;
        currentAngles = state.currentAngles;
        offsetAngles = state.offsetAngles;
        controls = state.controls;
        isJustRecorded = state.isJustRecorded;
    });

    onMount(async () => {
        loadingStatus = "Loading MediaPipe 3D...";
        try {
            if (browser) {
                winWidth = window.innerWidth;
                winHeight = window.innerHeight;
                window.addEventListener("resize", () => {
                    winWidth = window.innerWidth;
                    winHeight = window.innerHeight;
                });
            }
            await faceDetector.load((msg) => (loadingStatus = msg));
            loadingStatus = "Camera Setup...";
            await setupCameraWithRetry(3);

            isModelLoaded = true;
            loadingStatus = "AI Ready (Phase 38 - Optimized)";
            loop(); // Render loop
        } catch (e: any) {
            console.error("Init Failed:", e);
            loadingStatus = `Error: ${e.message}`;
        }
    });

    async function setupCameraWithRetry(retries: number) {
        let attempt = 0;
        while (attempt < retries) {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                });
                video.srcObject = stream;
                await new Promise<void>(
                    (resolve) => (video.onloadeddata = () => resolve()),
                );
                await video.play();
                return;
            } catch (e) {
                console.warn(`Camera retry ${attempt + 1}...`, e);
                attempt++;
                if (attempt >= retries) throw new Error("Camera failed.");
                await new Promise((r) => setTimeout(r, 1000));
            }
        }
    }

    onDestroy(() => {
        if (animationFrameId) cancelAnimationFrame(animationFrameId);
        if (stream) stream.getTracks().forEach((track) => track.stop());
    });

    function loop() {
        // Phase 38: Decoupled Logic
        // 1. Update Game Engine at 60fps
        gameEngine.tick({
            forward: controls.forward,
            backward: controls.backward,
            side: controls.side,
            pitch: currentAngles.pitch - offsetAngles.pitch,
            yaw: currentAngles.yaw - offsetAngles.yaw,
        });

        // 2. AI side-effect (Frame skip 1/2)
        if (video && video.readyState >= 2 && isModelLoaded) {
            frameCounter++;
            if (frameCounter % 2 === 0) {
                runAI();
            }
        }

        drawStarfield();
        animationFrameId = requestAnimationFrame(loop);
    }

    // Phase 41: Starfield Animation
    let stars = Array.from({ length: 150 }, () => ({
        x: (Math.random() - 0.5) * 2000,
        y: (Math.random() - 0.5) * 2000,
        z: Math.random() * 2000,
    }));

    function drawStarfield() {
        if (!starCanvas) return;
        const ctx = starCanvas.getContext("2d");
        if (!ctx) return;

        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, starCanvas.width, starCanvas.height);

        const centerX = starCanvas.width / 2;
        const centerY = starCanvas.height / 2;

        const lx = gameState.lightOffset.x * 0.2;
        const ly = gameState.lightOffset.y * 0.2;

        const throttle = controls.forward - controls.backward;
        const speedMultiplier = 1 + Math.abs(throttle) * 4; // Phase 48: More intense speed shift

        ctx.strokeStyle = "rgba(255, 232, 31, 0.4)"; // Phase 49: Muted Gold lines
        ctx.lineWidth = 1; // Phase 49: Thinner lines

        stars.forEach((s) => {
            // Radial Hyperspace Logic
            const prevZ = s.z;
            s.z -= 20 * speedMultiplier;
            if (s.z <= 0) {
                s.z = 2000;
                s.x = (Math.random() - 0.5) * 2000;
                s.y = (Math.random() - 0.5) * 2000;
            }

            const scale = 400 / s.z;
            const px = centerX + (s.x - lx) * scale;
            const py = centerY + (s.y - ly) * scale;

            const prevScale = 400 / prevZ;
            const ppx = centerX + (s.x - lx) * prevScale;
            const ppy = centerY + (s.y - ly) * prevScale;

            if (
                px >= 0 &&
                px <= starCanvas.width &&
                py >= 0 &&
                py <= starCanvas.height
            ) {
                const alpha = (1 - s.z / 2000) * 0.6;
                ctx.globalAlpha = alpha;

                // Draw as a line (Hyperspace streak)
                ctx.beginPath();
                ctx.moveTo(ppx, ppy);
                ctx.lineTo(px, py);
                ctx.stroke();
            }
        });
        ctx.globalAlpha = 1;
    }

    function runAI() {
        const results = faceDetector.detect(video, performance.now());
        if (results && results.length > 0) {
            let landmarks = results as Point3D[];
            if (landmarks && landmarks.length >= 478) {
                landmarks = landmarkSmoother.smooth(landmarks);
                const basis = FaceGeometry.computeFaceBasis(landmarks);
                if (basis) {
                    const angles = {
                        pitch: basis.z.y,
                        yaw: basis.z.x,
                        roll: basis.x.y,
                    };
                    calibrationManager.updateAngles(angles);
                    drawDebug(landmarks, basis, { x: 0.5, y: 0.5, z: 0 });
                }
            }
        } else {
            const ctx = canvas.getContext("2d");
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    function drawDebug(landmarks: Point3D[], basis: any, iris: Point3D) {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Phase 22: Draw ALL 478 landmarks (subtle background)
        ctx.fillStyle = "rgba(100, 200, 255, 0.06)";
        for (let i = 0; i < landmarks.length; i++) {
            const p = landmarks[i];
            ctx.beginPath();
            ctx.arc(
                p.x * canvas.width,
                p.y * canvas.height,
                0.5,
                0,
                2 * Math.PI,
            );
            ctx.fill();
        }

        // Highlight key structural landmarks
        // Forehead (10) - Red
        const forehead = landmarks[10];
        ctx.fillStyle = "rgba(255, 80, 80, 0.6)";
        ctx.beginPath();
        ctx.arc(
            forehead.x * canvas.width,
            forehead.y * canvas.height,
            3,
            0,
            2 * Math.PI,
        );
        ctx.fill();

        // Chin (152) - Green
        const chin = landmarks[152];
        ctx.fillStyle = "rgba(80, 255, 80, 0.6)";
        ctx.beginPath();
        ctx.arc(
            chin.x * canvas.width,
            chin.y * canvas.height,
            3,
            0,
            2 * Math.PI,
        );
        ctx.fill();

        // Eye corners (33, 263) - Yellow
        ctx.fillStyle = "rgba(255, 255, 80, 0.6)";
        [landmarks[33], landmarks[263]].forEach((p) => {
            ctx.beginPath();
            ctx.arc(p.x * canvas.width, p.y * canvas.height, 3, 0, 2 * Math.PI);
            ctx.fill();
        });

        // Iris landmarks (468-477) - Bright Cyan
        ctx.fillStyle = "rgba(0, 200, 255, 0.7)";
        for (let i = 468; i <= 477; i++) {
            if (landmarks[i]) {
                ctx.beginPath();
                ctx.arc(
                    landmarks[i].x * canvas.width,
                    landmarks[i].y * canvas.height,
                    2,
                    0,
                    2 * Math.PI,
                );
                ctx.fill();
            }
        }

        // Iris center (calculated) - Cyan with ring
        ctx.strokeStyle = "#00ffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(
            iris.x * canvas.width,
            iris.y * canvas.height,
            5,
            0,
            2 * Math.PI,
        );
        ctx.stroke();
        ctx.fillStyle = "#00ffff";
        ctx.beginPath();
        ctx.arc(
            iris.x * canvas.width,
            iris.y * canvas.height,
            2,
            0,
            2 * Math.PI,
        );
        ctx.fill();

        // Face Basis Axes (RGB = XYZ)
        const origin = basis.origin;
        const ox = origin.x * canvas.width;
        const oy = origin.y * canvas.height;
        const axisScale = 60;

        // X-axis (Right) - RED
        ctx.strokeStyle = "rgba(255, 50, 50, 0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + basis.x.x * axisScale, oy + basis.x.y * axisScale);
        ctx.stroke();

        // Y-axis (Down) - GREEN
        ctx.strokeStyle = "rgba(50, 255, 50, 0.8)";
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + basis.y.x * axisScale, oy + basis.y.y * axisScale);
        ctx.stroke();

        // Z-axis (Forward) - BLUE
        ctx.strokeStyle = "rgba(50, 50, 255, 0.8)";
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + basis.z.x * axisScale, oy + basis.z.y * axisScale);
        ctx.stroke();

        // Origin point (white)
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(ox, oy, 4, 0, 2 * Math.PI);
        ctx.fill();
    }

    function handleKeydown(e: any) {
        if (!isModelLoaded) return;
        const code = e.code;

        if (code === "KeyR") {
            if (gameState.scene === "TITLE") {
                calibrationManager.resetCenter(currentAngles);
                gameEngine.startGame();
                loadingStatus = "Stealth Active!";
            } else if (gameState.isGameOver || gameState.isWin) {
                // Phase 47: Procedural Retry (Fresh Map) + Center Reset
                calibrationManager.resetCenter(currentAngles);
                gameEngine.reset();
                loadingStatus = "Shadow Link Stabilized";
                setTimeout(() => (loadingStatus = "Infiltration Active"), 1000);
            }
        }
        if (code === "KeyT" && gameState.isGameOver) {
            // Phase 47: Return to Title
            gameEngine.resetToTitle();
            loadingStatus = "Connection Terminated";
        }
    }

    function recalibrate() {
        calibrationManager.reset();
    }
</script>

<svelte:window on:keydown={handleKeydown} />

{#if browser}
    <div
        class="relative w-screen h-screen bg-black overflow-hidden cursor-none font-sans select-none"
        style="transform: translate({(Math.random() - 0.5) *
            gameState.shakeIntensity}px, {(Math.random() - 0.5) *
            gameState.shakeIntensity}px)"
    >
        <!-- Phase 41: Starfield Background -->
        <canvas
            bind:this={starCanvas}
            width={winWidth}
            height={winHeight}
            class="absolute inset-0 z-0 pointer-events-none"
        ></canvas>

        <!-- Phase 48: Title Screen Refresh -->
        {#if gameState.scene === "TITLE"}
            <div
                class="absolute inset-0 flex flex-col items-center justify-center z-[2000] bg-black/40 backdrop-blur-[2px]"
            >
                <!-- Opening Crawl Style Perspective -->
                <div
                    class="mb-20 transform [transform-style:preserve-3d] [perspective:300px] rotate-x-[25deg] flex flex-col items-center"
                >
                    <p
                        class="text-[10px] text-[#FFE81F]/30 uppercase tracking-[1em] mb-4"
                    >
                        A Face-Controlled Exploration
                    </p>
                    <div class="relative group">
                        <h1
                            class="text-7xl md:text-9xl font-black tracking-tighter italic text-[#FFE81F] mb-0 transition-all duration-300 uppercase animate-sf-glow"
                            style="font-family: 'Arial Black', Impact, sans-serif;"
                        >
                            FACE DUNGEON
                        </h1>
                    </div>
                    <p
                        class="text-[12px] font-bold uppercase tracking-[0.4em] text-[#FFE81F]/60 mt-4"
                    >
                        NAVIGATE THE DARKNESS WITH YOUR FACE
                    </p>
                </div>

                {#if isModelLoaded}
                    <div
                        class="text-2xl font-black text-[#FFE81F] animate-sf-pulse flex items-center gap-4 uppercase italic tracking-tighter"
                    >
                        <span class="text-yellow-500/50"> [ </span>
                        <span>PRESS [R] TO START</span>
                        <span class="text-yellow-500/50"> ] </span>
                    </div>
                {:else}
                    <div class="flex flex-col items-center gap-4">
                        <div
                            class="w-12 h-1 h-0.5 bg-cyan-900 rounded-full overflow-hidden"
                        >
                            <div
                                class="w-1/2 h-full bg-cyan-400 animate-[loading_1s_infinite]"
                            ></div>
                        </div>
                        <div
                            class="text-cyan-500/50 text-xs tracking-widest uppercase"
                        >
                            {loadingStatus}
                        </div>
                    </div>
                {/if}
            </div>
        {/if}

        <!-- Phase 34: Maze Map Rendering -->
        <div
            class="absolute inset-0 z-0 bg-[#0a0a15] transition-opacity duration-1000"
            style="opacity: {gameState.scene === 'TITLE' ? 0.3 : 1}"
        >
            <div
                class="relative w-full h-full transform transition-transform duration-75 origin-center"
                style="transform: translate({-gameState.pos.x +
                    400}px, {-gameState.pos.y + 300}px)"
            >
                {#if gameState.map}
                    {#each gameState.map as row, y}
                        {#each row as cell, x}
                            {#if cell === 1}
                                <div
                                    class="absolute bg-[#1a1a3a] border border-[#2a2a5a]/50"
                                    style="left: {x * CELL_SIZE}px; top: {y *
                                        CELL_SIZE}px; width: {CELL_SIZE}px; height: {CELL_SIZE}px;"
                                ></div>
                            {:else}
                                <div
                                    class="absolute bg-[#050510]"
                                    style="left: {x * CELL_SIZE}px; top: {y *
                                        CELL_SIZE}px; width: {CELL_SIZE}px; height: {CELL_SIZE}px;"
                                ></div>
                            {/if}
                        {/each}
                    {/each}
                {/if}

                <!-- Phase 46: Goal Portal -->
                {#if gameState.map && gameState.goal}
                    <div
                        class="absolute flex items-center justify-center"
                        style="left: {gameState.goal.x *
                            CELL_SIZE}px; top: {gameState.goal.y *
                            CELL_SIZE}px; width: {CELL_SIZE}px; height: {CELL_SIZE}px;"
                    >
                        <!-- Portal Halo -->
                        <div
                            class="w-16 h-16 rounded-full border-4 border-[#FFE81F]/30 bg-[#FFE81F]/10 animate-pulse shadow-[0_0_50px_rgba(255,232,31,0.4)]"
                        ></div>
                        <!-- Core -->
                        <div
                            class="absolute w-6 h-6 bg-white rounded-full shadow-[0_0_20px_white]"
                        ></div>
                        <!-- Label -->
                        <div
                            class="absolute -top-6 text-[10px] font-bold text-[#FFE81F] tracking-widest uppercase"
                        >
                            Escape
                        </div>
                    </div>
                {/if}

                <!-- Character Avatar -->
                <div
                    class="absolute w-8 h-8 z-10"
                    style="left: {gameState.pos.x}px; top: {gameState.pos
                        .y}px; transform: translate(-50%, -50%) rotate({gameState.angle}rad);"
                >
                    <div
                        class="w-full h-full bg-cyan-500 shadow-[0_0_20px_cyan] rounded-sm relative"
                        style="opacity: {gameState.isGameOver ? 0 : 1}"
                    >
                        <!-- Front marker -->
                        <div
                            class="absolute top-0 left-1/2 -translate-x-1/2 w-1 h-2 bg-white"
                        ></div>
                    </div>
                </div>

                <!-- Phase 36: Explosion Particles -->
                {#each gameState.particles as p}
                    <div
                        class="absolute w-1 h-1 rounded-full z-[100]"
                        style="left: {p.x}px; top: {p.y}px; background: {p.color}; opacity: {p.life}; box-shadow: 0 0 5px {p.color};"
                    ></div>
                {/each}

                <!-- Sentinel Enemy -->
                <div
                    class="absolute w-12 h-12 z-[15]"
                    style="left: {gameState.sentinel.pos.x}px; top: {gameState
                        .sentinel.pos.y}px; transform: translate(-50%, -50%);"
                >
                    <div
                        class="w-full h-full rounded-full border-2 border-yellow-500 bg-yellow-900/20 animate-pulse flex items-center justify-center"
                    >
                        <div class="w-2 h-2 rounded-full bg-yellow-500"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Phase 34: Shadow Overlay & Spotlight -->
        <div
            class="absolute inset-0 z-[500] pointer-events-none overflow-hidden"
        >
            <div
                class="w-full h-full bg-black/95"
                style="mask-image: radial-gradient(circle at {50 +
                    (gameState.lightOffset.x / (winWidth || 800)) * 100}% {50 +
                    (gameState.lightOffset.y / (winHeight || 600)) *
                        100}%, transparent 120px, rgba(0,0,0,0.5) 250px, black 450px); 
                                -webkit-mask-image: radial-gradient(circle at {400 +
                    gameState.lightOffset.x}px {300 +
                    gameState.lightOffset
                        .y}px, transparent 120px, rgba(0,0,0,0.5) 250px, black 450px);"
            ></div>
        </div>

        <!-- Vector Dashboard Hidden Ph42 -->
        {#if false}
            <svg class="w-full h-full opacity-60 relative z-[1000]">
                <defs>
                    <filter id="railGlow">
                        <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                        <feMerge>
                            <feMergeNode in="coloredBlur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>

                {#if isModelLoaded}
                    {@const relPitch = currentAngles.pitch - offsetAngles.pitch}
                    {@const relYaw = currentAngles.yaw - offsetAngles.yaw}

                    <g
                        transform="translate({50 + relYaw * 150}, {50 +
                            relPitch * 150})"
                    >
                        <circle
                            cx="0"
                            cy="0"
                            r="20"
                            fill="none"
                            stroke="cyan"
                            stroke-width="1"
                            stroke-dasharray="4"
                            class="animate-spin-slow"
                        />
                        <text
                            x={r.x + Math.sin(r.angle + Math.PI / 2) * 50}
                            y={r.y - Math.cos(r.angle + Math.PI / 2) * 50}
                            fill="#FFE81F"
                            font-size="20"
                            font-family="monospace"
                            opacity="0.6"
                            text-anchor="middle"
                        >
                            {r.label}
                        </text>
                        <circle
                            cx="0"
                            cy="0"
                            r="5"
                            fill="cyan"
                            filter="url(#railGlow)"
                        />
                        <line
                            x1="0"
                            y1="0"
                            x2={-relYaw * 40}
                            y2={-relPitch * 40}
                            stroke="rgba(0,255,255,0.2)"
                            stroke-width="1"
                        />
                    </g>
                    <text
                        x="50%"
                        y="95%"
                        fill="white"
                        font-size="10"
                        text-anchor="middle"
                        font-family="monospace"
                        opacity="0.3"
                    >
                        {gameState.collisionActive
                            ? "COLLISION DETECTED"
                            : "SHADOW DRIVER ENGINE ACTIVE"}
                    </text>
                {/if}
            </svg>
        {/if}

        <!-- Hybrid Dashboard Hidden Ph42 -->
        {#if false}
            <div
                class="absolute inset-0 pointer-events-none flex flex-col items-center justify-center"
            >
                <!-- Accelerator Bar (Vertical) -->
                <div
                    class="relative w-8 h-64 bg-gray-900/50 border border-gray-700 rounded-full overflow-hidden"
                >
                    <!-- Forward (Upward in bar) -->
                    <div
                        class="absolute bottom-1/2 left-0 right-0 bg-gradient-to-t from-[#FFE81F]/60 to-[#FFE81F] transition-all duration-75"
                        style="height: {controls.forward * 50}%"
                    ></div>
                    <!-- Backward (Downward in bar) -->
                    <div
                        class="absolute top-1/2 left-0 right-0 bg-gradient-to-b from-[#FFE81F]/40 to-[#FFE81F]/20 transition-all duration-75"
                        style="height: {controls.backward * 50}%"
                    ></div>
                    <!-- Deadzone Center Line -->
                    <div
                        class="absolute top-1/2 left-0 right-0 h-[2px] bg-white/40 z-10"
                    ></div>

                    <div
                        class="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white/20 select-none uppercase tracking-tighter"
                    >
                        <div class="rotate-90">POWER</div>
                    </div>
                </div>
            </div>
        {/if}

        <!-- Noise Gauge Removed Ph42 -->

        <!-- Phase 35: Caught/GameOver Overlay -->
        <!-- Phase 47: Unified Game Over Overlay (Choice-Based) -->
        {#if gameState.isGameOver && !gameState.isWin && gameState.particles.length === 0}
            <div
                class="absolute inset-0 z-[20000] bg-black/80 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center"
            >
                <div class="relative mb-12">
                    <div
                        class="text-7xl font-black text-red-500 italic tracking-tighter drop-shadow-[0_0_30px_rgba(239,68,68,0.5)] uppercase"
                    >
                        Sync Lost
                    </div>
                </div>

                <div class="flex flex-col gap-6 w-full max-w-xs">
                    <!-- RETRY Choice -->
                    <button
                        on:click={() => handleKeydown({ code: "KeyR" })}
                        class="group relative flex items-center justify-between px-6 py-4 bg-[#FFE81F]/10 border border-[#FFE81F]/40 rounded-sm hover:bg-[#FFE81F] hover:text-black transition-all duration-300 overflow-hidden"
                    >
                        <span
                            class="text-xl font-black uppercase tracking-tighter italic"
                            >Retry</span
                        >
                        <span
                            class="font-mono text-xs opacity-60 group-hover:opacity-100"
                            >[R]</span
                        >
                    </button>

                    <!-- TITLE Choice -->
                    <button
                        on:click={() => handleKeydown({ code: "KeyT" })}
                        class="group relative flex items-center justify-between px-6 py-4 bg-[#FFE81F]/5 border border-[#FFE81F]/20 rounded-sm hover:bg-[#FFE81F] hover:text-black transition-all duration-300"
                    >
                        <span
                            class="text-xl font-black uppercase tracking-tighter italic"
                            >Title</span
                        >
                        <span
                            class="font-mono text-xs opacity-60 group-hover:opacity-100"
                            >[T]</span
                        >
                    </button>
                </div>

                <div
                    class="mt-16 font-mono text-[8px] text-cyan-500/30 uppercase tracking-[0.5em]"
                >
                    Terminal Status: Critical Failure / Stage {gameState.stage}
                </div>
            </div>
        {/if}

        <!-- Phase 46: Stage Clear Overlay -->
        {#if gameState.isWin}
            <div
                class="absolute inset-0 z-[20001] bg-black/80 backdrop-blur-xl flex flex-col items-center justify-center p-8"
            >
                <div
                    class="text-6xl font-black text-[#FFE81F] animate-bounce tracking-tighter drop-shadow-[0_0_20px_rgba(255,232,31,0.8)]"
                >
                    LEVEL CLEAR
                </div>
                <div
                    class="mt-2 text-[#FFE81F]/80 text-xl uppercase tracking-widest font-bold"
                >
                    Stage {gameState.stage} Synchronized
                </div>
                <!-- Mini Stats Decoration -->
                <div class="mt-8 flex gap-4">
                    <div
                        class="h-1 w-32 bg-[#FFE81F]/20 rounded-full overflow-hidden"
                    >
                        <div
                            class="h-full bg-[#FFE81F] animate-[pulse_1s_infinite]"
                        ></div>
                    </div>
                </div>

                <button
                    on:click={() => gameEngine.reset()}
                    class="mt-12 px-12 py-3 bg-[#FFE81F] text-black font-black rounded uppercase tracking-tighter hover:bg-white transition-all transform hover:scale-105 shadow-[0_0_30px_rgba(255,232,31,0.6)]"
                >
                    Next Stage
                </button>
            </div>
        {/if}

        <!-- Camera -->
        <div
            class="absolute bottom-4 right-4 w-48 h-36 opacity-30 hover:opacity-100 transition-opacity z-10 border border-gray-700 {gameState.scene !==
            'PLAYING'
                ? 'hidden'
                : ''}"
        >
            <video
                bind:this={video}
                class="w-full h-full object-cover transform scale-x-[-1]"
                playsinline
                muted
            ></video>
            <canvas
                bind:this={canvas}
                class="absolute top-0 left-0 w-full h-full transform scale-x-[-1]"
            ></canvas>
        </div>

        <!-- Debug UI Hidden Ph42 -->
        {#if false}
            <div
                class="absolute bottom-4 left-4 text-xs font-mono text-gray-400 z-50 pointer-events-none bg-black/50 p-2 rounded"
            >
                <div class="font-bold text-cyan-400 mb-1">
                    ⚡ Hybrid Dashboard (Ph29)
                </div>
                <div class="grid grid-cols-2 gap-x-4">
                    <span>Yaw (Steer):</span>
                    <span class="text-cyan-400"
                        >{(controls.side * 100).toFixed(0)}%</span
                    >
                    <span>Pitch (Power):</span>
                    <span class="text-green-400"
                        >{(
                            (controls.forward || -controls.backward) * 100
                        ).toFixed(0)}%</span
                    >
                    <span>Angles:</span>
                    <span class="text-blue-400 text-[0.6rem]">
                        P:{(currentAngles.pitch - offsetAngles.pitch).toFixed(
                            2,
                        )}
                        Y:{(currentAngles.yaw - offsetAngles.yaw).toFixed(2)}
                    </span>
                </div>
            </div>
        {/if}

        <!-- Direction Overlay Hidden Ph42 -->
        {#if false}
            <div
                class="absolute top-4 left-4 text-xl font-bold font-mono text-cyan-400/80 z-50 pointer-events-none drop-shadow-md"
            >
                HEAD CONTROL: {controls.forward > 0
                    ? "FORWARD"
                    : controls.backward > 0
                      ? "BACKWARD"
                      : "STOPPED"}
            </div>
        {/if}

        <!-- Reset Button -->
        {#if gameState.scene === "PLAYING"}
            <div
                class="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-[5000]"
            >
                <button
                    class="bg-gray-800/80 text-white px-6 py-2 rounded hover:bg-gray-700 border border-gray-600 text-sm uppercase tracking-widest font-bold"
                    on:click={() => handleKeydown({ code: "KeyR" })}
                >
                    RESET CENTER (R)
                </button>
            </div>
        {/if}

        <!-- Loading Overlay -->
        {#if !isModelLoaded}
            <div
                class="absolute inset-0 z-[10000] flex flex-col items-center justify-center bg-black text-white gap-4"
            >
                <div class="text-2xl font-bold animate-pulse text-cyan-500">
                    System Initializing...
                </div>
                <div class="text-sm text-gray-400 font-mono">
                    {loadingStatus}
                </div>
            </div>
        {/if}

        <!-- Visual Info -->
        {#if gameState.scene === "PLAYING" && !controls.forward && !controls.backward && !controls.side}
            <div
                class="absolute top-[65%] left-1/2 transform -translate-x-1/2 text-white bg-black/80 p-4 rounded-lg text-center z-[9000] border border-cyan-800 text-xs uppercase tracking-widest opacity-50"
            >
                Look Straight and Press <span
                    class="bg-gray-700 px-2 rounded text-cyan-400">R</span
                > to Zero
            </div>
        {/if}

        <!-- Phase 41: Blackout Transition -->
        <div
            class="absolute inset-0 bg-black z-[30000] pointer-events-none transition-opacity duration-1000"
            style="opacity: {isRespawning ? 1 : 0}"
        ></div>

        <!-- Phase 44: Temporary Debug Overlay -->
        {#if gameState.scene === "PLAYING"}
            <div
                class="absolute top-4 right-4 bg-black/60 border border-[#FFE81F]/30 p-2 rounded font-mono text-[10px] text-[#FFE81F] z-[40000] flex flex-col gap-1 pointer-events-none"
            >
                <div class="font-bold text-[#FFE81F] mb-1">
                    ⚡ Gold Terminal
                </div>
                <div class="grid grid-cols-2 gap-x-4">
                    <span>Yaw (Steer):</span>
                    <span class="text-[#FFE81F]"
                        >{(controls.side * 100).toFixed(0)}%</span
                    >
                    <span>Pitch (Power):</span>
                    <span class="text-[#FFE81F]"
                        >{(
                            (controls.forward || -controls.backward) * 100
                        ).toFixed(0)}%</span
                    >
                    <span>Collision:</span>
                    <span
                        class={gameState.collisionActive
                            ? "text-[#FFE81F] animate-pulse"
                            : "text-gray-600"}
                        >{gameState.collisionActive ? "TRUE" : "FALSE"}</span
                    >
                </div>
                <div class="flex justify-between gap-4">
                    <span>NORM YAW:</span>
                    <span class="text-white"
                        >{(currentAngles.yaw - offsetAngles.yaw).toFixed(
                            3,
                        )}</span
                    >
                </div>
                <div class="flex justify-between gap-4">
                    <span>NORM PITCH:</span>
                    <span class="text-white"
                        >{(currentAngles.pitch - offsetAngles.pitch).toFixed(
                            3,
                        )}</span
                    >
                </div>
                <div class="flex justify-between gap-4">
                    <span>THROTTLE:</span>
                    <span class="text-[#FFE81F]"
                        >{(controls.forward || -controls.backward).toFixed(
                            2,
                        )}</span
                    >
                </div>
                <div
                    class="mt-2 pt-2 border-t border-[#FFE81F]/30 flex justify-between gap-4"
                >
                    <span>STAGE:</span>
                    <span class="text-[#FFE81F]">{gameState.stage}</span>
                </div>
            </div>
        {/if}
    </div>
{/if}

<style>
    @keyframes blink {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0.2;
        }
    }

    @keyframes loading {
        0% {
            transform: translateX(-100%);
        }
        100% {
            transform: translateX(200%);
        }
    }

    @keyframes glow {
        0%,
        100% {
            filter: drop-shadow(0 0 10px rgba(34, 211, 238, 0.4));
        }
        50% {
            filter: drop-shadow(0 0 25px rgba(34, 211, 238, 0.8));
        }
    }

    /* Transition for Title Shine */
    h1 {
        text-shadow: 0 0 10px rgba(34, 211, 238, 0.4);
    }
    /* Phase 48: SF UI Animations */
    @keyframes sf-pulse {
        0%,
        100% {
            opacity: 0.3;
        }
        50% {
            opacity: 1;
        }
    }
    @keyframes sf-glow {
        0%,
        100% {
            filter: drop-shadow(0 0 8px #ffe81f);
        }
        50% {
            filter: drop-shadow(0 0 15px #ffe81f);
        }
    }
    .animate-sf-pulse {
        animation: sf-pulse 1s infinite ease-in-out;
    }
    .animate-sf-glow {
        animation: sf-glow 2s infinite ease-in-out;
    }
</style>
