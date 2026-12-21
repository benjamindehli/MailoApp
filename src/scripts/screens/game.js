// The "Spill" screen: guess the name of a logo, or the logo for a name, until three wrong answers

import { images, filterByType, getImageUrl, hasDarkLogos } from "../dataHelpers.js";
import {
    playCorrectSound,
    playNewInCollectionSound,
    playMasteredSound,
    playWrongSound,
    clearConfetti,
    confettiFromRect,
    celebrate,
    celebrateAchievement,
    vibrate,
    VIBRATION
} from "../effects.js";
import { unlockReachedAchievements } from "../achievements.js";
import { createGame, nextQuestion, answerQuestion, isGameLost, isNewRecord, GAME_LIVES } from "../gameLogic.js";
import { getCorrectAnswerXp, getLevelProgress, getLevelTitle, getNewLevelTitle, sumXp } from "../progression.js";
import { goBackToMenu } from "../router.js";
import {
    GAME_VARIANT_GUESS_LOGO,
    getStoredScores,
    saveStoredScores,
    addToCollection,
    getCollectionProgress,
    getStoredXp,
    addStoredXp,
    addPlayedGame,
    saveFlawlessScoreIfImproved,
    requestPersistentStorage
} from "../storage.js";
import { byId, setHidden, setImageSource, setDialogOpen, createMasteredIcon } from "./dom.js";
import { renderLevelBar } from "./progressBars.js";

const GAME_DELAY_AFTER_CORRECT_MS = 900;
const GAME_DELAY_AFTER_WRONG_MS = 2200;
// Longer, so there is time to see a new level or achievement
const GAME_DELAY_AFTER_NEWS_MS = 2400;

// The wait before the next question. Not part of the state, since nothing is drawn from it.
let nextQuestionTimeoutId = null;

export function startGame(store, type, variant) {
    clearTimeout(nextQuestionTimeoutId);
    const game = createGame(type, variant, filterByType(images, type), getStoredScores(type, variant), getStoredXp());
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
    saveFlawlessScoreIfImproved(game.flawlessScore);
    const stored = getStoredScores(game.type, game.variant);
    if (game.score > stored.highScore || game.bestStreak > stored.longestStreak) {
        saveStoredScores(game.type, game.variant, {
            highScore: Math.max(stored.highScore, game.score),
            longestStreak: Math.max(stored.longestStreak, game.bestStreak)
        });
    }
}

// Unlocks the achievements the game has reached, and notes them and their XP on the game
function unlockAchievements(game) {
    const achievements = unlockReachedAchievements(game);
    game.achievementsUnlocked.push(...achievements);
    game.xpEarned += sumXp(achievements);
    return achievements;
}

// Saves the catch, the XP and any achievements for a correct answer, and notes on game.answer what it led to
function rewardCorrectAnswer(game) {
    const { isNew, isMastered } = addToCollection(game.question.image, game.variant);
    if (isNew || isMastered) {
        game.cardsCaught.push({ image: game.question.image, isMastered });
    }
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
    const achievements = unlockAchievements(game);
    game.xpEarned += xp;
    const levelAfter = getLevelProgress(getStoredXp()).level;
    Object.assign(game.answer, {
        isNewInCollection: isNew,
        isMastered,
        rewards,
        achievements,
        newLevel: levelAfter > levelBefore ? levelAfter : null,
        newLevelTitle: getNewLevelTitle(levelBefore, levelAfter)
    });
}

