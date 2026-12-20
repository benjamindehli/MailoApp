// The rules of the game, without anything about how it is shown. A game is a plain object that these
// functions change; the game screen calls them inside store.update() and draws the result.

import { shuffle } from "./dataHelpers.js";
import { getMostSimilarImages } from "./similarity.js";

export const GAME_LIVES = 3;
export const GAME_ANSWER_COUNT = 4;
// For every this many points, one more wrong answer is a look-alike logo instead of a random one
const GAME_POINTS_PER_DIFFICULTY_STEP = 5;
// Look-alikes are picked randomly among this many of the most similar logos, for variation.
// This is also how many look-alikes are stored per logo in similarImages.json.
export const GAME_SIMILAR_POOL_SIZE = 6;

// imagesOfType: the logos to play with. recordsAtStart: the stored records, to tell if a record is beaten.
// xpAtStart: the player's XP, for the level bar in the game over dialog.
export function createGame(type, variant, imagesOfType, recordsAtStart, xpAtStart = 0) {
    return {
        type,
        variant,
        images: imagesOfType,
        deck: shuffle(imagesOfType),
        deckIndex: 0,
        // { image, options }: the logo asked for and the answers to choose from
        question: null,
        // { title, isCorrect, isNewInCollection, isMastered, rewards, achievements, newLevel }: set when the
        // question is answered, until the next one. rewards is the XP list from getCorrectAnswerXp in
        // progression.js, achievements the ones unlocked by the answer (see achievements.js), and newLevel
        // the level reached if the answer gave enough XP for a new level.
        answer: null,
        score: 0,
        streak: 0,
        bestStreak: 0,
        // The score before the first wrong answer
        flawlessScore: 0,
        lives: GAME_LIVES,
        isOver: false,
        recordsAtStart,
        // XP earned in this game, the player's XP when it started, the achievements unlocked, and the logos
        // caught that were new in the game or became mastered ({ image, isMastered }), for the summary at the end
        xpEarned: 0,
        xpAtStart,
        achievementsUnlocked: [],
        cardsCaught: []
    };
}

function drawNextImage(game) {
    if (game.deckIndex >= game.deck.length) {
        // All logos have been shown once: reshuffle, but avoid showing the same logo twice in a row
        const newDeck = shuffle(game.images);
        if (newDeck.length > 1 && newDeck[0] === game.question?.image) {
            newDeck.push(newDeck.shift());
        }
        game.deck = newDeck;
        game.deckIndex = 0;
    }
    const image = game.deck[game.deckIndex];
    game.deckIndex++;
    return image;
}

export function getSimilarImageCount(score) {
    return Math.min(GAME_ANSWER_COUNT - 1, Math.floor(score / GAME_POINTS_PER_DIFFICULTY_STEP));
}

// getSimilarImages can be replaced in tests. It returns the candidates most similar to the target first.
export function getAnswerOptions(game, correctImage, getSimilarImages = getMostSimilarImages) {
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

    const similarImageCount = getSimilarImageCount(game.score);
    if (similarImageCount > 0) {
        const otherImages = game.images.filter((image) => image.title !== correctImage.title);
        const similarPool = getSimilarImages(correctImage, otherImages).slice(0, GAME_SIMILAR_POOL_SIZE);
        addWrongImages(shuffle(similarPool), similarImageCount);
    }
    addWrongImages(shuffle(game.images), GAME_ANSWER_COUNT - 1);

    return shuffle([correctImage, ...wrongImages]);
}

export function nextQuestion(game, getSimilarImages) {
    const image = drawNextImage(game);
    game.question = { image, options: getAnswerOptions(game, image, getSimilarImages) };
    game.answer = null;
}

// Returns true if the answer was correct
export function answerQuestion(game, title) {
    const isCorrect = title === game.question.image.title;
    game.answer = {
        title,
        isCorrect,
        isNewInCollection: false,
        isMastered: false,
        rewards: [],
        achievements: [],
        newLevel: null
    };
    if (isCorrect) {
        game.score++;
        game.streak++;
        game.bestStreak = Math.max(game.bestStreak, game.streak);
        if (game.lives === GAME_LIVES) {
            game.flawlessScore = game.score;
        }
    } else {
        game.streak = 0;
        game.lives--;
    }
    return isCorrect;
}

export function isGameLost(game) {
    return game.lives <= 0;
}

export function isNewRecord(game) {
    return game.score > game.recordsAtStart.highScore || game.bestStreak > game.recordsAtStart.longestStreak;
}
