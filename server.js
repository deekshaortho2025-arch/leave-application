const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bodyParser = require("body-parser");
const cors = require("cors");

const app = express();
const PORT = 4000;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// ✅ Serve static files (HTML, Images, CSS, JS)
app.use(express.static("public"));

// Connect to SQLite
const db = new sqlite3.Database("./hospital_leave.db", (err) => {
  if (err) {
    console.error("❌ Error connecting to database", err);
  } else {
    console.log("✅ Connected to SQLite database");
  }
});

// ✅ Create tables
db.serialize(() => {
  // Users table (admin & staff)
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT CHECK(role IN ('admin','staff')) NOT NULL
  )`);

  // Leaves table
  db.run(`CREATE TABLE IF NOT EXISTS leaves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    leave_type TEXT,
    from_date TEXT,
    to_date TEXT,
    reason TEXT,
    status TEXT DEFAULT 'Pending',
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  // ✅ Insert default admin if not exists
  db.get("SELECT * FROM users WHERE role = 'admin'", (err, row) => {
    if (!row) {
      db.run("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", [
        "admin",
        "admin123",
        "admin",
      ]);
      console.log("👑 Default admin created → username: admin | password: admin123");
    }
  });
});

// ======================================================
// USERS (Admin creates staff accounts)
// ======================================================

// Admin creates staff user
app.post("/create-user", (req, res) => {
  const { username, password, role } = req.body;

  if (role !== "staff") {
    return res.json({ success: false, error: "❌ Only staff accounts can be created here" });
  }

  db.run(
    "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
    [username, password, "staff"],
    function (err) {
      if (err) {
        res.json({ success: false, error: err.message });
      } else {
        res.json({ success: true, message: "✅ Staff account created", userId: this.lastID });
      }
    }
  );
});

// Login (for both admin & staff)
app.post("/login", (req, res) => {
  const { username, password } = req.body;

  db.get(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    [username, password],
    (err, row) => {
      if (err) return res.json({ success: false, error: err.message });
      if (!row) return res.json({ success: false, error: "❌ Invalid credentials" });

      res.json({ success: true, user: row });
    }
  );
});

// ======================================================
// LEAVES
// ======================================================

// Staff applies for leave
app.post("/leave", (req, res) => {
  const { user_id, leave_type, from_date, to_date, reason } = req.body;

  db.run(
    "INSERT INTO leaves (user_id, leave_type, from_date, to_date, reason) VALUES (?, ?, ?, ?, ?)",
    [user_id, leave_type, from_date, to_date, reason],
    function (err) {
      if (err) {
        res.json({ success: false, error: err.message });
      } else {
        res.json({ success: true, leaveId: this.lastID });
      }
    }
  );
});

// Admin: View all leave requests
app.get("/leaves", (req, res) => {
  db.all(
    `SELECT leaves.id, users.username, leaves.leave_type, leaves.from_date, leaves.to_date, leaves.reason, leaves.status
     FROM leaves
     JOIN users ON leaves.user_id = users.id`,
    [],
    (err, rows) => {
      if (err) {
        res.json({ success: false, error: err.message });
      } else {
        res.json({ success: true, data: rows });
      }
    }
  );
});

// Admin: Approve/Reject leave
app.put("/leaves/:id", (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  db.run("UPDATE leaves SET status = ? WHERE id = ?", [status, id], function (err) {
    if (err) {
      res.json({ success: false, error: err.message });
    } else {
      res.json({ success: true, message: "✅ Status updated" });
    }
  });
});

// ======================================================
// Start Server
// ======================================================
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
