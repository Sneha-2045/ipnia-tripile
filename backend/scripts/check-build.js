const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return entry.isFile() && file.endsWith(".js") ? [file] : [];
  });
}

const files = sourceFiles(path.join(__dirname, "..", "src"));
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}
console.info(`Backend syntax check passed for ${files.length} files`);
