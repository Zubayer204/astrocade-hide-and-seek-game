# Village Hide-and-Seek

This is a local version of the Village Hide-and-Seek game.

## Changes Made to Fix Local Execution and Memory Leaks

1.  **Memory Leak & CPU Spike Fix (Critical)**:
    *   **Infinite Message Loop**: Fixed a critical bug where `lib.js` would receive its own messages (when running locally where `window.parent === window`), log an "Unknown message type" error via `postMessage`, which would be received again as a new message, creating an infinite loop. This was causing rapid memory consumption and high CPU usage.
    *   **Gesture Tracking**: Prevented `gesture_tracking.js` from broadcasting events via `postMessage` when running locally, reducing unnecessary processing.
    *   **Error Reporting**: Prevented `error_handlers.js` from broadcasting errors when running locally.

2.  **Resource Cleanup**:
    *   The game loop now properly stores the `requestAnimationFrame` ID.
    *   A `cleanup()` function was added to `game.js` to cancel any running animation frames and remove all event listeners (keyboard, touch, mouse) before starting a new run.
    *   Event listener callbacks were converted from anonymous functions to named functions (stored in a `handlers` object) to allow proper removal.

3.  **Local Execution Fix**:
    *   `index.html` was modified to automatically call `window.run('play')` when the page loads, instead of waiting for a message from a parent window (which doesn't exist locally).
    *   `game.js` already contained a fallback to initialize `gameConfig` if it wasn't provided by the environment, which is now utilized.
    *   Updated `lib.js` to print logs to the browser console for easier debugging.

## How to Run

1.  Simply open `index.html` in a modern web browser.
2.  The game should load assets and start automatically.
3.  Controls:
    *   **Desktop**: WASD or Arrow Keys to move. Shift to run, Ctrl to crouch. 'E' or Space to hide.
    *   **Mobile**: On-screen joystick and buttons.

## Notes

*   The game attempts to load assets from external URLs. An internet connection is required for the graphics and audio.
*   If you experience issues with audio, you may need to interact with the page (click/tap) first, as browsers block autoplaying audio.
