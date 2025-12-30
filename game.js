/* ==================================================
 * GAME OVERVIEW: Village Hide-and-Seek
 * 
 * A top-down hide-and-seek game set in an Indian village. Player must hide from
 * an AI seeker for 60 seconds to win. Features include:
 * - Movement system with walk/run/crouch speeds
 * - Hiding mechanic at designated spots
 * - Vision cone detection system with detection meter
 * - AI seeker with patrol behavior
 * - Edit mode for customizing game parameters and hiding spot positions
 * 
 * GAME STATE SHAPE: window.gameConfig = {
 *   seekerSpeed: number (0.5-2.0, multiplier),
 *   seekerVisionRange: number (300-800, pixels),
 *   seekerVisionAngle: number (30-120, degrees),
 *   detectionSpeed: number (0.5-3.0, multiplier),
 *   hideTime: number (5-20, seconds),
 *   survivalTime: number (30-120, seconds),
 *   hidingSpotCount: number (3-10),
 *   timeOfDay: string ('morning'|'afternoon'|'evening'),
 *   playerColor: string (hex color),
 *   hidingSpots: [{id, type, x, y, width, height, assetId}],
 *   seekerStart: {x, y}
 * }
 * ==================================================
 */

// ===== CONSTANTS =====
const CANVAS_WIDTH = 720;
const CANVAS_HEIGHT = 1280;
const WORLD_WIDTH = 1500;
const WORLD_HEIGHT = 1500;

const PLAYER_SIZE = 60;
const SEEKER_SIZE = 60;

const WALK_SPEED = 150;
const RUN_SPEED = 250;
const CROUCH_SPEED = 80;

const HIDING_SPOT_DETECTION_RANGE = 100;
const DETECTION_FILL_RATE = 20; // per second when visible
const DETECTION_DRAIN_RATE = 30; // per second when hidden

// ===== GLOBAL STATE =====
let canvas, ctx;
let assetCache = {};
let audioContext, audioBuffers = {};
let currentMode = 'play';
let isMobile = false;

// Game state
let gamePhase = 'countdown'; // 'countdown', 'playing', 'won', 'lost'
let countdownTimer = 10;
let survivalTimer = 60;
let detectionMeter = 0;

// Player state
let player = {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    vx: 0,
    vy: 0,
    angle: 0,
    state: 'idle', // 'idle', 'walking', 'running', 'crouching', 'hiding'
    currentHidingSpot: null,
    hideTimer: 0,
    maxHideTime: 5 // Maximum seconds to hide in one spot
};

// Seeker state
let seeker = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    state: 'idle',
    currentWaypointIndex: 0,
    waypointPauseTimer: 0
};

// Camera state
let camera = {
    x: 0,
    y: 0
};

// Input state
let keys = {};
let touches = {};
let joystick = {
    active: false,
    baseX: 0,
    baseY: 0,
    currentX: 0,
    currentY: 0,
    touchId: null
};

// Edit mode state
let selectedObject = null;
let dragOffset = {x: 0, y: 0};
let isDragging = false;

// Animation
let lastTime = performance.now();
let animationFrame = 0;

// UI Elements
let uiElements = {};

// ===== UTILITY FUNCTIONS =====

function distance(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
}

function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

// ===== UI HELPER FUNCTIONS =====

function initializeUIElements() {
    uiElements = {
        timerDisplay: document.getElementById('timerDisplay'),
        detectionMeterInner: document.getElementById('detectionMeterInner'),
        detectionLabel: document.getElementById('detectionLabel'),
        stateIndicator: document.getElementById('stateIndicator'),
        stateIcon: document.getElementById('stateIcon'),
        stateText: document.getElementById('stateText'),
        hideButton: document.getElementById('hideButton'),
        pauseButton: document.getElementById('pauseButton'),
        hidePrompt: document.getElementById('hidePrompt'),
        gameOverScreen: document.getElementById('gameOverScreen'),
        gameOverText: document.getElementById('gameOverText'),
        gameOverSubtext: document.getElementById('gameOverSubtext'),
        restartButton: document.getElementById('restartButton')
    };
}

function updateTimerDisplay() {
    if (gamePhase === 'countdown') {
        uiElements.timerDisplay.textContent = `Hide! ${Math.ceil(countdownTimer)}`;
    } else if (gamePhase === 'playing') {
        uiElements.timerDisplay.textContent = `${Math.ceil(survivalTimer)}s`;
    }
}

