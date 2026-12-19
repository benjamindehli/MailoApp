// Small helpers shared by the screens

export function byId(id) {
    return document.getElementById(id);
}

export function setHidden(element, hidden) {
    element.classList.toggle("hidden", hidden);
}

// For the buttons that switch a setting on and off (sound, confetti)
export function setPressed(buttonElement, pressed) {
    buttonElement.classList.toggle("selected", pressed);
    buttonElement.setAttribute("aria-pressed", pressed);
}

// Opens or closes a <dialog> as a modal, so the rest of the page can not be used while it is open
export function setDialogOpen(dialogElement, open) {
    if (open && !dialogElement.open) {
        dialogElement.showModal();
    } else if (!open && dialogElement.open) {
        // The browser moves focus back to where it was before the dialog opened
        dialogElement.close();
    }
}

// Only sets src when it changes, so the image is not loaded again on every render
export function setImageSource(imageElement, src) {
    if (imageElement.getAttribute("src") !== src) {
        imageElement.setAttribute("src", src);
    }
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

// E.g. "20. des. 2026"
export function formatDate(date) {
    return dateFormat.format(date);
}
