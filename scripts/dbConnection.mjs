// Lo usa scripts/backupDb.sh:
//   node scripts/dbConnection.mjs env       imprime los `export PG…` a partir de DATABASE_URL y DATABASE_PASSWORD (opcional)
//   node scripts/dbConnection.mjs explain   lee el error de pg_dump por la entrada y dice qué hacer
import { readFileSync } from "node:fs";
import { explainDumpError, parseConnection, toShellExports } from "./dbConnectionLib.js";

if (process.argv[2] === "explain") {
  const advice = explainDumpError(readFileSync(0, "utf8"));
  if (advice) console.error(`\n→ ${advice}`);
} else {
  const { env, problem } = parseConnection(process.env.DATABASE_URL, process.env.DATABASE_PASSWORD);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  console.log(toShellExports(env));
}