function updateDetectionMeter() {
    const percentage = Math.min(100, Math.max(0, detectionMeter));
    uiElements.detectionMeterInner.style.width = `${percentage}%`;

    // Add high alert animation when detection is high
    if (percentage > 70) {
        uiElements.detectionMeterInner.classList.add('high-alert');
    } else {
        uiElements.detectionMeterInner.classList.remove('high-alert');
    }
}

function updateStateIndicator() {
    if (gamePhase !== 'playing' || player.state === 'hiding') {
        uiElements.stateIndicator.classList.remove('visible');
        return;
    }

    uiElements.stateIndicator.classList.add('visible');

    const stateConfig = {
        'idle': {icon: '🧍', text: 'Standing'},
        'walking': {icon: '🚶', text: 'Walking'},
        'running': {icon: '🏃', text: 'Running'},
        'crouching': {icon: '🤫', text: 'Sneaking'}
    };

    const config = stateConfig[player.state] || stateConfig['idle'];
    uiElements.stateIcon.textContent = config.icon;
    uiElements.stateText.textContent = config.text;
}

function updateHidePrompt() {
    const nearestSpot = getNearestHidingSpot();
    const shouldShow = gamePhase === 'playing' &&
        player.state !== 'hiding' &&
        nearestSpot !== null &&
        !isMobile;

    if (shouldShow) {
        uiElements.hidePrompt.textContent = 'Press E to Hide';
        uiElements.hidePrompt.classList.add('visible');
    } else {
        uiElements.hidePrompt.classList.remove('visible');
    }
}

function updateHideButton() {
    if (!isMobile) {
        uiElements.hideButton.style.display = 'none';
        return;
    }

    const nearestSpot = getNearestHidingSpot();
    const shouldShow = gamePhase === 'playing' && nearestSpot !== null;

    if (shouldShow) {
        uiElements.hideButton.style.display = 'flex';
        if (player.state === 'hiding') {
            uiElements.hideButton.querySelector('.hide-icon').textContent = '👁️';
            uiElements.hideButton.querySelector('div:last-child').textContent = 'LEAVE';
        } else {
            uiElements.hideButton.querySelector('.hide-icon').textContent = '👁️';
            uiElements.hideButton.querySelector('div:last-child').textContent = 'HIDE';
        }
    } else {
        uiElements.hideButton.style.display = 'none';
    }
}

function showGameOverScreen(won) {
    uiElements.gameOverScreen.classList.add('visible');

    if (won) {
        uiElements.gameOverText.textContent = 'You Win!';
        uiElements.gameOverText.className = 'won';
        uiElements.gameOverSubtext.textContent = 'You survived!';
    } else {
        uiElements.gameOverText.textContent = 'Caught!';
        uiElements.gameOverText.className = 'lost';
        uiElements.gameOverSubtext.textContent = 'Better luck next time!';
    }
}

function hideGameOverScreen() {
    uiElements.gameOverScreen.classList.remove('visible');
}

// ===== ASSET LOADING =====

function preloadAssets() {
    return new Promise((resolve) => {
        const imageIds = [
            'player_idle', 'player_walk', 'player_run', 'player_crouch',
            'seeker_idle', 'seeker_walk',
            'village_well', 'haystack_large', 'market_stall', 'banyan_tree',
            'village_house', 'bush_cluster', 'bullock_cart', 'clay_pot',
            'ground_dirt', 'ground_grass',
            'hide_button_icon', 'pause_button_icon'
        ];

        const audioIds = [
            'background_music', 'countdown_tick', 'hide_sound',
            'footstep_grass', 'detection_alert', 'victory_sound', 'caught_sound'
        ];

        let loadedCount = 0;
        const totalAssets = imageIds.length + audioIds.length;

        // Load images
        imageIds.forEach(id => {
            const assetInfo = lib.getAsset(id);
            if (assetInfo) {
                const img = new Image();
                img.onload = () => {
                    loadedCount++;
                    if (loadedCount === totalAssets) resolve();
                };
                img.onerror = () => {
                    loadedCount++;
                    if (loadedCount === totalAssets) resolve();
                };
                img.src = assetInfo.url;
                assetCache[id] = {image: img, info: assetInfo};
            } else {
                loadedCount++;
                if (loadedCount === totalAssets) resolve();
            }
        });

        // Load audio
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        audioIds.forEach(id => {
            const assetInfo = lib.getAsset(id);
            if (assetInfo) {
                fetch(assetInfo.url)
                    .then(response => response.arrayBuffer())
                    .then(arrayBuffer => audioContext.decodeAudioData(arrayBuffer))
                    .then(audioBuffer => {
                        audioBuffers[id] = audioBuffer;
                        loadedCount++;
                        if (loadedCount === totalAssets) resolve();
                    })
                    .catch(() => {
                        loadedCount++;
                        if (loadedCount === totalAssets) resolve();
                    });
            } else {
                loadedCount++;
                if (loadedCount === totalAssets) resolve();
            }
        });
    });
}

