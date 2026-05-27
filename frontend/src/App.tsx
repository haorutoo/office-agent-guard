import React, { useState, useEffect, useRef } from "react";
import { 
  Shield, 
  Wallet, 
  PlusCircle, 
  History, 
  Settings, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Loader2, 
  Coins, 
  ArrowUpRight, 
  FileText, 
  HelpCircle,
  ExternalLink,
  ChevronRight,
  Database,
  Cpu,
  RefreshCw
} from "lucide-react";
import { ethers } from "ethers";

// Default deployed address placeholder (user will replace it after deploy)
const DEFAULT_CONTRACT_ADDRESS = "0x6BF887c6FEB92e1ce6dA4319E89e967f52a73335"; // Deployed account generated

const SOMNIA_TESTNET_PARAMS = {
  chainId: "0xC488", // 50312 in hex
  chainName: "Somnia Shannon Testnet",
  nativeCurrency: {
    name: "Somnia Testnet Token",
    symbol: "STT",
    decimals: 18,
  },
  rpcUrls: ["https://api.infra.testnet.somnia.network"],
  blockExplorerUrls: ["https://shannon-explorer.somnia.network"],
};

const CONTRACT_ABI = [
  "function owner() view returns (address)",
  "function allowedRetailersRule() view returns (string)",
  "function allowedItemsRule() view returns (string)",
  "function additionalRules() view returns (string)",
  "function requestPurchase(string item, string retailer, uint256 amount, address destination) payable returns (uint256)",
  "function updatePolicy(string _retailers, string _items, string _additional) external",
  "function withdrawFunds(uint256 amount) external",
  "function depositFunds() payable",
  "function getRequiredDeposit() view returns (uint256)",
  "function getRequestIds() view returns (uint256[] memory)",
  "function purchaseRequests(uint256) view returns (uint256 id, string item, string retailer, uint256 amount, address destination, uint8 status, uint256 timestamp, bool exists)",
  "event PurchaseRequested(uint256 indexed requestId, string item, string retailer, uint256 amount, address destination)",
  "event PurchaseAuthorized(uint256 indexed requestId, string item, string retailer, uint256 amount, address destination)",
  "event PurchaseRejected(uint256 indexed requestId, string item, string retailer, uint256 amount, address destination, string reason)",
  "event PurchaseFailedFunding(uint256 indexed requestId, string item, string retailer, uint256 amount, address destination, string reason)",
  "event PurchaseFailedAgent(uint256 indexed requestId, string item, string retailer, uint256 amount, address destination, uint8 agentStatus)",
  "event PolicyUpdated(string allowedRetailers, string allowedItems, string additionalRules)"
];

enum PurchaseStatus {
  Pending = 0,
  Authorized = 1,
  Rejected = 2,
  FailedFunding = 3,
  FailedAgent = 4
}

interface Purchase {
  id: string;
  item: string;
  retailer: string;
  amount: string; // STT
  destination: string;
  status: PurchaseStatus;
  timestamp: number;
  txHash?: string;
  simulationSteps?: string[];
  currentStep?: number;
  reason?: string;
}

