// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WorkspaceFilesPane, type WorkspaceFilesPreview, type WorkspaceFilesSelection } from "./workspace-files-pane";

afterEach(cleanup);

const paths = ["claims/run-plan.md", "data/judges.json"];

function Source({ path }: { path: string }) {
  return (
    <div data-testid="source">
      {["# Run plan", "Question: do judges differ?", "3. Re-arrest within 24 months.", "4. Fit bail by judge."].map((line, index) => (
        <div key={line} data-line={index + 1}><span>{line}</span></div>
      ))}
      <p data-testid="outside-lines">{path}</p>
    </div>
  );
}

function selectText(from: Node, fromOffset: number, to: Node, toOffset: number) {
  act(() => {
    document.getSelection()!.setBaseAndExtent(from, fromOffset, to, toOffset);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

function setup(extra: Partial<WorkspaceFilesPreview> = {}, onSelectionChange?: (selection: WorkspaceFilesSelection | null) => void) {
  const ui = (path: string) => (
    <>
      <WorkspaceFilesPane paths={paths} selectedPath={path} onSelectionChange={onSelectionChange}
        preview={{ path, content: <Source path={path} />, ...extra }} />
      <input aria-label="Composer" />
    </>
  );
  const view = render(ui("claims/run-plan.md"));
  return { ...view, openOther: () => view.rerender(ui("data/judges.json")) };
}

describe("WorkspaceFilesPane selection", () => {
  it("reports the selected text and lines once, and null when a click collapses it", async () => {
    const seen: Array<WorkspaceFilesSelection | null> = [];
    setup({}, (selection) => seen.push(selection));
    const lines = screen.getByTestId("source").querySelectorAll("[data-line] span");
    selectText(lines[2]!.firstChild!, 0, lines[3]!.firstChild!, 10);
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({ path: "claims/run-plan.md", startLine: 3, endLine: 4, mode: "view" });
    expect(seen[0]!.text).toContain("Re-arrest");
    // The same selection again is not a change.
    selectText(lines[2]!.firstChild!, 0, lines[3]!.firstChild!, 10);
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(null))); });
    expect(seen).toHaveLength(1);
    selectText(lines[0]!.firstChild!, 2, lines[0]!.firstChild!, 2);
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]).toBeNull();
  });

  it("keeps what it reported while the selection is in the host's own controls", async () => {
    const seen: Array<WorkspaceFilesSelection | null> = [];
    setup({}, (selection) => seen.push(selection));
    const lines = screen.getByTestId("source").querySelectorAll("[data-line] span");
    selectText(lines[1]!.firstChild!, 0, lines[1]!.firstChild!, 8);
    await waitFor(() => expect(seen).toHaveLength(1));
    const composer = screen.getByLabelText("Composer");
    composer.focus();
    selectText(composer.parentElement!, 1, composer.parentElement!, 1);
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(null))); });
    expect(seen).toHaveLength(1);
  });

  it("reports null when a click in the preview leaves no selection in it", async () => {
    const seen: Array<WorkspaceFilesSelection | null> = [];
    setup({}, (selection) => seen.push(selection));
    const lines = screen.getByTestId("source").querySelectorAll("[data-line] span");
    selectText(lines[1]!.firstChild!, 0, lines[1]!.firstChild!, 8);
    await waitFor(() => expect(seen).toHaveLength(1));
    act(() => { document.getSelection()!.removeAllRanges(); });
    fireEvent.pointerUp(screen.getByTestId("source"));
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]).toBeNull();
  });

  it("reports text without lines for a preview that does not number them, and null for a new file", async () => {
    const seen: Array<WorkspaceFilesSelection | null> = [];
    const { openOther } = setup({}, (selection) => seen.push(selection));
    const text = screen.getByTestId("outside-lines").firstChild!;
    selectText(text, 0, text, 6);
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.startLine).toBeUndefined();
    expect(seen[0]!.text).toBe("claims");
    openOther();
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]).toBeNull();
  });
});

describe("WorkspaceFilesPane preview mode", () => {
  it("marks the content with the mode and draws no toggle unless asked", () => {
    setup({ mode: "edit" });
    expect(document.querySelector("[data-primary-content]")?.getAttribute("data-preview-mode")).toBe("edit");
    expect(screen.queryByRole("radio", { name: "Preview" })).toBeNull();
  });

  it("draws a labelled toggle and asks the host to change the mode", () => {
    const onModeChange = vi.fn();
    setup({ mode: "view", onModeChange, modeLabels: { edit: "Source" } });
    expect(screen.getByRole("radio", { name: "Preview", checked: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Source" }));
    expect(onModeChange).toHaveBeenCalledWith("edit");
  });
});