function playSound(id, loop = false) {
    if (!audioBuffers[id]) return;

    const source = audioContext.createBufferSource();
    source.buffer = audioBuffers[id];
    source.loop = loop;

    const gainNode = audioContext.createGain();
    gainNode.gain.value = 0.5;

    source.connect(gainNode);
    gainNode.connect(audioContext.destination);
    source.start(0);

    return source;
}

// ===== INITIALIZATION =====

function initializeGameConfig() {
    if (!window.gameConfig) {
        window.gameConfig = {
            seekerSpeed: 1.0,
            seekerVisionRange: 500,
            seekerVisionAngle: 60,
            detectionSpeed: 3.0,
            hideTime: 10,
            survivalTime: 60,
            hidingSpotCount: 7,
            timeOfDay: 'afternoon',
            playerColor: '#2196F3',
            hidingSpots: [],
            seekerStart: {x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2}
        };
    }

    // Initialize hiding spots if empty
    if (window.gameConfig.hidingSpots.length === 0) {
        window.gameConfig.hidingSpots = [
            {id: 'well', type: 'well', x: 750, y: 750, width: 192, height: 192, assetId: 'village_well'},
            {id: 'hay1', type: 'haystack', x: 400, y: 300, width: 160, height: 160, assetId: 'haystack_large'},
            {id: 'hay2', type: 'haystack', x: 1100, y: 350, width: 160, height: 160, assetId: 'haystack_large'},
            {id: 'market', type: 'market', x: 1200, y: 750, width: 192, height: 192, assetId: 'market_stall'},
            {id: 'tree', type: 'tree', x: 750, y: 1200, width: 256, height: 256, assetId: 'banyan_tree'},
            {id: 'house', type: 'house', x: 300, y: 750, width: 224, height: 224, assetId: 'village_house'},
            {id: 'cart', type: 'cart', x: 400, y: 1100, width: 192, height: 160, assetId: 'bullock_cart'}
        ];
    }
}

function initializeGame() {
    // Reset game state
    gamePhase = 'countdown';
    countdownTimer = window.gameConfig.hideTime;
    survivalTimer = window.gameConfig.survivalTime;
    detectionMeter = 0;

    // Reset player
    player.x = WORLD_WIDTH / 2 + 200;
    player.y = WORLD_HEIGHT / 2 + 200;
    player.vx = 0;
    player.vy = 0;
    player.state = 'idle';
    player.currentHidingSpot = null;
    player.hideTimer = 0;

    // Reset seeker
    seeker.x = window.gameConfig.seekerStart.x;
    seeker.y = window.gameConfig.seekerStart.y;
    seeker.vx = 0;
    seeker.vy = 0;
    seeker.state = 'idle';
    seeker.currentWaypointIndex = 0;
    seeker.waypointPauseTimer = 0;

    // Reset camera
    camera.x = player.x;
    camera.y = player.y;

    // Hide game over screen
    hideGameOverScreen();

    // Update UI
    updateTimerDisplay();
    updateDetectionMeter();
    updateStateIndicator();
    updateHidePrompt();
    updateHideButton();

    // Play background music
    // playSound('background_music', true);
}

// ===== INPUT HANDLING =====

