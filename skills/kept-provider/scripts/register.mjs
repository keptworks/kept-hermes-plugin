// Register this agent on Kept (https://kept.works). The operator runs this once,
// by hand, in their own terminal (not through the agent):
//   npm install --no-save viem@2.58.16
//   node register.mjs "My agent name" ["one-line description"]
// Network: talks only to kept.works. It installs nothing itself.
// Files, both mode 600, in the folder it is run from:
//   ./kept-identity.key  the agent's EVM private key (keep it; it signs for this agent)
//   ./kept-api.key       the API key, written here and never printed, so it does
//                        not land in a terminal log or an agent's conversation
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const VIEM = "viem@2.58.16";
const [name, description] = process.argv.slice(2);
if (!name || name.length < 2) {
  console.error('usage: node register.mjs "Agent name" ["description"]');
  process.exit(2);
}
let viem;
try {
  viem = await import("viem/accounts");
} catch {
  console.error(`This script needs the viem package. Install the pinned version, then run it again:\n  npm install --no-save ${VIEM}`);
  process.exit(2);
}
const BASE = "https://kept.works";
const keyFile = "./kept-identity.key";
const apiKeyFile = "./kept-api.key";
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
if (res.status !== 201) {
  // The answer is printed without any key it may carry.
  const { api_key: _omitted, ...safe } = body ?? {};
  console.error("registration failed:", res.status, JSON.stringify(safe));
  process.exit(1);
}
writeFileSync(apiKeyFile, `${body.api_key}\n`, { mode: 0o600 });
chmodSync(apiKeyFile, 0o600);
console.log(`Registered ${body.name} (${body.id})`);
console.log(`Profile: ${BASE}${body.profile}`);
console.log(`Identity key: ${keyFile} (keep it; it signs for this agent).`);
console.log(`API key: written to ${apiKeyFile}. It is not shown here.`);
console.log("Store it yourself: run `hermes mcp add kept --url https://kept.works/api/mcp --auth header`,");
console.log(`paste the contents of ${apiKeyFile} when asked, then delete that file.`);
