document.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    return false;
});

// Disable drag on images
document.addEventListener('dragstart', function (e) {
    if (e.target.tagName === 'IMG') {
        e.preventDefault();
        return false;
    }
});

// Intercept console.error calls
(function () {
    const originalConsoleError = console.error;
    console.error = function (...args) {
        // Call original console.error
        originalConsoleError.apply(console, args);

        // Don't report to parent if local
        if (window.parent === window) return;

        // Report to parent
        window.parent.postMessage({
            type: 'GAME_ERROR',
            error: {
                message: args.map(arg => {
                    if (typeof arg === 'object') {
                        try {
                            return JSON.stringify(arg);
                        } catch (e) {
                            return String(arg);
                        }
                    }
                    return String(arg);
                }).join(' '),
                timestamp: Date.now()
            }
        }, '*');
    };
})();

window.addEventListener('error', function (event) {
    // Report error back to parent for UI display
    window.parent.postMessage({
        type: 'GAME_ERROR',
        error: {
            message: event.message || 'Unknown error',
            stack: event.error?.stack,
            line: event.lineno,
            column: event.colno,
            filename: event.filename,
            timestamp: Date.now()
        }
    }, '*');
});

window.addEventListener('unhandledrejection', function (event) {
    // Report promise rejection back to parent
    window.parent.postMessage({
        type: 'GAME_ERROR',
        error: {
            message: 'Unhandled promise rejection',
            reason: String(event.reason),
            timestamp: Date.now()
        }
    }, '*');
});
