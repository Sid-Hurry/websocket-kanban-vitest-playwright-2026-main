const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");

const app = express();

const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URL || "";

let useDatabase = false;
let tasksMemory = []; // fallback in-memory store

// Define MongoDB Schema & Model
const TaskSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: "" },
  column: { type: String, default: "To Do" },
  priority: { type: String, default: "Medium" },
  category: { type: String, default: "Feature" },
  attachments: { type: Array, default: [] },
  createdAt: { type: Date, default: Date.now },
});

const Task = mongoose.model("Task", TaskSchema);

// Connect to MongoDB if URI is present
if (MONGODB_URI) {
  console.log("Attempting to connect to MongoDB...");
  mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 })
    .then(() => {
      console.log("Connected to MongoDB successfully!");
      useDatabase = true;
    })
    .catch((err) => {
      console.warn("MongoDB connection failed, falling back to in-memory store:", err.message);
      useDatabase = false;
    });
} else {
  console.log("No MONGODB_URI or MONGO_URL environment variables found. Using in-memory store.");
}

// Helper methods to abstract database / memory storage
async function getTasks() {
  if (useDatabase) {
    try {
      const dbTasks = await Task.find();
      return dbTasks.map(t => ({
        id: t._id.toString(),
        title: t.title,
        description: t.description,
        column: t.column,
        priority: t.priority,
        category: t.category,
        attachments: t.attachments,
        createdAt: t.createdAt
      }));
    } catch (err) {
      console.error("Database query failed, using in-memory store:", err);
      return tasksMemory;
    }
  }
  return tasksMemory;
}

async function createTask(taskData) {
  if (useDatabase) {
    try {
      const newTask = new Task({
        title: taskData.title || "Untitled Task",
        description: taskData.description || "",
        column: taskData.column || "To Do",
        priority: taskData.priority || "Medium",
        category: taskData.category || "Feature",
        attachments: taskData.attachments || [],
      });
      await newTask.save();
      console.log(`Task created in DB: ${newTask.title}`);
      return;
    } catch (err) {
      console.error("Failed to create task in DB, falling back to in-memory:", err);
    }
  }
  
  const newTask = {
    id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
    title: taskData.title || "Untitled Task",
    description: taskData.description || "",
    column: taskData.column || "To Do",
    priority: taskData.priority || "Medium",
    category: taskData.category || "Feature",
    attachments: taskData.attachments || [],
    createdAt: new Date().toISOString(),
  };
  tasksMemory.push(newTask);
  console.log(`Task created in memory: ${newTask.title}`);
}

async function updateTask(updatedTask) {
  if (useDatabase) {
    try {
      await Task.findByIdAndUpdate(updatedTask.id, {
        title: updatedTask.title,
        description: updatedTask.description,
        priority: updatedTask.priority,
        category: updatedTask.category,
        attachments: updatedTask.attachments,
        column: updatedTask.column,
      });
      console.log(`Task updated in DB: ${updatedTask.id}`);
      return;
    } catch (err) {
      console.error("Failed to update task in DB, falling back to in-memory:", err);
    }
  }

  tasksMemory = tasksMemory.map((task) => {
    if (task.id === updatedTask.id) {
      return {
        ...task,
        title: updatedTask.title !== undefined ? updatedTask.title : task.title,
        description: updatedTask.description !== undefined ? updatedTask.description : task.description,
        priority: updatedTask.priority !== undefined ? updatedTask.priority : task.priority,
        category: updatedTask.category !== undefined ? updatedTask.category : task.category,
        attachments: updatedTask.attachments !== undefined ? updatedTask.attachments : task.attachments,
        column: updatedTask.column !== undefined ? updatedTask.column : task.column,
      };
    }
    return task;
  });
  console.log(`Task updated in memory: ${updatedTask.id}`);
}

async function moveTask(id, column) {
  if (useDatabase) {
    try {
      await Task.findByIdAndUpdate(id, { column });
      console.log(`Task moved in DB: ${id} -> ${column}`);
      return;
    } catch (err) {
      console.error("Failed to move task in DB, falling back to in-memory:", err);
    }
  }

  tasksMemory = tasksMemory.map((task) => {
    if (task.id === id) {
      return { ...task, column };
    }
    return task;
  });
  console.log(`Task moved in memory: ${id} -> ${column}`);
}

async function deleteTask(id) {
  if (useDatabase) {
    try {
      await Task.findByIdAndDelete(id);
      console.log(`Task deleted from DB: ${id}`);
      return;
    } catch (err) {
      console.error("Failed to delete task from DB, falling back to in-memory:", err);
    }
  }

  tasksMemory = tasksMemory.filter((task) => task.id !== id);
  console.log(`Task deleted from memory: ${id}`);
}

async function resetTasks() {
  if (useDatabase) {
    try {
      await Task.deleteMany({});
      console.log("Tasks reset in DB");
    } catch (err) {
      console.error("Failed to reset tasks in DB:", err);
    }
  }
  tasksMemory = [];
  console.log("Tasks reset in memory");
}

// Reset endpoint for E2E tests to clear tasks state
app.get("/reset", async (req, res) => {
  await resetTasks();
  const currentTasks = await getTasks();
  io.emit("sync:tasks", currentTasks);
  console.log("Tasks reset via HTTP endpoint");
  res.send({ status: "success", message: "Tasks cleared" });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

io.on("connection", async (socket) => {
  console.log("A user connected");

  // Send all current tasks to the newly connected client
  socket.emit("sync:tasks", await getTasks());

  // Handle task:create
  socket.on("task:create", async (taskData) => {
    await createTask(taskData);
    io.emit("sync:tasks", await getTasks());
  });

  // Handle task:update
  socket.on("task:update", async (updatedTask) => {
    await updateTask(updatedTask);
    io.emit("sync:tasks", await getTasks());
  });

  // Handle task:move
  socket.on("task:move", async ({ id, column }) => {
    await moveTask(id, column);
    io.emit("sync:tasks", await getTasks());
  });

  // Handle task:delete
  socket.on("task:delete", async (id) => {
    await deleteTask(id);
    io.emit("sync:tasks", await getTasks());
  });

  socket.on("disconnect", () => {
    console.log("User disconnected");
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
