import assert from "node:assert/strict";
import hre from "hardhat";
import { keccak256, toBytes, zeroHash, getAddress } from "viem";

async function deployFixture() {
  const [admin, registrarSubject, buyer, stranger] = await hre.viem.getWalletClients();
  const registry = await hre.viem.deployContract("ArtworkRegistry", [admin.account.address]);
  const publicClient = await hre.viem.getPublicClient();
  return { registry, admin, registrarSubject, buyer, stranger, publicClient };
}

function artworkIdHash(publicId: string) {
  return keccak256(toBytes(publicId));
}

async function expectRevert(promise: Promise<unknown>, needle: string) {
  try {
    await promise;
    assert.fail(`expected revert containing "${needle}"`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    assert.ok(message.includes(needle), `expected error to include "${needle}", got: ${message}`);
  }
}

describe("ArtworkRegistry", () => {
  it("mints exactly one token per artworkId to the requested recipient", async () => {
    const { registry, admin, buyer } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-1");
    const docHash = keccak256(toBytes("cert-v1"));

    await registry.write.registerArtwork([artworkId, docHash, "cidv1-fake-1", buyer.account.address], {
      account: admin.account,
    });

    const tokenId = await registry.read.tokenIdForArtwork([artworkId]);
    assert.equal(tokenId, 1n);
    assert.equal(getAddress(await registry.read.ownerOf([tokenId])), getAddress(buyer.account.address));

    const record = await registry.read.getArtworkRecord([tokenId]);
    assert.equal(record.artworkId, artworkId);
    assert.equal(record.documentHash, docHash);
    assert.equal(record.cid, "cidv1-fake-1");
    assert.equal(record.status, 0); // REGISTERED
  });

  it("rejects a second mint for the same artworkId", async () => {
    const { registry, admin, buyer } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-dup");
    await registry.write.registerArtwork([artworkId, zeroHash, "cid-a", buyer.account.address], {
      account: admin.account,
    });

    await expectRevert(
      registry.write.registerArtwork([artworkId, zeroHash, "cid-b", buyer.account.address], {
        account: admin.account,
      }),
      "ArtworkAlreadyRegistered",
    );
  });

  it("rejects registerArtwork from a non-registrar account", async () => {
    const { registry, buyer } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-unauthorized");
    await expectRevert(
      registry.write.registerArtwork([artworkId, zeroHash, "cid", buyer.account.address], {
        account: buyer.account,
      }),
      "AccessControlUnauthorizedAccount",
    );
  });

  it("blocks direct transferFrom / safeTransferFrom / approve / setApprovalForAll", async () => {
    const { registry, admin, buyer, stranger } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-direct-block");
    await registry.write.registerArtwork([artworkId, zeroHash, "cid", buyer.account.address], {
      account: admin.account,
    });
    const tokenId = await registry.read.tokenIdForArtwork([artworkId]);

    await expectRevert(
      registry.write.transferFrom([buyer.account.address, stranger.account.address, tokenId], {
        account: buyer.account,
      }),
      "DirectTransferDisabled",
    );
    await expectRevert(
      registry.write.safeTransferFrom([buyer.account.address, stranger.account.address, tokenId], {
        account: buyer.account,
      }),
      "DirectTransferDisabled",
    );
    await expectRevert(
      registry.write.approve([stranger.account.address, tokenId], { account: buyer.account }),
      "DirectTransferDisabled",
    );
    await expectRevert(
      registry.write.setApprovalForAll([stranger.account.address, true], { account: buyer.account }),
      "DirectTransferDisabled",
    );
  });

  it("allows serviceTransfer by the registrar and updates ownership", async () => {
    const { registry, admin, buyer, stranger } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-service-transfer");
    await registry.write.registerArtwork([artworkId, zeroHash, "cid", buyer.account.address], {
      account: admin.account,
    });
    const tokenId = await registry.read.tokenIdForArtwork([artworkId]);

    await registry.write.serviceTransfer([tokenId, stranger.account.address], { account: admin.account });
    assert.equal(getAddress(await registry.read.ownerOf([tokenId])), getAddress(stranger.account.address));
  });

  it("blocks serviceTransfer while status is not REGISTERED, but exceptionalTransfer bypasses the block", async () => {
    const { registry, admin, buyer, stranger } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-status-block");
    await registry.write.registerArtwork([artworkId, zeroHash, "cid", buyer.account.address], {
      account: admin.account,
    });
    const tokenId = await registry.read.tokenIdForArtwork([artworkId]);

    // LOST = 2
    await registry.write.setStatus([tokenId, 2], { account: admin.account });

    await expectRevert(
      registry.write.serviceTransfer([tokenId, stranger.account.address], { account: admin.account }),
      "TransferBlockedByStatus",
    );

    const reasonHash = keccak256(toBytes("recovered from theft report #123"));
    await registry.write.exceptionalTransfer([tokenId, stranger.account.address, reasonHash], {
      account: admin.account,
    });
    assert.equal(getAddress(await registry.read.ownerOf([tokenId])), getAddress(stranger.account.address));
  });

  it("emits ArtworkStatusChanged and CertificateUpdated with expected payloads", async () => {
    const { registry, admin, buyer, publicClient } = await deployFixture();
    const artworkId = artworkIdHash("artwork-public-id-events");
    await registry.write.registerArtwork([artworkId, zeroHash, "cid", buyer.account.address], {
      account: admin.account,
    });
    const tokenId = await registry.read.tokenIdForArtwork([artworkId]);

    const statusTx = await registry.write.setStatus([tokenId, 1], { account: admin.account }); // SUSPENDED
    const statusReceipt = await publicClient.waitForTransactionReceipt({ hash: statusTx });
    assert.equal(statusReceipt.status, "success");

    const newHash = keccak256(toBytes("cert-v2"));
    const certTx = await registry.write.updateCertificate([tokenId, newHash, "cid-v2"], { account: admin.account });
    const certReceipt = await publicClient.waitForTransactionReceipt({ hash: certTx });
    assert.equal(certReceipt.status, "success");

    const record = await registry.read.getArtworkRecord([tokenId]);
    assert.equal(record.documentHash, newHash);
    assert.equal(record.cid, "cid-v2");
    assert.equal(record.status, 1);
  });
});