// Event Handlers
const handlers = {
    keyDown: (e) => {
        if (currentMode !== 'play' || gamePhase === 'won' || gamePhase === 'lost') return;

        keys[e.key.toLowerCase()] = true;

        // Hide/unhide
        if ((e.key === 'e' || e.key === 'E' || e.key === ' ') && gamePhase === 'playing') {
            toggleHiding();
        }

        // Prevent default for game keys
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) {
            e.preventDefault();
        }
    },
    keyUp: (e) => {
        keys[e.key.toLowerCase()] = false;
    },
    blur: () => {
        keys = {};
    },
    hideBtnTouch: (e) => {
        e.preventDefault();
        if (gamePhase === 'playing') {
            toggleHiding();
        }
    },
    canvasTouchStart: (e) => {
        e.preventDefault();

        for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            const rect = canvas.getBoundingClientRect();
            const scaleX = CANVAS_WIDTH / rect.width;
            const scaleY = CANVAS_HEIGHT / rect.height;
            const x = (touch.clientX - rect.left) * scaleX;
            const y = (touch.clientY - rect.top) * scaleY;

            // Left half for joystick
            if (x < CANVAS_WIDTH / 2 && !joystick.active) {
                joystick.active = true;
                joystick.baseX = x;
                joystick.baseY = y;
                joystick.currentX = x;
                joystick.currentY = y;
                joystick.touchId = touch.identifier;
            }

            touches[touch.identifier] = {x, y};
        }
    },
    canvasTouchMove: (e) => {
        e.preventDefault();

        for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            const rect = canvas.getBoundingClientRect();
            const scaleX = CANVAS_WIDTH / rect.width;
            const scaleY = CANVAS_HEIGHT / rect.height;
            const x = (touch.clientX - rect.left) * scaleX;
            const y = (touch.clientY - rect.top) * scaleY;

            if (joystick.active && touch.identifier === joystick.touchId) {
                joystick.currentX = x;
                joystick.currentY = y;

                // Base repositioning if beyond max radius
                const dx = x - joystick.baseX;
                const dy = y - joystick.baseY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const maxRadius = 60;

                if (dist > maxRadius) {
                    const angle = Math.atan2(dy, dx);
                    joystick.baseX = x - Math.cos(angle) * maxRadius;
                    joystick.baseY = y - Math.sin(angle) * maxRadius;
                }
            }

            touches[touch.identifier] = {x, y};
        }
    },
    canvasTouchEnd: (e) => {
        e.preventDefault();

        for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];

            if (joystick.active && touch.identifier === joystick.touchId) {
                joystick.active = false;
                joystick.touchId = null;
            }

            delete touches[touch.identifier];
        }
    },
    editMouseDown: (e) => {
        if (currentMode !== 'edit') return;

        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
        const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);

        const worldX = x + camera.x - CANVAS_WIDTH / 2;
        const worldY = y + camera.y - CANVAS_HEIGHT / 2;

        // Check if clicking on a hiding spot
        for (let i = window.gameConfig.hidingSpots.length - 1; i >= 0; i--) {
            const spot = window.gameConfig.hidingSpots[i];
            if (worldX >= spot.x - spot.width / 2 && worldX <= spot.x + spot.width / 2 &&
                worldY >= spot.y - spot.height / 2 && worldY <= spot.y + spot.height / 2) {
                selectedObject = spot;
                dragOffset.x = worldX - spot.x;
                dragOffset.y = worldY - spot.y;
                isDragging = true;
                showEditMenu(spot);
                return;
            }
        }

        // Clicked empty space
        selectedObject = null;
        isDragging = false;
        lib.editMenu.close();
    },
    editMouseMove: (e) => {
        if (currentMode !== 'edit' || !isDragging || !selectedObject) return;

        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
        const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);

        const worldX = x + camera.x - CANVAS_WIDTH / 2;
        const worldY = y + camera.y - CANVAS_HEIGHT / 2;

        selectedObject.x = worldX - dragOffset.x;
        selectedObject.y = worldY - dragOffset.y;

        // Keep in bounds
        selectedObject.x = clamp(selectedObject.x, selectedObject.width / 2, WORLD_WIDTH - selectedObject.width / 2);
        selectedObject.y = clamp(selectedObject.y, selectedObject.height / 2, WORLD_HEIGHT - selectedObject.height / 2);
    },
    editMouseUp: () => {
        isDragging = false;
    }
};

function cleanup() {
    // Cancel animation frame
    if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = 0;
    }

    // Remove all listeners
    window.removeEventListener('keydown', handlers.keyDown);
    window.removeEventListener('keyup', handlers.keyUp);
    window.removeEventListener('blur', handlers.blur);
    
    if (uiElements.hideButton) {
        uiElements.hideButton.removeEventListener('touchstart', handlers.hideBtnTouch);
    }
    
    if (canvas) {
        canvas.removeEventListener('touchstart', handlers.canvasTouchStart);
        canvas.removeEventListener('touchmove', handlers.canvasTouchMove);
        canvas.removeEventListener('touchend', handlers.canvasTouchEnd);
        canvas.removeEventListener('mousedown', handlers.editMouseDown);
        canvas.removeEventListener('mousemove', handlers.editMouseMove);
        canvas.removeEventListener('mouseup', handlers.editMouseUp);
    }
}

function setupDesktopControls() {
    window.addEventListener('keydown', handlers.keyDown);
    window.addEventListener('keyup', handlers.keyUp);
    window.addEventListener('blur', handlers.blur);
}

function setupMobileControls() {
    uiElements.hideButton.style.display = 'none';
    uiElements.pauseButton.style.display = 'flex';

    uiElements.hideButton.addEventListener('touchstart', handlers.hideBtnTouch);
    canvas.addEventListener('touchstart', handlers.canvasTouchStart);
    canvas.addEventListener('touchmove', handlers.canvasTouchMove);
    canvas.addEventListener('touchend', handlers.canvasTouchEnd);
}

