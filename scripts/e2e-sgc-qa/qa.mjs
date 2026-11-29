// Helper QA por SSM. Uso: node qa.mjs sql archivo.sql | node qa.mjs app archivo.cjs | node qa.mjs sh "comando"
import { execFile } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const INST = "i-0a921fcd0b8767fb5";
const run = (c, a) => new Promise((ok, ko) => execFile(c, a, { maxBuffer: 64e6 }, (e, so, se) => e ? ko(new Error(se || e.message)) : ok(so)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function enQa(cmds, timeout = 600) {
  const f = path.join(os.tmpdir(), `qa-ssm-${process.pid}-${Date.now()}.json`);
  fs.writeFileSync(f, JSON.stringify({ DocumentName: "AWS-RunShellScript", Comment: "pruebas observaciones sgc", TimeoutSeconds: timeout, Parameters: { commands: cmds, executionTimeout: [String(timeout)] } }));
  const k = ["--profile", "sistemas-aws", "--region", "us-east-1", "--output", "json"];
  try {
    const id = JSON.parse(await run("aws", ["ssm", "send-command", ...k, "--instance-ids", INST, "--cli-input-json", `file://${f.split(path.sep).join("/")}`])).Command.CommandId;
    for (let i = 0; i < timeout; i++) {
      await wait(2000);
      let inv; try { inv = JSON.parse(await run("aws", ["ssm", "get-command-invocation", ...k, "--command-id", id, "--instance-id", INST])); } catch { continue; }
      if (["Pending", "InProgress", "Delayed"].includes(inv.Status)) continue;
      if (inv.Status !== "Success") throw new Error(`SSM ${inv.Status}: ${(inv.StandardErrorContent || inv.StandardOutputContent).slice(0, 2000)}`);
      return inv.StandardOutputContent;
    }
  } finally { fs.rmSync(f, { force: true }); }
}
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const de64 = (s) => Buffer.from(s.trim(), "base64").toString("utf8");
export async function sql(q) {
  return de64(await enQa(["set -o pipefail", `echo ${b64(q)} | base64 -d > /tmp/obs.sql`, "docker cp /tmp/obs.sql ctrst-qa-postgres:/tmp/obs.sql",
    `docker exec ctrst-qa-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -f /tmp/obs.sql 2>&1' | base64 -w0`, "rm -f /tmp/obs.sql"]));
}
export async function app(code) {
  return de64(await enQa(["set -o pipefail", `echo ${b64(code)} | base64 -d > /tmp/obs.cjs`, "docker cp /tmp/obs.cjs ctrst-qa-app:/app/obs-tmp.cjs",
    `docker exec -w /app ctrst-qa-app sh -c 'node /app/obs-tmp.cjs 2>&1' | base64 -w0; docker exec -u 0 ctrst-qa-app rm -f /app/obs-tmp.cjs; rm -f /tmp/obs.cjs`]));
}
export async function sh(c) { return de64(await enQa(["set -o pipefail", `(${c}) 2>&1 | base64 -w0`])); }
if (process.argv[1]?.endsWith("qa.mjs")) {
  const [m, a] = process.argv.slice(2);
  const arg = fs.existsSync(a) ? fs.readFileSync(a, "utf8") : a;
  console.log(await ({ sql, app, sh })[m](arg));
}
