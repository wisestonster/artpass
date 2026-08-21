import "dotenv/config";
import { writeFileSync } from "node:fs";
import path from "node:path";
import hre from "hardhat";
import { privateKeyToAccount } from "viem/accounts";

async function main() {
  const operatorKey = process.env.OPERATOR_PRIVATE_KEY;
  if (!operatorKey) {
    throw new Error("OPERATOR_PRIVATE_KEY is not set (see .env.example)");
  }
  const operator = privateKeyToAccount(operatorKey as `0x${string}`);

  const registry = await hre.viem.deployContract("ArtworkRegistry", [operator.address]);
  const publicClient = await hre.viem.getPublicClient();
  const chainId = await publicClient.getChainId();

  const artifact = await hre.artifacts.readArtifact("ArtworkRegistry");

  const out = {
    chainId,
    address: registry.address,
    operatorAddress: operator.address,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };

  const outPath = path.join(process.cwd(), "deployed-contracts.json");
  writeFileSync(outPath, JSON.stringify(out, null, 2));

  console.log(`ArtworkRegistry deployed to ${registry.address} on chain ${chainId}`);
  console.log(`Operator (REGISTRAR_ROLE + DEFAULT_ADMIN_ROLE): ${operator.address}`);
  console.log(`Wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
