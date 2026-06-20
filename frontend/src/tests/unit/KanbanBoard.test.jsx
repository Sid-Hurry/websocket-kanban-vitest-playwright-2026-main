import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import KanbanBoard from "../../components/KanbanBoard";
import { vi, beforeEach, expect, test } from "vitest";

// Ensure mockSocket is clean before each test
beforeEach(() => {
  if (globalThis.mockSocket) {
    globalThis.mockSocket.reset();
  }
});

test("renders Kanban board title and status", async () => {
  render(<KanbanBoard />);
  
  // Wait for initial mount loading state
  await screen.findByTestId("loading-indicator");

  // Trigger connection event
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.getByText("Kanban Board")).toBeInTheDocument();
  });
});

test("can click Add Task to open the creation modal", async () => {
  render(<KanbanBoard />);
  
  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  const addButton = screen.getByTestId("add-task-btn");
  fireEvent.click(addButton);

  expect(screen.getByRole("heading", { name: "Create Task" })).toBeInTheDocument();
  expect(screen.getByTestId("task-title-input")).toBeInTheDocument();
});

test("can fill and submit task creation form", async () => {
  render(<KanbanBoard />);
  
  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  // Open modal
  const addButton = screen.getByTestId("add-task-btn");
  fireEvent.click(addButton);

  // Fill title and description
  const titleInput = screen.getByTestId("task-title-input");
  fireEvent.change(titleInput, { target: { value: "Learn Playwright" } });

  const descInput = screen.getByTestId("task-desc-input");
  fireEvent.change(descInput, { target: { value: "Review E2E testing docs" } });

  // Update dropdown selects
  const prioritySelect = screen.getByTestId("task-priority-select");
  fireEvent.change(prioritySelect, { target: { value: "High" } });

  const categorySelect = screen.getByTestId("task-category-select");
  fireEvent.change(categorySelect, { target: { value: "Bug" } });

  // Submit form
  const submitBtn = screen.getByTestId("submit-task");
  fireEvent.click(submitBtn);

  // Assert WebSocket event task:create was emitted
  expect(globalThis.mockSocket.emit).toHaveBeenCalledWith("task:create", {
    title: "Learn Playwright",
    description: "Review E2E testing docs",
    priority: "High",
    category: "Bug",
    attachments: [],
    column: "To Do",
  });
});

test("shows error when uploading an invalid file format", async () => {
  render(<KanbanBoard />);
  
  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  // Open modal
  const addButton = screen.getByTestId("add-task-btn");
  fireEvent.click(addButton);

  // Upload an invalid file
  const fileInput = screen.getByTestId("file-upload");
  const invalidFile = new File(["dummy content"], "invoice.csv", { type: "text/csv" });

  fireEvent.change(fileInput, { target: { files: [invalidFile] } });

  // Wait for and check error message
  await waitFor(() => {
    expect(screen.getByTestId("file-error")).toHaveTextContent(
      "Unsupported file format. Please upload an image or a PDF."
    );
  });
});

