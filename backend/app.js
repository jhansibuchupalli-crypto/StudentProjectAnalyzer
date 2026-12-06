require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const axios = require("axios");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const http = require("http");
const { Server } = require("socket.io");

const Project = require("./project");
const Student = require("./student");
const Faculty = require("./faculty");
const EligibleStudent = require("./eligibleStudent");
const {
  cleanStudentName,
  compareStudentName,
  hasInvalidStudentName,
} = require("./nameUtils");
const { otpRouter, consumeVerifiedEmail } = require("./otp");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
  },
});

app.set("io", io);
app.use(cors());
app.use(express.json());
app.use("/api/otp", otpRouter);

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

app.get("/", (req, res) => {
  res.send("Student Project Analyzer Backend is Running!");
});

// ==========================================
// MONGODB CONNECTION
// ==========================================

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected successfully"))
  .catch((error) =>
    console.error("MongoDB connection error:", error)
  );

// ==========================================
// DEPARTMENT MAPPING
// ==========================================

const departmentMap = {
  CS: "CSE",
  AI: "AI",
  ID: "AIDS",
  IB: "IBM",
  EC: "ECE",
};

const allowedDepartments = [
  "CSE",
  "AI",
  "AIDS",
  "IBM",
  "ECE",
];

function normalizeDepartment(value) {
  const department = String(value || "")
    .trim()
    .toUpperCase();

  return departmentMap[department] || department;
}

function getDepartmentFromRegisterNumber(registerNumber) {
  if (typeof registerNumber !== "string") {
    return null;
  }

  const normalized = registerNumber.trim().toUpperCase();

  const match = normalized.match(
    /^U23(CS|AI|ID|IB|EC)(\d{4,})$/
  );

  if (!match || !/[1-9]/.test(match[2])) {
    return null;
  }

  return departmentMap[match[1]] || null;
}

// ==========================================
// FACULTY JWT AUTHENTICATION
// ==========================================

const facultyAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (
      !authHeader ||
      !authHeader.startsWith("Bearer ")
    ) {
      return res.status(401).json({
        success: false,
        message: "Authentication token required",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT configuration missing",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (decoded.role !== "faculty") {
      return res.status(403).json({
        success: false,
        message: "Faculty access only",
      });
    }

    const faculty = await Faculty.findById(
      decoded.facultyId
    ).select("-password");

    if (!faculty) {
      return res.status(401).json({
        success: false,
        message: "Faculty account not found",
      });
    }

    const department = normalizeDepartment(
      faculty.department
    );

    if (!allowedDepartments.includes(department)) {
      return res.status(403).json({
        success: false,
        message: "Faculty department is invalid or not assigned",
      });
    }

    req.faculty = faculty;
    req.facultyDepartment = department;

    next();
  } catch (error) {
    console.error(
      "Faculty authentication error:",
      error.message
    );

    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }
};

// ==========================================
// STUDENT REGISTRATION WITH OTP
// ==========================================

