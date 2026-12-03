// Minimal Hardhat config used ONLY to run a local fork of QDay Aevum Testnet
// for end-to-end verification (see scripts/fork-verify.js).
// The fork never leaves this machine: impersonation and balance edits exist
// only inside the local fork instance.
module.exports = {
  networks: {
    hardhat: {
      chainId: 44005,
      // Aevum's EVM version is Shanghai (official starter-kit docs).
      hardfork: "shanghai",
      // Chain 44005 is unknown to Hardhat's built-in hardfork history, so
      // forked calls fail with "No known hardfork for execution" unless the
      // history is declared explicitly: Shanghai rules from block 0.
      chains: {
        44005: {
          hardforkHistory: {
            shanghai: 0,
          },
        },
      },
      forking: {
        url: process.env.AEVUM_RPC || "https://rpc-test.qday.info",
      },
    },
  },
};
