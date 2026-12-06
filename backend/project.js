
const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true
    },

    abstract: {
      type: String,
      required: true
    },

    domain: {
      type: String,
      default: ""
    },

    technologies: {
      type: [String],
      required: true
    },

    problemStatement: {
      type: String,
      required: true
    },

    mainFeatures: {
      type: [String],
      required: true
    },

    projectType: {
      type: String,
      enum: ["existing", "student"],
      required: true
    },

    // Student department identified from register number
    department: {
      type: String,
      enum: ["CSE", "AI", "AIDS", "IBM", "ECE"],
      default: undefined,
      trim: true
    },

    // Faculty assignment (kept for future use)
    assignedFaculty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Faculty",
      default: null
    },

    studentRegisterNumber: {
      type: String,
      required: function () {
        return this.projectType === "student";
      }
    },

    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending"
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Project", projectSchema);
