// Runs findSimilarImages on every logo for similar-images.html, and offers the result as a file

import { loadData, images, imageTypes } from "../src/scripts/dataHelpers.js";
import { findSimilarImages, formatSimilarImages } from "./findSimilarImages.js";

const statusElement = document.getElementById("status");

document.getElementById("start-button").addEventListener("click", async (event) => {
    event.target.disabled = true;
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
});
