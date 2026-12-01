import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { darkTheme, lightTheme, outdoorTheme } from "../tokens/themes";
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  ErrorState,
  ListRow,
  Money,
  OfflineBanner,
  Switch,
  Text,
  TextField,
  ThemeProvider,
} from "./index";

// Rendered through react-native-web, so we check the accessibility tree the
// web build exposes. Native platforms map the same props to their APIs.

describe("native Button", () => {
  it("is a named button that fires onPress", () => {
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Clock in</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Clock in" }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("does not fire while loading", () => {
    const onPress = vi.fn();
    render(
      <Button loading onPress={onPress}>
        Clock in
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Clock in" });
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(btn).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(btn);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("native ThemeProvider", () => {
  it.each([lightTheme, darkTheme, outdoorTheme])("colors text from the $name theme", (theme) => {
    render(
      <ThemeProvider theme={theme}>
        <Text>Hello</Text>
      </ThemeProvider>,
    );
    expect(screen.getByText("Hello")).toHaveStyle({ color: theme.colors.text });
  });
});

describe("native form controls", () => {
  it("labels text fields and shows errors", () => {
    render(<TextField label="Refrigerant added" error="Enter a weight" />);
    const input = screen.getByLabelText("Refrigerant added");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter a weight")).toBeInTheDocument();
  });

  it("toggles a checkbox and reports its state", () => {
    function Wrapper() {
      const [v, setV] = useState(false);
      return <Checkbox label="Filter replaced" value={v} onValueChange={setV} />;
    }
    render(<Wrapper />);
    const box = screen.getByRole("checkbox", { name: "Filter replaced" });
    expect(box).toHaveAttribute("aria-checked", "false");
    fireEvent.click(box);
    expect(box).toHaveAttribute("aria-checked", "true");
  });

  it("names the switch with its label", () => {
    const onChange = vi.fn();
    render(<Switch label="Share arrival time" value={false} onValueChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Share arrival time" });
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("native display", () => {
  it("formats money with tabular figures", () => {
    render(<Money cents={-4999} emphasizeNegative />);
    const el = screen.getByText("-$49.99");
    expect(el).toHaveStyle({ color: lightTheme.colors.danger });
  });

  it("labels avatars and pressable rows", () => {
    const onPress = vi.fn();
    render(
      <>
        <Avatar name="Avery Brooks" />
        <ListRow title="No cooling" subtitle="12 Maple Ave" onPress={onPress} />
        <Badge tone="warning">Waiting on parts</Badge>
      </>,
    );
    expect(screen.getByRole("img", { name: "Avery Brooks" })).toHaveTextContent("AB");
    fireEvent.click(screen.getByRole("button", { name: "No cooling, 12 Maple Ave" }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText("Waiting on parts")).toBeInTheDocument();
  });

  it("announces errors and offline state", () => {
    render(
      <>
        <ErrorState title="Couldn't load your jobs" />
        <OfflineBanner pendingChanges={1} />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load your jobs");
    expect(screen.getByText(/1 change is saved on this device/)).toBeInTheDocument();
  });
});
