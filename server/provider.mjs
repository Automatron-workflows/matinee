import { generateKeyPairSync, randomUUID, sign, verify } from "node:crypto";

// The provider signs an ordered payload. Identity and session come from the
// host, so the same evidence cannot be reassigned to another visitor.
export function providerPayload(
  claim,
  { publisherId, hostSession, reservationId, measurement },
  providerId,
  eventId,
) {
  return Buffer.from(
    JSON.stringify([
      ...(measurement
        ? [
            "matinee.measurement.v1",
            reservationId,
            measurement.visibleMs,
            measurement.playedMs,
          ]
        : reservationId
          ? ["matinee.reservation.v1", reservationId]
          : ["matinee.provider.v1"]),
      providerId,
      eventId,
      publisherId,
      hostSession,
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

export function createProviderVerifier({ providerId, publicKey }) {
  if (publicKey?.type !== "public" || publicKey.asymmetricKeyType !== "ed25519")
    throw new TypeError("An Ed25519 public key is required.");
  if (
    typeof providerId !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(providerId)
  )
    throw new TypeError("Choose a provider ID.");
  return (claim, proof, context) => {
    if (
      proof?.providerId !== providerId ||
      typeof proof.eventId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(proof.eventId) ||
      typeof proof.signature !== "string" ||
      proof.signature.length !== 86
    )
      return false;
    const { eventId, signature } = proof;
    const bytes = Buffer.from(signature, "base64url");
    if (
      bytes.toString("base64url") !== signature ||
      !verify(
        null,
        providerPayload(claim, context, providerId, eventId),
        publicKey,
        bytes,
      )
    )
      return false;
    return { providerId, eventId };
  };
}

// Local fixture. The actual measurement provider retains its own signing key.
export function createPilotFixture() {
  const providerId = "synthetic";
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    verifyCompletion: createProviderVerifier({ providerId, publicKey }),
    signCompletion(claim, context, eventId = randomUUID()) {
      const payload = providerPayload(claim, context, providerId, eventId);
      return {
        providerId,
        eventId,
        signature: sign(null, payload, privateKey).toString("base64url"),
      };
    },
  };
}
