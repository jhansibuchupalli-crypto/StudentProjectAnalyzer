
const mongoose = require("mongoose");

const facultySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },

  facultyId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },

  department: {
    type: String,
    required: true,
    trim: true
  },

  password: {
    type: String,
    required: true
  },

  // Faculty assigned register number range
  startRegisterNumber: {
    type: String,
    trim: true,
    uppercase: true,
    default: ""
  },

  endRegisterNumber: {
    type: String,
    trim: true,
    uppercase: true,
    default: ""
  }
});

module.exports = mongoose.model("Faculty", facultySchema);
