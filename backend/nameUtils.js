const cleanStudentName = (name) => {
  return name.trim().replace(/\s+/g, " ");
};

const compareStudentName = (name) => {
  return cleanStudentName(name).toLowerCase();
};

const hasInvalidStudentName = (name) => {
  const cleanedName = cleanStudentName(name);

  return (
    cleanedName.includes(".") ||
    cleanedName.split(" ").some(word => /^[A-Za-z]$/.test(word))
  );
};

module.exports = {
  cleanStudentName,
  compareStudentName,
  hasInvalidStudentName,
};