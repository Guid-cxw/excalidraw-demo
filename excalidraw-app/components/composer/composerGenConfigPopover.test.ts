import {
  dismissComposerToolbarPopoversUnlessInterior,
  isComposerGenConfigPopoverInterior,
} from "./composerGenConfigPopover";

describe("composerGenConfigPopover", () => {
  it("treats the current config popover as interior", () => {
    const host = document.createElement("div");
    host.innerHTML =
      '<div class="composer-gen-config__config-popover"><button type="button">2K</button></div>';
    document.body.append(host);

    const button = host.querySelector("button");

    expect(isComposerGenConfigPopoverInterior(button)).toBe(true);
  });

  it("does not dismiss menus when pointer target is inside config popover", () => {
    const host = document.createElement("div");
    host.innerHTML =
      '<div class="composer-gen-config__config-popover"><button type="button">2K</button></div>';
    document.body.append(host);

    const closeModelMenu = vi.fn();
    const closeGenConfigMenus = vi.fn();

    dismissComposerToolbarPopoversUnlessInterior(host.querySelector("button"), {
      closeModelMenuRef: { current: closeModelMenu },
      closeGenConfigMenusRef: { current: closeGenConfigMenus },
    });

    expect(closeModelMenu).not.toHaveBeenCalled();
    expect(closeGenConfigMenus).not.toHaveBeenCalled();
  });
});
