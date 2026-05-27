import fs from "fs";
import path from "path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createPublicClient, http, formatUnits } from "viem";
import dotenv from "dotenv";

const envPath = path.resolve(__dirname, "../../.env");

async function main() {
  console.log("=== Somnia Wallet Manager ===\n");

  // Load existing env if it exists
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }

  let privateKey = process.env.PRIVATE_KEY;
  let isNew = false;

  if (!privateKey) {
    console.log("No PRIVATE_KEY found in .env. Generating a new wallet...");
    privateKey = generatePrivateKey();
    fs.writeFileSync(envPath, `PRIVATE_KEY=${privateKey}\n`, { flag: "w" });
    isNew = true;
    console.log(`✅ Generated and saved to ${envPath}\n`);
  } else {
    console.log("Existing PRIVATE_KEY loaded from .env.\n");
  }

  // Parse private key to account
  const cleanKey = privateKey.startsWith("0x") ? (privateKey as `0x${string}`) : (`0x${privateKey}` as `0x${string}`);
  const account = privateKeyToAccount(cleanKey);

  console.log(`💳 Wallet Address: ${account.address}`);

  // Check balance on Somnia Testnet
  const client = createPublicClient({
    transport: http("https://api.infra.testnet.somnia.network"),
  });

  try {
    const balance = await client.getBalance({ address: account.address });
    console.log(`💰 Balance: ${formatUnits(balance, 18)} STT`);

    if (balance === 0n) {
      console.log("\n⚠️ Your balance is 0 STT. You need STT to deploy and run the agent.");
      console.log("Please request funds from the faucets:");
      console.log(`  1. Official Faucet: https://testnet.somnia.network/ (Connect wallet & request)`);
      console.log(`  2. Google Cloud Faucet: https://cloud.google.com/application/web3/faucet/somnia/shannon`);
      console.log(`  3. Stakely Faucet: https://stakely.io/faucet/somnia-testnet-stt`);
      console.log(`  4. Send STT to this address: ${account.address}`);
    } else {
      console.log("\n✅ Wallet is funded! You can now deploy the contract.");
    }
  } catch (error) {
    console.error("Failed to fetch balance. Is the network available?", error);
  }
}

main().catch(console.error);
