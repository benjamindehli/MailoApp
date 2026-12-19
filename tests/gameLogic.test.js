import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
    createGame,
    nextQuestion,
    answerQuestion,
    getAnswerOptions,
    getSimilarImageCount,
    isGameLost,
    isNewRecord,
    GAME_LIVES,
    GAME_ANSWER_COUNT
} from "../src/scripts/gameLogic.js";
import { createTestImages } from "./helpers.js";

const NO_RECORDS = { highScore: 0, longestStreak: 0 };
// Look-alikes are not loaded in the tests unless a test gives its own
const noSimilarImages = () => [];

function startTestGame(imageCount = 10, recordsAtStart = NO_RECORDS) {
    const game = createGame("test", "guess-name", createTestImages(imageCount), recordsAtStart);
    nextQuestion(game, noSimilarImages);
    return game;
}

describe("createGame", () => {
    test("starts with full lives, no points and every logo in the deck", () => {
        const images = createTestImages(10);
        const game = createGame("test", "guess-name", images, NO_RECORDS);
        assert.equal(game.lives, GAME_LIVES);
        assert.equal(game.score, 0);
        assert.equal(game.streak, 0);
        assert.equal(game.isOver, false);
        assert.deepEqual(new Set(game.deck), new Set(images));
    });
});

describe("nextQuestion", () => {
    test("shows every logo once before any logo is repeated", () => {
        const game = startTestGame(10);
        const shown = [game.question.image];
        for (let i = 1; i < 10; i++) {
            nextQuestion(game, noSimilarImages);
            shown.push(game.question.image);
        }
        assert.equal(new Set(shown).size, 10);
    });

    test("never shows the same logo twice in a row when the deck is reshuffled", () => {
        for (let round = 0; round < 200; round++) {
            const game = startTestGame(3);
            let previous = game.question.image;
            for (let i = 0; i < 12; i++) {
                nextQuestion(game, noSimilarImages);
                assert.notEqual(game.question.image, previous);
                previous = game.question.image;
            }
        }
    });

    test("clears the answer to the previous question", () => {
        const game = startTestGame();
        answerQuestion(game, game.question.image.title);
        nextQuestion(game, noSimilarImages);
        assert.equal(game.answer, null);
    });
});

describe("getAnswerOptions", () => {
    test("gives four different answers, one of them correct", () => {
        const game = startTestGame(10);
        for (let i = 0; i < 50; i++) {
            const correctImage = game.images[i % game.images.length];
            const options = getAnswerOptions(game, correctImage, noSimilarImages);
            assert.equal(options.length, GAME_ANSWER_COUNT);
            assert.equal(new Set(options.map((option) => option.title)).size, GAME_ANSWER_COUNT);
            assert.ok(options.includes(correctImage));
        }
    });

    test("gives as many answers as there are logos in a small category", () => {
        const game = startTestGame(2);
        const options = getAnswerOptions(game, game.images[0], noSimilarImages);
        assert.equal(options.length, 2);
    });

    test("uses one more look-alike for every five points, up to all three wrong answers", () => {
        assert.equal(getSimilarImageCount(0), 0);
        assert.equal(getSimilarImageCount(4), 0);
        assert.equal(getSimilarImageCount(5), 1);
        assert.equal(getSimilarImageCount(10), 2);
        assert.equal(getSimilarImageCount(15), 3);
        assert.equal(getSimilarImageCount(100), 3);
    });

    test("picks the wrong answers among the look-alikes when the score is high", () => {
        const game = startTestGame(20);
        game.score = 15;
        const correctImage = game.images[0];
        // Pretend logos 1 to 6 look like logo 0
        const lookAlikes = game.images.slice(1, 7);
        const getSimilarImages = (target, candidates) => {
            assert.equal(target, correctImage);
            assert.ok(!candidates.includes(correctImage));
            return lookAlikes;
        };
        for (let i = 0; i < 20; i++) {
            const options = getAnswerOptions(game, correctImage, getSimilarImages);
            const wrongOptions = options.filter((option) => option !== correctImage);
            assert.ok(wrongOptions.every((option) => lookAlikes.includes(option)));
        }
    });

    test("fills up with random logos when there are not enough look-alikes yet", () => {
        const game = startTestGame(20);
        game.score = 15;
        const options = getAnswerOptions(game, game.images[0], () => [game.images[1]]);
        assert.equal(options.length, GAME_ANSWER_COUNT);
        assert.ok(options.includes(game.images[1]));
    });
});

describe("answerQuestion", () => {
    test("a correct answer gives a point and adds to the streak", () => {
        const game = startTestGame();
        assert.equal(answerQuestion(game, game.question.image.title), true);
        assert.equal(game.score, 1);
        assert.equal(game.streak, 1);
        assert.equal(game.bestStreak, 1);
        assert.equal(game.lives, GAME_LIVES);
        assert.deepEqual(game.answer, {
            title: game.question.image.title,
            isCorrect: true,
            isNewInCollection: false,
            isMastered: false,
            rewards: [],
            achievements: [],
            newLevel: null
        });
    });

    test("a wrong answer costs a life and ends the streak, but keeps the best streak", () => {
        const game = startTestGame();
        answerQuestion(game, game.question.image.title);
        nextQuestion(game, noSimilarImages);
        answerQuestion(game, game.question.image.title);
        nextQuestion(game, noSimilarImages);
        assert.equal(answerQuestion(game, "Not the right name"), false);
        assert.equal(game.score, 2);
        assert.equal(game.streak, 0);
        assert.equal(game.bestStreak, 2);
        assert.equal(game.lives, GAME_LIVES - 1);
    });

    test("the game is lost after three wrong answers", () => {
        const game = startTestGame();
        for (let i = 0; i < GAME_LIVES; i++) {
            assert.equal(isGameLost(game), false);
            answerQuestion(game, "Not the right name");
            nextQuestion(game, noSimilarImages);
        }
        assert.equal(isGameLost(game), true);
    });
});

describe("isNewRecord", () => {
    test("is true when the score or the streak beats the records from the start of the game", () => {
        const game = startTestGame(10, { highScore: 2, longestStreak: 2 });
        game.score = 2;
        game.bestStreak = 2;
        assert.equal(isNewRecord(game), false);
        game.score = 3;
        assert.equal(isNewRecord(game), true);
        game.score = 0;
        game.bestStreak = 3;
        assert.equal(isNewRecord(game), true);
    });
});
