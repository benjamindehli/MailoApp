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

// For the icon switches in the navigation bar: a <label> with a checkbox inside
export function setToggleSwitch(switchElement, checked) {
    switchElement.querySelector("input").checked = checked;
    switchElement.classList.toggle("checked", checked);
}

// Only sets src when it changes, so the image is not loaded again on every render
export function setImageSource(imageElement, src) {
    if (imageElement.getAttribute("src") !== src) {
        imageElement.setAttribute("src", src);
    }
}
