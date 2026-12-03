const GAME_LIVES = 3;
const GAME_ANSWER_COUNT = 4;
const GAME_DELAY_AFTER_CORRECT_MS = 900;
const GAME_DELAY_AFTER_WRONG_MS = 2200;
// For every this many points, one more wrong answer is a look-alike logo instead of a random one
const GAME_POINTS_PER_DIFFICULTY_STEP = 5;
// Look-alikes are picked randomly among this many of the most similar logos, for variation
const GAME_SIMILAR_POOL_SIZE = 6;

class GameState {
    // Pass lastChanceImages to start a "Siste sjanse" round with only those logos
    constructor(type, variant, lastChanceImages = null) {
        this.type = type;
        this.variant = variant;
        this.isLastChance = Boolean(lastChanceImages);
        this.images = filterByType(images, type);
        this.deck = shuffle(lastChanceImages || this.images);
        this.missedImages = [];
        this.deckIndex = 0;
        this.currentImage = null;
        this.score = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.lives = GAME_LIVES;
        this.locked = false;
        this.timeoutId = null;
        this.recordsAtStart = getStoredScores(type, variant);
    }
}

let gameState = null;

function getGameScreenElement() {
    return document.getElementById("game-screen");
}

function getGameImageElement() {
    return document.getElementById("game-image");
}

function getGameQuestionTitleElement() {
    return document.getElementById("game-question-title");
}

function getGameAnswersElement() {
    return document.getElementById("game-answers");
}

function getGameOverElement() {
    return document.getElementById("game-over");
}

