// The app state, and the one rule for changing it: change it inside store.update(), and every screen
// is drawn again from the new state. Nothing else updates the page.
//
// Saved data (settings, records and collection in storage.js) is not copied into the state. The screens
// read it when drawing, so changes to saved data also go inside store.update() to show up.

export function createInitialState() {
    return {
        // "menu", "profile", "game" or "collection"
        screen: "menu",
        // The tab shown in Profil: "collections" or "achievements"
        profileTab: "collections",
        // The settings dialog, see settings.js
        isSettingsOpen: false,
        // Getting progress back from a backup file in the settings dialog. status is null, "confirm" (a file has
        // been chosen, see readBackup in storage.js), "restored", "invalid" or "newer".
        backup: { status: null, data: null, savedAt: null },
        // Deleting all progress in the settings dialog. status is null, "confirm" (asking for the phrase, with what
        // has been written so far in text) or "done".
        reset: { status: null, text: "" },
        // See createGame in gameLogic.js. null when no game is running.
        game: null,
        collection: {
            type: null,
            // Which logos to show, one of COLLECTION_FILTERS in storage.js
            filter: "all",
            // The key of the logo shown in the detail dialog, or null when it is closed
            detailImageKey: null
        }
    };
}

export function createStore(initialState) {
    const state = initialState;
    const listeners = [];
    return {
        get state() {
            return state;
        },
        // Runs change(state), draws the screens and returns what change returned
        update(change) {
            const result = change(state);
            listeners.forEach((listener) => listener(state));
            return result;
        },
        subscribe(listener) {
            listeners.push(listener);
            listener(state);
        }
    };
}
