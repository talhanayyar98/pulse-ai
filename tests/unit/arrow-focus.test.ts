import { describe, expect, it } from "vitest";
import { type FocusGroup, moveFocus } from "@/lib/arrow-focus";

const column = (size: number): FocusGroup => ({ size, row: false });
const row = (size: number): FocusGroup => ({ size, row: true });

describe("moveFocus: board columns and calendar days", () => {
  // Backlog (folded: no cards shown), To Do 3, In Progress 1, Done 2.
  const board = [column(0), column(3), column(1), column(2)];

  it("steps up and down within a column and stops at its ends", () => {
    expect(moveFocus(board, { group: 1, index: 0 }, "ArrowDown")).toEqual({ group: 1, index: 1 });
    expect(moveFocus(board, { group: 1, index: 1 }, "ArrowUp")).toEqual({ group: 1, index: 0 });
    expect(moveFocus(board, { group: 1, index: 0 }, "ArrowUp")).toBeNull();
    expect(moveFocus(board, { group: 1, index: 2 }, "ArrowDown")).toBeNull();
  });

  it("jumps sideways to the same position, or the last card of a shorter column", () => {
    expect(moveFocus(board, { group: 1, index: 0 }, "ArrowRight")).toEqual({
      group: 2,
      index: 0,
    });
    expect(moveFocus(board, { group: 1, index: 2 }, "ArrowRight")).toEqual({
      group: 2,
      index: 0,
    });
    expect(moveFocus(board, { group: 3, index: 1 }, "ArrowLeft")).toEqual({ group: 2, index: 0 });
  });

  it("skips empty columns and stops at the outermost one", () => {
    const gappy = [column(2), column(0), column(0), column(4)];
    expect(moveFocus(gappy, { group: 0, index: 1 }, "ArrowRight")).toEqual({
      group: 3,
      index: 1,
    });
    expect(moveFocus(gappy, { group: 3, index: 3 }, "ArrowLeft")).toEqual({ group: 0, index: 1 });
    expect(moveFocus(board, { group: 1, index: 0 }, "ArrowLeft")).toBeNull();
    expect(moveFocus(board, { group: 3, index: 0 }, "ArrowRight")).toBeNull();
  });
});

describe("moveFocus: a row (the week's unscheduled tray) above columns (its days)", () => {
  const week = [row(3), column(2), column(0), column(1)];

  it("steps left and right along the row and stops at its ends", () => {
    expect(moveFocus(week, { group: 0, index: 1 }, "ArrowRight")).toEqual({
      group: 0,
      index: 2,
    });
    expect(moveFocus(week, { group: 0, index: 1 }, "ArrowLeft")).toEqual({ group: 0, index: 0 });
    expect(moveFocus(week, { group: 0, index: 2 }, "ArrowRight")).toBeNull();
    expect(moveFocus(week, { group: 0, index: 0 }, "ArrowUp")).toBeNull();
  });

  it("moves down from the row to the start of the first day with tasks", () => {
    expect(moveFocus(week, { group: 0, index: 2 }, "ArrowDown")).toEqual({ group: 1, index: 0 });
  });

  it("moves left from the first day back to the start of the row", () => {
    expect(moveFocus(week, { group: 1, index: 1 }, "ArrowLeft")).toEqual({ group: 0, index: 0 });
  });
});

describe("moveFocus: edge cases", () => {
  it("goes nowhere from a group that doesn't exist", () => {
    expect(moveFocus([column(2)], { group: 4, index: 0 }, "ArrowDown")).toBeNull();
  });

  it("goes nowhere sideways with a single group", () => {
    expect(moveFocus([column(3)], { group: 0, index: 1 }, "ArrowRight")).toBeNull();
  });
});