function getLastChanceOverElement() {
    return document.getElementById("last-chance-over");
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

function getSimilarImageCount(state) {
    if (state.isLastChance) {
        // Keep "Siste sjanse" gentle: only random wrong answers
        return 0;
    }
    return Math.min(GAME_ANSWER_COUNT - 1, Math.floor(state.score / GAME_POINTS_PER_DIFFICULTY_STEP));
}

function getAnswerOptions(state, correctImage) {
    const usedTitles = new Set([correctImage.title]);
    const wrongImages = [];
    const addWrongImages = (candidates, maxCount) => {
        for (const image of candidates) {
            if (wrongImages.length >= maxCount) {
                break;
            }
            if (!usedTitles.has(image.title)) {
                usedTitles.add(image.title);
                wrongImages.push(image);
            }
        }
    };

    const similarImageCount = getSimilarImageCount(state);
    if (similarImageCount > 0) {
        const otherImages = state.images.filter((image) => image.title !== correctImage.title);
        const similarPool = getMostSimilarImages(correctImage, otherImages).slice(
            0,
            Math.max(GAME_SIMILAR_POOL_SIZE, similarImageCount * 2)
        );
        addWrongImages(shuffle(similarPool), similarImageCount);
    }
    addWrongImages(shuffle(state.images), GAME_ANSWER_COUNT - 1);

    return shuffle([correctImage, ...wrongImages]);
}

function updateGameStats(state) {
    getGameScreenElement().classList.toggle("last-chance", state.isLastChance);
    document.getElementById("game-progress").textContent = `${state.deckIndex}/${state.deck.length}`;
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
    const isGuessLogo = state.variant === GAME_VARIANT_GUESS_LOGO;
    getGameScreenElement().classList.toggle("guess-logo", isGuessLogo);

    if (isGuessLogo) {
        getGameQuestionTitleElement().textContent = state.currentImage.title;
    } else {
        const imageElement = getGameImageElement();
        imageElement.setAttribute("src", getImageUrl(state.currentImage));
        imageElement.setAttribute("alt", "");
    }

    const answersElement = getGameAnswersElement();
    answersElement.innerHTML = "";
    getAnswerOptions(state, state.currentImage).forEach((image) => {
        const answerButtonElement = document.createElement("button");
        answerButtonElement.classList.add("game-answer-button");
        answerButtonElement.dataset.title = image.title;
        if (isGuessLogo) {
            const answerImageElement = document.createElement("img");
            answerImageElement.setAttribute("src", getImageUrl(image));
            // Empty alt text on purpose: the name would give away the answer
            answerImageElement.setAttribute("alt", "");
            answerButtonElement.appendChild(answerImageElement);
        } else {
            answerButtonElement.textContent = image.title;
        }
        answerButtonElement.addEventListener("click", () => {
            handleAnswer(state, image.title, answerButtonElement);
        });
        answersElement.appendChild(answerButtonElement);
    });
    updateGameStats(state);
}

function saveRecordsIfImproved(state) {
    const stored = getStoredScores(state.type, state.variant);
    if (state.score > stored.highScore || state.bestStreak > stored.longestStreak) {
        saveStoredScores(state.type, state.variant, {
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
        playCorrectSound();
        confettiFromElement(answerButtonElement);
        if (addToCollection(state.currentImage)) {
            const newBadgeElement = document.createElement("span");
            newBadgeElement.classList.add("new-in-collection-badge");
            newBadgeElement.textContent = "★ Ny!";
            answerButtonElement.appendChild(newBadgeElement);
            const { collected, total } = getCollectionProgress(state.type);
            if (collected === total) {
                // The whole category is collected
                celebrate();
            } else {
                playNewInCollectionSound();
            }
        }
        state.score++;
        state.streak++;
        state.bestStreak = Math.max(state.bestStreak, state.streak);
        if (!state.isLastChance) {
            // Save as we go, so records are kept even if the game is left midway
            saveRecordsIfImproved(state);
        }
    } else {
        answerButtonElement.classList.add("wrong");
        playWrongSound();
        answerButtons.forEach((buttonElement) => {
            if (buttonElement.dataset.title === state.currentImage.title) {
                buttonElement.classList.add("correct");
            }
        });
        state.streak = 0;
        if (!state.missedImages.includes(state.currentImage)) {
            state.missedImages.push(state.currentImage);
        }
        if (!state.isLastChance) {
            state.lives--;
        }
    }
    answerButtons.forEach((buttonElement) => {
        if (!buttonElement.classList.contains("correct") && !buttonElement.classList.contains("wrong")) {
            buttonElement.classList.add("faded");
        }
    });
    updateGameStats(state);

    state.timeoutId = setTimeout(
        () => {
            if (state.isLastChance && state.deckIndex >= state.deck.length) {
                showLastChanceOver(state);
            } else if (state.lives <= 0) {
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
    const records = getStoredScores(state.type, state.variant);
    const isNewHighScore = state.score > state.recordsAtStart.highScore;
    const isNewLongestStreak = state.bestStreak > state.recordsAtStart.longestStreak;

    document.getElementById("game-over-score").textContent = state.score;
    document.getElementById("game-over-streak").textContent = state.bestStreak;
    document.getElementById("game-over-high-score").textContent = records.highScore;
    document.getElementById("game-over-longest-streak").textContent = records.longestStreak;

    const newRecordElement = document.getElementById("game-over-new-record");
    if (isNewHighScore || isNewLongestStreak) {
        newRecordElement.classList.remove("hidden");
        celebrate();
    } else {
        newRecordElement.classList.add("hidden");
    }

    const missedCount = state.missedImages.length;
    const lastChanceButtonElement = document.getElementById("game-over-last-chance-button");
    lastChanceButtonElement.textContent = `Siste sjanse (${missedCount} ${missedCount === 1 ? "logo" : "logoer"})`;
    lastChanceButtonElement.classList.toggle("hidden", missedCount === 0);
    // "Spill igjen" is the main button only when there is no "Siste sjanse"
    document.getElementById("game-over-play-again-button").classList.toggle("primary", missedCount === 0);

    getGameOverElement().classList.remove("hidden");
}

function showLastChanceOver(state) {
    const total = state.deck.length;
    const allCorrect = state.score === total;
    document.getElementById("last-chance-over-title").textContent = allCorrect ? "Supert! Alle riktige!" : "Bra jobba!";
    if (allCorrect) {
        celebrate();
    }
    document.getElementById("last-chance-over-result").textContent = `Du klarte ${state.score} av ${total}`;
    getLastChanceOverElement().classList.remove("hidden");
}

function hideGameOverlays() {
    getGameOverElement().classList.add("hidden");
    getLastChanceOverElement().classList.add("hidden");
}

function startLastChance(previousState) {
    const missedImages = previousState.missedImages;
    stopGame();
    gameState = new GameState(previousState.type, previousState.variant, missedImages);
    hideGameOverlays();
    showNextQuestion(gameState);
}

function startGame(type, variant) {
    stopGame();
    gameState = new GameState(type, variant);
    hideGameOverlays();
    // Prepare look-alike detection in the background, in the order the logos will be shown
    loadImageFeatures(gameState.deck);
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

function exitGameToMenu(appState) {
    stopGame();
    hideGameScreen();
    updateImageTypesMenuRecords(appState);
    showImageTypesMenuScreen();
}

function initGame(appState) {
    document.getElementById("game-show-image-types-menu-screen").addEventListener("click", () => exitGameToMenu(appState));
    document.getElementById("game-over-menu-button").addEventListener("click", () => exitGameToMenu(appState));
    document.getElementById("last-chance-over-menu-button").addEventListener("click", () => exitGameToMenu(appState));
    const playAgain = () => {
        if (gameState) {
            startGame(gameState.type, gameState.variant);
        }
    };
    document.getElementById("game-over-play-again-button").addEventListener("click", playAgain);
    document.getElementById("last-chance-over-play-again-button").addEventListener("click", playAgain);
    document.getElementById("game-over-last-chance-button").addEventListener("click", () => {
        if (gameState) {
            startLastChance(gameState);
        }
    });
}
