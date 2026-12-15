// The app state, and the one rule for changing it: change it inside store.update(), and every screen
// is drawn again from the new state. Nothing else updates the page.
//
// Saved data (settings, records and collection in storage.js) is not copied into the state. The screens
// read it when drawing, so changes to saved data also go inside store.update() to show up.

export function createInitialState() {
    return {
        // "menu", "training", "game" or "collection"
        screen: "menu",
        training: {
            type: null,
            images: [],
            index: 0,
            sortAlphabetically: false,
            showTitle: false,
            showAll: false
        },
        // See createGame in gameLogic.js. null when no game is running.
        game: null,
        collection: {
            type: null,
            isResetDialogOpen: false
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