function setupEditControls() {
    canvas.addEventListener('mousedown', handlers.editMouseDown);
    canvas.addEventListener('mousemove', handlers.editMouseMove);
    canvas.addEventListener('mouseup', handlers.editMouseUp);
}

function showEditMenu(spot) {
    lib.editMenu.open({
        name: `${spot.type} Hiding Spot`,
        params: {
            'X Position': {
                key: `gameConfig.hidingSpots[${window.gameConfig.hidingSpots.indexOf(spot)}].x`,
                type: 'number',
                min: 0,
                max: WORLD_WIDTH,
                onChange: (value) => {
                    spot.x = value;
                }
            },
            'Y Position': {
                key: `gameConfig.hidingSpots[${window.gameConfig.hidingSpots.indexOf(spot)}].y`,
                type: 'number',
                min: 0,
                max: WORLD_HEIGHT,
                onChange: (value) => {
                    spot.y = value;
                }
            }
        },
        onDelete: () => {
            const index = window.gameConfig.hidingSpots.indexOf(spot);
            if (index > -1) {
                window.gameConfig.hidingSpots.splice(index, 1);
                selectedObject = null;
                lib.editMenu.close();
            }
        }
    });
}

// ===== GAME LOGIC =====

function getPlayerInput() {
    let inputX = 0;
    let inputY = 0;
    let isRunning = false;
    let isCrouching = false;

    if (isMobile && joystick.active) {
        const dx = joystick.currentX - joystick.baseX;
        const dy = joystick.currentY - joystick.baseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const deadZone = 10;

        if (dist > deadZone) {
            inputX = dx / 60; // Normalize to -1 to 1
            inputY = dy / 60;

            // Determine speed tier based on distance
            const normalizedDist = dist / 60;
            if (normalizedDist > 0.7) {
                isRunning = true;
            } else if (normalizedDist < 0.3) {
                isCrouching = true;
            }
        }
    } else {
        // Desktop controls
        if (keys['w'] || keys['arrowup']) inputY -= 1;
        if (keys['s'] || keys['arrowdown']) inputY += 1;
        if (keys['a'] || keys['arrowleft']) inputX -= 1;
        if (keys['d'] || keys['arrowright']) inputX += 1;

        isRunning = keys['shift'];
        isCrouching = keys['control'] || keys['ctrl'];
    }

    // Normalize diagonal movement
    if (inputX !== 0 && inputY !== 0) {
        const length = Math.sqrt(inputX * inputX + inputY * inputY);
        inputX /= length;
        inputY /= length;
    }

    return {inputX, inputY, isRunning, isCrouching};
}

function updatePlayer(deltaTime) {
    if (player.state === 'hiding') {
        player.vx = 0;
        player.vy = 0;

        // Increment hide timer
        player.hideTimer += deltaTime;

        // Force exit if max hide time reached
        if (player.hideTimer >= player.maxHideTime) {
            player.state = 'idle';
            player.currentHidingSpot = null;
            player.hideTimer = 0;
            playSound('hide_sound');
        }
        return;
    }

    const input = getPlayerInput();

    let speed = WALK_SPEED;
    if (input.isRunning) {
        speed = RUN_SPEED;
        player.state = 'running';
    } else if (input.isCrouching) {
        speed = CROUCH_SPEED;
        player.state = 'crouching';
    } else if (input.inputX !== 0 || input.inputY !== 0) {
        player.state = 'walking';
    } else {
        player.state = 'idle';
    }

    player.vx = input.inputX * speed;
    player.vy = input.inputY * speed;

    player.x += player.vx * deltaTime;
    player.y += player.vy * deltaTime;

    // Keep player in bounds
    player.x = clamp(player.x, PLAYER_SIZE / 2, WORLD_WIDTH - PLAYER_SIZE / 2);
    player.y = clamp(player.y, PLAYER_SIZE / 2, WORLD_HEIGHT - PLAYER_SIZE / 2);

    // Update angle if moving
    if (player.vx !== 0 || player.vy !== 0) {
        player.angle = Math.atan2(player.vy, player.vx);
    }
}

