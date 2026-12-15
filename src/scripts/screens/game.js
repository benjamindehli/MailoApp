// The "Spill" screen: guess the name of a logo, or the logo for a name, until three wrong answers

import { images, filterByType, getImageUrl } from "../dataHelpers.js";
import {
    playCorrectSound,
    playNewInCollectionSound,
    playWrongSound,
    clearConfetti,
    confettiFromElement,
    celebrate
} from "../effects.js";
import { createGame, nextQuestion, answerQuestion, isGameLost, isNewRecord, GAME_LIVES } from "../gameLogic.js";
import { goBackToMenu } from "../router.js";
import { loadImageFeatures } from "../similarity.js";
import {
    GAME_VARIANT_GUESS_LOGO,
    getStoredScores,
    saveStoredScores,
    addToCollection,
    getCollectionProgress
} from "../storage.js";
import { byId, setHidden, setImageSource, setDialogOpen } from "./dom.js";

const GAME_DELAY_AFTER_CORRECT_MS = 900;
const GAME_DELAY_AFTER_WRONG_MS = 2200;

// The wait before the next question. Not part of the state, since nothing is drawn from it.
let nextQuestionTimeoutId = null;

export function startGame(store, type, variant) {
    clearTimeout(nextQuestionTimeoutId);
    const game = createGame(type, variant, filterByType(images, type), getStoredScores(type, variant));
    // Prepare look-alike detection in the background, in the order the logos will be shown
    loadImageFeatures(game.deck);
    nextQuestion(game);
    store.update((state) => {
        state.game = game;
        state.screen = "game";
    });
}

// Called when leaving the game screen
export function stopGame(store) {
    clearTimeout(nextQuestionTimeoutId);
    clearConfetti();
    if (store.state.game) {
        store.update((state) => {
            state.game = null;
        });
    }
}

function saveRecordsIfImproved(game) {
    const stored = getStoredScores(game.type, game.variant);
    if (game.score > stored.highScore || game.bestStreak > stored.longestStreak) {
        saveStoredScores(game.type, game.variant, {
            highScore: Math.max(stored.highScore, game.score),
            longestStreak: Math.max(stored.longestStreak, game.bestStreak)
        });
    }
}

function findAnswerButton(title) {
    return [...byId("game-answers").children].find((buttonElement) => buttonElement.dataset.title === title);
}

function handleAnswer(store, title) {
    const game = store.state.game;
    if (!game || game.answer || game.isOver) {
        return;
    }
    const isCorrect = store.update(() => {
        const correct = answerQuestion(game, title);
        if (correct) {
            game.answer.isNewInCollection = addToCollection(game.question.image);
            // Save as we go, so records are kept even if the game is left midway
            saveRecordsIfImproved(game);
        }
        return correct;
    });

    if (isCorrect) {
        playCorrectSound();
        confettiFromElement(findAnswerButton(title));
        if (game.answer.isNewInCollection) {
            const { collected, total } = getCollectionProgress(game.type);
            if (collected === total) {
                // The whole category is collected
                celebrate();
            } else {
                playNewInCollectionSound();
            }
        }
    } else {
        playWrongSound();
    }

    nextQuestionTimeoutId = setTimeout(
        () => {
            if (store.state.game !== game) {
                return;
            }
            if (isGameLost(game)) {
                endGame(store, game);
            } else {
                store.update(() => nextQuestion(game));
            }
        },
        isCorrect ? GAME_DELAY_AFTER_CORRECT_MS : GAME_DELAY_AFTER_WRONG_MS
    );
}

function endGame(store, game) {
    store.update(() => {
        saveRecordsIfImproved(game);
        game.isOver = true;
    });
    if (isNewRecord(game)) {
        celebrate();
    }
}