function playCorrectAnswerEffects(answer, buttonRect) {
    playCorrectSound();
    confettiFromRect(buttonRect);
    const isCategoryComplete = answer.rewards.some(
        ({ reason }) => reason === "categoryCollected" || reason === "categoryMastered"
    );
    // An achievement has its own sound, and goes before a new level or a full category, which have the fanfare
    if (answer.achievements.length > 0) {
        celebrateAchievement();
    } else if (isCategoryComplete || answer.newLevel) {
        celebrate();
    } else {
        // The celebrations above vibrate too, in their own way
        vibrate(VIBRATION.correct);
        if (answer.isMastered) {
            playMasteredSound();
        } else if (answer.isNewInCollection) {
            playNewInCollectionSound();
        }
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
    // Where the button is, read before the answer changes the page (see confettiFromRect)
    const buttonRect = findAnswerButton(title).getBoundingClientRect();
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
        playCorrectAnswerEffects(game.answer, buttonRect);
    } else {
        playWrongSound();
        vibrate(VIBRATION.wrong);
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
    // A finished game counts towards achievements like "Fullfør 10 runder", shown in the game over dialog
    // The records are already saved, after each right answer
    const achievements = store.update(() => {
        addPlayedGame();
        game.isOver = true;
        return unlockAchievements(game);
    });
    requestPersistentStorage();
    if (achievements.length > 0) {
        celebrateAchievement();
    } else if (isNewRecord(game)) {
        celebrate();
    }
}

export function initGame(store) {
    // Ready to pop again for the next catch (the "+1" floating up from it ends its own animation too)
    byId("game-caught-stat").addEventListener("animationend", (event) => {
        if (event.target === event.currentTarget) {
            event.currentTarget.classList.remove("pop");
        }
    });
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

function createAnswerButton(image, index, isGuessLogo) {
    const buttonElement = document.createElement("button");
    buttonElement.classList.add("game-answer-button");
    buttonElement.dataset.title = image.title;
    if (isGuessLogo) {
        const imageElement = document.createElement("img");
        imageElement.setAttribute("src", getImageUrl(image));
        // Empty alt text on purpose: the name would give away the answer. The button is named by its place instead.
        imageElement.setAttribute("alt", "");
        buttonElement.setAttribute("aria-label", `Alternativ ${index + 1}`);
        buttonElement.appendChild(imageElement);
    } else {
        buttonElement.textContent = image.title;
    }
    return buttonElement;
}

// The game and number of caught logos last shown, so the count only pops when a logo is caught, not on every render
let renderedCaught = { game: null, count: 0 };

// The count of logos caught in the game pops, and "+1" (or the mastered icon for a mastered one) floats up from it
function popCaughtStat(isMastered) {
    const statElement = byId("game-caught-stat");
    if (statElement.classList.contains("pop")) {
        // Still popping from a catch just before: started again, without making the browser lay out the page
        statElement.getAnimations().forEach((animation) => {
            animation.cancel();
            animation.play();
        });
    }
    statElement.classList.add("pop");
    const floatElement = document.createElement("span");
    floatElement.classList.add("game-caught-float");
    floatElement.classList.toggle("mastered", isMastered);
    floatElement.setAttribute("aria-hidden", "true");
    floatElement.append(isMastered ? createMasteredIcon() : "+1");
    floatElement.addEventListener("animationend", () => floatElement.remove());
    statElement.append(floatElement);
}

function renderCaughtStat(game) {
    const count = game.cardsCaught.length;
    byId("game-caught").textContent = count;
    if (renderedCaught.game === game && count > renderedCaught.count) {
        popCaughtStat(game.cardsCaught[count - 1].isMastered);
    }
    renderedCaught = { game, count };
}

function renderStats(game) {
    byId("game-score").textContent = game.score;
    byId("game-streak").textContent = game.streak;
    renderCaughtStat(game);
    const hearts = Array.from({ length: GAME_LIVES }, (_, index) => {
        const heartElement = document.createElement("span");
        heartElement.textContent = "♥";
        heartElement.classList.add("game-heart");
        heartElement.classList.toggle("lost", index >= game.lives);
        return heartElement;
    });
    byId("game-lives").replaceChildren(...hearts);
    byId("game-lives").setAttribute("aria-label", `${game.lives} liv`);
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
    renderLevelUp(answer?.newLevel ? answer : null);
    renderAchievementBanner(answer?.achievements ?? []);
    byId("game-announcement").textContent = answer ? describeAnswer(game) : "";
}

// What screen readers say after an answer, since the colors of the buttons and the effects only show or sound it.
// E.g. "Riktig! +37 XP. Ny i samlingen! Nivå 5! Ny prestasjon: Første fangst." or
// "Feil. Riktig svar: Agder. 2 liv igjen."
function describeAnswer({ answer, question, lives }) {
    if (!answer.isCorrect) {
        const livesLeft = lives > 0 ? ` ${lives} liv igjen.` : "";
        return `Feil. Riktig svar: ${question.image.title}.${livesLeft}`;
    }
    const parts = [`Riktig! +${sumXp(answer.rewards)} XP.`];
    if (answer.isMastered) {
        parts.push("Mestret!");
    } else if (answer.isNewInCollection) {
        parts.push("Ny i samlingen!");
    }
    if (answer.newLevelTitle) {
        parts.push(`Nivå ${answer.newLevel}! Ny tittel: ${answer.newLevelTitle}.`);
    } else if (answer.newLevel) {
        parts.push(`Nivå ${answer.newLevel}!`);
    }
    answer.achievements.forEach((achievement) => parts.push(`Ny prestasjon: ${achievement.title}.`));
    return parts.join(" ");
}

// "Nivå 5!" with the title under it, or "Ny tittel: Utforsker" when the level gives a new one. Made again only
// for a new answer, so the pop animation plays once.
let renderedLevelUp = null;

function renderLevelUp(answer) {
    if (answer === renderedLevelUp) {
        return;
    }
    renderedLevelUp = answer;
    const levelUpElement = byId("game-level-up");
    if (!answer) {
        levelUpElement.replaceChildren();
        return;
    }
    const levelElement = document.createElement("span");
    levelElement.classList.add("game-level-up-level");
    levelElement.textContent = `Nivå ${answer.newLevel}!`;
    const titleElement = document.createElement("span");
    titleElement.classList.add("game-level-up-title");
    titleElement.classList.toggle("new", Boolean(answer.newLevelTitle));
    titleElement.textContent = answer.newLevelTitle
        ? `Ny tittel: ${answer.newLevelTitle}`
        : getLevelTitle(answer.newLevel);
    levelUpElement.replaceChildren(levelElement, titleElement);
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

// The game the XP bar has been animated for, so it only fills up once per game
let animatedGameOver = null;

// "+745 XP" and the level, with a bar that fills up from where the player was when the game started
function renderGameOverXp(game) {
    const barElement = byId("game-over-level-bar");
    const { level } = renderLevelBar(barElement);
    const start = getLevelProgress(game.xpAtStart);
    const isLevelUp = level > start.level;
    byId("game-over-xp").textContent = `+${game.xpEarned} XP`;
    const title = getLevelTitle(level);
    const newTitle = getNewLevelTitle(start.level, level);
    byId("game-over-level").textContent = isLevelUp ? `⬆ Nivå ${level}!` : `Nivå ${level}`;
    byId("game-over-level-title").textContent = newTitle ? `Ny tittel: ${newTitle}` : title;
    byId("game-over-level-title").classList.toggle("new", Boolean(newTitle));
    byId("game-over-level").classList.toggle("up", isLevelUp);
    if (animatedGameOver === game) {
        return;
    }
    animatedGameOver = game;
    // From the start of the level if the game gave a new level, otherwise from the XP the game started with
    const fillElement = barElement.querySelector(".level-bar-fill");
    const endWidth = fillElement.style.width;
    fillElement.style.transition = "none";
    fillElement.style.width = isLevelUp ? "0%" : `${(start.xpIntoLevel / start.xpForNextLevel) * 100}%`;
    // Reading the size makes the browser use the start width before the transition is turned back on
    fillElement.getBoundingClientRect();
    fillElement.style.transition = "";
    fillElement.style.width = endWidth;
}

// A gold chip for each achievement unlocked in the game
function createAchievementChip(achievement) {
    const chipElement = document.createElement("li");
    chipElement.classList.add("game-over-achievement");
    const iconElement = document.createElement("img");
    iconElement.setAttribute("src", "src/assets/icons/trophy.svg");
    iconElement.setAttribute("alt", "");
    chipElement.append(iconElement, achievement.title);
    return chipElement;
}

// At most this many cards are shown at the end. With more, the last place says how many more, e.g. "+12".
const GAME_OVER_MAX_CARDS = 5;

// A small card that flips over from "?" to the logo. delayIndex: its place in the row, so they flip one by one.
function createRevealCard({ image, isMastered }, delayIndex) {
    const cardElement = document.createElement("li");
    cardElement.classList.add("game-over-card");
    cardElement.classList.toggle("mastered", isMastered);
    cardElement.style.setProperty("--delay-index", delayIndex);
    const backElement = document.createElement("span");
    backElement.classList.add("game-over-card-back");
    backElement.setAttribute("aria-hidden", "true");
    backElement.textContent = "?";
    const frontElement = document.createElement("span");
    frontElement.classList.add("game-over-card-front");
    const imageElement = document.createElement("img");
    imageElement.setAttribute("src", getImageUrl(image));
    imageElement.setAttribute("alt", isMastered ? `${image.title}, mestret` : image.title);
    frontElement.append(imageElement);
    cardElement.append(backElement, frontElement);
    return cardElement;
}

// The game the cards have been made for, so they only flip once per game
let revealedGameOver = null;

// "3 nye i samlingen · 1 mestret", with the cards. Mastered first, since they are the rarest.
function renderGameOverCards(game) {
    const { cardsCaught } = game;
    setHidden(byId("game-over-cards"), cardsCaught.length === 0);
    if (revealedGameOver === game) {
        return;
    }
    revealedGameOver = game;
    const masteredCount = cardsCaught.filter(({ isMastered }) => isMastered).length;
    const newCount = cardsCaught.length - masteredCount;
    const parts = [];
    if (newCount > 0) {
        parts.push(`${newCount} ${newCount === 1 ? "ny" : "nye"} i samlingen`);
    }
    if (masteredCount > 0) {
        parts.push(createMasteredIcon(), `${masteredCount} mestret`);
    }
    // " · " between the new and the mastered, which starts with its icon
    if (newCount > 0 && masteredCount > 0) {
        parts.splice(1, 0, " · ");
    }
    byId("game-over-cards-title").replaceChildren(...parts);

    const sorted = [...cardsCaught].sort((a, b) => Number(b.isMastered) - Number(a.isMastered));
    const shownCount = sorted.length > GAME_OVER_MAX_CARDS ? GAME_OVER_MAX_CARDS - 1 : sorted.length;
    const cards = sorted.slice(0, shownCount).map(createRevealCard);
    if (sorted.length > shownCount) {
        const moreElement = document.createElement("li");
        moreElement.classList.add("game-over-card", "more");
        moreElement.style.setProperty("--delay-index", shownCount);
        moreElement.textContent = `+${sorted.length - shownCount}`;
        moreElement.setAttribute("aria-label", `og ${sorted.length - shownCount} til`);
        cards.push(moreElement);
    }
    byId("game-over-cards-list").replaceChildren(...cards);
}

function renderGameOver(game) {
    const records = getStoredScores(game.type, game.variant);
    byId("game-over-score").textContent = game.score;
    byId("game-over-streak").textContent = `Flest på rad: ${game.bestStreak}`;
    setHidden(byId("game-over-new-record"), !isNewRecord(game));
    renderGameOverXp(game);
    renderGameOverCards(game);
    byId("game-over-achievements").replaceChildren(...game.achievementsUnlocked.map(createAchievementChip));
    byId("game-over-records").textContent = `Rekord: ${records.highScore} poeng · ${records.longestStreak} på rad`;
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
    byId("game-screen").classList.toggle("dark-logos", hasDarkLogos(game.type));
    renderStats(game);

    if (renderedQuestion !== game.question) {
        const image = game.question.image;
        if (isGuessLogo) {
            byId("game-question-title").textContent = image.title;
        } else {
            setImageSource(byId("game-image"), getImageUrl(image));
        }
        // The chosen button is replaced, so keyboard and screen reader users are put on the first new one instead
        // of at the top of the page. Not when focus is elsewhere, e.g. on Avslutt.
        const answersElement = byId("game-answers");
        const isFocusInAnswers = answersElement.contains(document.activeElement) ||
            document.activeElement === document.body;
        const buttons = game.question.options.map((option, index) => createAnswerButton(option, index, isGuessLogo));
        answersElement.replaceChildren(...buttons);
        if (isFocusInAnswers) {
            buttons[0].focus({ preventScroll: true });
        }
        renderedQuestion = game.question;
    }
    renderAnswer(game);
    if (game.isOver) {
        renderGameOver(game);
    }
}
