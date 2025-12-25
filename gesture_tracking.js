// Astrocade gesture tracking
(function () {
    if (window.__gestureTrackingInitialized) return;
    window.__gestureTrackingInitialized = true;

    console.log('[GestureTracking] Initializing gesture detection in iframe');

    // Track touch/mouse state
    let touchStartTime = 0;
    let touchStartX = 0;
    let touchStartY = 0;
    let longPressTimer = null;
    let isDragging = false;
    let lastActivityTime = Date.now();

    // Prevent ghost clicks on mobile - track last touch end time
    let lastTouchEndTime = 0;

    // Helper to send gesture event to parent
    function sendGesture(gestureData) {
        // Don't send messages to ourselves if running locally
        if (window.parent === window) return;

        window.parent.postMessage({
            type: 'GAME_GESTURE_EVENT',
            gesture: gestureData
        }, '*');
        lastActivityTime = Date.now();
    }

    // Helper to calculate swipe direction
    function getSwipeDirection(deltaX, deltaY) {
        const absX = Math.abs(deltaX);
        const absY = Math.abs(deltaY);

        if (absX > absY) {
            return deltaX > 0 ? 'right' : 'left';
        } else {
            return deltaY > 0 ? 'down' : 'up';
        }
    }

    // Track drag state
    let dragDistance = 0;

    // Touch event handlers
    document.addEventListener('touchstart', function (e) {
        touchStartTime = Date.now();
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        isDragging = false;
        dragDistance = 0;

        // Setup long press detection
        longPressTimer = setTimeout(() => {
            if (!isDragging) {
                sendGesture({
                    type: 'long_press',
                    timestamp: Date.now(),
                    x: touchStartX,
                    y: touchStartY,
                    duration: Date.now() - touchStartTime
                });
            }
        }, 500);

        // Handle multi-touch (pinch detection)
        if (e.touches.length > 1) {
            sendGesture({
                type: 'pinch',
                timestamp: touchStartTime,
                touches: e.touches.length
            });
        }
    }, {passive: true});

    document.addEventListener('touchmove', function (e) {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }

        if (!isDragging && e.touches.length === 1) {
            const deltaX = e.touches[0].clientX - touchStartX;
            const deltaY = e.touches[0].clientY - touchStartY;
            const currentDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

            // Mark as dragging but don't send event yet
            if (currentDistance > 10) {
                isDragging = true;
            }
            dragDistance = currentDistance;
        }
    }, {passive: true});

    document.addEventListener('touchend', function (e) {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }

        const touchEndTime = Date.now();
        const touchDuration = touchEndTime - touchStartTime;

        // Get the last touch position
        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;

        const deltaX = touchEndX - touchStartX;
        const deltaY = touchEndY - touchStartY;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

        // Log drag on end if it was a drag
        if (isDragging && distance > 10) {
            sendGesture({
                type: 'drag',
                timestamp: touchEndTime,
                x: touchEndX,
                y: touchEndY,
                deltaX: deltaX,
                deltaY: deltaY,
                distance: Math.round(distance),
                duration: touchDuration
            });
        }
        // Detect swipe (fast movement over distance)
        else if (distance > 50 && touchDuration < 500) {
            sendGesture({
                type: 'swipe',
                timestamp: touchEndTime,
                x: touchEndX,
                y: touchEndY,
                deltaX: deltaX,
                deltaY: deltaY,
                direction: getSwipeDirection(deltaX, deltaY),
                duration: touchDuration
            });
        }
        // Detect tap (short touch without much movement)
        else if (distance < 10 && touchDuration < 200) {
            sendGesture({
                type: 'tap',
                timestamp: touchEndTime,
                x: touchEndX,
                y: touchEndY,
                duration: touchDuration
            });
        }

        isDragging = false;
        dragDistance = 0;

        // Record touch end time to prevent ghost clicks
        lastTouchEndTime = touchEndTime;
    }, {passive: true});

    // Mouse event handlers for desktop
    let mouseDown = false;
    let mouseStartX = 0;
    let mouseStartY = 0;
    let mouseStartTime = 0;
    let mouseDragging = false;

    document.addEventListener('mousedown', function (e) {
        mouseDown = true;
        mouseStartX = e.clientX;
        mouseStartY = e.clientY;
        mouseStartTime = Date.now();
        mouseDragging = false;

        // Setup long press for mouse
        longPressTimer = setTimeout(() => {
            if (mouseDown && !mouseDragging) {
                sendGesture({
                    type: 'long_press',
                    timestamp: Date.now(),
                    x: mouseStartX,
                    y: mouseStartY,
                    duration: Date.now() - mouseStartTime
                });
            }
        }, 500);
    });

    document.addEventListener('mousemove', function (e) {
        if (mouseDown) {
            if (longPressTimer) {
                clearTimeout(longPressTimer);
                longPressTimer = null;
            }

            const deltaX = e.clientX - mouseStartX;
            const deltaY = e.clientY - mouseStartY;
            const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

            // Mark as dragging but don't send event yet
            if (distance > 10) {
                mouseDragging = true;
            }
        }
        // Removed mouse_move tracking when not dragging (too noisy)
    });

    document.addEventListener('mouseup', function (e) {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }

        if (mouseDown) {
            mouseDown = false;
            const mouseEndTime = Date.now();
            const mouseDuration = mouseEndTime - mouseStartTime;

            // Check if this is a ghost click (mouse event shortly after touch event)
            const isGhostClick = (mouseEndTime - lastTouchEndTime) < 500;

            if (isGhostClick) {
                // Ignore ghost clicks on mobile devices
                mouseDragging = false;
                return;
            }

            const deltaX = e.clientX - mouseStartX;
            const deltaY = e.clientY - mouseStartY;
            const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

            // Log drag on end if it was a drag
            if (mouseDragging && distance > 10) {
                sendGesture({
                    type: 'drag',
                    timestamp: mouseEndTime,
                    x: e.clientX,
                    y: e.clientY,
                    deltaX: deltaX,
                    deltaY: deltaY,
                    distance: Math.round(distance),
                    duration: mouseDuration
                });
            }
            // Detect click (short press without much movement)
            else if (distance < 10 && mouseDuration < 200) {
                sendGesture({
                    type: 'click',
                    timestamp: mouseEndTime,
                    x: e.clientX,
                    y: e.clientY,
                    duration: mouseDuration
                });
            }
            mouseDragging = false;
        }
    });

    // Keyboard events for activity tracking
    document.addEventListener('keydown', function (e) {
        // Only log if significant time has passed since last activity
        if (Date.now() - lastActivityTime > 1000) {
            sendGesture({
                type: 'keyboard',
                timestamp: Date.now(),
                key: e.key
            });
        }
    });

    // Detect scroll events
    let scrollThrottle = null;
    document.addEventListener('scroll', function (e) {
        if (!scrollThrottle) {
            scrollThrottle = setTimeout(() => {
                sendGesture({
                    type: 'scroll',
                    timestamp: Date.now(),
                    scrollY: window.scrollY,
                    scrollX: window.scrollX
                });
                scrollThrottle = null;
            }, 200);
        }
    }, {passive: true});

    console.log('[GestureTracking] Gesture detection initialized successfully');
})();