export function initGame(store) {
    byId("game-show-image-types-menu-screen").addEventListener("click", goBackToMenu);
    byId("game-over-menu-button").addEventListener("click", goBackToMenu);
    // Closing the game over dialog with the Escape key does the same as "Velg kategori"
    byId("game-over").addEventListener("close", () => {
        if (store.state.screen === "game" && store.state.game?.isOver) {
            goBackToMenu();
        }
    });
    byId("game-over-play-again-button").addEventListener("click", () => {
        const { type, variant } = store.state.game;
        startGame(store, type, variant);
    });
    byId("game-answers").addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".game-answer-button");
        if (buttonElement) {
            handleAnswer(store, buttonElement.dataset.title);
        }
    });
}

function createAnswerButton(image, isGuessLogo) {
    const buttonElement = document.createElement("button");
    buttonElement.classList.add("game-answer-button");
    buttonElement.dataset.title = image.title;
    if (isGuessLogo) {
        const imageElement = document.createElement("img");
        imageElement.setAttribute("src", getImageUrl(image));
        // Empty alt text on purpose: the name would give away the answer
        imageElement.setAttribute("alt", "");
        buttonElement.appendChild(imageElement);
    } else {
        buttonElement.textContent = image.title;
    }
    return buttonElement;
}

function renderStats(game) {
    byId("game-score").textContent = game.score;
    byId("game-streak").textContent = game.streak;
    const hearts = Array.from({ length: GAME_LIVES }, (_, index) => {
        const heartElement = document.createElement("span");
        heartElement.textContent = "♥";
        heartElement.classList.add("game-heart");
        heartElement.classList.toggle("lost", index >= game.lives);
        return heartElement;
    });
    byId("game-lives").replaceChildren(...hearts);
}

function renderAnswer(game) {
    const { question, answer } = game;
    [...byId("game-answers").children].forEach((buttonElement) => {
        const title = buttonElement.dataset.title;
        // After answering, the right answer is always marked, and the chosen one too if it was wrong
        const isCorrect = Boolean(answer) && title === question.image.title;
        const isWrong = Boolean(answer) && !answer.isCorrect && title === answer.title;
        buttonElement.classList.toggle("correct", isCorrect);
        buttonElement.classList.toggle("wrong", isWrong);
        buttonElement.classList.toggle("faded", Boolean(answer) && !isCorrect && !isWrong);

        const hasBadge = Boolean(buttonElement.querySelector(".new-in-collection-badge"));
        if (isCorrect && answer.isNewInCollection && !hasBadge) {
            const badgeElement = document.createElement("span");
            badgeElement.classList.add("new-in-collection-badge");
            badgeElement.textContent = "★ Ny!";
            buttonElement.appendChild(badgeElement);
        }
    });
}

function renderGameOver(game) {
    const records = getStoredScores(game.type, game.variant);
    byId("game-over-score").textContent = game.score;
    byId("game-over-streak").textContent = game.bestStreak;
    byId("game-over-high-score").textContent = records.highScore;
    byId("game-over-longest-streak").textContent = records.longestStreak;
    setHidden(byId("game-over-new-record"), !isNewRecord(game));
}

// The answer buttons are only made again for a new question
let renderedQuestion = null;

export function renderGame(state) {
    const isVisible = state.screen === "game" && Boolean(state.game);
    setHidden(byId("game-screen"), !isVisible);
    // Closed together with the screen, since an open modal dialog would block the rest of the app
    setDialogOpen(byId("game-over"), isVisible && state.game.isOver);
    if (!isVisible) {
        return;
    }
    const game = state.game;
    const isGuessLogo = game.variant === GAME_VARIANT_GUESS_LOGO;
    byId("game-screen").classList.toggle("guess-logo", isGuessLogo);
    renderStats(game);

    if (renderedQuestion !== game.question) {
        const image = game.question.image;
        if (isGuessLogo) {
            byId("game-question-title").textContent = image.title;
        } else {
            setImageSource(byId("game-image"), getImageUrl(image));
            byId("game-image").setAttribute("alt", "");
        }
        const buttons = game.question.options.map((option) => createAnswerButton(option, isGuessLogo));
        byId("game-answers").replaceChildren(...buttons);
        renderedQuestion = game.question;
    }
    renderAnswer(game);
    if (game.isOver) {
        renderGameOver(game);
    }
}
