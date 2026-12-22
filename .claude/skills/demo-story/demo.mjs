// Usage: node demo.mjs <scenario.mjs> <dev-data dir> <output dir> <name>
import path from "node:path";
import { pathToFileURL } from "node:url";
import { record } from "./lib.mjs";

const [scenarioPath, data, out, name] = process.argv.slice(2);
const { default: scenario, accounts } = await import(pathToFileURL(path.resolve(scenarioPath)).href);
await record({ url: "http://127.0.0.1:5173", scenario, accounts, data, out, name });
