import { useEffect, useState } from "react";
import { ethers } from "ethers";
import "./App.css";

const SEPOLIA_CHAIN_ID_DEC = 11155111; // Sepolia

// Contract kamu (hasil deploy di Sepolia)
const CONTRACT_ADDRESS = "0x9822DCE1DA6D22c1d5e44c65884e442F61E5f89d";

// ABI minimal (pakai format signature string)
const ABI = [
  "event Donated(address indexed donor, uint256 amount, uint256 timestamp)",
  "function donate() payable",
  "function getBalance() view returns (uint256)",
];

export default function App() {
  // ====== Wallet state ======
  const [wallet, setWallet] = useState("");
  const [chainId, setChainId] = useState(null);
  const [walletErr, setWalletErr] = useState("");

  // ====== API state ======
  const [apiTx, setApiTx] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiErr, setApiErr] = useState("");

  // ====== On-chain state ======
  const [donations, setDonations] = useState([]);
  const [donationLoading, setDonationLoading] = useState(false);
  const [donationErr, setDonationErr] = useState("");
  const [amount, setAmount] = useState("0.001");

  // ====== Helpers ======
  const isSepolia = chainId === SEPOLIA_CHAIN_ID_DEC;

  // ====== Backend API ======
  async function loadApiTransactions() {
    try {
      setApiErr("");
      setLoading(true);

      const res = await fetch("http://localhost:5000/api/transactions");
      if (!res.ok) throw new Error("Gagal ambil data dari backend");

      const data = await res.json();
      setApiTx(data);
    } catch (e) {
      setApiErr(e?.message || "Terjadi error");
    } finally {
      setLoading(false);
    }
  }

  // ====== Wallet ======
  async function connectWallet() {
    try {
      setWalletErr("");

      if (!window.ethereum) {
        throw new Error("MetaMask belum terinstall. Install dulu extension MetaMask.");
      }

      const provider = new ethers.BrowserProvider(window.ethereum);

      // minta akses akun
      const accounts = await provider.send("eth_requestAccounts", []);
      const network = await provider.getNetwork();

      setWallet(accounts?.[0] || "");
      setChainId(Number(network.chainId));
    } catch (e) {
      if (e?.code === 4001) setWalletErr("Koneksi ditolak pengguna (Request rejected).");
      else setWalletErr(e?.message || "Gagal connect wallet.");
    }
  }

  async function switchToSepolia() {
    try {
      setWalletErr("");
      if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");

      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0xaa36a7" }], // 11155111 hex
      });

      const provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      setChainId(Number(network.chainId));
    } catch (e) {
      setWalletErr(e?.message || "Gagal switch network.");
    }
  }

  // ====== On-chain: read events ======
  async function loadOnchainDonations() {
    try {
      setDonationErr("");
      setDonationLoading(true);

      if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");

      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);

      // ambil event 5000 block terakhir biar cepat
      const latestBlock = await provider.getBlockNumber();
      const fromBlock = Math.max(latestBlock - 5000, 0);

      const logs = await contract.queryFilter(contract.filters.Donated(), fromBlock, "latest");

      const parsed = logs
        .map((log) => {
          const { donor, amount, timestamp } = log.args;
          return {
            txHash: log.transactionHash,
            donor,
            amountEth: ethers.formatEther(amount),
            timestamp: Number(timestamp),
          };
        })
        .reverse();

      setDonations(parsed);
    } catch (e) {
      setDonationErr(e?.message || "Gagal ambil data donasi on-chain.");
    } finally {
      setDonationLoading(false);
    }
  }

  // ====== On-chain: send donate ======
  async function sendDonation() {
    try {
      setDonationErr("");

      if (!window.ethereum) throw new Error("MetaMask tidak ditemukan.");
      if (!wallet) throw new Error("Connect wallet dulu.");
      if (!isSepolia) throw new Error("Network harus Sepolia.");

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

      const value = ethers.parseEther(amount || "0");
      if (value <= 0n) throw new Error("Amount harus > 0");

      const tx = await contract.donate({ value });
      await tx.wait();

      await loadOnchainDonations();
    } catch (e) {
      if (e?.code === 4001) setDonationErr("Transaksi ditolak pengguna.");
      else setDonationErr(e?.message || "Gagal kirim donasi.");
    }
  }

  // ====== Effects ======
  useEffect(() => {
    loadApiTransactions();
  }, []);

  useEffect(() => {
    // auto load on-chain kalau wallet sudah connect & sepolia
    if (wallet && isSepolia) loadOnchainDonations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet, isSepolia]);

  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => setWallet(accounts?.[0] || "");
    const handleChainChanged = (hexChainId) => setChainId(parseInt(hexChainId, 16));

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, []);

  // ====== UI ======
  return (
    <div style={{ padding: 24, maxWidth: 980, margin: "0 auto" }}>
      <h1>Donation DApp (Full-Stack)</h1>

      {/* ===== WALLET SECTION ===== */}
      <section
        style={{
          marginTop: 16,
          border: "1px solid #333",
          borderRadius: 12,
          padding: 12,
        }}
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>Wallet</h2>

          {!wallet ? (
            <button onClick={connectWallet}>Connect MetaMask</button>
          ) : (
            <span style={{ fontWeight: 700 }}>Connected ✅</span>
          )}
        </div>

        <div style={{ marginTop: 10 }}>
          <div>
            <b>Address:</b>{" "}
            {wallet ? (
              <span style={{ fontFamily: "monospace" }}>{wallet}</span>
            ) : (
              <span style={{ opacity: 0.8 }}>Belum terhubung</span>
            )}
          </div>

          <div style={{ marginTop: 6 }}>
            <b>Network:</b>{" "}
            {chainId ? (
              <span>
                Chain ID {chainId} {isSepolia ? " (Sepolia ✅)" : " (Bukan Sepolia ❌)"}
              </span>
            ) : (
              <span style={{ opacity: 0.8 }}>-</span>
            )}
          </div>

          {!isSepolia && wallet && (
            <div style={{ marginTop: 10 }}>
              <button onClick={switchToSepolia}>Switch ke Sepolia</button>
            </div>
          )}

          {walletErr && (
            <p style={{ marginTop: 10, color: "crimson" }}>Error: {walletErr}</p>
          )}
        </div>
      </section>

      {/* ===== ON-CHAIN DONATIONS SECTION ===== */}
      <section style={{ marginTop: 18 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>On-chain Donations (Sepolia)</h2>

          <button
            onClick={loadOnchainDonations}
            disabled={donationLoading || !wallet || !isSepolia}
          >
            {donationLoading ? "Loading..." : "Refresh On-chain"}
          </button>
        </div>

        <div
          style={{
            marginTop: 12,
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.001"
            style={{ padding: 10, borderRadius: 10, border: "1px solid #444" }}
          />
          <button onClick={sendDonation} disabled={!wallet || !isSepolia}>
            Donate (ETH)
          </button>

          {!wallet && <span style={{ opacity: 0.8 }}>Connect wallet dulu</span>}
          {wallet && !isSepolia && <span style={{ opacity: 0.8 }}>Switch ke Sepolia dulu</span>}
        </div>

        {donationErr && (
          <p style={{ marginTop: 10, color: "crimson" }}>Error: {donationErr}</p>
        )}

        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 12,
          }}
        >
          {donations.map((d) => (
            <div
              key={d.txHash}
              style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12 }}
            >
              <div style={{ fontWeight: 700 }}>Amount: {d.amountEth} ETH</div>
              <div style={{ marginTop: 6 }}>
                <b>Donor:</b> <span style={{ fontFamily: "monospace" }}>{d.donor}</span>
              </div>
              <div style={{ marginTop: 6, opacity: 0.8 }}>
                <b>Time:</b> {new Date(d.timestamp * 1000).toLocaleString()}
              </div>
              <div style={{ marginTop: 6, opacity: 0.8 }}>
                <b>Tx:</b>{" "}
                <span style={{ fontFamily: "monospace" }}>{d.txHash.slice(0, 12)}...</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== API SECTION ===== */}
      <section style={{ marginTop: 18 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <h2 style={{ margin: 0 }}>Dummy Transactions (API)</h2>
          <button onClick={loadApiTransactions} disabled={loading}>
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {apiErr && <p style={{ marginTop: 12, color: "crimson" }}>Error: {apiErr}</p>}

        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 12,
          }}
        >
          {apiTx.map((tx) => (
            <div
              key={tx.id}
              style={{
                border: "1px solid #ddd",
                borderRadius: 12,
                padding: 12,
              }}
            >
              <div style={{ fontWeight: 700 }}>ID: {tx.id}</div>
              <div style={{ marginTop: 6 }}>
                <b>From:</b> <span style={{ fontFamily: "monospace" }}>{tx.from}</span>
              </div>
              <div style={{ marginTop: 6 }}>
                <b>Amount:</b> {tx.amountEth} ETH
              </div>
              <div style={{ marginTop: 6, opacity: 0.8 }}>
                <b>Time:</b> {new Date(tx.timestamp * 1000).toLocaleString()}
              </div>
              <div style={{ marginTop: 6, opacity: 0.8 }}>
                <b>Note:</b> {tx.note}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}



