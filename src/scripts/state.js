import { GAME_VARIANT_GUESS_NAME } from "./scoreStorage.js";

export class AppState {
    constructor(props) {
        this.selectedType = props?.selectedType || null;
        this.images = props?.images || [];
        this.currentImageIndex = props?.currentImageNumber || 0;
        this.sortAlphabetically = props?.sortAlphabetically || false;
        this.displayImageTitle = props?.displayImageTitle || false;
        this.displayMultipleImages = props?.displayMultipleImages || false;
        this.mode = props?.mode || "training";
        this.gameVariant = props?.gameVariant || GAME_VARIANT_GUESS_NAME;
    }
    getGameVariant() {
        return this.gameVariant;
    }
    setGameVariant(gameVariant) {
        this.gameVariant = gameVariant;
    }
    getMode() {
        return this.mode;
    }
    setMode(mode) {
        this.mode = mode;
    }
    getSelectedType() {
        return this.selectedType;
    }
    setSelectedType(selectedType) {
        this.selectedType = selectedType;
    }
    getImages() {
        return this.images;
    }
    setImages(images) {
        this.images = images;
    }
    getCurrentImageIndex() {
        return this.currentImageIndex;
    }
    setCurrentImageIndex(index) {
        this.currentImageIndex = index;
    }
    getSortAlphabetically() {
        return this.sortAlphabetically;
    }
    setSortAlphabetically(sortAlphabetically) {
        this.sortAlphabetically = sortAlphabetically;
    }
    getDisplayImageTitle() {
        return this.displayImageTitle;
    }
    setDisplayImageTitle(displayImageTitle) {
        this.displayImageTitle = displayImageTitle;
    }
    getDisplayMultipleImages() {
        return this.displayMultipleImages;
    }
    setDisplayMultipleImages(displayMultipleImages) {
        this.displayMultipleImages = displayMultipleImages;
    }
    getCurrentImage() {
        return this.images[this.currentImageIndex];
    }
}
