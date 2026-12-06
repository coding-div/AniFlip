import { render, screen } from "@testing-library/react-native";
import { describe, expect, it } from "@jest/globals";

import { AppShell } from "../../src/app/AppShell";

describe("AniFlip app foundation", () => {
  it("launches with an honest foundation status and no implied drawing tools", async () => {
    await render(<AppShell />);

    expect(
      screen.getByRole("header", { name: "Your animation studio" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Drawing and animation tools are not implemented yet\./),
    ).toBeTruthy();
    expect(screen.getByText(/projects stay on this device/i)).toBeTruthy();
  });
});