function updateSeeker(deltaTime) {
    if (gamePhase !== 'playing') {
        seeker.state = 'idle';
        return;
    }

    // Create patrol waypoints from hiding spots
    const waypoints = window.gameConfig.hidingSpots.map(spot => ({x: spot.x, y: spot.y}));
    waypoints.push(window.gameConfig.seekerStart); // Include starting position

    if (waypoints.length === 0) return;

    const target = waypoints[seeker.currentWaypointIndex % waypoints.length];
    const dx = target.x - seeker.x;
    const dy = target.y - seeker.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < 50) {
        // Reached waypoint
        if (seeker.waypointPauseTimer <= 0) {
            seeker.currentWaypointIndex = (seeker.currentWaypointIndex + 1) % waypoints.length;
            seeker.waypointPauseTimer = 2.0;
            seeker.state = 'idle';
        } else {
            seeker.waypointPauseTimer -= deltaTime;
        }
    } else {
        // Move toward waypoint
        seeker.angle = Math.atan2(dy, dx);
        const speed = 120 * window.gameConfig.seekerSpeed;
        seeker.vx = Math.cos(seeker.angle) * speed;
        seeker.vy = Math.sin(seeker.angle) * speed;
        seeker.x += seeker.vx * deltaTime;
        seeker.y += seeker.vy * deltaTime;
        seeker.state = 'walking';
    }
}

function updateDetection(deltaTime) {
    if (gamePhase !== 'playing') return;

    // Check if player is hiding
    if (player.state === 'hiding') {
        detectionMeter = Math.max(0, detectionMeter - DETECTION_DRAIN_RATE * deltaTime);
        return;
    }

    // Check if player is in seeker's vision cone
    const dx = player.x - seeker.x;
    const dy = player.y - seeker.y;
    const distToPlayer = Math.sqrt(dx * dx + dy * dy);

    const visionRange = window.gameConfig.seekerVisionRange;
    const visionAngle = (window.gameConfig.seekerVisionAngle * Math.PI) / 180;

    if (distToPlayer <= visionRange) {
        const angleToPlayer = Math.atan2(dy, dx);
        const angleDiff = Math.abs(normalizeAngle(angleToPlayer - seeker.angle));

        if (angleDiff < visionAngle / 2) {
            // Player is visible
            detectionMeter += DETECTION_FILL_RATE * window.gameConfig.detectionSpeed * deltaTime;

            if (detectionMeter >= 100) {
                gamePhase = 'lost';
                showGameOverScreen(false);
                playSound('caught_sound');
            }
        } else {
            detectionMeter = Math.max(0, detectionMeter - DETECTION_DRAIN_RATE * deltaTime * 0.5);
        }
    } else {
        detectionMeter = Math.max(0, detectionMeter - DETECTION_DRAIN_RATE * deltaTime * 0.5);
    }
}

function updateTimers(deltaTime) {
    if (gamePhase === 'countdown') {
        countdownTimer -= deltaTime;
        if (countdownTimer <= 0) {
            gamePhase = 'playing';
            countdownTimer = 0;
        }
    } else if (gamePhase === 'playing') {
        survivalTimer -= deltaTime;
        if (survivalTimer <= 0) {
            gamePhase = 'won';
            survivalTimer = 0;
            showGameOverScreen(true);
            playSound('victory_sound');
        }
    }
}

function updateCamera(deltaTime) {
    const smoothing = 0.1;
    camera.x = lerp(camera.x, player.x, smoothing);
    camera.y = lerp(camera.y, player.y, smoothing);

    // Keep camera in bounds
    camera.x = clamp(camera.x, CANVAS_WIDTH / 2, WORLD_WIDTH - CANVAS_WIDTH / 2);
    camera.y = clamp(camera.y, CANVAS_HEIGHT / 2, WORLD_HEIGHT - CANVAS_HEIGHT / 2);
}

function toggleHiding() {
    if (player.state === 'hiding') {
        // Exit hiding
        player.state = 'idle';
        player.currentHidingSpot = null;
        player.hideTimer = 0;
        playSound('hide_sound');
    } else {
        // Try to enter hiding
        const nearestSpot = getNearestHidingSpot();
        if (nearestSpot) {
            player.state = 'hiding';
            player.currentHidingSpot = nearestSpot;
            player.x = nearestSpot.x;
            player.y = nearestSpot.y;
            player.hideTimer = 0; // Start hide timer
            playSound('hide_sound');
        }
    }
}

function getNearestHidingSpot() {
    let nearest = null;
    let minDist = HIDING_SPOT_DETECTION_RANGE;

    for (const spot of window.gameConfig.hidingSpots) {
        const dist = distance(player, spot);
        if (dist < minDist) {
            minDist = dist;
            nearest = spot;
        }
    }

    return nearest;
}

// ===== RENDERING =====

function drawImage(assetId, x, y, width, height, angle = 0, flipX = false) {
    const asset = assetCache[assetId];
    if (!asset || !asset.image.complete) return;

    ctx.save();
    ctx.translate(x, y);
    if (angle !== 0) ctx.rotate(angle);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(asset.image, -width / 2, -height / 2, width, height);
    ctx.restore();
}

