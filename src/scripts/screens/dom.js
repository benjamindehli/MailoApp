// Small helpers shared by the screens

export function byId(id) {
    return document.getElementById(id);
}

export function setHidden(element, hidden) {
    element.classList.toggle("hidden", hidden);
}

// For the buttons in a group where one or more can be selected (mode, game, effects)
export function setPressed(buttonElement, pressed) {
    buttonElement.classList.toggle("selected", pressed);
    buttonElement.setAttribute("aria-pressed", pressed);
}

// For the icon buttons in the navigation bar that switch a setting on and off. The button shows the label
// for what pressing it does (.label-checked when on, .label-unchecked when off). The label is also set as
// aria-label, since the visible label is hidden on small screens.
export function setToggleButton(buttonElement, checked) {
    buttonElement.classList.toggle("checked", checked);
    const labelElement = buttonElement.querySelector(checked ? ".label-checked" : ".label-unchecked");
    buttonElement.setAttribute("aria-label", labelElement.textContent);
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
