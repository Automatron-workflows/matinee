// Synthetic test fixture only. No provider, network or persistent signing key.
import { generateKeyPairSync, sign, verify } from "node:crypto";

/** @typedef {(claim: import("../src/protocol.mjs").CompletionClaim, proof: unknown) => boolean | Promise<boolean>} VerifyCompletion */

/** @param {import("../src/protocol.mjs").CompletionClaim} claim */
function payload(claim) {
  return Buffer.from(
    JSON.stringify([
      "matinee.synthetic.completion",
      claim.version,
      claim.adId,
      claim.sessionId,
      claim.nonce,
      claim.startedAt,
      claim.completedAt,
      claim.elapsedMs,
      claim.reward,
    ]),
  );
}

/**
 * Create an isolated fixture provider. Only verifyCompletion belongs in the
 * verifier. The signing helper is for constructing synthetic test inputs.
 */
export function createSyntheticProvider() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    signCompletion(claim) {
      return sign(null, payload(claim), privateKey).toString("base64url");
    },
    verifyCompletion(claim, proof) {
      if (typeof proof !== "string" || proof.length !== 86) return false;
      const signature = Buffer.from(proof, "base64url");
      return (
        signature.toString("base64url") === proof &&
        verify(null, payload(claim), publicKey, signature)
      );
    },
  };
}
