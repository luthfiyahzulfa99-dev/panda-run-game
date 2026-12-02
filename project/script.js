(() => {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const board = $("board");
    const area = $("area");
    const panda = $("dino");

    const scoreEl = $("score");
    const pointsEl = $("points");
    const coinEl = $("coin");
    const livesEl = $("lives");

    const startScreen = $("start-screen");
    const pauseScreen = $("pause-screen");
    const gameOverScreen = $("game-over");
    const pauseButton = $("pause-button");

    const backgrounds = [
        "url('images/background/bg-cloud.png')",
        "url('images/background/bg-sunset.png')",
        "url('images/background/bg-rain.png')",
        "url('images/background/bg-night.png')"
    ];
    const BEST_KEY = "pandaRunBestScore";

    let gameState = "ready"; // ready, running, paused, over
    let rafId = 0;
    let lastTime = 0;
    let elapsed = 0;
    let distance = 0;
    let score = 0;
    let coins = 0;
    let bonusPoints = 0;
    let lives = 3;
    let speed = 330;
    let spawnClock = 0;
    let nextSpawn = 1.35;
    let jumpHeight = 0;
    let jumpVelocity = 0;
    let isGrounded = true;
    let invulnerableUntil = 0;
    let shieldUntil = 0;
    let shieldActive = false;
    let objects = [];
    let toastTimer = null;

    const GRAVITY = 1800;
    const JUMP_POWER = 850;

    // SOUND EFFECTS: file MP3 disiapkan oleh pemilik project di folder audio/.
    // File suara sengaja tidak disertakan di paket update ini.
    function playSound(path, volume = 0.4) {
        try {
            const audio = new Audio(path);
            audio.volume = volume;
            audio.play().catch(() => {});
        } catch (_) {}
    }

    const runSound = new Audio("audio/run.mp3");
    runSound.loop = true;
    runSound.volume = 0.2;
    const bgMusic = new Audio("audio/bgmusic.mp3");
    bgMusic.loop = true;
    bgMusic.volume = 0.28;

    function startGameSounds() {
        runSound.play().catch(() => {});
        bgMusic.play().catch(() => {});
    }
    function stopRunSound() { runSound.pause(); runSound.currentTime = 0; }
    function stopBgMusic() { bgMusic.pause(); bgMusic.currentTime = 0; }

    function showToast(message) {
        const toast = $("toast");
        toast.textContent = message;
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("show"), 1400);
    }

    function updateHud() {
        scoreEl.textContent = Math.floor(score).toLocaleString("id-ID");
        pointsEl.textContent = Math.floor(score + bonusPoints).toLocaleString("id-ID");
        coinEl.textContent = coins;
        livesEl.textContent = "❤️ ".repeat(lives).trim() + (lives < 3 ? " 🖤".repeat(3 - lives) : "");
        livesEl.setAttribute("aria-label", `${lives} dari 3 nyawa`);
    }

    function updateBackground() {
        const stage = Math.floor(score / 650) % backgrounds.length;
        board.style.backgroundImage = backgrounds[stage];
    }

    function removeAllObjects() {
        objects.forEach((obj) => obj.el.remove());
        objects = [];
        area.querySelectorAll(".explode-effect, .coin-spark, .shield-effect").forEach((el) => el.remove());
    }

    function resetGame() {
        cancelAnimationFrame(rafId);
        removeAllObjects();

        gameState = "running";
        stopRunSound();
        startGameSounds();
        lastTime = 0;
        elapsed = 0;
        distance = 0;
        score = 0;
        coins = 0;
        bonusPoints = 0;
        lives = 3;
        speed = 330;
        spawnClock = 0;
        nextSpawn = 1.65;
        jumpHeight = 0;
        jumpVelocity = 0;
        isGrounded = true;
        invulnerableUntil = 0;
        shieldUntil = 0;
        shieldActive = false;

        panda.style.transform = "translateY(0)";
        panda.classList.remove("jumping", "hurt", "invulnerable", "shielded", "freeze");
        board.style.backgroundPosition = "0px 0px";
        board.style.backgroundImage = backgrounds[0];

        startScreen.classList.add("hidden");
        pauseScreen.classList.add("hidden");
        gameOverScreen.classList.add("hidden");
        pauseButton.textContent = "Ⅱ PAUSE";

        updateHud();
        rafId = requestAnimationFrame(gameLoop);
    }

    function startGame() {
        if (gameState === "running") return;
        resetGame();
    }

    function pauseGame() {
        if (gameState !== "running") return;
        gameState = "paused";
        stopRunSound();
        bgMusic.pause();
        cancelAnimationFrame(rafId);
        pauseScreen.classList.remove("hidden");
        pauseButton.textContent = "▶ RESUME";
    }

    function resumeGame() {
        if (gameState !== "paused") return;
        gameState = "running";
        startGameSounds();
        pauseScreen.classList.add("hidden");
        pauseButton.textContent = "Ⅱ PAUSE";
        lastTime = 0;
        rafId = requestAnimationFrame(gameLoop);
    }

    function finishGame() {
        if (gameState === "over") return;
        gameState = "over";
        stopRunSound();
        stopBgMusic();
        cancelAnimationFrame(rafId);
        panda.classList.add("freeze");

        const best = Math.max(Number(localStorage.getItem(BEST_KEY) || 0), Math.floor(score));
        localStorage.setItem(BEST_KEY, String(best));

        $("final_score").textContent = Math.floor(score).toLocaleString("id-ID");
        $("final_points").textContent = Math.floor(score + bonusPoints).toLocaleString("id-ID");
        $("best_score").textContent = best.toLocaleString("id-ID");
        gameOverScreen.classList.remove("hidden");
        playSound("audio/gameover.mp3", 0.45);
    }

    function jump() {
        if (gameState === "ready") {
            resetGame();
        }
        if (gameState !== "running" || !isGrounded) return;

        isGrounded = false;
        jumpHeight = 1;
        jumpVelocity = JUMP_POWER;
        panda.classList.add("jumping");
        panda.style.transform = "translate3d(0, -1px, 0)";
        playSound("audio/jump.mp3", 0.3);
    }

    function createObject(type, x, y = 0, visualClass = "") {
        const el = document.createElement("div");
        el.className = type + (visualClass ? ` ${visualClass}` : "");
        if (type === "coin-sprite") {
            const coinLooks = ["coin-panda", "coin-bamboo", "coin-paw", "coin-heart"];
            const look = coinLooks[Math.floor(Math.random() * coinLooks.length)];
            el.classList.add(look);
            el.setAttribute("aria-label", look.replace("coin-", "Koin "));
        }
        el.style.left = `${x}px`;
        el.style.bottom = `${y}px`;
        area.appendChild(el);
        const obj = { type, el, x, y, removed: false };
        objects.push(obj);
        return obj;
    }

    function spawnObstacleGroup() {
        const startX = area.clientWidth + 90;
        const obstacleLooks = ["obstacle-bamboo", "obstacle-bamboo-tall", "obstacle-redbox", "obstacle-stump", "obstacle-rock"];
        const obstacleLook = obstacleLooks[Math.floor(Math.random() * obstacleLooks.length)];
        createObject("obstacle", startX, 0, obstacleLook);

        // Koin dapat membentuk pola rendah atau melengkung di atas rintangan.
        if (Math.random() < 0.58) {
            const amount = 3 + Math.floor(Math.random() * 3);
            const highPath = Math.random() < 0.5;
            for (let i = 0; i < amount; i++) {
                const y = highPath ? 90 + Math.sin((i / Math.max(1, amount - 1)) * Math.PI) * 42 : 24;
                createObject("coin-sprite", startX + 120 + i * 43, y);
            }
        }

        // Power-up pelindung muncul sesekali sebagai bonus.
        if (Math.random() < 0.17) {
            createObject("shield-orb", startX + 300, 110 + Math.random() * 35);
        }
    }

    function spawnFreeCoins() {
        const startX = area.clientWidth + 45;
        for (let i = 0; i < 4; i++) {
            createObject("coin-sprite", startX + i * 44, 45 + Math.sin(i * 0.8) * 25);
        }
    }

    function getPandaRect() {
        const r = panda.getBoundingClientRect();
        // Hitbox sedikit diperkecil supaya collision lebih adil.
        return { left: r.left + 18, right: r.right - 16, top: r.top + 18, bottom: r.bottom - 10 };
    }

    function getObjectRect(obj) {
        const r = obj.el.getBoundingClientRect();
        const pad = (obj.type === "coin-sprite" || obj.type === "shield-orb") ? 4 : 7;
        return { left: r.left + pad, right: r.right - pad, top: r.top + pad, bottom: r.bottom - pad };
    }

    function isOverlapping(a, b) {
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }

    function createEffect(className, x, y) {
        const effect = document.createElement("div");
        effect.className = className;
        effect.style.left = `${x}px`;
        effect.style.bottom = `${y}px`;
        area.appendChild(effect);
        effect.addEventListener("animationend", () => effect.remove(), { once: true });
    }

    function collectObject(obj) {
        obj.removed = true;
        obj.el.remove();

        if (obj.type === "coin-sprite") {
            coins += 1;
            bonusPoints += 10;
            playSound("audio/coin.mp3", 0.3);
            createEffect("coin-spark", obj.x, obj.y + 24);

            showToast("+10 POINT");
        } else if (obj.type === "shield-orb") {
            shieldActive = true;
            shieldUntil = elapsed + 5;
            panda.classList.add("shielded");
            bonusPoints += 20;
            showToast("SHIELD AKTIF 5 DETIK!");
        }
        updateHud();
    }

    function hitObstacle(obj) {
        if (elapsed < invulnerableUntil || gameState !== "running") return;

        if (shieldActive && elapsed < shieldUntil) {
            shieldActive = false;
            panda.classList.remove("shielded");
            invulnerableUntil = elapsed + 0.9;
            obj.removed = true;
            obj.el.remove();
            createEffect("explode-effect", obj.x, 45);
            showToast("SHIELD MENYELAMATKAN PANDA!");
            return;
        }

        lives -= 1;
        invulnerableUntil = elapsed + 1.5;
        panda.classList.add("hurt");
        setTimeout(() => panda.classList.remove("hurt"), 220);
        createEffect("explode-effect", obj.x, 45);
        playSound("audio/hit.mp3", 1.0);

        obj.removed = true;
        obj.el.remove();
        showToast(lives > 0 ? `TERKENA! SISA ${lives} NYAWA` : "NYAWA HABIS!");
        updateHud();

        if (lives <= 0) finishGame();
    }

    function gameLoop(timestamp) {
        if (gameState !== "running") return;
        if (!lastTime) lastTime = timestamp;
        const dt = Math.min((timestamp - lastTime) / 1000, 0.032);
        lastTime = timestamp;
        elapsed += dt;

        speed = Math.min(620, 330 + score * 0.12);
        distance += speed * dt;
        score = Math.floor(distance / 12);

        board.style.backgroundPosition = `${-distance * 0.45}px 0px`;
        updateBackground();

        // Lompatan memakai gravitasi dan delta time agar naik-turun halus.
        if (!isGrounded) {
            jumpVelocity -= GRAVITY * dt;
            jumpHeight += jumpVelocity * dt;
            if (jumpHeight <= 0) {
                jumpHeight = 0;
                jumpVelocity = 0;
                isGrounded = true;
                panda.classList.remove("jumping");
            }
            panda.style.transform = `translateY(${-jumpHeight}px)`;
        }

        panda.classList.toggle("invulnerable", elapsed < invulnerableUntil);
        if (shieldActive && elapsed >= shieldUntil) {
            shieldActive = false;
            panda.classList.remove("shielded");
        }

        spawnClock += dt;
        if (spawnClock >= nextSpawn) {
            spawnClock = 0;
            spawnObstacleGroup();
            nextSpawn = Math.max(1.35, 1.65 + Math.random() * 0.35 - (speed - 330) / 1800);
            if (Math.random() < 0.25) spawnFreeCoins();
        }

        const pandaRect = getPandaRect();
        for (const obj of objects) {
            if (obj.removed) continue;
            obj.x -= speed * dt;
            obj.el.style.left = `${obj.x}px`;

            if (isOverlapping(pandaRect, getObjectRect(obj))) {
                if (obj.type === "coin-sprite" || obj.type === "shield-orb") {
                    collectObject(obj);
                } else {
                    hitObstacle(obj);
                }
            }

            if (obj.x < -150) {
                obj.removed = true;
                obj.el.remove();
            }
        }

        objects = objects.filter((obj) => !obj.removed);
        updateHud();

        if (gameState === "running") rafId = requestAnimationFrame(gameLoop);
    }

    $("start-button").addEventListener("click", startGame);
    $("retry-button").addEventListener("click", startGame);
    $("resume-button").addEventListener("click", resumeGame);
    pauseButton.addEventListener("click", () => gameState === "paused" ? resumeGame() : pauseGame());
    $("mobile-jump").addEventListener("click", (event) => {
        event.preventDefault();
        jump();
    });

    window.addEventListener("keydown", (event) => {
        const jumpKey = event.code === "Space" || event.key === " " ||
            event.code === "ArrowUp" || event.key === "ArrowUp" ||
            event.key.toLowerCase() === "w";
        if (jumpKey) {
            event.preventDefault();
            if (event.repeat) return;
            jump();
        } else if (event.key === "Escape" || event.key.toLowerCase() === "p") {
            if (gameState === "running") pauseGame();
            else if (gameState === "paused") resumeGame();
        }
    });

    area.addEventListener("pointerdown", (event) => {
        if (event.target.closest("button")) return;
        event.preventDefault();
        jump();
    });

    $("best_score").textContent = Number(localStorage.getItem(BEST_KEY) || 0).toLocaleString("id-ID");
    updateHud();
})();