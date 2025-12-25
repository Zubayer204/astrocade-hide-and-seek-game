/*
 * SECURITY: Everything is wrapped in an IIFE (Immediately Invoked Function Expression)
 * to ensure that internal functions and classes are completely private.
 *
 * Only the `lib` object is exposed to the global scope (window.lib).
 * This prevents AI-generated code from accessing internal implementation details
 * like createProxiedConfig, commitState, or the CallbackManager class.
 *
 * This is important for:
 * - Security: Prevents tampering with internal state tracking
 * - Encapsulation: Keeps implementation details private
 * - Future-proofing: Allows us to add sensitive internal logic safely
 */
(() => {
    // Callback management with support for persistent keys
    class CallbackManager {
        constructor() {
            this.callbacks = new Map();
            this.idCounter = 0;
        }
        register(callback, key) {
            // Use provided key or generate one
            const id = key || `cb_${this.idCounter++}_${Date.now()}`;
            // If using a key and callback already exists, replace it
            // Silently replace without logging
            this.callbacks.set(id, callback);
            return id;
        }
        invoke(id, ...args) {
            const callback = this.callbacks.get(id);
            if (callback) {
                try {
                    callback(...args);
                }
                catch (error) {
                    // Error in callback - will be logged when lib is available
                }
            }
            else {
                // Callback not found - will be logged when lib is available
            }
        }
        unregister(id) {
            if (this.callbacks.has(id)) {
                this.callbacks.delete(id);
            }
        }
        clear() {
            this.callbacks.clear();
        }
        has(key) {
            return this.callbacks.has(key);
        }
    }
    // ============================================================================
    // OPTIMIZED ANIMATION SYSTEM - Embedded directly to avoid imports
    // ============================================================================
    // Animation Player Factory - Manages sprite sheets and creates animation instances
    class AnimationPlayerFactory {
        constructor() {
            // Sprite sheet management (integrated from SpriteSheetManager)
            this.imageCache = new Map();
            this.loadingPromises = new Map();
            // Frame data cache
            this.frameDataCache = new Map();
        }
        static getInstance() {
            if (!AnimationPlayerFactory.instance) {
                AnimationPlayerFactory.instance = new AnimationPlayerFactory();
            }
            return AnimationPlayerFactory.instance;
        }
        // Sprite sheet management methods (integrated)
        async loadImage(url) {
            // Return cached image if available
            if (this.imageCache.has(url)) {
                return this.imageCache.get(url);
            }
            // Return existing loading promise to avoid duplicate requests
            if (this.loadingPromises.has(url)) {
                return this.loadingPromises.get(url);
            }
            // Create new loading promise
            const loadPromise = new Promise((resolve, reject) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    // Store the image in cache
                    this.imageCache.set(url, img);
                    this.loadingPromises.delete(url);
                    resolve(img);
                };
                img.onerror = () => {
                    this.loadingPromises.delete(url);
                    reject(new Error(`Failed to load: ${url}`));
                };
                img.src = url;
            });
            this.loadingPromises.set(url, loadPromise);
            return loadPromise;
        }
        getImage(url) {
            return this.imageCache.get(url) || null;
        }
        isLoaded(url) {
            return this.imageCache.has(url);
        }
        // Frame data preprocessing and caching with optional scaling
        preprocessFrames(rawFrames) {
            return rawFrames.map(frame => ({
                sx: (frame.x || 0),
                sy: (frame.y || 0),
                sw: (frame.width || 0),
                sh: (frame.height || 0),
                hasCrop: !!(frame.original_width && frame.original_height &&
                    frame.crop_x !== undefined && frame.crop_y !== undefined),
                cropX: (frame.crop_x || 0),
                cropY: (frame.crop_y || 0),
                originalWidth: (frame.original_width || 0),
                originalHeight: (frame.original_height || 0)
            }));
        }
        // Preload an animation's sprite sheet and cache frame data
        async preloadAnimation(assetId, url, frames) {
            const cacheKey = `${assetId}:${url}`;
            // Preload sprite sheet first to get actual dimensions
            await this.loadImage(url);
            // Preprocess and cache frame data with scaling
            if (!this.frameDataCache.has(cacheKey)) {
                this.frameDataCache.set(cacheKey, this.preprocessFrames(frames));
            }
        }
        // Create a lightweight animation player instance
        createPlayer(assetId, url, frames, fps, loop) {
            const cacheKey = `${assetId}:${url}`;
            // Get sprite sheet (may not be loaded yet)
            const spriteSheet = this.getImage(url);
            // Get or create processed frames with proper scaling
            let processedFrames = this.frameDataCache.get(cacheKey);
            if (!processedFrames) {
                processedFrames = this.preprocessFrames(frames);
                this.frameDataCache.set(cacheKey, processedFrames);
            }
            // Create instance - it will handle dynamic loading if needed
            return new AnimationPlayerInstance(this, url, processedFrames, fps, loop, spriteSheet);
        }
    }
    // Lightweight Animation Player Instance
    class AnimationPlayerInstance {
        constructor(factory, url, frames, fps, loop, spriteSheet) {
            // Instance-specific playback state
            this.currentFrame = 0;
            this.lastUpdateTime = 0;
            this.accumulatedTime = 0;
            this.isPlaying = true;
            this.isLoaded = false;
            this.factory = factory;
            this.spriteSheetUrl = url;
            this.frames = frames; // Shared reference from factory
            this.loop = loop;
            this.frameDuration = 1000 / fps;
            this.spriteSheet = spriteSheet;
            this.isLoaded = spriteSheet !== null;
            // Load sprite sheet if not already loaded
            if (!this.isLoaded) {
                this.loadSpriteSheet();
            }
        }
        async loadSpriteSheet() {
            try {
                // Check if already loaded in factory
                this.spriteSheet = this.factory.getImage(this.spriteSheetUrl);
                if (this.spriteSheet) {
                    this.isLoaded = true;
                    return;
                }
                // Load through factory with aspect ratio correction
                this.spriteSheet = await this.factory.loadImage(this.spriteSheetUrl);
                this.isLoaded = true;
            }
            catch (error) {
                console.error('Failed to load sprite sheet:', error);
            }
        }
        update(timestamp) {
            if (!this.isPlaying || !this.isLoaded)
                return;
            // Initialize timing on first update
            if (this.lastUpdateTime === 0) {
                this.lastUpdateTime = timestamp;
                return;
            }
            const deltaTime = timestamp - this.lastUpdateTime;
            this.lastUpdateTime = timestamp;
            this.accumulatedTime += deltaTime;
            // Frame skipping if we're behind
            while (this.accumulatedTime >= this.frameDuration) {
                this.accumulatedTime -= this.frameDuration;
                this.currentFrame++;
                if (this.currentFrame >= this.frames.length) {
                    if (this.loop) {
                        this.currentFrame = 0;
                    }
                    else {
                        this.currentFrame = this.frames.length - 1;
                        this.isPlaying = false;
                        break;
                    }
                }
            }
        }
        draw(ctx, x, y, width, height) {
            if (!this.isLoaded || !this.spriteSheet)
                return;
            const frame = this.frames[this.currentFrame];
            if (!frame || frame.sw <= 0 || frame.sh <= 0)
                return;
            try {
                if (frame.hasCrop && frame.originalWidth && frame.originalHeight) {
                    // Handle cropped frames - restore to original position
                    const scaleX = width / frame.originalWidth;
                    const scaleY = height / frame.originalHeight;
                    const destX = x + (frame.cropX * scaleX);
                    const destY = y + (frame.cropY * scaleY);
                    const destW = frame.sw * scaleX;
                    const destH = frame.sh * scaleY;
                    ctx.drawImage(this.spriteSheet, frame.sx, frame.sy, frame.sw, frame.sh, destX, destY, destW, destH);
                }
                else {
                    // Simple draw for non-cropped frames
                    ctx.drawImage(this.spriteSheet, frame.sx, frame.sy, frame.sw, frame.sh, x, y, width, height);
                }
            }
            catch (error) {
                // Silently handle drawing errors
            }
        }
        getCurrentFrame() {
            const frame = this.frames[this.currentFrame];
            return {
                index: this.currentFrame,
                frame: frame ? {
                    x: frame.sx,
                    y: frame.sy,
                    w: frame.sw,
                    h: frame.sh
                } : undefined,
                total: this.frames.length
            };
        }
        reset() {
            this.currentFrame = 0;
            this.lastUpdateTime = 0;
            this.accumulatedTime = 0;
            this.isPlaying = true;
        }
        isReady() {
            return this.isLoaded;
        }
    }
    // Global factory instance
    let globalAnimationFactory = null;
    /**
     * Creates a deep proxy that detects any changes to the gameConfig
     */
    function createProxiedConfig(config, path = '') {
        if (typeof config !== 'object' || config === null) {
            return config;
        }
        if (Array.isArray(config)) {
            return new Proxy(config, {
                get(target, prop) {
                    if (typeof prop === 'symbol' || prop === 'length') {
                        return target[prop];
                    }
                    const value = target[prop];
                    const currentPath = path ? `${path}[${String(prop)}]` : `[${String(prop)}]`;
                    return createProxiedConfig(value, currentPath);
                },
                set(target, prop, value) {
                    const oldValue = target[prop];
                    const isNewProperty = !(prop in target);
                    target[prop] = value;
                    const currentPath = path ? `${path}[${String(prop)}]` : `[${String(prop)}]`;
                    handleProxyChange(currentPath, isNewProperty ? 'add' : 'change', oldValue);
                    return true;
                },
                deleteProperty(target, prop) {
                    const oldValue = target[prop];
                    delete target[prop];
                    const currentPath = path ? `${path}[${String(prop)}]` : `[${String(prop)}]`;
                    handleProxyChange(currentPath, 'delete', oldValue);
                    return true;
                }
            });
        }
        return new Proxy(config, {
            get(target, prop) {
                if (typeof prop === 'symbol') {
                    return target[prop];
                }
                const value = target[prop];
                const currentPath = path ? `${path}.${String(prop)}` : String(prop);
                return createProxiedConfig(value, currentPath);
            },
            set(target, prop, value) {
                const oldValue = target[prop];
                const isNewProperty = !(prop in target);
                target[prop] = value;
                const currentPath = path ? `${path}.${String(prop)}` : String(prop);
                handleProxyChange(currentPath, isNewProperty ? 'add' : 'change', oldValue);
                return true;
            },
            deleteProperty(target, prop) {
                const oldValue = target[prop];
                delete target[prop];
                const currentPath = path ? `${path}.${String(prop)}` : String(prop);
                handleProxyChange(currentPath, 'delete', oldValue);
                return true;
            }
        });
    }
    // Global mode tracking
    let currentMode = 'play';
    // Smart commit timing
    let commitTimer = null;
    let isDragging = false;
    let isBatchOperation = false;
    // Debounced commit function - delays commit until user stops making changes
    function debouncedCommit(delay = 500) {
        if (commitTimer !== null) {
            clearTimeout(commitTimer);
        }
        commitTimer = setTimeout(() => {
            if (currentMode === 'edit' && !isDragging && !isBatchOperation) {
                commitState();
            }
            commitTimer = null;
        }, delay);
    }
    // Helper to track drag state
    function setDragging(dragging) {
        isDragging = dragging;
        if (!dragging && currentMode === 'edit') {
            // Commit immediately when drag ends
            commitState();
        }
    }
    // Helper for batch operations
    function setBatchOperation(batching) {
        isBatchOperation = batching;
        if (!batching && currentMode === 'edit') {
            // Commit immediately when batch ends
            commitState();
        }
    }
    // Internal commit function
    function commitState() {
        if (currentMode !== 'edit') {
            return;
        }
        const state = window.gameConfig || {};
        const cleanState = JSON.parse(JSON.stringify(state));
        const commitMessage = {
            type: 'IFRAME_COMMIT_STATE',
            state: cleanState
        };
        window.parent.postMessage(commitMessage, '*');
    }
    // Send live state update
    function sendLiveUpdate() {
        if (currentMode !== 'edit') {
            return;
        }
        const state = window.gameConfig || {};
        // Use JSON serialization to extract values from the Proxy
        // This also ensures the state is serializable (strips functions, undefined, etc.)
        const cleanState = JSON.parse(JSON.stringify(state));
        const liveMessage = {
            type: 'IFRAME_LIVE_UPDATE',
            state: cleanState
        };
        window.parent.postMessage(liveMessage, '*');
    }
    // Internal function called by proxy to track changes
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    function handleProxyChange(path = '', operation = 'change', oldValue) {
        // Don't track changes in play mode
        if (currentMode !== 'edit') {
            return;
        }
        // Send live update with full state
        sendLiveUpdate();
        // Handle commits based on operation type and state
        if (!isDragging && !isBatchOperation) {
            if (operation === 'add' || operation === 'delete') {
                // Immediate commit for object creation/deletion
                commitState();
            }
            else {
                // Debounced commit for property changes
                debouncedCommit();
            }
        }
    }
    // Flush any pending commits (e.g., when switching modes or before reload)
    function flushPendingCommits() {
        if (commitTimer !== null) {
            clearTimeout(commitTimer);
            commitTimer = null;
            // Commit any pending changes before clearing
            if (currentMode === 'edit') {
                commitState();
            }
        }
    }
    // Generic helper function to send message to parent and wait for response
    function sendMessageToParentWithResponse(message, responseHandler, timeoutMs = 10000) {
        return new Promise((resolve) => {
            const messageId = message.messageId;
            let timeoutId = null;
            // Set up one-time listener for the response
            const eventHandler = (event) => {
                const result = responseHandler(event, messageId);
                if (result !== null) {
                    // Clear the timeout since we got a response
                    if (timeoutId) {
                        clearTimeout(timeoutId);
                        timeoutId = null;
                    }
                    window.removeEventListener('message', eventHandler);
                    resolve(result);
                }
            };
            window.addEventListener('message', eventHandler);
            // Send the message to parent
            window.parent.postMessage(message, '*');
            // Set timeout for response
            timeoutId = setTimeout(() => {
                window.removeEventListener('message', eventHandler);
                resolve({error: 'Request timed out'});
            }, timeoutMs);
        });
    }
    // Leaderboard-specific response handler
    function handleLeaderboardResponse(event, messageId) {
        if (event.data && event.data.type === 'LEADERBOARD_RESPONSE' && event.data.messageId === messageId) {
            return event.data.response || {};
        }
        return null;
    }
    // User game state-specific response handler
    function handleUserGameStateResponse(event, messageId) {
        if (event.data && event.data.type === 'USER_GAME_STATE_RESPONSE' && event.data.messageId === messageId) {
            return event.data.response || {};
        }
        return null;
    }
    // This is the library that will be exposed to the AI's game script.
    const lib = (() => {
        const callbackManager = new CallbackManager();
        // Track current object's callbacks for cleanup
        let currentObjectCallbacks = [];
        // Asset map placeholder - will be replaced by build script
        const ASSET_MAP = {
            "player_idle": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/25726bc4-16aa-4d8d-b22e-74118bb50fc5.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture, standing illustration of a cute cartoon Indian village child character in an idle standing pose, viewed from a top-down 3/4 perspective. The child has a large round head, small body, and is wearing a simple bright blue kurta (traditional shirt) and white pants. Friendly, smiling expression with big eyes. Use a warm, inviting color palette. Hand-drawn cartoon style with smooth, rounded shapes. The character should face slightly toward the viewer. Include a soft shadow beneath the character. Transparent background. Professional quality, game-ready asset.",
                "description": "A cute cartoon Indian village child character in idle standing pose, viewed from a top-down 3/4 perspective.",
                "subtype": "character",
                "aspect_ratio": [
                    624,
                    1286
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "player_walk": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/f4492fee-e4e3-452a-a8ff-d1a2f7a30cef.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture of the same cute cartoon Indian village child character as 'player_idle', now in a walking pose. One leg forward, arms swinging naturally. Maintain the bright blue kurta and white pants, friendly expression, and hand-drawn cartoon art style. Top-down 3/4 perspective. Transparent background with soft shadow. Preserve exact character design, colors, and proportions from 'player_idle'. Professional quality, game-ready asset.",
                "description": "The same cute cartoon Indian village child from player_idle, now in a walking pose.",
                "subtype": "character",
                "aspect_ratio": [
                    594,
                    1182
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "player_run": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/f913134c-036c-4bfc-a419-5279b82a6a46.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture of the same cute cartoon Indian village child character as 'player_idle', now in a running pose. Both legs in motion, arms pumping, leaning forward slightly to show speed. Maintain the bright blue kurta and white pants, excited expression. Top-down 3/4 perspective. Transparent background with soft shadow. Preserve exact character design, colors, and proportions from 'player_idle'. Professional quality, game-ready asset.",
                "description": "The same cute cartoon Indian village child from player_idle, now in a running pose.",
                "subtype": "character",
                "aspect_ratio": [
                    566,
                    1054
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "player_crouch": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/59432b0c-7bba-4d53-aa0b-e9335aecf92f.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture of the same cute cartoon Indian village child character as 'player_idle', now in a crouching/sneaking pose. Body lowered, knees bent, tiptoeing carefully. Maintain the bright blue kurta and white pants, cautious expression with finger to lips in a 'shh' gesture. Top-down 3/4 perspective. Transparent background with soft shadow. Preserve exact character design, colors, and proportions from 'player_idle'. Professional quality, game-ready asset.",
                "description": "The same cute cartoon Indian village child from player_idle, now in a crouching/sneaking pose.",
                "subtype": "character",
                "aspect_ratio": [
                    672,
                    1139
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "seeker_idle": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/ea4b5ab6-cbf0-48f3-9070-76416d21d8f6.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture, standing illustration of a cute cartoon Indian village child character in an idle standing pose, viewed from a top-down 3/4 perspective. The child has a large round head, small body, and is wearing an orange kurta and brown pants. Friendly expression with big eyes, searching/curious look. Hand-drawn cartoon style with smooth, rounded shapes, similar to 'player_idle'. Transparent background with soft shadow. Professional quality, game-ready asset.",
                "description": "A cute cartoon Indian village child character in idle standing pose, viewed from a top-down 3/4 perspective.",
                "subtype": "character",
                "aspect_ratio": [
                    596,
                    1242
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "seeker_walk": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/0488086c-a781-4a86-aabf-c9c5c4fbac4f.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a full-body picture of the same cute cartoon Indian village child character as 'seeker_idle', now in a walking pose. One leg forward, arms swinging, looking around as if searching. Maintain the orange kurta and brown pants. Top-down 3/4 perspective. Transparent background with soft shadow. Preserve exact character design, colors, and proportions from 'seeker_idle'. Professional quality, game-ready asset.",
                "description": "The same seeker character from seeker_idle, now in a walking pose.",
                "subtype": "character",
                "aspect_ratio": [
                    569,
                    1118
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "village_well": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/d2933ec9-a12c-451e-a680-40bddfa265f4.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a traditional Indian village stone well viewed from top-down 3/4 perspective. Circular stone structure with rustic terracotta and grey stones, decorative rim, wooden pulley system visible. Use warm earth tones (terracotta, ochre, grey). Hand-drawn cartoon style with soft shadows. The well should be large enough for a child to hide behind. Transparent background. Include subtle decorative details like small clay pots or flowers nearby. Professional quality, game-ready asset.",
                "description": "A traditional Indian village stone well viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    1072,
                    939
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "haystack_large": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/1972ec5e-4c20-4d66-af72-046d3d8795de.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a large golden-yellow haystack viewed from top-down 3/4 perspective. Rounded, organic shape with visible straw texture. Use warm golden-yellow color with subtle shading. Hand-drawn cartoon style. Large enough for a child to hide behind. Transparent background with soft shadow beneath. Professional quality, game-ready asset.",
                "description": "A large golden-yellow haystack viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    932,
                    849
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "market_stall": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/63313b1a-844e-4bff-8004-e0e73b840646.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a colorful Indian village market stall viewed from top-down 3/4 perspective. Wooden cart base with a bright fabric canopy (vibrant reds, oranges, and yellows in traditional patterns). Display goods like baskets, clay pots, and colorful fabrics. Hand-drawn cartoon style with warm, inviting colors. Transparent background with soft shadow. Professional quality, game-ready asset.",
                "description": "A colorful Indian village market stall viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    839,
                    936
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "banyan_tree": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/48b8f4f1-a1e4-4d8b-9503-7e2369fa5a27.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a large ancient banyan tree viewed from top-down 3/4 perspective. Thick brown trunk with characteristic aerial roots hanging down. Lush green canopy with dense foliage. Hand-drawn cartoon style with rich greens and browns. The trunk should be wide enough for a child to hide behind. Transparent background with soft shadow. Include some exposed roots at the base. Professional quality, game-ready asset.",
                "description": "A large ancient banyan tree viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    949,
                    932
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "village_house": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/eefe700f-685e-430a-ab61-e6cac93a1263.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a traditional Indian village mud house entrance viewed from top-down 3/4 perspective. Terracotta/ochre colored mud walls, dark doorway alcove, small thatched or tiled roof overhang. Clay pots (matkas) placed near the entrance. Decorative rangoli pattern on the ground near the door. Hand-drawn cartoon style with warm earth tones. Transparent background with soft shadow. Professional quality, game-ready asset.",
                "description": "A traditional Indian village mud house entrance viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    1149,
                    929
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "bush_cluster": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/edc52211-1e46-4477-b6a3-4c5ed4607146.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a cluster of dense green bushes viewed from top-down 3/4 perspective. Rounded, organic shapes with varied shades of green. Hand-drawn cartoon style with soft edges. Dense enough to suggest hiding capability. Transparent background with soft shadow. Include some small flowers or leaves for detail. Professional quality, game-ready asset.",
                "description": "A cluster of dense green bushes viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    1317,
                    908
                ],
                "compression_suggestion": "medium",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "bullock_cart": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/676feab0-e72f-49da-8290-8065c2644afb.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a traditional wooden bullock cart viewed from top-down 3/4 perspective. Weathered brown wood, large wooden wheels with spokes, flat cargo bed. Hand-drawn cartoon style with warm brown tones and rustic texture. Large enough for a child to hide behind or under. Transparent background with soft shadow. Professional quality, game-ready asset.",
                "description": "A traditional wooden bullock cart viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    1139,
                    859
                ],
                "compression_suggestion": "low",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "clay_pot": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/ea525515-4184-4f94-bb79-0d7baf959722.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a traditional Indian clay pot (matka) viewed from top-down 3/4 perspective. Round terracotta pot with narrow neck, rustic texture with subtle decorative patterns. Use warm terracotta/ochre color. Hand-drawn cartoon style. Transparent background with soft shadow. Professional quality, game-ready asset.",
                "description": "A traditional Indian clay pot (matka) viewed from top-down 3/4 perspective.",
                "subtype": "object",
                "aspect_ratio": [
                    680,
                    814
                ],
                "compression_suggestion": "high",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "ground_dirt": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/e8e847f5-77d1-477d-9d71-daf7cb6f1f70.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a tileable ground texture for dirt paths in an Indian village. Use warm brown/tan earth tones with subtle variations, small pebbles and texture details. Hand-drawn cartoon style that tiles seamlessly on all edges. Top-down view. Professional quality, game-ready asset.",
                "description": "A tileable ground texture for dirt paths in an Indian village.",
                "subtype": "ground",
                "aspect_ratio": [
                    1536,
                    1024
                ],
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "ground_grass": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/53277150-841e-40a8-bc77-1317e917afd5.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a tileable ground texture for grass areas in an Indian village. Use warm green grass with subtle yellow/brown patches suggesting a dry climate. Hand-drawn cartoon style that tiles seamlessly on all edges. Top-down view. Should blend naturally when repeated and complement the 'ground_dirt' texture. Professional quality, game-ready asset.",
                "description": "A tileable ground texture for grass areas in an Indian village.",
                "subtype": "ground",
                "aspect_ratio": [
                    1248,
                    832
                ],
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "hide_button_icon": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/eade2a44-ea65-48d5-b01c-d1152e869081.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a simple, clear icon for a 'Hide' button showing a child crouching behind a bush or object. Use bright, friendly colors (blues and greens). Cartoon style. Should be easily recognizable at small sizes. Transparent background. Include a subtle glow or highlight to indicate it's interactive. Professional quality, game-ready UI asset.",
                "description": "A simple, clear icon for a 'Hide' button showing a child crouching behind a bush or object.",
                "subtype": "ui",
                "aspect_ratio": [
                    844,
                    798
                ],
                "compression_suggestion": "medium",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "pause_button_icon": {
                "url": "https://d3rwqceq3gv95x.cloudfront.net/assets/images/ba36868b-4f85-4de0-9f1c-98eeef678ccd.webp?quality=70&format=webp&scale=100",
                "type": "image",
                "prompt": "Generate a simple pause icon (two vertical bars) in a circular button. Use a warm orange/yellow color scheme matching the village theme. Cartoon style with soft edges. Transparent background. Professional quality, game-ready UI asset.",
                "description": "A simple pause icon (two vertical bars) in a circular button.",
                "subtype": "ui",
                "aspect_ratio": [
                    827,
                    819
                ],
                "compression_suggestion": "medium",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": null,
                "loop": null,
                "animation": null,
                "scale": 1
            },
            "background_music": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/music/b99ed97a-ef27-4d25-855e-9cca13b9cf6e.mp3",
                "type": "audio",
                "prompt": "Cheerful, lighthearted background music with Indian folk instruments (flute, tabla, sitar). Upbeat tempo around 100-120 BPM. Playful and adventurous mood suitable for a children's game. Should loop seamlessly.",
                "description": "Cheerful, lighthearted background music with Indian folk instruments (flute, tabla, sitar). Upbeat tempo. Playful and adventurous mood suitable for a children's game.",
                "subtype": "music",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "long",
                "loop": true,
                "animation": null
            },
            "countdown_tick": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/effect/0c985907-0819-485b-9a8c-410fdf618473.mp3",
                "type": "audio",
                "prompt": "A short, gentle tick sound for countdown timer. Soft wooden percussion or tabla tap. Friendly, not alarming.",
                "description": "A short, gentle tick sound for countdown timer.",
                "subtype": "effect",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "short",
                "loop": false,
                "animation": null
            },
            "hide_sound": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/effect/0bb95927-ebf3-497c-8003-c35d300fe3a1.mp3",
                "type": "audio",
                "prompt": "A quick, playful 'whoosh' or rustling sound when the player hides. Suggests movement into cover. Light and cartoonish.",
                "description": "A quick, playful 'whoosh' or rustling sound when the player hides.",
                "subtype": "effect",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "short",
                "loop": false,
                "animation": null
            },
            "footstep_grass": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/effect/98ecdcac-b4f5-4fb6-bbca-4c9de4a51006.mp3",
                "type": "audio",
                "prompt": "Soft footstep sound on grass. Light, quick step. Suitable for looping during character movement in a cheerful, cartoonish Indian village setting.",
                "description": "Soft footstep sound on grass.",
                "subtype": "effect",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "short",
                "loop": false,
                "animation": null
            },
            "detection_alert": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/effect/4925e471-1a03-4696-8650-17f76f1ce2c7.mp3",
                "type": "audio",
                "prompt": "A subtle alert sound when the player is being detected. Gentle rising tone, slightly tense but not scary. Indian instrument like a sitar string bend, for a playful children's game.",
                "description": "A subtle alert sound when the player is being detected.",
                "subtype": "effect",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "medium",
                "loop": false,
                "animation": null
            },
            "victory_sound": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/music/e334242f-3b71-4c3e-8e78-085ed1a04418.mp3",
                "type": "audio",
                "prompt": "A cheerful, celebratory sound for winning. Bright, happy melody with Indian folk instruments (flute, tabla, sitar). Triumphant but playful, for a children's game.",
                "description": "A cheerful, celebratory sound for winning.",
                "subtype": "music",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "medium",
                "loop": false,
                "animation": null
            },
            "caught_sound": {
                "url": "https://d2oir5eh8rty2e.cloudfront.net/assets/sounds/effect/b386f569-4b71-4637-8043-6b99a9da4b6f.mp3",
                "type": "audio",
                "prompt": "A playful 'caught' sound effect. Not scary or harsh, more like a friendly 'gotcha!' Descending tone with tabla or percussion, for a children's game.",
                "description": "A playful 'caught' sound effect.",
                "subtype": "effect",
                "aspect_ratio": null,
                "compression_suggestion": "original",
                "view": null,
                "outline": null,
                "image_asset_type": null,
                "audio_type": null,
                "edited": null,
                "edit_instructions": null,
                "edit_reason": null,
                "original_url": null,
                "error": null,
                "duration_secs": null,
                "duration_hint": "medium",
                "loop": false,
                "animation": null
            }
        };
        // Create editMenu object with open and close methods
        const editMenu = {
            open: (options) => {
                // Clear previous object's callbacks before registering new ones
                if (currentObjectCallbacks.length > 0) {
                    currentObjectCallbacks.forEach(id => callbackManager.unregister(id));
                    currentObjectCallbacks = [];
                }
                // Create the payload with registered callbacks for each parameter
                const infoPayload = {
                    name: options?.name || '',
                    params: {}
                };
                // Process each parameter and register its onChange callback
                Object.entries(options.params).forEach(([name, meta]) => {
                    // Only register callback if onChange is provided
                    let callbackKey;
                    if (meta.onChange) {
                        // Auto-generate a stable callback key based on the parameter's state key
                        callbackKey = `param_${meta.key.replace(/\./g, '_')}`;
                        // Wrap the onChange to handle commit parameter
                        const wrappedOnChange = (value, commit) => {
                            meta.onChange(value, commit);
                            // If commit is explicitly true, commit immediately
                            if (commit === true) {
                                commitState();
                            }
                        };
                        callbackManager.register(wrappedOnChange, callbackKey);
                        currentObjectCallbacks.push(callbackKey);
                    }
                    // Add parameter with optional callback key (internal use only)
                    // Remove onChange from the payload to avoid serialization issues
                    // eslint-disable-next-line @typescript-eslint/no-unused-vars
                    const {onChange: _onChange, ...metaWithoutOnChange} = meta;
                    infoPayload.params[name] = {
                        ...metaWithoutOnChange,
                        ...(callbackKey ? {callbackKey} : {})
                    };
                });
                // Register action callbacks with auto-generated keys
                if (options.onCopy) {
                    const onCopyKey = `${options?.name || ''}_copy_action`;
                    callbackManager.register(options.onCopy, onCopyKey);
                    currentObjectCallbacks.push(onCopyKey);
                    infoPayload.onCopyKey = onCopyKey;
                }
                if (options.onDelete) {
                    const onDeleteKey = `${options?.name || ''}_delete_action`;
                    callbackManager.register(options.onDelete, onDeleteKey);
                    currentObjectCallbacks.push(onDeleteKey);
                    infoPayload.onDeleteKey = onDeleteKey;
                }
                const message = {
                    type: 'SHOW_INFO_UI',
                    payload: infoPayload
                };
                window.parent.postMessage(message, '*');
            },
            close: () => {
                // Clean up all callbacks for the current object
                if (currentObjectCallbacks.length > 0) {
                    currentObjectCallbacks.forEach(id => callbackManager.unregister(id));
                    currentObjectCallbacks = [];
                }
                const message = {
                    type: 'HIDE_INFO_UI'
                };
                window.parent.postMessage(message, '*');
            }
        };
        const _lib = {
            log: (text) => {
                console.log('[Game Log]', text);
                const message = {
                    type: 'LOG',
                    payload: text
                };
                window.parent.postMessage(message, '*');
            },
            getAsset: (id) => {
                if (ASSET_MAP && ASSET_MAP[id]) {
                    return ASSET_MAP[id];
                }
                _lib.log(`Asset with id '${id}' not found in asset map.`);
                return undefined;
            },
            getAnimationPlayer: (assetId) => {
                const asset = _lib.getAsset(assetId);
                if (!asset || !asset.animation || !asset.url || !asset.animation.frames) {
                    return null;
                }
                const animData = asset.animation;
                // Get or create factory
                if (!globalAnimationFactory) {
                    globalAnimationFactory = AnimationPlayerFactory.getInstance();
                }
                // Create lightweight animation player instance using factory
                const player = globalAnimationFactory.createPlayer(assetId, asset.url, animData.frames, // We already checked it's not null above
                    animData.fps || 30, animData.loop !== false);
                if (!player) {
                    return null;
                }
                // Return API matching original AnimationPlayer interface
                return {
                    update: (timestamp) => player.update(timestamp),
                    draw: (ctx, x, y, width, height) => {
                        player.draw(ctx, x, y, width, height);
                    },
                    getCurrentFrame: () => player.getCurrentFrame(),
                    reset: () => player.reset()
                };
            },
            preloadAnimation: async (assetId) => {
                const asset = _lib.getAsset(assetId);
                if (!asset || !asset.animation || !asset.url || !asset.animation.frames) {
                    return;
                }
                // Get or create factory
                if (!globalAnimationFactory) {
                    globalAnimationFactory = AnimationPlayerFactory.getInstance();
                }
                // Preload animation sprite sheet and cache frame data
                await globalAnimationFactory.preloadAnimation(assetId, asset.url, asset.animation.frames);
            },
            editMenu,
            // Show game parameters UI
            showGameParameters: (options) => {
                const payload = {
                    name: options?.name || '',
                    params: {},
                    isGameParameters: true // Special flag to identify game parameters
                };
                // Process each parameter and register its onChange callback
                Object.entries(options.params).forEach(([name, meta]) => {
                    // Only register callback if onChange is provided
                    let callbackKey;
                    if (meta.onChange) {
                        // Auto-generate a stable callback key based on the parameter's state key
                        callbackKey = `game_param_${meta.key.replace(/\./g, '_')}`;
                        // Wrap the onChange to handle commit parameter
                        const wrappedOnChange = (value, commit) => {
                            meta.onChange(value, commit);
                            // If commit is explicitly true, commit immediately
                            if (commit === true) {
                                commitState();
                            }
                        };
                        callbackManager.register(wrappedOnChange, callbackKey);
                    }
                    // Add parameter with optional callback key (internal use only)
                    // Remove onChange from the payload to avoid serialization issues
                    // eslint-disable-next-line @typescript-eslint/no-unused-vars
                    const {onChange: _onChange, ...metaWithoutOnChange} = meta;
                    payload.params[name] = {
                        ...metaWithoutOnChange,
                        ...(callbackKey ? {callbackKey} : {})
                    };
                });
                const message = {
                    type: 'SHOW_INFO_UI',
                    payload
                };
                window.parent.postMessage(message, '*');
            },
            // Commit current state - call this after making changes to create an undo/redo checkpoint
            commitState: () => {
                commitState();
            },
            // Start drag operation - prevents auto-commits during dragging
            startDrag: () => {
                setDragging(true);
            },
            // End drag operation - commits state immediately
            endDrag: () => {
                setDragging(false);
            },
            // Start batch operation - prevents auto-commits during multiple changes
            startBatch: () => {
                setBatchOperation(true);
            },
            // End batch operation - commits state immediately
            endBatch: () => {
                setBatchOperation(false);
            },
            // Convenience method to run a batch operation
            batch: (operation) => {
                setBatchOperation(true);
                try {
                    const result = operation();
                    setBatchOperation(false);
                    return result;
                }
                catch (error) {
                    setBatchOperation(false);
                    throw error;
                }
            },
            // Add a player's score to the leaderboard
            addPlayerScoreToLeaderboard: async (score, numEntries) => {
                // Validate that we have a game ID
                if (!gameMetadata?.gameId) {
                    const errorMsg = 'Cannot submit score: Game ID not available. This game may not be saved yet.';
                    _lib.log(`[Leaderboard] ${errorMsg}`);
                    throw new Error(errorMsg);
                }
                try {
                    // Send message to parent to make the API call
                    const messageId = `leaderboard_add_${Date.now()}`;
                    const response = await sendMessageToParentWithResponse({
                        type: 'LEADERBOARD_ADD_SCORE',
                        messageId,
                        payload: {
                            gameId: gameMetadata.gameId,
                            score: String(score), // API expects string
                            numEntries
                        }
                    }, handleLeaderboardResponse);
                    if (response.error) {
                        _lib.log(`Failed to add score to leaderboard: ${response.error}`);
                        throw new Error(response.error);
                    }
                    return response.data;
                }
                catch (error) {
                    _lib.log(`Error adding score to leaderboard: ${error}`);
                    throw error;
                }
            },
            // Get the top N entries from a leaderboard
            getTopNEntriesFromLeaderboard: async (numEntries) => {
                // Validate that we have a game ID
                if (!gameMetadata?.gameId) {
                    const errorMsg = 'Cannot get leaderboard: Game ID not available. This game may not be saved yet.';
                    _lib.log(`[Leaderboard] ${errorMsg}`);
                    throw new Error(errorMsg);
                }
                try {
                    // Send message to parent to make the API call
                    const messageId = `leaderboard_get_${Date.now()}`;
                    const response = await sendMessageToParentWithResponse({
                        type: 'LEADERBOARD_GET_ENTRIES',
                        messageId,
                        payload: {
                            gameId: gameMetadata.gameId,
                            numEntries
                        }
                    }, handleLeaderboardResponse);
                    if (response.error) {
                        _lib.log(`Failed to get leaderboard entries: ${response.error}`);
                        throw new Error(response.error);
                    }
                    return response.data;
                }
                catch (error) {
                    _lib.log(`Error getting leaderboard entries: ${error}`);
                    throw error;
                }
            },
            // Save user's game state
            saveUserGameState: async (state) => {
                // Validate that we have a game ID
                if (!gameMetadata?.gameId) {
                    const errorMsg = 'Cannot save game state: Game ID not available. This game may not be saved yet.';
                    _lib.log(`[UserGameState] ${errorMsg}`);
                    throw new Error(errorMsg);
                }
                try {
                    // Deep clone the state to avoid DataCloneError from Proxy objects
                    // This ensures the state can be safely passed via postMessage
                    const clonedState = JSON.parse(JSON.stringify(state));
                    // Send message to parent to make the API call
                    const messageId = `user_game_state_set_${Date.now()}`;
                    const response = await sendMessageToParentWithResponse({
                        type: 'USER_GAME_STATE_SET',
                        messageId,
                        payload: {
                            gameId: gameMetadata.gameId,
                            state: clonedState
                        }
                    }, handleUserGameStateResponse);
                    if (response.error) {
                        _lib.log(`Failed to save game state: ${response.error}`);
                        throw new Error(response.error);
                    }
                    return response.data;
                }
                catch (error) {
                    _lib.log(`Error saving game state: ${error}`);
                    throw error;
                }
            },
            // Get user's game state
            getUserGameState: async () => {
                // Validate that we have a game ID
                if (!gameMetadata?.gameId) {
                    const errorMsg = 'Cannot get game state: Game ID not available. This game may not be saved yet.';
                    _lib.log(`[UserGameState] ${errorMsg}`);
                    throw new Error(errorMsg);
                }
                try {
                    // Send message to parent to make the API call
                    const messageId = `user_game_state_get_${Date.now()}`;
                    const response = await sendMessageToParentWithResponse({
                        type: 'USER_GAME_STATE_GET',
                        messageId,
                        payload: {
                            gameId: gameMetadata.gameId
                        }
                    }, handleUserGameStateResponse);
                    if (response.error) {
                        _lib.log(`Failed to get game state: ${response.error}`);
                        throw new Error(response.error);
                    }
                    return response.data;
                }
                catch (error) {
                    _lib.log(`Error getting game state: ${error}`);
                    throw error;
                }
            },
            // Delete user's game state
            deleteUserGameState: async () => {
                // Validate that we have a game ID
                if (!gameMetadata?.gameId) {
                    const errorMsg = 'Cannot delete game state: Game ID not available. This game may not be saved yet.';
                    _lib.log(`[UserGameState] ${errorMsg}`);
                    throw new Error(errorMsg);
                }
                try {
                    // Send message to parent to make the API call
                    const messageId = `user_game_state_delete_${Date.now()}`;
                    const response = await sendMessageToParentWithResponse({
                        type: 'USER_GAME_STATE_DELETE',
                        messageId,
                        payload: {
                            gameId: gameMetadata.gameId
                        }
                    }, handleUserGameStateResponse);
                    if (response.error) {
                        _lib.log(`Failed to delete game state: ${response.error}`);
                        throw new Error(response.error);
                    }
                    return response.data;
                }
                catch (error) {
                    _lib.log(`Error deleting game state: ${error}`);
                    throw error;
                }
            }
            // getGameDimensions() is defined below
        };
        // Store game metadata for overlay and leaderboard
        let gameMetadata = null;
        // Click-to-play overlay function (private, not exposed to AI)
        function createClickToPlayOverlay(onClickCallback) {
            // Guard: Don't create overlay if one already exists
            if (document.querySelector('[data-astrocade-overlay="click-to-play"]')) {
                _lib.log('[Overlay] Click-to-play overlay already exists');
                return;
            }
            try {
                // Log overlay creation attempt
                _lib.log('[Overlay] Creating click-to-play overlay');
                // Ensure DOM is ready
                if (!document.body) {
                    _lib.log('[Overlay] ERROR: document.body not available');
                    return;
                }
                // Add Poppins font to the document if not already added
                if (!document.querySelector('link[href*="fonts.googleapis.com/css2?family=Poppins"]')) {
                    // Add preconnect for Google Fonts
                    const preconnect1 = document.createElement('link');
                    preconnect1.rel = 'preconnect';
                    preconnect1.href = 'https://fonts.googleapis.com';
                    document.head.appendChild(preconnect1);
                    const preconnect2 = document.createElement('link');
                    preconnect2.rel = 'preconnect';
                    preconnect2.href = 'https://fonts.gstatic.com';
                    preconnect2.crossOrigin = 'anonymous';
                    document.head.appendChild(preconnect2);
                    // Add Poppins font stylesheet - only 900 weight
                    const fontLink = document.createElement('link');
                    fontLink.rel = 'stylesheet';
                    fontLink.href = 'https://fonts.googleapis.com/css2?family=Poppins:wght@900&display=swap';
                    document.head.appendChild(fontLink);
                }
                // Create overlay element
                const overlay = document.createElement('div');
                overlay.setAttribute('data-astrocade-overlay', 'click-to-play');
                // Apply inline styles for the overlay - 75% opacity
                overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0, 0, 0, 0.75);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 99999;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        -moz-user-select: none;
        -ms-user-select: none;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
    `;
                // Create simple text element
                const text = document.createElement('div');
                text.textContent = 'Tap to play!';
                text.style.cssText = `
        color: white;
        font-size: 48px;
        font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
        font-weight: 900;
        pointer-events: none;
    `;
                // Add text to overlay
                overlay.appendChild(text);
                // Add click/touch handler to remove overlay and trigger callback
                const handleClick = (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    overlay.remove();
                    // Send analytics event for play overlay click
                    const analyticsMessage = {
                        type: 'ANALYTICS_MESSAGE',
                        eventName: 'play_overlay_clicked',
                        eventData: {
                            gameTitle: gameMetadata?.title || '',
                            gameOwnerUsername: gameMetadata?.username || '',
                            gameId: gameMetadata?.gameId || '',
                            source: 'click_to_play_overlay'
                        }
                    };
                    window.parent.postMessage(analyticsMessage, '*');
                    // Execute the callback to run the game
                    onClickCallback();
                };
                // Add both click and touch event handlers for mobile compatibility
                overlay.addEventListener('click', handleClick);
                overlay.addEventListener('touchstart', handleClick, {passive: false});
                // Add to document
                document.body.appendChild(overlay);
                _lib.log('[Overlay] Click-to-play overlay created successfully');
            }
            catch (error) {
                _lib.log(`[Overlay] ERROR: Failed to create overlay: ${error}`);
            }
        }
        // Set up FPS tracking
        function createRunningFpsTracker() {
            let n = 0;
            let mean = 0;
            let M2 = 0;
            return function (x) {
                n++;
                const d = x - mean;
                mean += d / n;
                M2 += d * (x - mean);
                const stdDev = n > 1 ? Math.sqrt(M2 / (n - 1)) : 0;
                return {mean, stdDev, n};
            };
        }
        let fpsUpdate = createRunningFpsTracker();
        let lastFpsUpdateTime = performance.now();
        let lastFpsReportTime = performance.now();
        let gameLoadStartTime = null; // Track when game loads in play mode
        const FPS_REPORT_INTERVAL = 1000; // Report FPS every 1 second
        const FPS_INITIAL_DELAY = 5000; // Don't log FPS for the first 5 seconds
        function resetFpsTracking(currentTime) {
            fpsUpdate = createRunningFpsTracker();
            lastFpsUpdateTime = currentTime;
            lastFpsReportTime = currentTime;
        }
        const trackFps = (currentTime) => {
            const dt = currentTime - lastFpsUpdateTime;
            lastFpsUpdateTime = currentTime;
            // Only track FPS in play mode and after initial delay
            const shouldTrack = currentMode === 'play' &&
                gameLoadStartTime !== null &&
                (currentTime - gameLoadStartTime) >= FPS_INITIAL_DELAY;
            if (shouldTrack) {
                const fpsStats = fpsUpdate(dt);
                // Report FPS at intervals
                const timeSinceLastReport = currentTime - lastFpsReportTime;
                if (shouldTrack && timeSinceLastReport >= FPS_REPORT_INTERVAL) {
                    // Send FPS to parent
                    window.parent.postMessage({
                        type: 'GAME_FPS_UPDATE',
                        fps: (1000 / fpsStats.mean).toFixed(0),
                        fpsStd: fpsStats.stdDev.toFixed(2),
                        fpsSamples: fpsStats.n,
                        timestamp: currentTime
                    }, '*');
                    // Reset counters
                    resetFpsTracking(currentTime);
                }
            }
            else {
                lastFpsReportTime = currentTime;
            }
            requestAnimationFrame(trackFps);
        };
        // reset fps counting when we return from focus/visibility change:
        window.addEventListener('focus', () => {resetFpsTracking(performance.now());});
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                resetFpsTracking(performance.now());
            }
        });
        // Start FPS tracking
        requestAnimationFrame(trackFps);
        // The internal message listener that drives the game.
        window.addEventListener('message', async (event) => {
            if (!event.data || !event.data.type)
                return;
            const message = event.data;
            let ackMessage;
            try {
                switch (message.type) {
                    case 'PREPARE_FOR_RELOAD': {
                        // Flush any pending commits before switching modes/reloading
                        flushPendingCommits();
                        break;
                    }
                    case 'RUN_WITH_CONFIG': {
                        // Clear callbacks when reloading
                        callbackManager.clear();
                        const {gameConfig, mode, gameMetadata: metadata, hideClickToPlayOverlay, runId} = message;
                        // Store game metadata for overlay and leaderboard
                        gameMetadata = metadata || null;
                        // Update current mode
                        currentMode = mode || 'play';
                        // Set game load start time for FPS tracking (only in play mode)
                        if (currentMode === 'play') {
                            gameLoadStartTime = performance.now();
                        }
                        else {
                            gameLoadStartTime = null;
                        }
                        // Create proxied config for automatic change detection
                        window.gameConfig = createProxiedConfig(gameConfig);
                        window.mode = mode;
                        // Send initial state if in edit mode (live update only, no commit)
                        if (currentMode === 'edit' && gameConfig) {
                            // Send live update immediately to sync UI
                            // Use sendLiveUpdate which handles serialization
                            sendLiveUpdate();
                            // DO NOT send commit - the parent already has the committed state
                            // This prevents duplicate commits during undo/redo operations
                        }
                        // Check if run function exists
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        const windowWithRun = window;
                        // Function to actually run the game
                        const executeRun = async () => {
                            if (typeof windowWithRun.run === 'function') {
                                try {
                                    // IMPORTANT: run() only takes mode. window.gameConfig is already set up!
                                    // IMPORTANT: we await run() to ensure that all initial assets have been loaded
                                    // and that setup is complete
                                    await windowWithRun.run(mode || 'play');
                                    window.parent.postMessage({
                                        type: 'RUN_COMPLETED',
                                        messageId: message.messageId,
                                        runId: runId
                                    }, '*');
                                }
                                catch (error) {
                                    // Send GAME_ERROR to parent for proper error tracking
                                    const errorMessage = error instanceof Error ? error.message : String(error);
                                    const errorStack = error instanceof Error ? error.stack : undefined;
                                    window.parent.postMessage({
                                        type: 'GAME_ERROR',
                                        error: {
                                            message: `Game run() function threw an error: ${errorMessage}`,
                                            stack: errorStack,
                                            timestamp: Date.now()
                                        }
                                    }, '*');
                                }
                            }
                            else {
                                _lib.log("ERROR: 'run(mode)' function is not defined by the game script.");
                                // Send analytics for missing run function
                                window.parent.postMessage({
                                    type: 'ANALYTICS_MESSAGE',
                                    eventName: 'run_function_missing',
                                    eventData: {
                                        gameId: gameMetadata?.gameId || '',
                                        mode: mode
                                    }
                                }, '*');
                                _lib.log(`Available global functions: ${Object.keys(window).filter(k => typeof window[k] === 'function' && !k.startsWith('__')).join(', ')}`);
                                // Try to find any script tags in the document
                                const scripts = Array.from(document.getElementsByTagName('script'));
                                _lib.log(`Found ${scripts.length} script tags in the document`);
                                scripts.forEach((script, index) => {
                                    _lib.log(`Script ${index}: ${script.src || 'inline'}, data-astrocade: ${script.getAttribute('data-astrocade-injected') || 'none'}`);
                                });
                            }
                        };
                        // Show click-to-play overlay in play mode unless explicitly hidden
                        if (mode === 'play' && !hideClickToPlayOverlay) {
                            // Use requestAnimationFrame to ensure DOM has been painted
                            requestAnimationFrame(() => {
                                // Double RAF to ensure layout is complete
                                requestAnimationFrame(() => {
                                    createClickToPlayOverlay(executeRun);
                                });
                            });
                        }
                        else {
                            // No overlay, run immediately
                            await executeRun();
                        }
                        break;
                    }
                    case 'INVOKE_CALLBACK': {
                        callbackManager.invoke(message.callbackId, ...(message.args || []));
                        break;
                    }
                    default:
                        // Use console.warn instead of _lib.log to avoid infinite message loops
                        // when window.parent === window (local execution)
                        if (message.type !== 'LOG' && message.type !== 'GAME_GESTURE_EVENT') {
                             console.warn(`[lib.ts] Unknown message type: ${message.type}`, message);
                        }
                }
                // If message processing succeeded, prepare success ack
                if (message.messageId) {
                    ackMessage = {
                        type: 'IFRAME_ACK',
                        messageId: message.messageId,
                        status: 'success'
                    };
                }
            }
            catch (error) {
                // If message processing failed, prepare error ack
                if (message.messageId) {
                    ackMessage = {
                        type: 'IFRAME_ACK',
                        messageId: message.messageId,
                        status: 'error',
                        error: {
                            message: error instanceof Error ? error.message : 'Unknown error',
                            stack: error instanceof Error ? error.stack : undefined
                        }
                    };
                }
                // Also log the error
                _lib.log(`[lib.ts] Error processing message ${message.type}: ${error}`);
            }
            // Send acknowledgment if messageId was provided
            if (ackMessage) {
                window.parent.postMessage(ackMessage, '*');
            }
        });
        return _lib;
    })();
    // We attach it to the window so it's globally accessible in the iframe's script.
    window.lib = lib;
})(); // End of IIFE