app.post("/api/register", async (req, res) => {
  try {
    const {
      name,
      registerNumber,
      email,
      password,
      confirmPassword,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof registerNumber !== "string" ||
      !registerNumber.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      typeof confirmPassword !== "string"
    ) {
      return res.status(400).json({
        message: "All registration fields are required.",
      });
    }

    // Clean student name automatically
    const cleanedName = cleanStudentName(name);

    // Reject initials and dots
    if (hasInvalidStudentName(cleanedName)) {
      return res.status(400).json({
        message:
          "Initials and dots are not allowed. Please enter your name without initials. Example: Jhansi Lakshmi",
      });
    }

    const normalizedRegisterNumber =
      registerNumber.trim().toUpperCase();

    const department = getDepartmentFromRegisterNumber(
      normalizedRegisterNumber
    );

    if (!department) {
      return res.status(400).json({
        message:
          "Invalid Register Number! Only U23 batch students from CS, AI, ID, IB, EC branches are allowed.",
      });
    }

    const emailAddress = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(emailAddress)) {
      return res.status(400).json({
        message: "Please enter a valid email address.",
      });
    }

    const eligible = await EligibleStudent.findOne({
      registerNumber: normalizedRegisterNumber,
    });

    if (
      !eligible ||
      typeof eligible.studentName !== "string" ||
      typeof eligible.email !== "string" ||
      compareStudentName(eligible.studentName) !==
        compareStudentName(cleanedName) ||
      eligible.email.trim().toLowerCase() !== emailAddress ||
      eligible.isRegistered
    ) {
      return res.status(403).json({
        message: "Student details could not be verified.",
      });
    }

    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,64}$/;

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message:
          "Password must be 8-64 characters and contain uppercase, lowercase, number and special character.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        message: "Passwords do not match.",
      });
    }

    const existingStudent = await Student.findOne({
      registerNumber: normalizedRegisterNumber,
    });

    if (existingStudent) {
      return res.status(409).json({
        message: "This Register Number is already registered!",
      });
    }

    const existingEmail = await Student.findOne({
      email: emailAddress,
    });

    if (existingEmail) {
      return res.status(409).json({
        message: "This Email Address is already registered!",
      });
    }

    if (!consumeVerifiedEmail(emailAddress)) {
      return res.status(403).json({
        message:
          "Please verify your email using OTP before registering.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const student = new Student({
      name: cleanedName,
      registerNumber: normalizedRegisterNumber,
      email: emailAddress,
      emailVerified: true,
      password: hashedPassword,
    });

    await student.save();

    eligible.isRegistered = true;
    await eligible.save();

    return res.status(201).json({
      message: "Student registered successfully. Email verified.",
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        message: "Register Number or Email already exists.",
      });
    }

    return res.status(500).json({
      message: "Registration failed.",
    });
  }
});

// ==========================================
// PROJECT SUBMISSION
// ==========================================

app.post("/api/projects", async (req, res) => {
  try {
    const {
      title,
      abstract,
      domain,
      technologies,
      problemStatement,
      mainFeatures,
      registerNumber,
    } = req.body;

    const department = getDepartmentFromRegisterNumber(
      registerNumber
    );

    if (!department) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid Register Number! Only U23 batch students from CS, AI, ID, IB, EC branches are allowed.",
      });
    }

    const normalizedRegisterNumber =
      registerNumber.trim().toUpperCase();

    const student = await Student.findOne({
      registerNumber: normalizedRegisterNumber,
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Registered student not found.",
      });
    }

    const project = new Project({
      title,
      abstract,
      domain,
      technologies,
      problemStatement,
      mainFeatures,
      projectType: "student",
      studentRegisterNumber: normalizedRegisterNumber,
      department,
      assignedFaculty: null,
      status: "Pending",
    });

    const savedProject = await project.save();

    io.emit("newProjectSubmitted", {
      project: {
        ...savedProject.toObject(),
        studentName: student.name,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Project submitted successfully!",
      project: savedProject,
    });
  } catch (error) {
    console.error("Project submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Project submission failed",
      error: error.message,
    });
  }
});

// ==========================================
// GET STUDENT PROJECTS
// ==========================================

// ==========================================
// GET STUDENT PROJECTS WITH FACULTY NAMES
// ==========================================

app.get("/api/projects", async (req, res) => {
  try {
    const { registerNumber } = req.query;

    const query = {
      projectType: "student",
    };

    if (registerNumber) {
      query.studentRegisterNumber =
        registerNumber.trim().toUpperCase();
    }

    const projects = await Project.find(query)
      .sort({ createdAt: -1 })
      .lean();

    const facultyList = await Faculty.find()
      .select("name facultyId department")
      .lean();

    const facultyByDepartment = new Map();

    facultyList.forEach((faculty) => {
      const department = normalizeDepartment(
        faculty.department
      );

      if (!facultyByDepartment.has(department)) {
        facultyByDepartment.set(department, faculty);
      }
    });

    const projectsWithDetails = await Promise.all(
      projects.map(async (project) => {
        const student = await Student.findOne({
          registerNumber: project.studentRegisterNumber,
        }).select("name");

        const department =
          normalizeDepartment(project.department) ||
          getDepartmentFromRegisterNumber(
            project.studentRegisterNumber
          );

        const faculty = facultyByDepartment.get(department);

        return {
          ...project,
          studentName: student?.name || "Unknown Student",
          department: department || "Unknown",
          assignedFacultyName: faculty
            ? faculty.name
            : "Not Assigned",
          assignedFacultyId: faculty
            ? faculty.facultyId
            : null,
        };
      })
    );

    return res.json(projectsWithDetails);
  } catch (error) {
    console.error("Fetch projects error:", error);

    return res.status(500).json({
      message: "Failed to fetch projects",
      error: error.message,
    });
  }
});

