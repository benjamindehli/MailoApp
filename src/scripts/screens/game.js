// The "Spill" screen: guess the name of a logo, or the logo for a name, until three wrong answers

import { images, filterByType, getImageUrl } from "../dataHelpers.js";
import {
    playCorrectSound,
    playNewInCollectionSound,
    playMasteredSound,
    playWrongSound,
    clearConfetti,
    confettiFromElement,
    celebrate
} from "../effects.js";
import { unlockReachedAchievements } from "../achievements.js";
import { createGame, nextQuestion, answerQuestion, isGameLost, isNewRecord, GAME_LIVES } from "../gameLogic.js";
import { getCorrectAnswerXp, getLevelProgress, sumXp } from "../progression.js";
import { goBackToMenu } from "../router.js";
import {
    GAME_VARIANT_GUESS_LOGO,
    getStoredScores,
    saveStoredScores,
    addToCollection,
    getCollectionProgress,
    getStoredXp,
    addStoredXp
} from "../storage.js";
import { byId, setHidden, setImageSource, setDialogOpen } from "./dom.js";

const GAME_DELAY_AFTER_CORRECT_MS = 900;
const GAME_DELAY_AFTER_WRONG_MS = 2200;
// Longer, so there is time to see a new level or achievement
const GAME_DELAY_AFTER_NEWS_MS = 2400;

// The wait before the next question. Not part of the state, since nothing is drawn from it.
let nextQuestionTimeoutId = null;

export function startGame(store, type, variant) {
    clearTimeout(nextQuestionTimeoutId);
    const game = createGame(type, variant, filterByType(images, type), getStoredScores(type, variant));
    game.levelAtStart = getLevelProgress(getStoredXp()).level;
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

// Saves the catch, the XP and any achievements for a correct answer, and notes on game.answer what it led to
function rewardCorrectAnswer(game) {
    const { isNew, isMastered } = addToCollection(game.question.image, game.variant);
    const { collected, mastered, total } = getCollectionProgress(game.type);
    const rewards = getCorrectAnswerXp({
        streak: game.streak,
        isNew,
        isMastered,
        isCategoryCollected: isNew && collected === total,
        isCategoryMastered: isMastered && mastered === total
    });
    const levelBefore = getLevelProgress(getStoredXp()).level;
    const xp = sumXp(rewards);
    addStoredXp(xp);
    // After the XP for the answer, since that XP can give a new level, and with it a level achievement
    const achievements = unlockReachedAchievements(game.streak);
    game.achievementsUnlocked.push(...achievements);
    game.xpEarned += xp + achievements.reduce((sum, achievement) => sum + achievement.xp, 0);
    const levelAfter = getLevelProgress(getStoredXp()).level;
    Object.assign(game.answer, {
        isNewInCollection: isNew,
        isMastered,
        rewards,
        achievements,
        newLevel: levelAfter > levelBefore ? levelAfter : null
    });
}

function playCorrectAnswerEffects(answer, buttonElement) {
    playCorrectSound();
    confettiFromElement(buttonElement);
    const isCategoryComplete = answer.rewards.some(
        ({ reason }) => reason === "categoryCollected" || reason === "categoryMastered"
    );
    if (isCategoryComplete || answer.newLevel || answer.achievements.length > 0) {
        celebrate();
    } else if (answer.isMastered) {
        playMasteredSound();
    } else if (answer.isNewInCollection) {
        playNewInCollectionSound();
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
            rewardCorrectAnswer(game);
            // Save as we go, so records are kept even if the game is left midway
            saveRecordsIfImproved(game);
        }
        return correct;
    });

    if (isCorrect) {
        playCorrectAnswerEffects(game.answer, findAnswerButton(title));
    } else {
        playWrongSound();
    }
    const hasNews = isCorrect && (game.answer.newLevel || game.answer.achievements.length > 0);
    let delay = GAME_DELAY_AFTER_CORRECT_MS;
    if (!isCorrect) {
        delay = GAME_DELAY_AFTER_WRONG_MS;
    } else if (hasNews) {
        delay = GAME_DELAY_AFTER_NEWS_MS;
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
        delay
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

        const hasBadge = Boolean(buttonElement.querySelector(".xp-badge"));
        if (isCorrect && answer.isCorrect && !hasBadge) {
            buttonElement.appendChild(createXpBadge(answer));
        }
    });
    byId("game-level-up").textContent = answer?.newLevel ? `Nivå ${answer.newLevel}!` : "";
    renderAchievementBanner(answer?.achievements ?? []);
}

// "🏆 Første fangst +25 XP", one line for each achievement the answer unlocked
let renderedAchievements = [];

function renderAchievementBanner(achievements) {
    if (achievements === renderedAchievements) {
        return;
    }
    const lines = achievements.map((achievement) => {
        const lineElement = document.createElement("div");
        lineElement.classList.add("game-achievement");
        lineElement.textContent = `🏆 ${achievement.title} +${achievement.xp} XP`;
        return lineElement;
    });
    byId("game-achievements").replaceChildren(...lines);
    renderedAchievements = achievements;
}

// E.g. "+37 ★ Ny!": the XP for the answer, and what it did for the collection
function createXpBadge(answer) {
    const badgeElement = document.createElement("span");
    badgeElement.classList.add("xp-badge");
    let text = `+${sumXp(answer.rewards)}`;
    if (answer.isMastered) {
        text += " ★★ Mestret!";
        badgeElement.classList.add("mastered");
    } else if (answer.isNewInCollection) {
        text += " ★ Ny!";
        badgeElement.classList.add("new");
    }
    badgeElement.textContent = text;
    return badgeElement;
}

function renderGameOver(game) {
    const records = getStoredScores(game.type, game.variant);
    byId("game-over-score").textContent = game.score;
    byId("game-over-streak").textContent = game.bestStreak;
    byId("game-over-high-score").textContent = records.highScore;
    byId("game-over-longest-streak").textContent = records.longestStreak;
    byId("game-over-xp").textContent = `+${game.xpEarned}`;
    const { level } = getLevelProgress(getStoredXp());
    byId("game-over-level").textContent = level > game.levelAtStart ? `⬆ ${level}` : level;
    const hasAchievements = game.achievementsUnlocked.length > 0;
    setHidden(byId("game-over-achievements-term"), !hasAchievements);
    setHidden(byId("game-over-achievements"), !hasAchievements);
    // Only the number, so the dialog fits on small phones. The names were shown during the game.
    byId("game-over-achievements").textContent = `🏆 ${game.achievementsUnlocked.length} nye`;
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
