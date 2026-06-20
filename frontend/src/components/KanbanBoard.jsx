import React, { useState, useEffect } from "react";
import { io } from "socket.io-client";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title as ChartTitle,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";

// Register ChartJS elements
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  ChartTitle,
  Tooltip,
  Legend
);

const SOCKET_SERVER_URL = import.meta.env.VITE_SOCKET_SERVER_URL || "https://websocket-kanban-vitest-playwright-2026-main-production.up.railway.app";

function KanbanBoard() {
  const [socket, setSocket] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  // Drag and Drop state
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create"); // "create" or "edit"
  const [editingTaskId, setEditingTaskId] = useState(null);

  // Form fields state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [category, setCategory] = useState("Feature");
  const [attachments, setAttachments] = useState([]);
  const [column, setColumn] = useState("To Do");
  const [uploadError, setUploadError] = useState("");



  // Fallback to clear loading state in testing/offline scenarios
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  // Establish Socket Connection
  useEffect(() => {
    const newSocket = io(SOCKET_SERVER_URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });

    newSocket.on("connect", () => {
      setLoading(false);
    });

    newSocket.on("disconnect", () => {
    });

    newSocket.on("sync:tasks", (syncedTasks) => {
      setTasks(syncedTasks);
      setLoading(false);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // Drag Handlers
  const handleDragStart = (e, taskId) => {
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(taskId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDragEnter = (e, targetColumn) => {
    e.preventDefault();
    setDragOverColumn(targetColumn);
  };

  const handleDragLeave = () => {
    setDragOverColumn(null);
  };

  const handleDrop = (e, targetColumn) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggingId;
    if (taskId && socket) {
      socket.emit("task:move", { id: taskId, column: targetColumn });
    }
    setDragOverColumn(null);
    setDraggingId(null);
  };

  // Open Create Modal
  const openCreateModal = (targetColumn = "To Do") => {
    setModalMode("create");
    setEditingTaskId(null);
    setTitle("");
    setDescription("");
    setPriority("Medium");
    setCategory("Feature");
    setAttachments([]);
    setColumn(targetColumn);
    setUploadError("");
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (task) => {
    setModalMode("edit");
    setEditingTaskId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setCategory(task.category);
    setAttachments(task.attachments || []);
    setColumn(task.column);
    setUploadError("");
    setIsModalOpen(true);
  };

  // Submit Modal Form
  const handleSubmitTask = (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const taskData = {
      title,
      description,
      priority,
      category,
      attachments,
      column,
    };

    if (modalMode === "create") {
      if (socket) {
        socket.emit("task:create", taskData);
      } else {
        const newTask = {
          ...taskData,
          id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
          createdAt: new Date().toISOString(),
        };
        setTasks(prev => [...prev, newTask]);
      }
    } else {
      if (socket) {
        socket.emit("task:update", { id: editingTaskId, ...taskData });
      } else {
        setTasks(prev =>
          prev.map(t => (t.id === editingTaskId ? { ...t, ...taskData } : t))
        );
      }
    }

    setIsModalOpen(false);
  };

  // Delete Task Handler
  const handleDeleteTask = (taskId) => {
    if (socket) {
      socket.emit("task:delete", taskId);
    } else {
      setTasks(prev => prev.filter(t => t.id !== taskId));
    }
  };

  // File Upload Handler
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
    ];

    if (!allowedTypes.includes(file.type)) {
      setUploadError("Unsupported file format. Please upload an image or a PDF.");
      return;
    }

    setUploadError("");
    const reader = new FileReader();
    reader.onloadend = () => {
      setAttachments((prev) => [
        ...prev,
        {
          name: file.name,
          type: file.type,
          size: file.size,
          url: reader.result,
        },
      ]);
    };
    reader.readAsDataURL(file);
  };

  // Remove uploaded attachment inside modal
  const handleRemoveAttachment = (indexToRemove) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Calculations for charts & columns
  const todoTasks = tasks.filter((t) => t.column === "To Do");
  const inProgressTasks = tasks.filter((t) => t.column === "In Progress");
  const doneTasks = tasks.filter((t) => t.column === "Done");

  const totalTasks = tasks.length;
  const doneCount = doneTasks.length;
  const completionPercentage = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  // Chart data setup
  const barChartData = {
    labels: ["To Do", "In Progress", "Done"],
    datasets: [
      {
        label: "Tasks count",
        data: [todoTasks.length, inProgressTasks.length, doneTasks.length],
        backgroundColor: [
          "rgba(100, 116, 139, 0.4)",  // To Do
          "rgba(16, 185, 129, 0.6)",  // In Progress
          "rgba(6, 78, 59, 0.85)",     // Done
        ],
        borderColor: ["#64748b", "#10b981", "#064e3b"],
        borderWidth: 1.5,
        borderRadius: 8,
      },
    ],
  };

  const barChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        titleColor: "#ffffff",
        bodyColor: "#cbd5e1",
        borderColor: "rgba(0, 0, 0, 0.05)",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: "#475569", font: { family: "Plus Jakarta Sans", weight: "600" } },
      },
      y: {
        grid: { color: "rgba(0, 0, 0, 0.03)" },
        ticks: {
          color: "#475569",
          stepSize: 1,
          font: { family: "Plus Jakarta Sans", weight: "600" },
        },
      },
    },
  };

  const doughnutChartData = {
    labels: ["Completed", "Remaining"],
    datasets: [
      {
        data: [doneCount, totalTasks - doneCount || 1],
        backgroundColor: [
          "#059669",                    // Active green
          "rgba(0, 0, 0, 0.04)",
        ],
        borderColor: ["#059669", "#e2e8f0"],
        borderWidth: 1,
      },
    ],
  };

  const doughnutChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "75%",
    rotation: 270,          // 270 degrees starts at the left side
    circumference: 180,     // 180 degrees creates a semi-circle
    plugins: {
      legend: { display: false },
      tooltip: {
        enabled: totalTasks > 0,
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        borderColor: "rgba(0, 0, 0, 0.05)",
        borderWidth: 1,
      },
    },
  };



  if (loading) {
    return (
      <div className="loading-indicator" data-testid="loading-indicator">
        <div className="spinner"></div>
        <p style={{ marginTop: "1rem", fontWeight: "600" }}>Synchronizing dashboard state...</p>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      {/* Main Content Area */}
      <main className="main-content" style={{ padding: "2.5rem 5%" }}>
        {/* Main Content Header */}
        <div className="board-header">
          <div className="header-left">
            <h1 style={{ fontSize: "1.1rem", color: "var(--text-muted)", fontWeight: 600, letterSpacing: "-0.01em", textTransform: "uppercase" }}>
              Real-time Kanban Board
            </h1>
            <h2>Kanban Board</h2>
            <p className="app-subtitle">Plan, prioritize, and accomplish your tasks with ease.</p>
          </div>

          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
            <button
              className="btn btn-primary"
              onClick={() => openCreateModal("To Do")}
              data-testid="add-task-btn"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
              Add Task
            </button>
          </div>
        </div>

        {/* 4 KPIs grid inspired by mockup */}
        <div className="kpi-grid">
          <div className="kpi-card kpi-primary">
            <div className="kpi-header">
              <span>Total Tasks</span>
            </div>
            <div className="kpi-value" data-testid="total-tasks-count">
              {totalTasks}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>To Do</span>
            </div>
            <div className="kpi-value">
              {todoTasks.length}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>In Progress</span>
            </div>
            <div className="kpi-value">
              {inProgressTasks.length}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-header">
              <span>Completed</span>
            </div>
            <div className="kpi-value">
              {doneCount}
            </div>
          </div>
        </div>

        {/* Dashboard Analytics Grid */}
        <div className="dashboard-grid">
          <div className="chart-card">
            <h3>Project Analytics</h3>
            <div className="chart-container">
              <Bar data={barChartData} options={barChartOptions} />
            </div>
          </div>

          <div className="chart-card">
            <h3>Project Progress</h3>
            <div className="chart-container" style={{ position: "relative" }}>
              <Doughnut data={doughnutChartData} options={doughnutChartOptions} />
              <div
                style={{
                  position: "absolute",
                  top: "65%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  textAlign: "center",
                }}
              >
                <div className="stat-value" data-testid="completion-percentage">
                  {completionPercentage}%
                </div>
                <div className="stat-desc">Project Ended</div>
              </div>
            </div>
          </div>


        </div>



        {/* Kanban Board Columns Grid */}
        <div className="kanban-board">
          {/* TO DO COLUMN */}
          <div
            className={`kanban-column todo-column ${dragOverColumn === "To Do" ? "drag-over" : ""}`}
            onDragOver={handleDragOver}
            onDragEnter={(e) => handleDragEnter(e, "To Do")}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, "To Do")}
            data-testid="column-todo"
          >
            <div className="column-header">
              <span className="column-header-title">
                <span className="column-dot"></span>
                To Do
              </span>
              <span className="task-count">{todoTasks.length}</span>
            </div>

            <div className="task-list">
              {todoTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onEdit={openEditModal}
                  onDelete={handleDeleteTask}
                />
              ))}
              {todoTasks.length === 0 && (
                <div
                  style={{
                    textSelect: "none",
                    textAlign: "center",
                    padding: "2rem 1rem",
                    color: "var(--text-muted)",
                    fontSize: "0.85rem",
                  }}
                >
                  No tasks
                </div>
              )}
            </div>
          </div>

          {/* IN PROGRESS COLUMN */}
          <div
            className={`kanban-column inprogress-column ${dragOverColumn === "In Progress" ? "drag-over" : ""}`}
            onDragOver={handleDragOver}
            onDragEnter={(e) => handleDragEnter(e, "In Progress")}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, "In Progress")}
            data-testid="column-inprogress"
          >
            <div className="column-header">
              <span className="column-header-title">
                <span className="column-dot"></span>
                In Progress
              </span>
              <span className="task-count">{inProgressTasks.length}</span>
            </div>

            <div className="task-list">
              {inProgressTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onEdit={openEditModal}
                  onDelete={handleDeleteTask}
                />
              ))}
              {inProgressTasks.length === 0 && (
                <div
                  style={{
                    textSelect: "none",
                    textAlign: "center",
                    padding: "2rem 1rem",
                    color: "var(--text-muted)",
                    fontSize: "0.85rem",
                  }}
                >
                  No tasks in progress
                </div>
              )}
            </div>
          </div>

          {/* DONE COLUMN */}
          <div
            className={`kanban-column done-column ${dragOverColumn === "Done" ? "drag-over" : ""}`}
            onDragOver={handleDragOver}
            onDragEnter={(e) => handleDragEnter(e, "Done")}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, "Done")}
            data-testid="column-done"
          >
            <div className="column-header">
              <span className="column-header-title">
                <span className="column-dot"></span>
                Done
              </span>
              <span className="task-count">{doneTasks.length}</span>
            </div>

            <div className="task-list">
              {doneTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onEdit={openEditModal}
                  onDelete={handleDeleteTask}
                />
              ))}
              {doneTasks.length === 0 && (
                <div
                  style={{
                    textSelect: "none",
                    textAlign: "center",
                    padding: "2rem 1rem",
                    color: "var(--text-muted)",
                    fontSize: "0.85rem",
                  }}
                >
                  No completed tasks
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Task Creation / Edit Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{modalMode === "create" ? "Create Task" : "Edit Task"}</h2>
              <button
                className="modal-close"
                onClick={() => setIsModalOpen(false)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitTask} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div className="form-group">
                <label>Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="What needs to be done?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="form-input"
                  data-testid="task-title-input"
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  placeholder="Add optional details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="form-textarea"
                  data-testid="task-desc-input"
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "1rem",
                }}
              >
                <div className="form-group">
                  <label>Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="form-select"
                    data-testid="task-priority-select"
                    name="priority"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="form-select"
                    data-testid="task-category-select"
                    name="category"
                  >
                    <option value="Bug">Bug</option>
                    <option value="Feature">Feature</option>
                    <option value="Enhancement">Enhancement</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Column</label>
                <select
                  value={column}
                  onChange={(e) => setColumn(e.target.value)}
                  className="form-select"
                  data-testid="task-column-select"
                >
                  <option value="To Do">To Do</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Done">Done</option>
                </select>
              </div>

              {/* File Upload Section */}
              <div className="form-group">
                <label>Attachments (PDFs or Images)</label>
                <div className="file-upload-zone">
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    className="file-upload-input"
                    data-testid="file-upload"
                    accept="image/*,application/pdf"
                  />
                  <div className="file-upload-text">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      style={{ marginBottom: "0.25rem" }}
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                      <polyline points="17 8 12 3 7 8"></polyline>
                      <line x1="12" y1="3" x2="12" y2="15"></line>
                    </svg>
                    <p>Click or drag image / PDF here</p>
                  </div>
                </div>
                {uploadError && (
                  <div className="error-message" data-testid="file-error">
                    {uploadError}
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="modal-attachments" data-testid="modal-attachments-list">
                    {attachments.map((att, idx) => (
                      <div className="modal-attachment-item" key={idx}>
                        <span
                          style={{
                            maxWidth: "75%",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {att.name}
                        </span>
                        <button
                          type="button"
                          className="remove-attachment-btn"
                          onClick={() => handleRemoveAttachment(idx)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  data-testid="submit-task"
                >
                  {modalMode === "create" ? "Create Task" : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Subcomponent: Individual Task Card
function TaskCard({ task, onDragStart, onDragEnd, onEdit, onDelete }) {
  const isImage = (att) => {
    return (
      att.type.startsWith("image/") ||
      att.url.startsWith("data:image/") ||
      /\.(jpg|jpeg|png|gif|webp)$/i.test(att.name)
    );
  };

  const formatSize = (bytes) => {
    if (!bytes) return "";
    const kb = bytes / 1024;
    return kb > 1024
      ? `${(kb / 1024).toFixed(1)} MB`
      : `${kb.toFixed(1)} KB`;
  };

  return (
    <div
      className="task-card"
      draggable
      onDragStart={(e) => onDragStart(e, task.id)}
      onDragEnd={onDragEnd}
      data-testid={`task-card-${task.id}`}
    >
      <div className="task-card-header">
        <h4 className="task-title" data-testid="task-title">
          {task.title}
        </h4>
        <div className="task-actions">
          <button
            className="action-btn"
            onClick={() => onEdit(task)}
            title="Edit Task"
            data-testid={`edit-task-${task.id}`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z"></path>
            </svg>
          </button>
          <button
            className="action-btn delete-btn"
            onClick={() => onDelete(task.id)}
            title="Delete Task"
            data-testid={`delete-task-${task.id}`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>

      {task.description && <p className="task-desc">{task.description}</p>}

      <div className="badge-row">
        <span
          className={`badge badge-priority-${task.priority.toLowerCase()}`}
          data-testid="task-priority-badge"
        >
          {task.priority}
        </span>
        <span
          className={`badge badge-cat-${task.category.toLowerCase()}`}
          data-testid="task-category-badge"
        >
          {task.category}
        </span>
      </div>

      {/* Render attachments previews */}
      {task.attachments && task.attachments.length > 0 && (
        <div className="card-attachments" data-testid="card-attachments">
          {task.attachments.map((att, idx) => (
            <div key={idx} className="attachment-item">
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  width: "100%",
                  gap: "0.25rem",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    width: "100%",
                  }}
                >
                  <a
                    href={att.url}
                    download={att.name}
                    className="attachment-link"
                    title={att.name}
                  >
                    📎 {att.name}
                  </a>
                  <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>
                    {formatSize(att.size)}
                  </span>
                </div>
                {isImage(att) && (
                  <img
                    src={att.url}
                    alt={att.name}
                    className="attachment-preview"
                    data-testid="image-preview"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card-footer">
        <span>ID: {task.id.slice(0, 5)}</span>
        <span>
          {task.createdAt
            ? new Date(task.createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : ""}
        </span>
      </div>
    </div>
  );
}

export default KanbanBoard;
