/* v8 ignore start -- Playwright exercises these native controls. */
export function setButtonState(
  button: HTMLButtonElement,
  { busy = false, disabled = false }: { busy?: boolean; disabled?: boolean },
) {
  button.disabled = busy || disabled;
  if (busy) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
}

// A single delegated tooltip also covers controls inserted by later table refreshes.
export function mountButtonTooltips(root: Document) {
  const tip = root.createElement("span");
  tip.setAttribute("role", "tooltip");
  tip.popover = "manual";
  let owner: HTMLButtonElement | null = null;

  function dismiss() {
    tip.remove();
    tip.style.removeProperty("left");
    tip.style.removeProperty("top");
    owner = null;
  }

  function show(event: Event) {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>("button[aria-description]:enabled")
        : null;
    if (!button || button === owner) return;
    dismiss();
    owner = button;
    tip.textContent = button.getAttribute("aria-description");
    // Keep the tooltip with its control so replacing a row removes both.
    button.after(tip);
    tip.showPopover();
    const box = button.getBoundingClientRect();
    const inset = 8;
    const left = Math.max(
      inset,
      Math.min(box.left, root.documentElement.clientWidth - tip.offsetWidth - inset),
    );
    const top = box.top > tip.offsetHeight + inset ? box.top - tip.offsetHeight : box.bottom;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function inside(target: EventTarget | null) {
    return target instanceof Node && (owner?.contains(target) || tip.contains(target));
  }

  function leave(event: MouseEvent | FocusEvent) {
    if (!inside(event.target) || inside(event.relatedTarget)) return;
    if (event.type === "mouseout" && owner === root.activeElement) return;
    dismiss();
  }
  root.addEventListener("mouseover", show);
  root.addEventListener("focusin", show);
  root.addEventListener("mouseout", leave);
  root.addEventListener("focusout", leave);
  root.addEventListener("click", dismiss, true);
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dismiss();
  });
  root.addEventListener("scroll", dismiss, true);
  root.defaultView?.addEventListener("resize", dismiss);
}
/* v8 ignore stop */