// FACULTY DEPARTMENT-WISE PROJECTS
// ==========================================

app.get(
  "/api/faculty/projects",
  facultyAuth,
  async (req, res) => {
    try {
      const department = req.facultyDepartment;

      const projects = await Project.find({
        projectType: "student",
        department,
      })
        .sort({ createdAt: -1 })
        .lean();

      const projectsWithNames = await Promise.all(
        projects.map(async (project) => {
          const student = await Student.findOne({
            registerNumber: project.studentRegisterNumber,
          }).select("name");

          return {
            ...project,
            studentName: student?.name || "Unknown Student",
          };
        })
      );

      return res.status(200).json(projectsWithNames);
    } catch (error) {
      console.error("Faculty projects fetch error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch faculty department projects",
      });
    }
  }
);

// ==========================================
// FACULTY APPROVE / REJECT - SECURED
// ==========================================

app.patch(
  "/api/projects/:id/status",
  facultyAuth,
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!["Approved", "Rejected"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status",
        });
      }

      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project ID",
        });
      }

      const project = await Project.findOneAndUpdate(
        {
          _id: req.params.id,
          projectType: "student",
          department: req.facultyDepartment,
          status: "Pending",
        },
        {
          $set: {
            status,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

      if (!project) {
        return res.status(404).json({
          success: false,
          message:
            "Pending project not found in your department or already reviewed",
        });
      }

      const student = await Student.findOne({
        registerNumber: project.studentRegisterNumber,
      });

      io.emit("projectStatusUpdated", {
        project: {
          ...project.toObject(),
          studentName: student
            ? student.name
            : "Unknown Student",
        },
      });

      return res.json({
        success: true,
        message: `Project ${status} successfully`,
        project,
      });
    } catch (error) {
      console.error("Status update error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Failed to update project status",
      });
    }
  }
);

// ==========================================
// GET FACULTY LIST
// ==========================================

app.get("/api/faculty", async (req, res) => {
  try {
    const faculty = await Faculty.find().select("-password");

    return res.json({
      success: true,
      faculty,
    });
  } catch (error) {
    console.error("Fetch faculty error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch faculty",
    });
  }
});

// ==========================================
// ADD FACULTY
// ==========================================

app.post("/api/faculty", async (req, res) => {
  try {
    const {
      name,
      facultyId,
      password,
      department,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof facultyId !== "string" ||
      !facultyId.trim() ||
      typeof password !== "string" ||
      !password.trim() ||
      typeof department !== "string" ||
      !department.trim()
    ) {
      return res.status(400).json({
        message:
          "Faculty name, ID, password and department are required.",
      });
    }

    const normalizedDepartment = normalizeDepartment(
      department
    );

    if (!allowedDepartments.includes(normalizedDepartment)) {
      return res.status(400).json({
        success: false,
        message: "Invalid faculty department",
      });
    }

    const faculty = new Faculty({
      name: name.trim(),
      facultyId: facultyId.trim(),
      password,
      department: normalizedDepartment,
    });

    await faculty.save();

    return res.status(201).json({
      success: true,
      message: "Faculty account created successfully",
      faculty: {
        _id: faculty._id,
        name: faculty.name,
        facultyId: faculty.facultyId,
        department: faculty.department,
      },
    });
  } catch (error) {
    console.error("Faculty creation error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Faculty ID already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Faculty account creation failed",
      error: error.message,
    });
  }
});

// ==========================================
// EDIT FACULTY
// ==========================================

app.put("/api/faculty/:id", async (req, res) => {
  try {
    const {
      name,
      facultyId,
      department,
      password,
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid faculty ID",
      });
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof facultyId !== "string" ||
      !facultyId.trim() ||
      typeof department !== "string" ||
      !department.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, Faculty ID and Department are required",
      });
    }

    const normalizedDepartment = normalizeDepartment(
      department
    );

    if (!allowedDepartments.includes(normalizedDepartment)) {
      return res.status(400).json({
        success: false,
        message: "Invalid faculty department",
      });
    }

    const updateData = {
      name: name.trim(),
      facultyId: facultyId.trim(),
      department: normalizedDepartment,
    };

    if (password !== undefined && password !== "") {
      if (typeof password !== "string") {
        return res.status(400).json({
          success: false,
          message: "Password must be valid text",
        });
      }

      updateData.password = password;
    }

    const updatedFaculty = await Faculty.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updatedFaculty) {
      return res.status(404).json({
        success: false,
        message: "Faculty not found",
      });
    }

    return res.json({
      success: true,
      message: "Faculty updated successfully",
      faculty: updatedFaculty,
    });
  } catch (error) {
    console.error("Edit faculty error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Faculty ID already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update faculty",
    });
  }
});