export default function App() {
  // Mode selection: Real (web3) vs Simulation (mock)
  const [isSimMode, setIsSimMode] = useState<boolean>(true);
  const [contractAddress, setContractAddress] = useState<string>(DEFAULT_CONTRACT_ADDRESS);

  // Web3 Connection State
  const [account, setAccount] = useState<string | null>(null);
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null);
  const [contract, setContract] = useState<ethers.Contract | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [contractBalance, setContractBalance] = useState<string>("0.0");
  const [agentDeposit, setAgentDeposit] = useState<string>("0.07");
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const [ownerAddress, setOwnerAddress] = useState<string>("");

  // Loading States
  const [loading, setLoading] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submittingPurchase, setSubmittingPurchase] = useState<boolean>(false);
  const [updatingPolicy, setUpdatingPolicy] = useState<boolean>(false);

  // Compliance Policy Rules
  const [retailersRule, setRetailersRule] = useState<string>("Costco, Staples, Sam's Club");
  const [itemsRule, setItemsRule] = useState<string>("business related items used in an office, such as snacks, scissors, printers, copy paper, office chairs");
  const [additionalRules, setAdditionalRules] = useState<string>("Only approve if the item is explicitly for office/business use and from an approved retailer. Reject personal goods, luxury goods, and travel.");

  // Purchase Form
  const [formItem, setFormItem] = useState<string>("");
  const [formRetailer, setFormRetailer] = useState<string>("");
  const [formAmount, setFormAmount] = useState<string>("");
  const [formDestination, setFormDestination] = useState<string>("");

  // Guard Actions Form
  const [depositAmount, setDepositAmount] = useState<string>("");
  const [withdrawAmount, setWithdrawAmount] = useState<string>("");

  // Request History
  const [purchases, setPurchases] = useState<Purchase[]>([]);

  // Active evaluating request for visual progress
  const [activeEvaluatingId, setActiveEvaluatingId] = useState<string | null>(null);

  // Initial Simulator Populate
  useEffect(() => {
    if (isSimMode) {
      // Mock history
      setPurchases([
        {
          id: "1001",
          item: "12 boxes of copy paper and whiteboard markers",
          retailer: "Staples",
          amount: "0.012",
          destination: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
          status: PurchaseStatus.Authorized,
          timestamp: Date.now() - 3600000 * 2,
        },
        {
          id: "1002",
          item: "Xbox Series X console with 2 controllers",
          retailer: "Best Buy",
          amount: "0.05",
          destination: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
          status: PurchaseStatus.Rejected,
          timestamp: Date.now() - 3600000 * 5,
          reason: "LLM agent rejected policy compliance: Retailer 'Best Buy' and item 'Xbox Series X console' violate company guidelines."
        },
        {
          id: "1003",
          item: "10 packs of Costco brand mixed nuts and cookies",
          retailer: "Costco",
          amount: "0.008",
          destination: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
          status: PurchaseStatus.Authorized,
          timestamp: Date.now() - 3600000 * 10,
        }
      ]);
      setContractBalance("2.5");
      setOwnerAddress("0x70997970C51812dc3A010C7d01b50e0d17dc79C8");
      setIsOwner(true);
    } else {
      setPurchases([]);
      setContractBalance("0.0");
      setIsOwner(false);
      connectWallet();
    }
  }, [isSimMode]);

  // Load contract details if connected
  useEffect(() => {
    if (!isSimMode && contract) {
      loadContractState();
    }
  }, [isSimMode, contract, contractAddress]);

  const connectWallet = async () => {
    if (!window.ethereum) {
      alert("No MetaMask extension detected. Please switch to Simulation Mode or install MetaMask.");
      setIsSimMode(true);
      return;
    }

    try {
      setLoading(true);
      setNetworkError(null);

      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      setProvider(browserProvider);

      // Request accounts
      const accounts = await browserProvider.send("eth_requestAccounts", []);
      setAccount(accounts[0]);

      // Check network
      const network = await browserProvider.getNetwork();
      if (Number(network.chainId) !== 50312) {
        setNetworkError("Please switch your network to Somnia Testnet.");
        try {
          // Attempt to switch network
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: SOMNIA_TESTNET_PARAMS.chainId }],
          });
        } catch (switchError: any) {
          // Chain not added, add it
          if (switchError.code === 4902) {
            await window.ethereum.request({
              method: "wallet_addEthereumChain",
              params: [SOMNIA_TESTNET_PARAMS],
            });
          } else {
            console.error("Failed to switch network", switchError);
          }
        }
      }

      const signer = await browserProvider.getSigner();
      const guardContract = new ethers.Contract(contractAddress, CONTRACT_ABI, signer);
      setContract(guardContract);

      setLoading(false);
    } catch (error: any) {
      console.error("Connection failed:", error);
      setNetworkError(error.message || "Failed to connect to MetaMask");
      setLoading(false);
    }
  };

  const loadContractState = async () => {
    if (!contract || !provider) return;

    try {
      setRefreshing(true);
      // Fetch details in parallel
      const [
        balanceWei,
        depositWei,
        retailers,
        items,
        addRules,
        owner,
        reqIds
      ] = await Promise.all([
        provider.getBalance(contractAddress),
        contract.getRequiredDeposit(),
        contract.allowedRetailersRule(),
        contract.allowedItemsRule(),
        contract.additionalRules(),
        contract.owner(),
        contract.getRequestIds()
      ]);

      setContractBalance(ethers.formatEther(balanceWei));
      setAgentDeposit(ethers.formatEther(depositWei));
      setRetailersRule(retailers);
      setItemsRule(items);
      setAdditionalRules(addRules);
      setOwnerAddress(owner);
      setIsOwner(account?.toLowerCase() === owner.toLowerCase());

      // Fetch request details
      const fetchedPurchases: Purchase[] = [];
      const fetchLimit = Math.min(reqIds.length, 20); // fetch last 20
      
      for (let i = reqIds.length - 1; i >= reqIds.length - fetchLimit; i--) {
        const id = reqIds[i].toString();
        const details = await contract.purchaseRequests(reqIds[i]);
        
        fetchedPurchases.push({
          id,
          item: details[1],
          retailer: details[2],
          amount: ethers.formatEther(details[3]),
          destination: details[4],
          status: Number(details[5]),
          timestamp: Number(details[6]) * 1000,
        });
      }
      setPurchases(fetchedPurchases);
      setRefreshing(false);
    } catch (err) {
      console.error("Failed to load contract state", err);
      setRefreshing(false);
    }
  };

  // Switch account listener
  useEffect(() => {
    if (window.ethereum) {
      const handleAccountsChanged = (accounts: string[]) => {
        if (accounts.length > 0) {
          setAccount(accounts[0]);
          if (!isSimMode) {
            connectWallet();
          }
        } else {
          setAccount(null);
        }
      };

      const handleChainChanged = () => {
        if (!isSimMode) {
          window.location.reload();
        }
      };

      window.ethereum.on("accountsChanged", handleAccountsChanged);
      window.ethereum.on("chainChanged", handleChainChanged);

      return () => {
        window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
        window.ethereum.removeListener("chainChanged", handleChainChanged);
      };
    }
  }, [isSimMode]);

  // Heuristic-based evaluator for simulation mode
  const evaluateMockPurchase = (retailer: string, item: string): { isApproved: boolean; reason: string } => {
    const retailerClean = retailer.toLowerCase().trim();
    const itemClean = item.toLowerCase().trim();

    // Check allowed retailers from current policy state
    const allowedRetailers = retailersRule.toLowerCase().split(",").map(r => r.trim());
    const isRetailerAllowed = allowedRetailers.some(r => retailerClean.includes(r) || r.includes(retailerClean));

    if (!isRetailerAllowed) {
      return {
        isApproved: false,
        reason: `LLM Agent rejected: Retailer '${retailer}' is not in the company's approved list (${retailersRule}).`
      };
    }

    // Heuristics for non-office items
    const officeKeywords = ["pen", "pencil", "scissors", "printer", "paper", "chair", "desk", "marker", "stapler", "folder", "snack", "cookie", "coffee", "tea", "water", "fruit", "drink", "monitor", "cable", "keyboard", "mouse", "envelope", "notebook"];
    const personalKeywords = ["iphone", "luxury", "watch", "shoe", "clothing", "dress", "bag", "handbag", "jewelry", "crypto", "bitcoin", "nft", "hotel", "flight", "game", "xbox", "playstation", "nintendo", "toy", "cosmetics", "alcohol", "beer", "wine", "cigar", "cigarette"];

    // Explicit check
    const matchesOffice = officeKeywords.some(kw => itemClean.includes(kw));
    const matchesPersonal = personalKeywords.some(kw => itemClean.includes(kw));

    if (matchesPersonal && !matchesOffice) {
      return {
        isApproved: false,
        reason: `LLM Agent rejected: Item '${item}' classified as personal/luxury expense, violating office-supplies guidelines.`
      };
    }

    if (!matchesOffice) {
      // If ambiguous, let's look at allowedItemsRule keyword checks
      const allowedWords = itemsRule.toLowerCase().split(/[ ,/]+/);
      const sharesWords = allowedWords.some(w => w.length > 3 && itemClean.includes(w));
      if (!sharesWords) {
        return {
          isApproved: false,
          reason: `LLM Agent rejected: Item '${item}' does not appear to be an office or snack expense based on guidelines.`
        };
      }
    }

    return {
      isApproved: true,
      reason: "LLM Agent authorized: Purchase matches authorized office supplies/snacks guidelines."
    };
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formItem || !formRetailer || !formAmount || !formDestination) {
      alert("All fields are required.");
      return;
    }

    if (isSimMode) {
      // Run Simulation workflow
      setSubmittingPurchase(true);
      const newId = (Date.now() % 100000).toString();
      
      const newRequest: Purchase = {
        id: newId,
        item: formItem,
        retailer: formRetailer,
        amount: formAmount,
        destination: formDestination,
        status: PurchaseStatus.Pending,
        timestamp: Date.now(),
        simulationSteps: [
          "⛓️ Submitting purchase request transaction to Somnia Testnet...",
          "💰 Locking transaction funds in contract escrow...",
          "🤖 Packing guideline prompts and dispatching to Somnia Agent platform...",
          "🧠 Deterministic LLM Inference Engine analyzing policy compliance...",
          "🗳️ Consensus reached among 3/3 validators...",
          "📦 Dispatching callback to OfficeAccountGuard contract...",
          "💳 Processing approved payout to recipient..."
        ],
        currentStep: 0,
      };

      setPurchases(prev => [newRequest, ...prev]);
      setActiveEvaluatingId(newId);

      // Clear Form
      setFormItem("");
      setFormRetailer("");
      setFormAmount("");
      setFormDestination("");

      // Simulate steps with delays
      for (let i = 0; i <= 6; i++) {
        await new Promise(r => setTimeout(r, 1200));
        
        if (i === 6) {
          // Make decision
          const { isApproved, reason } = evaluateMockPurchase(newRequest.retailer, newRequest.item);
          
          setPurchases(prev => prev.map(p => {
            if (p.id === newId) {
              const finalStatus = isApproved ? PurchaseStatus.Authorized : PurchaseStatus.Rejected;
              
              // Handle mock contract balance decrease
              if (isApproved) {
                const bal = parseFloat(contractBalance) - parseFloat(newRequest.amount);
                setContractBalance(Math.max(0, bal).toFixed(4));
              }

              return {
                ...p,
                status: finalStatus,
                currentStep: 7,
                reason: !isApproved ? reason : undefined
              };
            }
            return p;
          }));
        } else {
          setPurchases(prev => prev.map(p => {
            if (p.id === newId) {
              return { ...p, currentStep: i + 1 };
            }
            return p;
          }));
        }
      }

      setSubmittingPurchase(false);
      setActiveEvaluatingId(null);
    } else {
      // Real web3 contract transaction
      if (!contract) return;

      try {
        setSubmittingPurchase(true);
        const amountWei = ethers.parseEther(formAmount);
        const depositWei = ethers.parseEther(agentDeposit);

        // Check if MetaMask wallet balance has enough STT to pay the agent deposit + amount (if they pay out of pocket)
        // Or if contract balance itself can fund the agent deposit.
        // We call requestPurchase{value: depositWei}
        const tx = await contract.requestPurchase(
          formItem,
          formRetailer,
          amountWei,
          formDestination,
          { value: depositWei }
        );

        console.log("Transaction sent:", tx.hash);
        
        // Optimistically add to history with txHash
        const newId = "Pending...";
        const newRequest: Purchase = {
          id: newId,
          item: formItem,
          retailer: formRetailer,
          amount: formAmount,
          destination: formDestination,
          status: PurchaseStatus.Pending,
          timestamp: Date.now(),
          txHash: tx.hash,
        };

        setPurchases(prev => [newRequest, ...prev]);

        await tx.wait();
        console.log("Transaction confirmed!");
        
        // Clear Form
        setFormItem("");
        setFormRetailer("");
        setFormAmount("");
        setFormDestination("");

        // Reload state
        await loadContractState();
        setSubmittingPurchase(false);
      } catch (err: any) {
        console.error("Purchase request failed:", err);
        alert(err.message || "Purchase request failed");
        setSubmittingPurchase(false);
      }
    }
  };

  const handleUpdatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSimMode) {
      setUpdatingPolicy(true);
      await new Promise(r => setTimeout(r, 1000));
      alert("Simulation Policy updated! New purchases will be evaluated against these rules.");
      setUpdatingPolicy(false);
    } else {
      if (!contract) return;
      try {
        setUpdatingPolicy(true);
        const tx = await contract.updatePolicy(retailersRule, itemsRule, additionalRules);
        await tx.wait();
        alert("Contract policy updated successfully!");
        setUpdatingPolicy(false);
        loadContractState();
      } catch (err: any) {
        console.error("Policy update failed", err);
        alert(err.message || "Policy update failed");
        setUpdatingPolicy(false);
      }
    }
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositAmount) return;

    if (isSimMode) {
      const bal = parseFloat(contractBalance) + parseFloat(depositAmount);
      setContractBalance(bal.toFixed(4));
      setDepositAmount("");
      alert(`Deposited ${depositAmount} STT to the simulated contract balance.`);
    } else {
      if (!contract) return;
      try {
        setLoading(true);
        const tx = await contract.depositFunds({ value: ethers.parseEther(depositAmount) });
        await tx.wait();
        alert("Funds deposited successfully!");
        setDepositAmount("");
        loadContractState();
        setLoading(false);
      } catch (err: any) {
        console.error("Deposit failed", err);
        alert(err.message || "Deposit failed");
        setLoading(false);
      }
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawAmount) return;

    if (isSimMode) {
      const bal = parseFloat(contractBalance) - parseFloat(withdrawAmount);
      if (bal < 0) {
        alert("Insufficient simulated balance!");
        return;
      }
      setContractBalance(bal.toFixed(4));
      setWithdrawAmount("");
      alert(`Withdrew ${withdrawAmount} STT from the simulated contract balance.`);
    } else {
      if (!contract) return;
      try {
        setLoading(true);
        const tx = await contract.withdrawFunds(ethers.parseEther(withdrawAmount));
        await tx.wait();
        alert("Funds withdrawn successfully!");
        setWithdrawAmount("");
        loadContractState();
        setLoading(false);
      } catch (err: any) {
        console.error("Withdrawal failed", err);
        alert(err.message || "Withdrawal failed");
        setLoading(false);
      }
    }
  };

  return (
    <div className="container">
      {/* HEADER */}
      <header className="glass glass-glow pulse-glow-border" style={{ padding: "20px 30px", marginBottom: "40px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
          <div style={{ background: "rgba(0,255,170,0.1)", padding: "10px", borderRadius: "12px", border: "1px solid var(--accent-color)" }}>
            <Shield size={32} className="text-glow-accent" style={{ color: "var(--accent-color)" }} />
          </div>
          <div>
            <h1 style={{ fontSize: "1.8rem", fontWeight: "800", background: "linear-gradient(90deg, #00ffaa, #00d2ff)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              Somnia Agent Account Guard
            </h1>
            <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              AI-Enforced Corporate Expenditure Policy and On-Chain Payout Vault
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
          {/* Toggle Switch */}
          <div style={{ background: "rgba(6,9,14,0.6)", borderRadius: "30px", padding: "4px", border: "1px solid var(--border-color)", display: "flex" }}>
            <button
              onClick={() => setIsSimMode(true)}
              style={{
                background: isSimMode ? "linear-gradient(135deg, #00ffaa 0%, #02b6ff 100%)" : "transparent",
                color: isSimMode ? "#06090e" : "var(--text-secondary)",
                border: "none",
                borderRadius: "20px",
                padding: "8px 16px",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <Cpu size={14} />
              Simulation
            </button>
            <button
              onClick={() => setIsSimMode(false)}
              style={{
                background: !isSimMode ? "linear-gradient(135deg, #00ffaa 0%, #02b6ff 100%)" : "transparent",
                color: !isSimMode ? "#06090e" : "var(--text-secondary)",
                border: "none",
                borderRadius: "20px",
                padding: "8px 16px",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <Database size={14} />
              On-Chain Web3
            </button>
          </div>

          {!isSimMode && (
            <button 
              onClick={connectWallet}
              style={{
                background: account ? "rgba(0, 255, 170, 0.15)" : "linear-gradient(135deg, #00ffaa, #00d2ff)",
                color: account ? "var(--accent-color)" : "#06090e",
                border: account ? "1px solid var(--accent-color)" : "none",
                borderRadius: "12px",
                padding: "10px 20px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "0.9rem"
              }}
            >
              <Wallet size={16} />
              {account ? `${account.substring(0, 6)}...${account.substring(account.length - 4)}` : "Connect Wallet"}
            </button>
          )}
        </div>
      </header>

      {/* Network Alert */}
      {!isSimMode && networkError && (
        <div className="glass" style={{ borderColor: "var(--color-error)", background: "rgba(255,71,126,0.08)", padding: "15px 20px", marginBottom: "30px", display: "flex", alignItems: "center", gap: "15px" }}>
          <AlertCircle style={{ color: "var(--color-error)" }} />
          <div style={{ flex: 1 }}>
            <h4 style={{ fontWeight: "700", color: "var(--text-primary)" }}>Network Missmatch</h4>
            <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{networkError}</p>
          </div>
          <button 
            onClick={connectWallet}
            style={{ border: "none", padding: "8px 16px", borderRadius: "8px", background: "var(--color-error)", color: "white" }}
          >
            Fix Network
          </button>
        </div>
      )}

      {/* DASHBOARD GRID */}
      <div className="grid-cols-2">
        {/* LEFT COLUMN: CORE FORMS & MANAGEMENT */}
        <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
          
          {/* VAULT ACCOUNT CARD */}
          <div className="glass" style={{ padding: "30px", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: "-50px", right: "-50px", width: "150px", height: "150px", background: "radial-gradient(var(--accent-glow) 0%, transparent 70%)", pointerEvents: "none" }}></div>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "25px" }}>
              <div>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", color: "var(--text-secondary)" }}>
                  {isSimMode ? "Simulated Contract Address" : "Deployed Contract Address"}
                </span>
                
                {isSimMode ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                    <code style={{ fontSize: "0.9rem", color: "var(--accent-color)" }}>{contractAddress}</code>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                    <input 
                      value={contractAddress}
                      onChange={(e) => setContractAddress(e.target.value)}
                      style={{ fontSize: "0.8rem", padding: "6px 12px", width: "320px", display: "inline-block", background: "rgba(0,0,0,0.3)" }}
                    />
                    <button 
                      onClick={loadContractState}
                      title="Reload State"
                      style={{ background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "6px" }}
                    >
                      <RefreshCw size={14} className={refreshing ? "spin-slow" : ""} style={{ color: "var(--text-primary)" }} />
                    </button>
                  </div>
                )}
              </div>

              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", color: "var(--text-secondary)", display: "block" }}>
                  Status
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(0, 255, 170, 0.1)", border: "1px solid var(--accent-color)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem", color: "var(--accent-color)", fontWeight: "600" }}>
                  <span className="pulse-dot" style={{ display: "inline-block", width: "6px", height: "6px", borderRadius: "50%", background: "var(--accent-color)" }}></span>
                  Active Guard
                </span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "20px", borderTop: "1px solid var(--border-color)", paddingTop: "20px" }}>
              <div>
                <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Coins size={14} style={{ color: "var(--accent-color)" }} />
                  Escrow Balance
                </span>
                <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginTop: "5px" }}>
                  <span style={{ fontSize: "2.2rem", fontWeight: "800", color: "#ffffff", letterSpacing: "-1px" }}>
                    {parseFloat(contractBalance).toFixed(4)}
                  </span>
                  <span style={{ fontSize: "1rem", fontWeight: "700", color: "var(--accent-color)" }}>STT</span>
                </div>
              </div>

              <div style={{ borderLeft: "1px solid var(--border-color)", paddingLeft: "20px" }}>
                <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Company Owner</span>
                <p style={{ fontSize: "0.9rem", color: "var(--text-primary)", fontFamily: "var(--font-mono)", marginTop: "5px", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {ownerAddress ? `${ownerAddress.substring(0, 10)}...${ownerAddress.substring(ownerAddress.length - 8)}` : "Loading..."}
                </p>
                {isOwner && (
                  <span style={{ display: "inline-block", fontSize: "0.7rem", color: "var(--primary-color)", border: "1px solid rgba(0,210,255,0.3)", background: "rgba(0,210,255,0.05)", padding: "2px 6px", borderRadius: "4px", marginTop: "4px" }}>
                    Owner Privileges Activated
                  </span>
                )}
              </div>
            </div>

            {/* DEPOSIT / WITHDRAW CONTROLS */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", marginTop: "25px", borderTop: "1px solid var(--border-color)", paddingTop: "20px" }}>
              <form onSubmit={handleDeposit}>
                <label style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Deposit Escrow Funds</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="0.5 STT"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                  />
                  <button 
                    type="submit"
                    style={{ background: "rgba(0,255,170,0.1)", border: "1px solid var(--accent-color)", borderRadius: "8px", color: "var(--accent-color)", padding: "8px 14px", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "4px" }}
                  >
                    Deposit
                  </button>
                </div>
              </form>

              <form onSubmit={handleWithdraw}>
                <label style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Withdraw Funds (Owner)</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="0.5 STT"
                    disabled={!isOwner}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    style={{ padding: "8px 12px", fontSize: "0.85rem", opacity: isOwner ? 1 : 0.5 }}
                  />
                  <button 
                    type="submit"
                    disabled={!isOwner}
                    style={{ background: isOwner ? "rgba(255, 71, 126, 0.1)" : "rgba(255,255,255,0.02)", border: isOwner ? "1px solid var(--color-error)" : "1px solid var(--border-color)", borderRadius: "8px", color: isOwner ? "var(--color-error)" : "var(--text-muted)", padding: "8px 14px", fontSize: "0.85rem", opacity: isOwner ? 1 : 0.5 }}
                  >
                    Withdraw
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* NEW PURCHASE REQUEST FORM */}
          <div className="glass" style={{ padding: "30px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "25px" }}>
              <PlusCircle size={22} style={{ color: "var(--primary-color)" }} />
              <h2 style={{ fontSize: "1.3rem", fontWeight: "700" }}>Submit Purchase Invoice</h2>
            </div>

            <form onSubmit={handleCreateRequest} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                    Retailer Merchant
                  </label>
                  <input 
                    placeholder="e.g. Staples"
                    value={formRetailer}
                    onChange={(e) => setFormRetailer(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                    Price (STT)
                  </label>
                  <input 
                    type="number" 
                    step="0.0001"
                    placeholder="e.g. 0.015"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                  Item Description
                </label>
                <input 
                  placeholder="e.g. 5 boxes of black scissors & ink cartridges"
                  value={formItem}
                  onChange={(e) => setFormItem(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                  Merchant Destination Address
                </label>
                <input 
                  placeholder="e.g. 0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199"
                  value={formDestination}
                  onChange={(e) => setFormDestination(e.target.value)}
                  required
                />
                <span 
                  onClick={() => setFormDestination("0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199")}
                  style={{ fontSize: "0.75rem", color: "var(--primary-color)", cursor: "pointer", display: "inline-block", marginTop: "5px" }}
                >
                  ⚡ Use Default Merchant Address
                </span>
              </div>

              <button
                type="submit"
                disabled={submittingPurchase || (!isSimMode && !account)}
                style={{
                  background: submittingPurchase 
                    ? "var(--text-muted)" 
                    : "linear-gradient(135deg, #00d2ff 0%, #00ffaa 100%)",
                  color: "#06090e",
                  border: "none",
                  borderRadius: "12px",
                  padding: "14px 20px",
                  fontWeight: "700",
                  fontSize: "1rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  boxShadow: submittingPurchase ? "none" : "0 4px 15px rgba(0, 210, 255, 0.2)",
                  opacity: (!isSimMode && !account) ? 0.5 : 1
                }}
              >
                {submittingPurchase ? (
                  <>
                    <Loader2 size={18} className="spin-slow" />
                    Processing with Somnia Agent...
                  </>
                ) : (
                  <>
                    <ArrowUpRight size={18} />
                    Submit Request to Agent Guard
                  </>
                )}
              </button>
              
              {!isSimMode && !account && (
                <p style={{ fontSize: "0.75rem", color: "var(--color-error)", textAlign: "center" }}>
                  * Please connect your MetaMask wallet to submit real transactions.
                </p>
              )}
            </form>
          </div>
        </div>

        {/* RIGHT COLUMN: POLICY MANAGEMENT & HISTORY */}
        <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
          
          {/* COMPLIANCE GUIDELINES CARD */}
          <div className="glass" style={{ padding: "30px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "25px" }}>
              <Settings size={22} style={{ color: "var(--accent-color)" }} />
              <h2 style={{ fontSize: "1.3rem", fontWeight: "700" }}>On-Chain Compliance Guidelines</h2>
            </div>

            <form onSubmit={handleUpdatePolicy} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span>Approved Retailers</span>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Comma-separated</span>
                </label>
                <input 
                  value={retailersRule} 
                  onChange={(e) => setRetailersRule(e.target.value)} 
                  disabled={!isOwner}
                  style={{ fontSize: "0.85rem" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Approved Item Categories
                </label>
                <textarea 
                  rows={2}
                  value={itemsRule} 
                  onChange={(e) => setItemsRule(e.target.value)} 
                  disabled={!isOwner}
                  style={{ fontSize: "0.85rem", resize: "none" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Additional LLM Auditor Instructions
                </label>
                <textarea 
                  rows={3}
                  value={additionalRules} 
                  onChange={(e) => setAdditionalRules(e.target.value)} 
                  disabled={!isOwner}
                  style={{ fontSize: "0.85rem", resize: "none" }}
                />
              </div>

              {isOwner ? (
                <button
                  type="submit"
                  disabled={updatingPolicy}
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid var(--accent-color)",
                    borderRadius: "10px",
                    color: "var(--accent-color)",
                    padding: "10px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    fontSize: "0.9rem"
                  }}
                >
                  {updatingPolicy ? <Loader2 size={16} className="spin-slow" /> : <CheckCircle2 size={16} />}
                  Update Policy Rules
                </button>
              ) : (
                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontStyle: "italic", textAlign: "center" }}>
                  * Only the contract owner address can modify these guidelines.
                </p>
              )}
            </form>
          </div>

          {/* ACTIVE EVALUATOR TIMELINE */}
          {activeEvaluatingId && (
            <div className="glass glass-glow pulse-glow-border" style={{ padding: "25px", background: "rgba(0, 255, 170, 0.03)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "15px" }}>
                <Loader2 size={20} className="spin-slow" style={{ color: "var(--accent-color)" }} />
                <h3 style={{ fontSize: "1.05rem", fontWeight: "700" }}>Somnia Consensus Pipeline</h3>
              </div>

              {purchases.find(p => p.id === activeEvaluatingId)?.simulationSteps && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", position: "relative", paddingLeft: "15px" }}>
                  {/* Vertical bar */}
                  <div style={{ position: "absolute", left: "4px", top: "8px", bottom: "8px", width: "2px", background: "rgba(255,255,255,0.05)" }}></div>
                  
                  {purchases.find(p => p.id === activeEvaluatingId)?.simulationSteps?.map((step, idx) => {
                    const activeStep = purchases.find(p => p.id === activeEvaluatingId)?.currentStep || 0;
                    const isCompleted = idx < activeStep;
                    const isCurrent = idx === activeStep;
                    
                    return (
                      <div 
                        key={idx} 
                        style={{ 
                          display: "flex", 
                          alignItems: "center", 
                          gap: "10px", 
                          opacity: isCompleted ? 1 : isCurrent ? 1 : 0.35,
                          transition: "opacity 0.3s ease"
                        }}
                      >
                        <span 
                          style={{ 
                            position: "relative",
                            left: "-15px",
                            display: "inline-block", 
                            width: "8px", 
                            height: "8px", 
                            borderRadius: "50%", 
                            background: isCompleted ? "var(--accent-color)" : isCurrent ? "var(--primary-color)" : "rgba(255,255,255,0.2)",
                            boxShadow: isCurrent ? "0 0 10px var(--primary-color)" : "none",
                            zIndex: 2
                          }}
                        ></span>
                        <span style={{ fontSize: "0.85rem", color: isCurrent ? "white" : "var(--text-secondary)", fontWeight: isCurrent ? "600" : "400" }}>
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* AUDIT & TRANSACTION LOGS */}
          <div className="glass" style={{ padding: "30px", flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "25px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <History size={22} style={{ color: "var(--accent-color)" }} />
                <h2 style={{ fontSize: "1.3rem", fontWeight: "700" }}>Compliance Audit Log</h2>
              </div>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                {purchases.length} total
              </span>
            </div>

            {purchases.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)" }}>
                <HelpCircle size={32} style={{ marginBottom: "10px", opacity: 0.5 }} />
                <p>No purchase records found.</p>
                <p style={{ fontSize: "0.8rem", marginTop: "4px" }}>Submit an invoice to kick off the AI Auditor.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "15px", maxHeight: "400px", overflowY: "auto", paddingRight: "5px" }}>
                {purchases.map((p) => (
                  <div 
                    key={p.id} 
                    style={{ 
                      padding: "16px", 
                      borderRadius: "12px", 
                      background: "rgba(6, 9, 14, 0.4)",
                      border: p.id === activeEvaluatingId ? "1px dashed var(--accent-color)" : "1px solid var(--border-color)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <span style={{ display: "inline-block", fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--text-secondary)", background: "rgba(255,255,255,0.04)", padding: "2px 6px", borderRadius: "4px" }}>
                          ID: {p.id}
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginLeft: "10px" }}>
                          {new Date(p.timestamp).toLocaleTimeString()}
                        </span>
                      </div>

                      {p.status === PurchaseStatus.Pending && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", color: "var(--primary-color)", fontWeight: "600" }}>
                          <Loader2 size={12} className="spin-slow" />
                          Evaluating
                        </span>
                      )}
                      {p.status === PurchaseStatus.Authorized && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", color: "var(--accent-color)", fontWeight: "600" }}>
                          <CheckCircle2 size={12} />
                          Authorized
                        </span>
                      )}
                      {p.status === PurchaseStatus.Rejected && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", color: "var(--color-error)", fontWeight: "600" }}>
                          <XCircle size={12} />
                          Rejected
                        </span>
                      )}
                      {p.status === PurchaseStatus.FailedFunding && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", color: "var(--color-warning)", fontWeight: "600" }}>
                          <AlertCircle size={12} />
                          Funding Error
                        </span>
                      )}
                      {p.status === PurchaseStatus.FailedAgent && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", color: "var(--color-warning)", fontWeight: "600" }}>
                          <AlertCircle size={12} />
                          Agent Error
                        </span>
                      )}
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "10px" }}>
                      <div>
                        <h4 style={{ fontSize: "0.95rem", fontWeight: "600", color: "#ffffff" }}>{p.item}</h4>
                        <p style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "2px" }}>
                          Merchant: <strong style={{ color: "white" }}>{p.retailer}</strong> ➔ {p.destination.substring(0, 8)}...
                        </p>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <span style={{ fontSize: "1.1rem", fontWeight: "800", color: p.status === PurchaseStatus.Rejected ? "var(--text-muted)" : "white" }}>
                          {p.amount}
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginLeft: "4px" }}>STT</span>
                      </div>
                    </div>

                    {p.reason && (
                      <div style={{ background: "rgba(255, 71, 126, 0.05)", borderLeft: "2px solid var(--color-error)", padding: "8px 12px", borderRadius: "0 6px 6px 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {p.reason}
                      </div>
                    )}

                    {p.txHash && (
                      <a 
                        href={`https://shannon-explorer.somnia.network/tx/${p.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: "0.7rem", color: "var(--primary-color)", textDecoration: "none", display: "flex", alignItems: "center", gap: "4px", width: "fit-content", marginTop: "5px" }}
                      >
                        View Somnia Transaction
                        <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* FAUCET QUICK-GUIDE FOOTER */}
      <footer style={{ marginTop: "50px", borderTop: "1px solid var(--border-color)", paddingTop: "30px", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: "25px", flexWrap: "wrap", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Shield size={14} style={{ color: "var(--accent-color)" }} />
            <span>Built on Somnia Shannon Testnet (Chain ID 50312)</span>
          </div>
          <a 
            href="https://testnet.somnia.network/" 
            target="_blank" 
            rel="noreferrer"
            style={{ color: "var(--primary-color)", textDecoration: "none", display: "flex", alignItems: "center", gap: "4px" }}
          >
            Somnia Faucet
            <ExternalLink size={12} />
          </a>
          <a 
            href="https://shannon-explorer.somnia.network/" 
            target="_blank" 
            rel="noreferrer"
            style={{ color: "var(--primary-color)", textDecoration: "none", display: "flex", alignItems: "center", gap: "4px" }}
          >
            Shannon Explorer
            <ExternalLink size={12} />
          </a>
        </div>
      </footer>
    </div>
  );
}
