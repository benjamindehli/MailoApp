// Runs findSimilarImages on every logo for similar-images.html, and offers the result as a file

import { loadData, images, imageTypes } from "../src/scripts/dataHelpers.js";
import { findSimilarImages, formatSimilarImages } from "./findSimilarImages.js";

const statusElement = document.getElementById("status");

document.getElementById("start-button").addEventListener("click", async (event) => {
    const buttonElement = event.target;
    buttonElement.disabled = true;
    try {
        await loadData();
        const similarImages = await findSimilarImages(images, imageTypes, (done, total) => {
            statusElement.textContent = `Tegner logoer: ${done} av ${total}`;
        });
        const json = formatSimilarImages(similarImages);

        const resultElement = document.getElementById("result");
        resultElement.value = json;
        resultElement.hidden = false;
        const downloadLink = document.getElementById("download-link");
        downloadLink.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        downloadLink.hidden = false;
        statusElement.textContent = "Ferdig. Last ned filen og legg den i src/data/, eller kopier teksten under.";
    } catch (error) {
        // E.g. a logo that cannot be drawn, or the page opened as a file instead of from a web server
        statusElement.textContent = `Noe gikk galt: ${error.message}`;
        console.error(error);
    } finally {
        buttonElement.disabled = false;
    }
});