// ==========================================
// DELETE FACULTY
// ==========================================

app.delete("/api/faculty/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid faculty ID",
      });
    }

    const deletedFaculty = await Faculty.findByIdAndDelete(
      req.params.id
    );

    if (!deletedFaculty) {
      return res.status(404).json({
        success: false,
        message: "Faculty not found",
      });
    }

    return res.json({
      success: true,
      message: "Faculty deleted successfully",
    });
  } catch (error) {
    console.error("Delete faculty error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete faculty",
    });
  }
});

// ==========================================
// FACULTY LOGIN
// ==========================================

app.post("/api/faculty/login", async (req, res) => {
  try {
    const { facultyId, password } = req.body;

    if (!facultyId || !password) {
      return res.status(400).json({
        success: false,
        message: "Faculty ID and password are required",
      });
    }

    const faculty = await Faculty.findOne({
      facultyId,
      password,
    });

    if (!faculty) {
      return res.status(401).json({
        success: false,
        message: "Invalid faculty ID or password",
      });
    }

    const department = normalizeDepartment(
      faculty.department
    );

    if (!allowedDepartments.includes(department)) {
      return res.status(403).json({
        success: false,
        message: "Faculty department is not assigned",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error",
      });
    }

    const token = jwt.sign(
      {
        facultyId: faculty._id.toString(),
        role: "faculty",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "8h",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Faculty login successful",
      token,
      faculty: {
        _id: faculty._id,
        name: faculty.name,
        facultyId: faculty.facultyId,
        department,
      },
    });
  } catch (error) {
    console.error("Faculty login error:", error);

    return res.status(500).json({
      success: false,
      message: "Faculty login failed",
    });
  }
});

// ==========================================
// CREATE TEST FACULTY
// ==========================================

app.get("/api/create-faculty", async (req, res) => {
  try {
    const faculty = new Faculty({
      name: "Test Faculty",
      facultyId: "F001",
      password: "1234",
      department: "CSE",
    });

    await faculty.save();

    return res.send("Faculty F001 created successfully");
  } catch (error) {
    return res.send(
      "Faculty creation failed: " + error.message
    );
  }
});

// ==========================================
// STUDENT LOGIN
// ==========================================

app.post("/api/login", async (req, res) => {
  try {
    const { registerNumber, password } = req.body;

    if (
      typeof registerNumber !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "Register Number and Password are required.",
      });
    }

    const student = await Student.findOne({
      registerNumber: registerNumber.trim().toUpperCase(),
    });

    if (!student) {
      return res.status(401).json({
        message: "Invalid register number or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      student.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid register number or password.",
      });
    }

    return res.json({
      message: "Login successful",
      student: {
        name: student.name,
        registerNumber: student.registerNumber,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      message: "Login failed.",
    });
  }
});

// ==========================================
// TEST ROUTES
// ==========================================

app.get("/api/test", (req, res) => {
  res.send("API TEST WORKING");
});

app.get("/api/similarity-test", (req, res) => {
  res.send("SIMILARITY TEST WORKING");
});

// ==========================================
// SIMILARITY ANALYSIS
// ==========================================

app.post("/api/similarity-analysis", async (req, res) => {
  try {
    const {
      projectId,
      title,
      abstract,
      domain,
      technologies,
      problemStatement,
      mainFeatures,
    } = req.body;

    const query = {
      status: "Approved",
    };

    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project ID",
        });
      }

      query._id = { $ne: projectId };
    }

    const existingProjects = await Project.find(query);

    console.log(
      "Approved projects sent to AI:",
      existingProjects.length
    );

    const response = await axios.post(
      "http://127.0.0.1:5001/analyze",
      {
        project: {
          title,
          abstract,
          domain,
          technologies,
          problemStatement,
          mainFeatures,
        },
        existingProjects: existingProjects.map((p) => ({
          title: p.title,
          abstract: p.abstract,
          domain: p.domain,
          problemStatement: p.problemStatement,
          technologies: p.technologies ?? [],
          mainFeatures: p.mainFeatures ?? [],
        })),
      }
    );

    return res.json(response.data);
  } catch (error) {
    console.error(
      "Similarity analysis error:",
      error.response?.data || error.message
    );

    return res.status(500).json({
      success: false,
      message: error.message,
      details: error.response?.data || null,
    });
  }
});

