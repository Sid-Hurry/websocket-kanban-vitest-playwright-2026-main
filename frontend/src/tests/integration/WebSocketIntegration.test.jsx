import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import KanbanBoard from "../../components/KanbanBoard";
import { vi, beforeEach, expect, test } from "vitest";

beforeEach(() => {
  if (globalThis.mockSocket) {
    globalThis.mockSocket.reset();
  }
});

test("WebSocket receives task sync and renders tasks", async () => {
  render(<KanbanBoard />);
  
  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  // Mock tasks payload
  const mockTasks = [
    {
      id: "task-1",
      title: "Write documentation",
      description: "Write setup guide",
      column: "To Do",
      priority: "Low",
      category: "Feature",
      attachments: [],
      createdAt: new Date().toISOString(),
    },
    {
      id: "task-2",
      title: "Fix login button",
      description: "Fix submit redirect loop",
      column: "In Progress",
      priority: "High",
      category: "Bug",
      attachments: [],
      createdAt: new Date().toISOString(),
    },
  ];

  // Trigger sync:tasks event
  globalThis.mockSocket.trigger("sync:tasks", mockTasks);

  await waitFor(() => {
    expect(screen.getByText("Write documentation")).toBeInTheDocument();
    expect(screen.getByText("Fix login button")).toBeInTheDocument();
    // Check priority and category badges
    expect(screen.getByText("Low")).toBeInTheDocument();
    expect(screen.getAllByText("Bug")[0]).toBeInTheDocument();
  });
});

test("deleting a task emits task:delete socket event", async () => {
  render(<KanbanBoard />);
  
  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  const mockTasks = [
    {
      id: "task-delete-me",
      title: "Temporary Task",
      description: "Will be deleted",
      column: "To Do",
      priority: "Low",
      category: "Enhancement",
      attachments: [],
      createdAt: new Date().toISOString(),
    },
  ];

  globalThis.mockSocket.trigger("sync:tasks", mockTasks);

  await waitFor(() => {
    expect(screen.getByText("Temporary Task")).toBeInTheDocument();
  });

  // Click delete button
  const deleteBtn = screen.getByTestId("delete-task-task-delete-me");
  fireEvent.click(deleteBtn);

  expect(globalThis.mockSocket.emit).toHaveBeenCalledWith("task:delete", "task-delete-me");
});

test("dragging and dropping a task emits task:move socket event", async () => {
  render(<KanbanBoard />);

  await screen.findByTestId("loading-indicator");
  globalThis.mockSocket.trigger("connect");

  await waitFor(() => {
    expect(screen.queryByTestId("loading-indicator")).not.toBeInTheDocument();
  });

  const mockTasks = [
    {
      id: "task-move-me",
      title: "Move this task",
      description: "From To Do to Done",
      column: "To Do",
      priority: "Medium",
      category: "Feature",
      attachments: [],
      createdAt: new Date().toISOString(),
    },
  ];

  globalThis.mockSocket.trigger("sync:tasks", mockTasks);

  await waitFor(() => {
    expect(screen.getByText("Move this task")).toBeInTheDocument();
  });

  const taskCard = screen.getByTestId("task-card-task-move-me");
  const doneColumn = screen.getByTestId("column-done");

  const mockDataTransfer = {
    setData: vi.fn(),
    getData: vi.fn((format) => (format === "text/plain" ? "task-move-me" : "")),
    effectAllowed: "move",
  };

  // Simulate drag and drop
  fireEvent.dragStart(taskCard, { dataTransfer: mockDataTransfer });
  fireEvent.dragEnter(doneColumn);
  fireEvent.dragOver(doneColumn);
  fireEvent.drop(doneColumn, { dataTransfer: mockDataTransfer });

  expect(globalThis.mockSocket.emit).toHaveBeenCalledWith("task:move", {
    id: "task-move-me",
    column: "Done",
  });
});

