import { enQa } from "./qa.mjs"; import fs from "node:fs";
const b = (f) => Buffer.from(fs.readFileSync(f, "utf8"), "utf8").toString("base64");
const modo = process.argv[2] ?? "";
await enQa([`echo ${b(new URL("./escenarios.cjs", import.meta.url))} | base64 -d > /tmp/obs-escenarios.cjs`, "docker cp /tmp/obs-escenarios.cjs ctrst-qa-app:/tmp/obs-escenarios.cjs", "echo subido"]);
const out = await enQa(["set -o pipefail", `echo ${b(new URL("./sembrar.cjs", import.meta.url))} | base64 -d > /tmp/obs-sembrar.cjs`, "docker cp /tmp/obs-sembrar.cjs ctrst-qa-app:/app/obs-sembrar.cjs",
  `docker exec -w /app ctrst-qa-app sh -c 'node /app/obs-sembrar.cjs ${modo} 2>&1' | base64 -w0; docker exec -u 0 ctrst-qa-app rm -f /app/obs-sembrar.cjs`], 900);
const txt = Buffer.from(out.trim(), "base64").toString("utf8");
fs.writeFileSync(`${process.env.E2E_OUT ?? "."}/siembra${modo ? "-" + modo : ""}.out`, txt); console.log(txt);
