import "dotenv/config";
import type { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox-viem";

const OPERATOR_PRIVATE_KEY =
  process.env.OPERATOR_PRIVATE_KEY ??
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  networks: {
    hardhat: {
      chainId: 31337,
      // scripts/persistent-node.js sets this when replaying its on-disk
      // journal, so the restored chain keeps the original block timestamps.
      ...(process.env.CHAIN_GENESIS_TIMESTAMP
        ? { initialDate: new Date(Number(process.env.CHAIN_GENESIS_TIMESTAMP) * 1000).toISOString() }
        : {}),
    },
    localhost: {
      url: process.env.CHAIN_RPC_URL ?? "http://127.0.0.1:8546",
      chainId: 31337,
      // Hardhat's well-known deterministic dev accounts (never used on a real network).
      accounts: [OPERATOR_PRIVATE_KEY],
    },
  },
};

export default config;