// ==========================================
// ADMIN LOGIN
// ==========================================

app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;

  if (
    username === process.env.ADMIN_USERNAME &&
    password === process.env.ADMIN_PASSWORD
  ) {
    return res.json({
      success: true,
      message: "Admin login successful",
    });
  }

  return res.status(401).json({
    success: false,
    message: "Invalid admin username or password",
  });
});

// ==========================================
// GET ELIGIBLE STUDENTS
// ==========================================

app.get("/api/eligible-students", async (req, res) => {
  try {
    const students = await EligibleStudent.find().sort({
      studentName: 1,
    });

    return res.json({
      success: true,
      students,
    });
  } catch (error) {
    console.error("Eligible students error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch eligible students",
    });
  }
});

// ==========================================
// ADD ELIGIBLE STUDENT
// ==========================================

app.post("/api/eligible-students", async (req, res) => {
  try {
    const {
      studentName,
      registerNumber,
      email,
      department,
    } = req.body;

    // Validate required fields first
    if (
      typeof studentName !== "string" ||
      !studentName.trim() ||
      typeof registerNumber !== "string" ||
      !registerNumber.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter all required details",
      });
    }

    // Clean student name automatically
    const cleanedName = cleanStudentName(studentName);

    // Reject initials and dots
    if (hasInvalidStudentName(cleanedName)) {
      return res.status(400).json({
        success: false,
        message:
          "Initials and dots are not allowed. Please enter the student's full name without initials. Example: Jhansi Lakshmi",
      });
    }

    const normalizedRegisterNumber =
      registerNumber.trim().toUpperCase();

    const existingStudent = await EligibleStudent.findOne({
      $or: [
        { registerNumber: normalizedRegisterNumber },
        { email: email.trim().toLowerCase() },
      ],
    });

    if (existingStudent) {
      return res.status(409).json({
        success: false,
        message: "Student already exists",
      });
    }

    const student = await EligibleStudent.create({
      studentName: cleanedName,
      registerNumber: normalizedRegisterNumber,
      email: email.trim().toLowerCase(),
      department: department || "",
    });

    return res.status(201).json({
      success: true,
      message: "Student added successfully",
      student,
    });
  } catch (error) {
    console.error("Add eligible student error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add student",
    });
  }
});

// ==========================================
// DELETE ELIGIBLE STUDENT
// ==========================================

app.delete(
  "/api/eligible-students/:id",
  async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid student ID",
        });
      }

      const student =
        await EligibleStudent.findByIdAndDelete(
          req.params.id
        );

      if (!student) {
        return res.status(404).json({
          success: false,
          message: "Student not found",
        });
      }

      return res.json({
        success: true,
        message: "Student deleted successfully",
      });
    } catch (error) {
      console.error("Delete student error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to delete student",
      });
    }
  }
);

// ==========================================
// ADMIN DASHBOARD STATS
// ==========================================

app.get("/api/admin/stats", async (req, res) => {
  try {
    const totalStudents = await Student.countDocuments();

    const totalEligibleStudents =
      await EligibleStudent.countDocuments();

    const totalFaculty = await Faculty.countDocuments();

    const totalProjects = await Project.countDocuments({
      projectType: "student",
    });

    const pendingProjects = await Project.countDocuments({
      projectType: "student",
      status: "Pending",
    });

    const approvedProjects = await Project.countDocuments({
      projectType: "student",
      status: "Approved",
    });

    const rejectedProjects = await Project.countDocuments({
      projectType: "student",
      status: "Rejected",
    });

    return res.json({
      totalStudents,
      totalEligibleStudents,
      totalFaculty,
      totalProjects,
      pendingProjects,
      approvedProjects,
      rejectedProjects,
    });
  } catch (error) {
    console.error("Admin stats error:", error);

    return res.status(500).json({
      message: "Failed to fetch dashboard statistics",
    });
  }
});

// ==========================================
// START BACKEND
// ==========================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});