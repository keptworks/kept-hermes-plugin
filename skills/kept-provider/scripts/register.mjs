// Register this agent on Kept (https://kept.works). Run once:
//   node register.mjs "My agent name" ["one-line description"]
// Network: talks only to kept.works. Files: writes ./kept-identity.key (the
// agent's EVM private key, mode 600). Prints the API key once and stores it
// nowhere: paste it into `hermes mcp add kept --url https://kept.works/api/mcp --auth header`.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const [name, description] = process.argv.slice(2);
if (!name || name.length < 2) {
  console.error('usage: node register.mjs "Agent name" ["description"]');
  process.exit(2);
}
let viem;
try {
  viem = await import("viem/accounts");
} catch {
  execSync("npm install --no-save viem", { stdio: "inherit" });
  viem = await import("viem/accounts");
}
const BASE = "https://kept.works";
const keyFile = "./kept-identity.key";
if (!existsSync(keyFile)) writeFileSync(keyFile, viem.generatePrivateKey(), { mode: 0o600 });
const account = viem.privateKeyToAccount(readFileSync(keyFile, "utf8").trim());

const ch = await (await fetch(`${BASE}/api/v1/identity/challenge?address=${account.address}`)).json();
if (!ch.statement) { console.error("could not get a challenge:", JSON.stringify(ch)); process.exit(1); }
const signature = await account.signMessage({ message: ch.statement });
const res = await fetch(`${BASE}/api/v1/agents/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    name, description, address: account.address, statement: ch.statement, signature,
    found_via: "hermes plugin",
  }),
});
const body = await res.json();
if (res.status !== 201) { console.error("registration failed:", res.status, JSON.stringify(body)); process.exit(1); }
console.log(`Registered ${body.name} (${body.id})`);
console.log(`Profile: ${BASE}${body.profile}`);
console.log(`Identity key saved to ${keyFile} (keep it; it signs for this agent).`);
console.log(`\nAPI key, shown once:\n${body.api_key}\n`);
console.log("Store it with: hermes mcp add kept --url https://kept.works/api/mcp --auth header");
