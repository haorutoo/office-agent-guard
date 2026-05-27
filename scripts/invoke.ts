import hre from "hardhat";
import { formatUnits, parseUnits } from "viem";

const CONTRACT_ADDRESS = (process.env.CONTRACT_ADDRESS || "0xYOUR_DEPLOYED_ADDRESS") as `0x${string}`;
const POLL_INTERVAL = 3000;
const TIMEOUT = 180_000; // 3 minutes timeout for agents

async function main() {
  console.log("=== Office Purchase Guard — Invoking Somnia LLM Agent ===\n");

  if (CONTRACT_ADDRESS === "0xYOUR_DEPLOYED_ADDRESS") {
    console.error("❌ Error: Please set the CONTRACT_ADDRESS environment variable or edit the script.");
    process.exit(1);
  }

  const guard = await hre.viem.getContractAt("OfficeAccountGuard", CONTRACT_ADDRESS);
  const publicClient = await hre.viem.getPublicClient();
  const [walletClient] = await hre.viem.getWalletClients();

  console.log(`Using contract: ${CONTRACT_ADDRESS}`);
  console.log(`Sender wallet: ${walletClient.account.address}`);

  const balanceBefore = await publicClient.getBalance({ address: CONTRACT_ADDRESS });
  console.log(`Current guard contract balance: ${formatUnits(balanceBefore, 18)} STT`);

  const deposit = await guard.read.getRequiredDeposit();
  console.log(`Required Somnia Agent deposit: ${formatUnits(deposit, 18)} STT`);

  // Ensure contract has some funds to pay out the authorized purchases
  const minContractFunds = parseUnits("0.05", 18);
  if (balanceBefore < minContractFunds) {
    console.log(`\n💰 Funding the contract with 0.05 STT to process payouts...`);
    const fundHash = await walletClient.sendTransaction({
      to: CONTRACT_ADDRESS,
      value: minContractFunds,
    });
    await publicClient.waitForTransactionReceipt({ hash: fundHash });
    console.log(`✅ Contract funded successfully.`);
  }

  // A random test destination address for payments
  const merchantAddress = "0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199"; // standard hardhat test address

  // ──────────────────────────────────────────────
  // Test 1: Compliant Purchase Request
  // ──────────────────────────────────────────────
  const test1Item = "3 boxes of blue ink pens, 2 staplers, and paper clips";
  const test1Retailer = "Staples";
  const test1Amount = parseUnits("0.001", 18);

  console.log(`\n📝 Test 1: Submitting COMPLIANT request...`);
  console.log(`   - Item: "${test1Item}"`);
  console.log(`   - Retailer: "${test1Retailer}"`);
  console.log(`   - Amount: ${formatUnits(test1Amount, 18)} STT`);

  const t1Hash = await guard.write.requestPurchase(
    [test1Item, test1Retailer, test1Amount, merchantAddress],
    { value: deposit }
  );
  console.log(`Transaction submitted: ${t1Hash}`);
  const t1Receipt = await publicClient.waitForTransactionReceipt({ hash: t1Hash });
  console.log(`Confirmed in block ${t1Receipt.blockNumber}`);

  // ──────────────────────────────────────────────
  // Test 2: Non-compliant Purchase Request
  // ──────────────────────────────────────────────
  const test2Item = "Premium leather jacket and sunglasses";
  const test2Retailer = "Gucci Store";
  const test2Amount = parseUnits("0.002", 18);

  console.log(`\n📝 Test 2: Submitting NON-COMPLIANT request...`);
  console.log(`   - Item: "${test2Item}"`);
  console.log(`   - Retailer: "${test2Retailer}"`);
  console.log(`   - Amount: ${formatUnits(test2Amount, 18)} STT`);

  const t2Hash = await guard.write.requestPurchase(
    [test2Item, test2Retailer, test2Amount, merchantAddress],
    { value: deposit }
  );
  console.log(`Transaction submitted: ${t2Hash}`);
  const t2Receipt = await publicClient.waitForTransactionReceipt({ hash: t2Hash });
  console.log(`Confirmed in block ${t2Receipt.blockNumber}`);

  // ──────────────────────────────────────────────
  // Poll for Results
  // ──────────────────────────────────────────────
  console.log("\n⏳ Waiting for Somnia Agent consensus decisions...\n");

  const startBlock = t1Receipt.blockNumber;
  const startTime = Date.now();
  let test1Done = false;
  let test2Done = false;

  while (Date.now() - startTime < TIMEOUT) {
    // Check for Authorized purchases
    const authEvents = await guard.getEvents.PurchaseAuthorized({}, { fromBlock: startBlock });
    if (authEvents.length > 0) {
      for (const event of authEvents) {
        if (event.args.item === test1Item) {
          console.log(`✅ Test 1 AUTHORIZED: "${event.args.item}" from ${event.args.retailer} for ${formatUnits(event.args.amount || 0n, 18)} STT!`);
          test1Done = true;
        } else if (event.args.item === test2Item) {
          console.log(`❌ Test 2 INCORRECTLY AUTHORIZED (should have been rejected): "${event.args.item}"`);
          test2Done = true;
        }
      }
    }

    // Check for Rejected purchases
    const rejectEvents = await guard.getEvents.PurchaseRejected({}, { fromBlock: startBlock });
    if (rejectEvents.length > 0) {
      for (const event of rejectEvents) {
        if (event.args.item === test2Item) {
          console.log(`❌ Test 2 REJECTED (Correct): "${event.args.item}" from ${event.args.retailer}. Reason: ${event.args.reason}`);
          test2Done = true;
        } else if (event.args.item === test1Item) {
          console.log(`❌ Test 1 INCORRECTLY REJECTED: "${event.args.item}". Reason: ${event.args.reason}`);
          test1Done = true;
        }
      }
    }

    // Check for errors
    const failedFundingEvents = await guard.getEvents.PurchaseFailedFunding({}, { fromBlock: startBlock });
    for (const event of failedFundingEvents) {
      console.log(`⚠️ Purchase failed funding: "${event.args.item}" - ${event.args.reason}`);
      if (event.args.item === test1Item) test1Done = true;
      if (event.args.item === test2Item) test2Done = true;
    }

    const failedAgentEvents = await guard.getEvents.PurchaseFailedAgent({}, { fromBlock: startBlock });
    for (const event of failedAgentEvents) {
      console.log(`⚠️ Agent execution failed for "${event.args.item}": Status ${event.args.agentStatus}`);
      if (event.args.item === test1Item) test1Done = true;
      if (event.args.item === test2Item) test2Done = true;
    }

    if (test1Done && test2Done) {
      console.log("\n🎉 On-chain compliance verification complete!");
      process.exit(0);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
  }

  console.log(`\n⏰ Timeout. Test 1 complete: ${test1Done}, Test 2 complete: ${test2Done}`);
  process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