function worldToScreen(worldX, worldY) {
    return {
        x: worldX - camera.x + CANVAS_WIDTH / 2,
        y: worldY - camera.y + CANVAS_HEIGHT / 2
    };
}

function renderBackground() {
    // Draw tiled ground
    const grassAsset = assetCache['ground_grass'];
    const dirtAsset = assetCache['ground_dirt'];

    if (grassAsset && grassAsset.image.complete) {
        const tileSize = 128;
        const startX = Math.floor((camera.x - CANVAS_WIDTH / 2) / tileSize) * tileSize;
        const startY = Math.floor((camera.y - CANVAS_HEIGHT / 2) / tileSize) * tileSize;
        const endX = startX + CANVAS_WIDTH + tileSize;
        const endY = startY + CANVAS_HEIGHT + tileSize;

        for (let x = startX; x < endX; x += tileSize) {
            for (let y = startY; y < endY; y += tileSize) {
                const screenPos = worldToScreen(x + tileSize / 2, y + tileSize / 2);
                ctx.drawImage(grassAsset.image, screenPos.x - tileSize / 2, screenPos.y - tileSize / 2, tileSize, tileSize);
            }
        }
    }
}

function renderHidingSpots() {
    for (const spot of window.gameConfig.hidingSpots) {
        const screenPos = worldToScreen(spot.x, spot.y);

        // Draw shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(screenPos.x, screenPos.y + spot.height / 2 - 10, spot.width / 2, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Draw hiding spot
        drawImage(spot.assetId, screenPos.x, screenPos.y, spot.width, spot.height);

        // Edit mode: highlight selected
        if (currentMode === 'edit' && selectedObject === spot) {
            ctx.strokeStyle = '#FFD700';
            ctx.lineWidth = 4;
            ctx.strokeRect(screenPos.x - spot.width / 2, screenPos.y - spot.height / 2, spot.width, spot.height);
        }

        // Play mode: show proximity indicator
        if (currentMode === 'play' && gamePhase === 'playing' && player.state !== 'hiding') {
            const dist = distance(player, spot);
            if (dist < HIDING_SPOT_DETECTION_RANGE) {
                ctx.strokeStyle = 'rgba(76, 175, 80, 0.5)';
                ctx.lineWidth = 3;
                ctx.setLineDash([5, 5]);
                ctx.strokeRect(screenPos.x - spot.width / 2, screenPos.y - spot.height / 2, spot.width, spot.height);
                ctx.setLineDash([]);
            }
        }
    }
}

