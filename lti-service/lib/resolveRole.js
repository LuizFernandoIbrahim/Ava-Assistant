const INSTRUCTOR_ROLE_KEYWORDS = [
  "instructor",
  "administrator",
  "editingteacher",
  "profcursooculto",
  "manager",
  "coordinator",
];

export function resolveRole(token) {
  const candidates = collectRoleStrings(token);
  const isInstructor = candidates.some((value) =>
    INSTRUCTOR_ROLE_KEYWORDS.some((keyword) => value.toLowerCase().includes(keyword.toLowerCase()))
  );
  return isInstructor ? "INSTRUCTOR" : "STUDENT";
}

function collectRoleStrings(token) {
  const values = [];

  const roles = token.platformContext?.roles || [];
  values.push(...roles);

  const custom = token.platformContext?.custom || {};
  values.push(...Object.values(custom).map(String));

  return values;
}