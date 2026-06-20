import { test, expect } from "@playwright/test";

// Reliable programmatic HTML5 Drag and Drop simulation for E2E tests
async function html5DragAndDrop(page, cardSelector, columnSelector) {
  await page.evaluate(({ cardSel, colSel }) => {
    const card = document.querySelector(cardSel);
    const column = document.querySelector(colSel);
    if (!card || !column) return;

    const dataTransfer = new DataTransfer();

    // 1. dragstart
    const dragStartEvent = new DragEvent("dragstart", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    });
    card.dispatchEvent(dragStartEvent);

    // 2. dragenter on target
    const dragEnterEvent = new DragEvent("dragenter", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    });
    column.dispatchEvent(dragEnterEvent);

    // 3. dragover on target
    const dragOverEvent = new DragEvent("dragover", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    });
    column.dispatchEvent(dragOverEvent);

    // 4. drop on target
    const dropEvent = new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    });
    column.dispatchEvent(dropEvent);

    // 5. dragend
    const dragEndEvent = new DragEvent("dragend", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    });
    card.dispatchEvent(dragEndEvent);
  }, { cardSel: cardSelector, colSel: columnSelector });
}

test.describe("Kanban Board E2E Tests", () => {
  test.beforeEach(async ({ request }) => {
    // Reset backend server task list before each test case
    const serverUrl = process.env.VITE_SOCKET_SERVER_URL || "https://websocket-kanban-vitest-playwright-2026-main-production.up.railway.app";
    await request.get(`${serverUrl}/reset`);
  });

  test("User can perform full task lifecycle, verify dropdowns and file uploads", async ({ page }) => {
    await page.goto("/");
    
    // 1. Initial Render Verification
    await expect(page.getByRole("heading", { name: "Kanban Board", exact: true })).toBeVisible();
    await expect(page.getByTestId("add-task-btn")).toBeVisible();
    
    // 2. File Upload format validation (Invalid File)
    await page.getByTestId("add-task-btn").click();
    await expect(page.getByRole("heading", { name: "Create Task" })).toBeVisible();

    const invalidFile = {
      name: "report.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("csv,data,here"),
    };
    await page.getByTestId("file-upload").setInputFiles(invalidFile);
    await expect(page.getByTestId("file-error")).toHaveText(
      "Unsupported file format. Please upload an image or a PDF."
    );

    // 3. Valid File Upload & Dropdown Priority/Category Selection
    await page.getByTestId("task-title-input").fill("Fix E2E tests");
    await page.getByTestId("task-desc-input").fill("Add playwright testing instructions");
    
    // Set priority and category
    await page.getByTestId("task-priority-select").selectOption("High");
    await page.getByTestId("task-category-select").selectOption("Bug");

    const validFile = {
      name: "screenshot.png",
      mimeType: "image/png",
      buffer: Buffer.from("fake-image-binary-data"),
    };
    await page.getByTestId("file-upload").setInputFiles(validFile);
    
    // Confirm attachment displays in list
    await expect(page.getByTestId("modal-attachments-list")).toContainText("screenshot.png");
    
    // Submit task
    await page.getByTestId("submit-task").click();
    
    // Verify task is added to Board
    const cardTitle = page.getByTestId("task-title").first();
    await expect(cardTitle).toHaveText("Fix E2E tests");
    
    // Verify priority and category badges on card
    await expect(page.getByTestId("task-priority-badge").first()).toHaveText("High");
    await expect(page.getByTestId("task-category-badge").first()).toHaveText("Bug");

    // Verify image preview is rendered on card
    await expect(page.getByTestId("image-preview").first()).toBeVisible();

    // 4. Edit Task Dropdown Changes
    // Get task ID from card test ID
    const card = page.locator(".task-card").first();
    const testIdAttribute = await card.getAttribute("data-testid");
    const taskId = testIdAttribute.replace("task-card-", "");

    await page.getByTestId(`edit-task-${taskId}`).click();
    await expect(page.getByRole("heading", { name: "Edit Task" })).toBeVisible();

    // Change category to Feature and priority to Low
    await page.getByTestId("task-priority-select").selectOption("Low");
    await page.getByTestId("task-category-select").selectOption("Feature");
    await page.getByTestId("submit-task").click();

    // Verify updated badges
    await expect(page.getByTestId("task-priority-badge").first()).toHaveText("Low");
    await expect(page.getByTestId("task-category-badge").first()).toHaveText("Feature");

    // 5. Delete Task
    await page.getByTestId(`delete-task-${taskId}`).click();
    await expect(page.getByText("Fix E2E tests")).not.toBeVisible();
  });

  test("User can drag and drop a task and see graphs update", async ({ page }) => {
    await page.goto("/");

    // 1. Create a task to move
    await page.getByTestId("add-task-btn").click();
    await page.getByTestId("task-title-input").fill("Moveable Task");
    await page.getByTestId("submit-task").click();

    await expect(page.getByText("Moveable Task")).toBeVisible();

    // Check starting counts
    const toDoColumn = page.getByTestId("column-todo");
    const inProgressColumn = page.getByTestId("column-inprogress");
    
    await expect(toDoColumn.locator(".task-card")).toHaveCount(1);
    await expect(inProgressColumn.locator(".task-card")).toHaveCount(0);

    // Verify Board Activity counts
    await expect(page.getByTestId("total-tasks-count")).toHaveText("1");
    await expect(page.getByTestId("completion-percentage")).toHaveText("0%");

    // 2. Drag to In Progress
    const card = toDoColumn.locator(".task-card").first();
    const cardTestId = await card.getAttribute("data-testid");
    await html5DragAndDrop(page, `[data-testid="${cardTestId}"]`, `[data-testid="column-inprogress"]`);

    // Assert move reflects in DOM columns
    await expect(toDoColumn.locator(".task-card")).toHaveCount(0);
    await expect(inProgressColumn.locator(".task-card")).toHaveCount(1);

    // 3. Drag to Done
    const doneColumn = page.getByTestId("column-done");
    const cardInProg = inProgressColumn.locator(".task-card").first();
    const cardInProgTestId = await cardInProg.getAttribute("data-testid");
    await html5DragAndDrop(page, `[data-testid="${cardInProgTestId}"]`, `[data-testid="column-done"]`);

    await expect(inProgressColumn.locator(".task-card")).toHaveCount(0);
    await expect(doneColumn.locator(".task-card")).toHaveCount(1);

    // Verify updated Board Activity and completion percentage (100% completed)
    await expect(page.getByTestId("total-tasks-count")).toHaveText("1");
    await expect(page.getByTestId("completion-percentage")).toHaveText("100%");

    // Cleanup
    const cardIdAttribute = await doneColumn.locator(".task-card").first().getAttribute("data-testid");
    const taskId = cardIdAttribute.replace("task-card-", "");
    await page.getByTestId(`delete-task-${taskId}`).click();
  });


  test("Real-time WebSocket synchronization across multiple browser tabs", async ({ browser }) => {
    // Open two different browser contexts
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();

    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    await page1.goto("/");
    await page2.goto("/");

    // 1. Create a task in Tab 1, expect it to sync instantly to Tab 2
    await page1.getByTestId("add-task-btn").click();
    await page1.getByTestId("task-title-input").fill("WebSocket Sync Card");
    await page1.getByTestId("task-desc-input").fill("Must sync instantly");
    await page1.getByTestId("submit-task").click();

    // Verify it exists in both contexts
    await expect(page1.getByText("WebSocket Sync Card")).toBeVisible();
    await expect(page2.getByText("WebSocket Sync Card")).toBeVisible();

    // 2. Update task in Tab 2, expect it to sync instantly to Tab 1
    const card = page2.locator(".task-card").first();
    const cardIdAttribute = await card.getAttribute("data-testid");
    const taskId = cardIdAttribute.replace("task-card-", "");

    await page2.getByTestId(`edit-task-${taskId}`).click();
    await page2.getByTestId("task-title-input").fill("WebSocket Sync Card Updated");
    await page2.getByTestId("submit-task").click();

    // Verify title updates in both contexts
    await expect(page1.getByText("WebSocket Sync Card Updated")).toBeVisible();
    await expect(page2.getByText("WebSocket Sync Card Updated")).toBeVisible();

    // 3. Delete task in Tab 1, expect it to disappear from Tab 2
    await page1.getByTestId(`delete-task-${taskId}`).click();

    await expect(page1.getByText("WebSocket Sync Card Updated")).not.toBeVisible();
    await expect(page2.getByText("WebSocket Sync Card Updated")).not.toBeVisible();

    await context1.close();
    await context2.close();
  });
});
