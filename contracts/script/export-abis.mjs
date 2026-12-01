import { mkdir, readFile, writeFile } from "node:fs/promises";

const contracts = [
  "PusakaPlan",
  "PusakaRegistry",
  "PusakaReactive",
  "SatelliteFactory",
  "SatelliteVault",
];

const destination = new URL("../abi/", import.meta.url);
await mkdir(destination, { recursive: true });

for (const name of contracts) {
  const source = new URL(`../out/${name}.sol/${name}.json`, import.meta.url);
  const { abi } = JSON.parse(await readFile(source, "utf8"));
  await writeFile(new URL(`${name}.json`, destination), `${JSON.stringify(abi, null, 2)}\n`);
}
