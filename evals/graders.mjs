// Repository graders for the shared agent-eval runner in wintermuted/corpo. A check names one with
// "grader"; the runner passes it the field's value (or the whole answer when the check has no
// field) and the check's "args".

const unquote = (token) => token.replace(/^(["'])(.*)\1$/, "$2");
const normalizePath = (path) => unquote(path).replaceAll("\\", "/").replace(/^\.\//, "");

/**
 * Returns whether a command, run from the repository root, runs exactly one of the given test
 * files with `node --test`, once. Options such as `--test-name-pattern` and environment variable
 * assignments are allowed; `--watch` and a second file are not.
 *
 * @param value - The command from the answer's `TEST:` line.
 * @param files - The test files that count, relative to the repository root.
 */
export function nodeTest(value, files) {
  let command = value.trim().replace(/^[$>]\s+/, "");
  let base = "";
  const cd = /^cd\s+(\S+)\s*(?:&&|;)\s*(.*)$/.exec(command);
  if (cd) {
    base = `${normalizePath(cd[1]).replace(/\/$/, "")}/`;
    command = cd[2];
  }
  const tokens = command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  while (tokens.length && /^[A-Z_][A-Z0-9_]*=/.test(tokens[0])) tokens.shift();
  if (tokens.shift() !== "node") return false;
  const paths = [];
  let test = false;
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token === "--test") test = true;
    else if (/^--watch\b/.test(token)) return false;
    else if (/^--[\w-]+(?:=.+)?$/.test(token)) {
      if (!token.includes("=") && /^\d+$/.test(tokens[index + 1] ?? "")) index++;
    } else if (token.startsWith("-")) return false;
    else paths.push(`${base}${normalizePath(token)}`);
  }
  return test && paths.length === 1 && files.includes(paths[0]);
}

/**
 * Returns whether an answer is exactly one manifest entry, optionally in a `json` code fence,
 * with the expected id, label, source, project and size/theme variants.
 *
 * @param answer - The whole answer.
 * @param expected - The expected fields, with `variants` as sorted `size:theme` strings.
 */
export function manifestEntry(answer, expected) {
  let text = answer.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenced) text = fenced[1].trim();
  let entry;
  try {
    entry = JSON.parse(text);
  } catch {
    return false;
  }
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  if (
    ["id", "label", "source", "project"].some((key) => entry[key] !== expected[key]) ||
    !Array.isArray(entry.variants) ||
    entry.variants.some((variant) => !variant || typeof variant !== "object")
  ) {
    return false;
  }
  const variants = entry.variants.map(({ size, theme }) => `${size}:${theme}`).sort();
  return (
    variants.length === expected.variants.length &&
    variants.every((variant, index) => variant === expected.variants[index])
  );
}
