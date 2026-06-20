import "@testing-library/jest-dom";
import React from "react";
import { vi } from "vitest";

// Global mock for react-chartjs-2 to prevent jsdom canvas errors
vi.mock("react-chartjs-2", () => ({
  Bar: () => React.createElement("div", { "data-testid": "mock-bar-chart" }, "Mock Bar Chart"),
  Doughnut: () => React.createElement("div", { "data-testid": "mock-doughnut-chart" }, "Mock Doughnut Chart"),
}));


// Global mock for socket.io-client
let eventHandlers = {};

export const mockSocket = {
  on: vi.fn((event, cb) => {
    eventHandlers[event] = cb;
  }),
  emit: vi.fn(),
  disconnect: vi.fn(),
  // Helper function to trigger socket events in tests
  trigger: (event, ...args) => {
    if (eventHandlers[event]) {
      eventHandlers[event](...args);
    }
  },
  reset: () => {
    eventHandlers = {};
    mockSocket.emit.mockClear();
    mockSocket.on.mockClear();
  }
};

vi.mock("socket.io-client", () => ({
  io: vi.fn(() => mockSocket),
}));

// Expose mockSocket on global for easy access in tests
globalThis.mockSocket = mockSocket;


