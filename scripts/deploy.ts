import hre from "hardhat";

async function main() {
  console.log("Deploying OfficeAccountGuard to Somnia Testnet...\n");

  const guard = await hre.viem.deployContract("OfficeAccountGuard");

  console.log(`✅ OfficeAccountGuard deployed at: ${guard.address}`);
  console.log(`\nNext steps:`);
  console.log(`  1. Copy the contract address above`);
  console.log(`  2. Run the invocation script: npx hardhat run office-agent-guard/scripts/invoke.ts --network somnia`);
  console.log(`  3. Check the address on Shannon Explorer:`);
  console.log(`     https://shannon-explorer.somnia.network/address/${guard.address}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
