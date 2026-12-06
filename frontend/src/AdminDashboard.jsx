import React, { useState, useEffect } from "react";
import "./AdminDashboard.css";

function AdminDashboard({ onLogout }) {
  const [activePage, setActivePage] = useState("Dashboard");
  const [eligibleStudents, setEligibleStudents] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [projectRefreshKey, setProjectRefreshKey] = useState(0);

  const [dashboardStats, setDashboardStats] = useState({
    totalStudents: 0,
    totalEligibleStudents: 0,
    totalFaculty: 0,
    totalProjects: 0,
    pendingProjects: 0,
    approvedProjects: 0,
    rejectedProjects: 0,
  });

  const [showStudentForm, setShowStudentForm] = useState(false);
  const [showFacultyForm, setShowFacultyForm] = useState(false);

  const [facultyForm, setFacultyForm] = useState({
    name: "",
    facultyId: "",
    password: "",
    department: "",
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [studentForm, setStudentForm] = useState({
    studentName: "",
    registerNumber: "",
    email: "",
    department: "CSE",
  });

  // PROJECT FIELD FALLBACKS
  const getProjectTitle = (project) =>
    project?.projectTitle ||
    project?.title ||
    project?.projectName ||
    project?.name ||
    "Untitled Project";

  const getProjectStudentName = (project) =>
    project?.studentName ||
    project?.student?.studentName ||
    project?.student?.name ||
    project?.submittedBy?.name ||
    project?.owner?.name ||
    "Name Not Available";

 
const getProjectRegNo = (project) =>
    project?.registerNumber ||
    project?.regNo ||
    project?.rollNumber ||
    project?.studentRegisterNumber ||
    project?.student?.registerNumber ||
    project?.student?.regNo ||
    project?.student?.rollNumber ||
    project?.student?.registrationNumber ||
    project?.studentDetails?.registerNumber ||
    project?.studentDetails?.regNo ||
    project?.studentInfo?.registerNumber ||
    project?.submittedBy?.registerNumber ||
    project?.owner?.registerNumber ||
    "Reg No Not Available";
  const getProjectStatus = (project) =>
    (project?.status || "pending").toString().toLowerCase();

  // RESET FACULTY FORM
  const resetFacultyForm = () => {
    setFacultyForm({
      name: "",
      facultyId: "",
      password: "",
      department: "",
    });
    setEditingFaculty(null);
    setShowFacultyForm(false);
  };

  // EDIT FACULTY
  const handleEditFaculty = (faculty) => {
    setEditingFaculty(faculty);
    setFacultyForm({
      name: faculty.name || "",
      facultyId: faculty.facultyId || "",
      password: "",
      department: faculty.department || "",
    });
    setShowFacultyForm(true);
    setActivePage("Manage Faculty");
  };

  // UPDATE FACULTY
  const handleUpdateFaculty = async () => {
    if (!editingFaculty) return;

    try {
      const response = await fetch(
        `http://localhost:5000/api/faculty/${editingFaculty._id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(facultyForm),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Faculty update failed");
        return;
      }

      setFacultyList((prev) =>
        prev.map((faculty) =>
          faculty._id === editingFaculty._id ? data.faculty : faculty
        )
      );

      resetFacultyForm();
      alert("Faculty updated successfully!");
    } catch (error) {
      console.error("Update faculty error:", error);
      alert("Failed to update faculty. Check backend connection.");
    }
  };

  // DELETE FACULTY
  const handleDeleteFaculty = async (faculty) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete ${faculty.name}?`
    );
    if (!confirmDelete) return;

    try {
      const response = await fetch(
        `http://localhost:5000/api/faculty/${faculty._id}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Faculty deletion failed");
        return;
      }

      setFacultyList((prev) =>
        prev.filter((item) => item._id !== faculty._id)
      );

      setDashboardStats((prev) => ({
        ...prev,
        totalFaculty: Math.max(0, prev.totalFaculty - 1),
      }));

      if (editingFaculty?._id === faculty._id) resetFacultyForm();

      alert("Faculty deleted successfully!");
    } catch (error) {
      console.error("Delete faculty error:", error);
      alert("Failed to delete faculty. Check backend connection.");
    }
  };

  // ADD STUDENT
  const handleAddStudent = async (e) => {
    e.preventDefault();

    try {
      const response = await fetch(
        "http://localhost:5000/api/eligible-students",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(studentForm),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Failed to add student");
        return;
      }

      alert("Student added successfully!");
      setEligibleStudents((prev) => [...prev, data.student]);

      setStudentForm({
        studentName: "",
        registerNumber: "",
        email: "",
        department: "CSE",
      });
      setShowStudentForm(false);
    } catch (error) {
      console.error("Add student error:", error);
      alert("Server connection failed");
    }
  };

  // DELETE STUDENT
  const handleDeleteStudent = async (id) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this student?"
    );
    if (!confirmDelete) return;

    try {
      const response = await fetch(
        `http://localhost:5000/api/eligible-students/${id}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Failed to delete student");
        return;
      }

      setEligibleStudents((prev) => prev.filter((student) => student._id !== id));
      alert("Student deleted successfully!");
    } catch (error) {
      console.error("Delete student error:", error);
      alert("Server connection failed");
    }
  };

  // ADD / UPDATE FACULTY
  const handleAddFaculty = async (e) => {
    e.preventDefault();

    if (editingFaculty) {
      await handleUpdateFaculty();
      return;
    }

    try {
      const response = await fetch("http://localhost:5000/api/faculty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(facultyForm),
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Failed to add faculty");
        return;
      }

      const newFaculty = data.faculty || {
        name: facultyForm.name,
        facultyId: facultyForm.facultyId,
        department: facultyForm.department,
      };

      setFacultyList((prev) => [...prev, newFaculty]);
      setDashboardStats((prev) => ({
        ...prev,
        totalFaculty: prev.totalFaculty + 1,
      }));

      alert("Faculty added successfully!");
      resetFacultyForm();
    } catch (error) {
      console.error("Add faculty error:", error);
      alert("Server error while adding faculty");
    }
  };

  // FETCH ELIGIBLE STUDENTS
  useEffect(() => {
    fetch("http://localhost:5000/api/eligible-students")
      .then((response) => response.json())
      .then((data) => {
        if (data.success) setEligibleStudents(data.students || []);
      })
      .catch((error) => console.error("Error fetching eligible students:", error));
  }, []);

  // FETCH DASHBOARD STATS
  useEffect(() => {
    if (activePage !== "Dashboard") return;

    const fetchStats = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/admin/stats");
        if (!response.ok) throw new Error("Failed to fetch dashboard stats");

        const data = await response.json();
        setDashboardStats(data);
      } catch (error) {
        console.error("Dashboard stats error:", error);
      }
    };

    fetchStats();
  }, [activePage, projectRefreshKey]);

  // FETCH FACULTY LIST
  useEffect(() => {
    const fetchFaculty = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/faculty");
        const data = await response.json();

        if (response.ok && data.success) {
          setFacultyList(data.faculty || []);
        }
      } catch (error) {
        console.error("Error fetching faculty:", error);
      }
    };

    fetchFaculty();
  }, []);

  // FETCH PROJECTS WHEN ADMIN OPENS PROJECT STATUS OR DASHBOARD
  useEffect(() => {
    if (activePage !== "Project Status" && activePage !== "Dashboard") return;

    const fetchProjects = async () => {
      setProjectLoading(true);

      try {
        const response = await fetch("http://localhost:5000/api/projects");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to fetch projects");
        }

        // Support multiple backend response formats
        const projects = Array.isArray(data)
          ? data
          : Array.isArray(data.projects)
          ? data.projects
          : Array.isArray(data.data)
          ? data.data
          : [];

        setAllProjects(projects);
        console.log("Admin projects fetched:", projects);
      } catch (error) {
        console.error("Error fetching projects:", error);
      } finally {
        setProjectLoading(false);
      }
    };

    fetchProjects();
  }, [activePage, projectRefreshKey]);

  // MANUAL REFRESH
  const handleRefreshProjects = () => {
    setProjectRefreshKey((prev) => prev + 1);
  };

  // PROJECT COUNTS
  const totalProjectCount = allProjects.length;

  const approvedProjectCount = allProjects.filter(
    (project) => getProjectStatus(project) === "approved"
  ).length;

  const pendingProjectCount = allProjects.filter(
    (project) => getProjectStatus(project) === "pending"
  ).length;

  const rejectedProjectCount = allProjects.filter(
    (project) => getProjectStatus(project) === "rejected"
  ).length;

  // FILTER STUDENTS
  const filteredStudents = eligibleStudents.filter((student) => {
    const search = searchTerm.toLowerCase().trim();

    const matchesSearch =
      (student.studentName || "").toLowerCase().includes(search) ||
      (student.registerNumber || "").toLowerCase().includes(search) ||
      (student.department || "").toLowerCase().includes(search);

    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Registered" && student.isRegistered) ||
      (statusFilter === "Not Registered" && !student.isRegistered);

    return matchesSearch && matchesStatus;
  });

  const menuItems = [
    "Dashboard",
    "Eligible Students",
    "Manage Faculty",
    "Project Status",
    "About",
  ];

  return (
    <div className="admin-layout">
      {/* TOP HEADER */}
      <header className="admin-topbar">
        <h2 className="admin-header-brand">
          <span className="admin-cap">🎓</span>
          Project Similarity Analyzer
        </h2>

        <div className="admin-user">
          <div className="admin-avatar">A</div>
          <div>
            <strong>Admin</strong>
            <small>Administrator</small>
          </div>
        </div>
      </header>

      {/* SIDEBAR */}
      <aside className="admin-sidebar">
        <nav className="admin-nav">
          {menuItems.map((item) => (
            <button
              key={item}
              className={activePage === item ? "active" : ""}
              onClick={() => {
                if (editingFaculty && item !== "Manage Faculty") resetFacultyForm();
                setActivePage(item);
              }}
            >
              <span>
                {item === "Dashboard" && "🏠"}
                {item === "Eligible Students" && "🎓"}
                {item === "Manage Faculty" && "👩‍🏫"}
                {item === "Project Status" && "📁"}
                {item === "About" && "ℹ️"}
              </span>
              {item}
            </button>
          ))}
        </nav>

        <button className="admin-logout" onClick={onLogout}>
          <span>🚪</span> Logout
        </button>
      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">
        {/* DASHBOARD */}
        {activePage === "Dashboard" && (
          <>
            <section className="admin-welcome">
              <h2>Welcome, Admin!</h2>
              <p>Here is your college project overview.</p>
            </section>

            <div className="admin-stats">
              <div className="admin-stat students">
                <div>
                  <p>Eligible Students</p>
                  <h2>{eligibleStudents.length}</h2>
                </div>
              </div>

              <div className="admin-stat students">
                <div>
                  <p>Registered Students</p>
                  <h2>
                    {eligibleStudents.filter((student) => student.isRegistered).length}
                  </h2>
                </div>
              </div>

              <div className="admin-stat faculty">
                <div>
                  <p>Total Faculty</p>
                  <h2>{dashboardStats.totalFaculty}</h2>
                </div>
              </div>

              <div className="admin-stat projects">
                <div>
                  <p>Total Projects</p>
                  <h2>{allProjects.length}</h2>
                </div>
              </div>
            </div>

            <section className="admin-management">
              <h2 className="admin-management-heading">Project Status Overview</h2>
              <div className="admin-management-grid">
                <div className="admin-management-card">
                  <h3>⏳ Pending Projects</h3>
                  <h2>{pendingProjectCount}</h2>
                </div>
                <div className="admin-management-card">
                  <h3>✅ Approved Projects</h3>
                  <h2>{approvedProjectCount}</h2>
                </div>
                <div className="admin-management-card">
                  <h3>❌ Rejected Projects</h3>
                  <h2>{rejectedProjectCount}</h2>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ELIGIBLE STUDENTS */}
        {activePage === "Eligible Students" && (
          <section className="admin-management">
            <div className="eligible-banner">
              <div>
                <h1>🎓 Eligible Students</h1>
                <p>Manage and view all eligible students</p>
              </div>
              <div className="eligible-banner-icon">📚</div>
            </div>

            <div className="student-toolbar">
              <div className="student-filters">
                <div className="student-search">
                  <span>🔍</span>
                  <input
                    type="text"
                    placeholder="Search by name, register number or department..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>

                <select
                  className="status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="All">All Status</option>
                  <option value="Registered">Registered</option>
                  <option value="Not Registered">Not Registered</option>
                </select>
              </div>

              <button
                className="admin-action-btn"
                onClick={() => setShowStudentForm(!showStudentForm)}
              >
                {showStudentForm ? "Cancel" : "+ Add Student"}
              </button>
            </div>

            {showStudentForm && (
              <form className="admin-student-form" onSubmit={handleAddStudent}>
                <input
                  type="text"
                  placeholder="Student Name"
                  value={studentForm.studentName}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, studentName: e.target.value })
                  }
                  required
                />

                <input
                  type="text"
                  placeholder="Register Number"
                  value={studentForm.registerNumber}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, registerNumber: e.target.value })
                  }
                  required
                />

                <input
                  type="email"
                  placeholder="Email"
                  value={studentForm.email}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, email: e.target.value })
                  }
                  required
                />

                <input
                  type="text"
                  placeholder="Department"
                  value={studentForm.department}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, department: e.target.value })
                  }
                />

                <button type="submit" className="admin-action-btn">
                  Save Student
                </button>
              </form>
            )}

            {filteredStudents.length === 0 ? (
              <p className="no-students">
                {eligibleStudents.length === 0
                  ? "No eligible students found."
                  : "No matching students found."}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Register Number</th>
                      <th>Email</th>
                      <th>Department</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredStudents.map((student) => (
                      <tr key={student._id}>
                        <td>{student.studentName}</td>
                        <td>{student.registerNumber}</td>
                        <td>{student.email}</td>
                        <td>{student.department}</td>
                        <td>
                          <span
                            className={`student-status ${
                              student.isRegistered ? "registered" : "not-registered"
                            }`}
                          >
                            {student.isRegistered ? "Registered" : "Not Registered"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-delete-btn"
                            onClick={() => handleDeleteStudent(student._id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* FACULTY MANAGEMENT */}
        {activePage === "Manage Faculty" && (
          <section className="admin-management">
            <h2 className="admin-management-heading">Faculty Management</h2>
            <p>Admin can create faculty accounts and assign branches here.</p>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => {
                if (showFacultyForm) {
                  resetFacultyForm();
                } else {
                  setEditingFaculty(null);
                  setFacultyForm({
                    name: "",
                    facultyId: "",
                    password: "",
                    department: "",
                  });
                  setShowFacultyForm(true);
                }
              }}
            >
              {showFacultyForm ? "Cancel" : "+ Add Faculty"}
            </button>

            {showFacultyForm && (
              <form className="admin-student-form" onSubmit={handleAddFaculty}>
                <input
                  type="text"
                  placeholder="Faculty Name"
                  value={facultyForm.name}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, name: e.target.value })
                  }
                  required
                />

                <input
                  type="text"
                  placeholder="Faculty ID"
                  value={facultyForm.facultyId}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, facultyId: e.target.value })
                  }
                  required
                />

                <input
                  type="password"
                  placeholder={
                    editingFaculty
                      ? "New Password (leave blank to keep current)"
                      : "Password"
                  }
                  value={facultyForm.password}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, password: e.target.value })
                  }
                  required={!editingFaculty}
                />

                <select
                  value={facultyForm.department}
                  onChange={(e) =>
                    setFacultyForm({ ...facultyForm, department: e.target.value })
                  }
                  required
                >
                  <option value="">Select Department</option>
                  <option value="CSE">CSE</option>
                  <option value="AI">AI</option>
                  <option value="ECE">ECE</option>
                  <option value="AIDS">AIDS</option>
                  <option value="IBM">IBM</option>
                </select>

                <button type="submit" className="admin-action-btn">
                  {editingFaculty ? "Update Faculty" : "Save Faculty"}
                </button>
              </form>
            )}

            <div className="faculty-total">
              <h3>Total Faculty: {facultyList.length}</h3>
            </div>

            {facultyList.length === 0 ? (
              <p>No faculty added yet.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Faculty Name</th>
                      <th>Faculty ID</th>
                      <th>Department</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {facultyList.map((faculty, index) => (
                      <tr key={faculty._id || faculty.facultyId || index}>
                        <td>{faculty.name || "—"}</td>
                        <td>{faculty.facultyId || "—"}</td>
                        <td>{faculty.department || "—"}</td>
                        <td>
                          <button
                            type="button"
                            className="admin-action-btn"
                            onClick={() => handleEditFaculty(faculty)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="admin-delete-btn"
                            onClick={() => handleDeleteFaculty(faculty)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* PROJECT STATUS */}
        {activePage === "Project Status" && (
          <section className="project-status-page">
            <div className="project-status-heading">
              <div>
                <h1>Project Status</h1>
                <p>Monitor, review and track all student projects.</p>
              </div>

              <div className="project-status-heading-icon">📁</div>
            </div>

            {/* PROJECT STATS */}
            <div className="project-stats-grid">
              <div className="project-stat-card total">
                <div className="project-stat-top">
                  <span>Total Projects</span>
                  <div className="project-stat-icon">📁</div>
                </div>
                <h2>{totalProjectCount}</h2>
                <p>All submitted projects</p>
              </div>

              <div className="project-stat-card approved">
                <div className="project-stat-top">
                  <span>Approved</span>
                  <div className="project-stat-icon">✓</div>
                </div>
                <h2>{approvedProjectCount}</h2>
                <p>Accepted projects</p>
              </div>

              <div className="project-stat-card pending">
                <div className="project-stat-top">
                  <span>Pending</span>
                  <div className="project-stat-icon">◷</div>
                </div>
                <h2>{pendingProjectCount}</h2>
                <p>Waiting for review</p>
              </div>

              <div className="project-stat-card rejected">
                <div className="project-stat-top">
                  <span>Rejected</span>
                  <div className="project-stat-icon">✕</div>
                </div>
                <h2>{rejectedProjectCount}</h2>
                <p>Rejected submissions</p>
              </div>
            </div>

            {/* PROJECT TABLE */}
            <div className="project-list-card">
              <div className="project-list-header">
                <div>
                  <h2>All Submitted Projects</h2>
                  <p>View student project details and submission status.</p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span className="project-total-label">
                    {totalProjectCount} Projects
                  </span>

                  <button
                    type="button"
                    onClick={handleRefreshProjects}
                    disabled={projectLoading}
                    className="admin-action-btn"
                  >
                    {projectLoading ? "Refreshing..." : "↻ Refresh"}
                  </button>
                </div>
              </div>

              {projectLoading ? (
                <div className="project-empty-state">Loading projects...</div>
              ) : allProjects.length === 0 ? (
                <div className="project-empty-state">
                  <span>📂</span>
                  <h3>No projects yet</h3>
                  <p>Submitted projects will appear here.</p>
                </div>
              ) : (
                <div className="project-table-scroll">
                  <table className="project-status-table">
                    <thead>
                      <tr>
                        <th>PROJECT TITLE</th>
                        <th>STUDENT NAME</th>
                        <th>REGISTER NUMBER</th>
                        <th>STATUS</th>
                        <th>VIEW</th>
                      </tr>
                    </thead>

                    <tbody>
                      {allProjects.map((project, index) => {
                        const status = getProjectStatus(project);

                        return (
                          <tr key={project._id || index}>
                            <td>
                              <div className="project-title-cell">
                                <div className="project-row-icon">📄</div>
                                <span>{getProjectTitle(project)}</span>
                              </div>
                            </td>

                            <td>{getProjectStudentName(project)}</td>

                            <td>
                              <span className="project-reg-number">
                                {getProjectRegNo(project)}
                              </span>
                            </td>

                            <td>
                              <span className={`project-status-pill ${status}`}>
                                <span className="status-dot"></span>
                                {status.charAt(0).toUpperCase() + status.slice(1)}
                              </span>
                            </td>

                            <td>
                              <button
                                type="button"
                                className="project-view-button"
                                onClick={() => setSelectedProject(project)}
                              >
                                View <span>↗</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ABOUT */}
        {activePage === "About" && (
          <section className="admin-management">
            <h2 className="admin-management-heading">
              About Project Similarity Analyzer
            </h2>
            <p>
              Project Similarity Analyzer is a web-based application designed to
              manage student projects and analyze project similarities.
            </p>
            <p>
              Admin manages eligible students, registered students, faculty
              accounts and project monitoring.
            </p>
          </section>
        )}

        {/* PROJECT DETAILS MODAL */}
        {selectedProject && (
          <div
            className="project-modal-overlay"
            onClick={() => setSelectedProject(null)}
          >
            <div className="project-modal" onClick={(e) => e.stopPropagation()}>
              <div className="project-modal-header">
                <h2>Project Details</h2>
                <button
                  type="button"
                  className="project-modal-close"
                  onClick={() => setSelectedProject(null)}
                >
                  ✕
                </button>
              </div>

              <div className="project-modal-body">
                <h3>{getProjectTitle(selectedProject)}</h3>

                <p>
                  <strong>Student Name:</strong> {getProjectStudentName(selectedProject)}
                </p>

                <p>
                  <strong>Register Number:</strong> {getProjectRegNo(selectedProject)}
                </p>

                <p>
                  <strong>Status:</strong> {selectedProject.status || "Pending"}
                </p>

                <p>
                  <strong>Domain:</strong>{" "}
                  {selectedProject.domain || selectedProject.projectDomain || "—"}
                </p>

                <p>
                  <strong>Technologies:</strong>{" "}
                  {Array.isArray(selectedProject.technologies)
                    ? selectedProject.technologies.join(", ")
                    : selectedProject.technologies ||
                      selectedProject.techStack ||
                      "—"}
                </p>

                <div className="project-detail-section">
                  <h4>Abstract</h4>
                  <p>
                    {selectedProject.abstract ||
                      selectedProject.projectAbstract ||
                      "No abstract provided."}
                  </p>
                </div>

                <div className="project-detail-section">
                  <h4>Problem Statement</h4>
                  <p>
                    {selectedProject.problemStatement ||
                      selectedProject.problem ||
                      "No problem statement provided."}
                  </p>
                </div>

                <div className="project-detail-section">
                  <h4>Main Features</h4>
                  <p>
                    {Array.isArray(selectedProject.features)
                      ? selectedProject.features.join(", ")
                      : selectedProject.features ||
                        selectedProject.mainFeatures ||
                        "No features provided."}
                  </p>
                </div>
              </div>

              <div className="project-modal-footer">
                <button
                  type="button"
                  className="project-modal-close-btn"
                  onClick={() => setSelectedProject(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AdminDashboard;