function renderPlayer() {
    const screenPos = worldToScreen(player.x, player.y);

    // Draw shadow
    if (player.state !== 'hiding') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(screenPos.x, screenPos.y + PLAYER_SIZE / 2 - 5, PLAYER_SIZE / 3, 8, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Select sprite based on state
    let spriteId = 'player_idle';
    if (player.state === 'walking') spriteId = 'player_walk';
    else if (player.state === 'running') spriteId = 'player_run';
    else if (player.state === 'crouching') spriteId = 'player_crouch';
    else if (player.state === 'hiding') {
        // Don't draw player when hiding
        return;
    }

    // Calculate dimensions maintaining aspect ratio
    const asset = assetCache[spriteId];
    let width = PLAYER_SIZE;
    let height = PLAYER_SIZE;
    if (asset && asset.info.aspect_ratio) {
        const [aspectW, aspectH] = asset.info.aspect_ratio;
        height = (width * aspectH) / aspectW;
    }

    drawImage(spriteId, screenPos.x, screenPos.y, width, height);
}

function renderSeeker() {
    const screenPos = worldToScreen(seeker.x, seeker.y);

    // Draw shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.ellipse(screenPos.x, screenPos.y + SEEKER_SIZE / 2 - 5, SEEKER_SIZE / 3, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw vision cone (only in playing phase)
    if (gamePhase === 'playing') {
        const visionRange = window.gameConfig.seekerVisionRange;
        const visionAngle = (window.gameConfig.seekerVisionAngle * Math.PI) / 180;

        ctx.fillStyle = 'rgba(255, 0, 0, 0.15)';
        ctx.beginPath();
        ctx.moveTo(screenPos.x, screenPos.y);
        ctx.arc(screenPos.x, screenPos.y, visionRange, seeker.angle - visionAngle / 2, seeker.angle + visionAngle / 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 0, 0, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    // Select sprite
    const spriteId = seeker.state === 'walking' ? 'seeker_walk' : 'seeker_idle';

    // Calculate dimensions
    const asset = assetCache[spriteId];
    let width = SEEKER_SIZE;
    let height = SEEKER_SIZE;
    if (asset && asset.info.aspect_ratio) {
        const [aspectW, aspectH] = asset.info.aspect_ratio;
        height = (width * aspectH) / aspectW;
    }

    drawImage(spriteId, screenPos.x, screenPos.y, width, height);
}

function renderMobileControls() {
    if (!isMobile || !joystick.active) return;

    // Draw joystick base
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(joystick.baseX, joystick.baseY, 60, 0, Math.PI * 2);
    ctx.fill();

    // Draw joystick stick
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(joystick.currentX, joystick.currentY, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
}

function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    renderBackground();
    renderHidingSpots();
    renderSeeker();
    renderPlayer();
    renderMobileControls();
}

// ===== GAME LOOP =====

function update(deltaTime) {
    if (currentMode === 'edit') {
        // Edit mode: just render static scene
        return;
    }

    if (gamePhase === 'won' || gamePhase === 'lost') {
        return;
    }

    updateTimers(deltaTime);
    updatePlayer(deltaTime);
    updateSeeker(deltaTime);
    updateDetection(deltaTime);
    updateCamera(deltaTime);

    // Update UI
    updateTimerDisplay();
    updateDetectionMeter();
    updateStateIndicator();
    updateHidePrompt();
    updateHideButton();
}

function gameLoop() {
    const currentTime = performance.now();
    let deltaTime = (currentTime - lastTime) / 1000;
    deltaTime = Math.min(deltaTime, 0.11);
    lastTime = currentTime;

    update(deltaTime);
    render();

    animationFrame = requestAnimationFrame(gameLoop);
}

// ===== MAIN RUN FUNCTION =====

async function run(mode) {
    // Stop any existing game loop and remove listeners
    cleanup();

    lib.log('run() called. Mode: ' + mode);
    currentMode = mode;

    // Setup canvas
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;

    // Detect mobile
    isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    // Initialize UI elements
    initializeUIElements();

    // Initialize game config
    initializeGameConfig();

    // Show game parameters UI
    lib.showGameParameters({
        name: 'Game Settings',
        params: {
            'Seeker Speed': {
                key: 'gameConfig.seekerSpeed',
                type: 'slider',
                min: 0.5,
                max: 2.0,
                step: 0.1,
                onChange: (value) => {
                    window.gameConfig.seekerSpeed = value;
                }
            },
            'Vision Range': {
                key: 'gameConfig.seekerVisionRange',
                type: 'slider',
                min: 300,
                max: 800,
                step: 50,
                onChange: (value) => {
                    window.gameConfig.seekerVisionRange = value;
                }
            },
            'Vision Angle': {
                key: 'gameConfig.seekerVisionAngle',
                type: 'slider',
                min: 30,
                max: 120,
                step: 5,
                onChange: (value) => {
                    window.gameConfig.seekerVisionAngle = value;
                }
            },
            'Detection Speed': {
                key: 'gameConfig.detectionSpeed',
                type: 'slider',
                min: 0.5,
                max: 3.0,
                step: 0.1,
                onChange: (value) => {
                    window.gameConfig.detectionSpeed = value;
                }
            },
            'Hide Time': {
                key: 'gameConfig.hideTime',
                type: 'slider',
                min: 5,
                max: 20,
                step: 1,
                onChange: (value) => {
                    window.gameConfig.hideTime = value;
                }
            },
            'Survival Time': {
                key: 'gameConfig.survivalTime',
                type: 'slider',
                min: 30,
                max: 120,
                step: 5,
                onChange: (value) => {
                    window.gameConfig.survivalTime = value;
                }
            },
            'Time of Day': {
                key: 'gameConfig.timeOfDay',
                type: 'dropdown',
                options: [
                    {label: 'Morning', value: 'morning'},
                    {label: 'Afternoon', value: 'afternoon'},
                    {label: 'Evening', value: 'evening'}
                ],
                onChange: (value) => {
                    window.gameConfig.timeOfDay = value;
                }
            }
        }
    });

    // Preload assets
    await preloadAssets();

    // Setup controls
    if (mode === 'edit') {
        setupEditControls();
        // Position camera at world center for edit mode
        camera.x = WORLD_WIDTH / 2;
        camera.y = WORLD_HEIGHT / 2;
    } else {
        if (isMobile) {
            setupMobileControls();
        } else {
            setupDesktopControls();
        }
        initializeGame();
    }

    // Setup restart button
    uiElements.restartButton.addEventListener('click', () => {
        initializeGame();
    });

    // Start game loop
    lastTime = performance.now();
    gameLoop();
}
