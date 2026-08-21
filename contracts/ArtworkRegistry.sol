// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ArtworkRegistry
/// @notice Single-token-per-artwork registry NFT for the ARTPASS local prototype.
/// The token is a non-tradeable provenance record: ordinary wallet/marketplace transfer
/// entry points are disabled. Ownership only moves through `serviceTransfer` (normal,
/// workflow-approved transfer) or `exceptionalTransfer` (registrar-only override), both
/// gated to REGISTRAR_ROLE, mirroring the off-chain dual-confirmation transfer process.
contract ArtworkRegistry is ERC721, AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    enum ArtworkStatus {
        REGISTERED,
        SUSPENDED,
        LOST,
        DESTROYED,
        DISPUTED
    }

    struct ArtworkRecord {
        bytes32 artworkId;
        bytes32 documentHash;
        string cid;
        ArtworkStatus status;
    }

    uint256 private _nextTokenId = 1;
    mapping(uint256 tokenId => ArtworkRecord) private _records;
    mapping(bytes32 artworkId => uint256 tokenId) private _tokenByArtworkId;
    bool private _statusCheckBypassed;

    event ArtworkRegistered(
        bytes32 indexed artworkId, uint256 indexed tokenId, bytes32 documentHash, string cid, uint64 occurredAt
    );
    event ArtworkStatusChanged(uint256 indexed tokenId, uint8 status, uint64 occurredAt);
    event CertificateUpdated(uint256 indexed tokenId, bytes32 documentHash, string cid, uint64 occurredAt);
    event ExceptionalTransfer(
        uint256 indexed tokenId, address indexed from, address indexed to, bytes32 reasonHash, uint64 occurredAt
    );

    error DirectTransferDisabled();
    error ArtworkAlreadyRegistered(bytes32 artworkId);
    error TransferBlockedByStatus(uint256 tokenId, ArtworkStatus status);

    constructor(address admin) ERC721("ARTPASS Artwork Registry", "ARTPASS") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REGISTRAR_ROLE, admin);
    }

    // ---------------------------------------------------------------------
    // Registrar-only lifecycle
    // ---------------------------------------------------------------------

    /// @notice Mints the single registry token for a newly-approved artwork.
    /// @param artworkId Stable hash of the service's off-chain public artwork ID.
    /// @param documentHash SHA-256 of the canonical certificate JSON committed at mint time.
    /// @param cid Local content identifier for the certificate document.
    /// @param to Wallet address of the registering party (artist/gallery submitter).
    function registerArtwork(bytes32 artworkId, bytes32 documentHash, string calldata cid, address to)
        external
        onlyRole(REGISTRAR_ROLE)
        returns (uint256 tokenId)
    {
        if (_tokenByArtworkId[artworkId] != 0) revert ArtworkAlreadyRegistered(artworkId);

        tokenId = _nextTokenId++;
        _tokenByArtworkId[artworkId] = tokenId;
        _records[tokenId] = ArtworkRecord({
            artworkId: artworkId,
            documentHash: documentHash,
            cid: cid,
            status: ArtworkStatus.REGISTERED
        });

        _safeMint(to, tokenId);

        emit ArtworkRegistered(artworkId, tokenId, documentHash, cid, uint64(block.timestamp));
    }

    /// @notice Commits a re-issued certificate hash/CID for an existing token (supersedes the previous version off-chain).
    function updateCertificate(uint256 tokenId, bytes32 documentHash, string calldata cid)
        external
        onlyRole(REGISTRAR_ROLE)
    {
        _requireOwned(tokenId);
        _records[tokenId].documentHash = documentHash;
        _records[tokenId].cid = cid;
        emit CertificateUpdated(tokenId, documentHash, cid, uint64(block.timestamp));
    }

    /// @notice Updates the artwork's lifecycle status. Non-REGISTERED statuses block ordinary transfers.
    function setStatus(uint256 tokenId, ArtworkStatus status) external onlyRole(REGISTRAR_ROLE) {
        _requireOwned(tokenId);
        _records[tokenId].status = status;
        emit ArtworkStatusChanged(tokenId, uint8(status), uint64(block.timestamp));
    }

    /// @notice Executes a normal, workflow-approved ownership transfer. Blocked while status != REGISTERED.
    function serviceTransfer(uint256 tokenId, address to) external onlyRole(REGISTRAR_ROLE) {
        _requireOwned(tokenId);
        _update(to, tokenId, address(0));
    }

    /// @notice Registrar-only override transfer (e.g. recovering a LOST artwork). Bypasses the status block.
    function exceptionalTransfer(uint256 tokenId, address to, bytes32 reasonHash) external onlyRole(REGISTRAR_ROLE) {
        address from = _requireOwned(tokenId);
        _statusCheckBypassed = true;
        _update(to, tokenId, address(0));
        _statusCheckBypassed = false;
        emit ExceptionalTransfer(tokenId, from, to, reasonHash, uint64(block.timestamp));
    }

    // ---------------------------------------------------------------------
    // Disable direct wallet / marketplace transfer & approval entry points
    // ---------------------------------------------------------------------

    function transferFrom(address, address, uint256) public pure override {
        revert DirectTransferDisabled();
    }

    // Note: the 3-arg safeTransferFrom overload in OZ's ERC721 is not `virtual` (it just
    // forwards to the 4-arg overload below with empty data), so only the 4-arg one — plus
    // `transferFrom`, which both paths ultimately call — needs to be overridden here.
    function safeTransferFrom(address, address, uint256, bytes memory) public pure override {
        revert DirectTransferDisabled();
    }

    function approve(address, uint256) public pure override {
        revert DirectTransferDisabled();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert DirectTransferDisabled();
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function getArtworkRecord(uint256 tokenId) external view returns (ArtworkRecord memory) {
        _requireOwned(tokenId);
        return _records[tokenId];
    }

    function tokenIdForArtwork(bytes32 artworkId) external view returns (uint256) {
        return _tokenByArtworkId[artworkId];
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0) && !_statusCheckBypassed) {
            ArtworkStatus status = _records[tokenId].status;
            if (status != ArtworkStatus.REGISTERED) {
                revert TransferBlockedByStatus(tokenId, status);
            }
        }
        return super._update(to, tokenId, auth);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
