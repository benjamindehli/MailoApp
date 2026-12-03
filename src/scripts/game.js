const GAME_LIVES = 3;
const GAME_ANSWER_COUNT = 4;
const GAME_DELAY_AFTER_CORRECT_MS = 900;
const GAME_DELAY_AFTER_WRONG_MS = 2200;

class GameState {
    constructor(type) {
        this.type = type;
        this.images = filterByType(images, type);
        this.deck = shuffle(this.images);
        this.deckIndex = 0;
        this.currentImage = null;
        this.score = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.lives = GAME_LIVES;
        this.locked = false;
        this.timeoutId = null;
        this.recordsAtStart = getStoredScores(type);
    }
}

let gameState = null;

function getGameScreenElement() {
    return document.getElementById("game-screen");
}

function getGameImageElement() {
    return document.getElementById("game-image");
}

function getGameAnswersElement() {
    return document.getElementById("game-answers");
}

function getGameOverElement() {
    return document.getElementById("game-over");
}

function showGameScreen() {
    getGameScreenElement().classList.remove("hidden");
}

function hideGameScreen() {
    getGameScreenElement().classList.add("hidden");
}

function drawNextImage(state) {
    if (state.deckIndex >= state.deck.length) {
        // All logos have been shown once: reshuffle, but avoid showing the same logo twice in a row
        let newDeck = shuffle(state.images);
        if (newDeck.length > 1 && newDeck[0] === state.currentImage) {
            newDeck.push(newDeck.shift());
        }
        state.deck = newDeck;
        state.deckIndex = 0;
    }
    const image = state.deck[state.deckIndex];
    state.deckIndex++;
    return image;
}

function getAnswerOptions(state, correctImage) {
    const usedTitles = new Set([correctImage.title]);
    const wrongTitles = [];
    for (const image of shuffle(state.images)) {
        if (wrongTitles.length >= GAME_ANSWER_COUNT - 1) {
            break;
        }
        if (!usedTitles.has(image.title)) {
            usedTitles.add(image.title);
            wrongTitles.push(image.title);
        }
    }
    return shuffle([correctImage.title, ...wrongTitles]);
}

function updateGameStats(state) {
    document.getElementById("game-score").textContent = state.score;
    document.getElementById("game-streak").textContent = state.streak;
    const livesElement = document.getElementById("game-lives");
    livesElement.innerHTML = "";
    for (let i = 0; i < GAME_LIVES; i++) {
        const heartElement = document.createElement("span");
        heartElement.textContent = "♥";
        heartElement.classList.add("game-heart");
        if (i >= state.lives) {
            heartElement.classList.add("lost");
        }
        livesElement.appendChild(heartElement);
    }
}

function showNextQuestion(state) {
    state.locked = false;
    state.currentImage = drawNextImage(state);

    const imageElement = getGameImageElement();
    imageElement.setAttribute("src", getImageUrl(state.currentImage));
    imageElement.setAttribute("alt", "");

    const answersElement = getGameAnswersElement();
    answersElement.innerHTML = "";
    getAnswerOptions(state, state.currentImage).forEach((title) => {
        const answerButtonElement = document.createElement("button");
        answerButtonElement.classList.add("game-answer-button");
        answerButtonElement.textContent = title;
        answerButtonElement.addEventListener("click", () => {
            handleAnswer(state, title, answerButtonElement);
        });
        answersElement.appendChild(answerButtonElement);
    });
}

function saveRecordsIfImproved(state) {
    const stored = getStoredScores(state.type);
    if (state.score > stored.highScore || state.bestStreak > stored.longestStreak) {
        saveStoredScores(state.type, {
            highScore: Math.max(stored.highScore, state.score),
            longestStreak: Math.max(stored.longestStreak, state.bestStreak)
        });
    }
}

function handleAnswer(state, title, answerButtonElement) {
    if (state.locked || state !== gameState) {
        return;
    }
    state.locked = true;
    const isCorrect = title === state.currentImage.title;
    const answerButtons = getGameAnswersElement().querySelectorAll(".game-answer-button");

    if (isCorrect) {
        answerButtonElement.classList.add("correct");
        state.score++;
        state.streak++;
        state.bestStreak = Math.max(state.bestStreak, state.streak);
        // Save as we go, so records are kept even if the game is left midway
        saveRecordsIfImproved(state);
    } else {
        answerButtonElement.classList.add("wrong");
        answerButtons.forEach((buttonElement) => {
            if (buttonElement.textContent === state.currentImage.title) {
                buttonElement.classList.add("correct");
            }
        });
        state.streak = 0;
        state.lives--;
    }
    answerButtons.forEach((buttonElement) => {
        if (!buttonElement.classList.contains("correct") && !buttonElement.classList.contains("wrong")) {
            buttonElement.classList.add("faded");
        }
    });
    updateGameStats(state);

    state.timeoutId = setTimeout(
        () => {
            if (state.lives <= 0) {
                showGameOver(state);
            } else {
                showNextQuestion(state);
            }
        },
        isCorrect ? GAME_DELAY_AFTER_CORRECT_MS : GAME_DELAY_AFTER_WRONG_MS
    );
}

function showGameOver(state) {
    saveRecordsIfImproved(state);
    const records = getStoredScores(state.type);
    const isNewHighScore = state.score > state.recordsAtStart.highScore;
    const isNewLongestStreak = state.bestStreak > state.recordsAtStart.longestStreak;

    document.getElementById("game-over-score").textContent = state.score;
    document.getElementById("game-over-streak").textContent = state.bestStreak;
    document.getElementById("game-over-high-score").textContent = records.highScore;
    document.getElementById("game-over-longest-streak").textContent = records.longestStreak;

    const newRecordElement = document.getElementById("game-over-new-record");
    if (isNewHighScore || isNewLongestStreak) {
        newRecordElement.classList.remove("hidden");
    } else {
        newRecordElement.classList.add("hidden");
    }
    getGameOverElement().classList.remove("hidden");
}

function startGame(type) {
    stopGame();
    gameState = new GameState(type);
    getGameOverElement().classList.add("hidden");
    updateGameStats(gameState);
    showNextQuestion(gameState);
    showGameScreen();
}

function stopGame() {
    if (gameState) {
        clearTimeout(gameState.timeoutId);
        gameState = null;
    }
}

function exitGameToMenu() {
    stopGame();
    hideGameScreen();
    updateImageTypesMenuRecords();
    showImageTypesMenuScreen();
}

function initGame() {
    document.getElementById("game-show-image-types-menu-screen").addEventListener("click", exitGameToMenu);
    document.getElementById("game-over-menu-button").addEventListener("click", exitGameToMenu);
    document.getElementById("game-over-play-again-button").addEventListener("click", () => {
        if (gameState) {
            startGame(gameState.type);
        }
    });
}
